from django.contrib.auth import get_user_model
from django.conf import settings
from django.core import signing
from django.db import transaction
from django.db.models import Prefetch, Q
from django.http import HttpResponseRedirect
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from google.auth.exceptions import GoogleAuthError
from requests.exceptions import RequestException
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from oauthlib.oauth2 import OAuth2Error

from .google_calendar import (
    GoogleCalendarError,
    encrypt_token,
    oauth_flow,
    revoke_connection,
    sync_connection,
)
from .models import GoogleCalendarConnection

from projects.access import accessible_projects, can_access_project, can_manage_project
from projects.models import Notification

from .models import Event, EventParticipant
from .serializers import EventSerializer, display_name

User = get_user_model()


class EventViewSet(viewsets.ModelViewSet):
    serializer_class = EventSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "put", "patch", "delete", "head", "options"]

    def get_queryset(self):
        user = self.request.user
        visible_to_user = Q(organizer=user) | Q(participants__user=user)
        project_events = Q(
            visibility=Event.Visibility.PROJECT,
            project__in=accessible_projects(user),
        )
        if user.role == User.Role.CLIENT:
            visible_to_user = Q(organizer=user) | Q(
                participants__user=user,
                client_visible=True,
            )
            project_events &= Q(client_visible=True, project__client__user=user)
        queryset = (
            Event.objects.filter(visible_to_user | project_events, is_cancelled=False)
            .select_related(
                "organizer",
                "organizer__employee_profile",
                "organizer__client_profile",
                "project",
                "project__client",
            )
            .prefetch_related(Prefetch(
                "participants",
                queryset=EventParticipant.objects.select_related(
                    "user", "user__employee_profile", "user__client_profile"
                ),
            ))
            .distinct()
        )

        start_value = self.request.query_params.get("start")
        end_value = self.request.query_params.get("end")
        if start_value:
            start = parse_datetime(start_value)
            if not start:
                raise ValidationError({"start": "Use an ISO 8601 datetime."})
            queryset = queryset.filter(end_at__gt=start)
        if end_value:
            end = parse_datetime(end_value)
            if not end:
                raise ValidationError({"end": "Use an ISO 8601 datetime."})
            queryset = queryset.filter(start_at__lt=end)
        if start_value and end_value and start >= end:
            raise ValidationError({"end": "End of range must be after its start."})

        category = self.request.query_params.get("category")
        if category:
            queryset = queryset.filter(category=category)
        organizer_id = self.request.query_params.get("organizer")
        if organizer_id:
            queryset = queryset.filter(organizer_id=organizer_id)
        participant_id = self.request.query_params.get("participant")
        if participant_id:
            queryset = queryset.filter(participants__user_id=participant_id)
        visibility = self.request.query_params.get("visibility")
        if visibility:
            queryset = queryset.filter(visibility=visibility)
        return queryset.order_by("start_at", "id")

    def perform_create(self, serializer):
        serializer.save(organizer=self.request.user)

    def destroy(self, request, *args, **kwargs):
        event = self.get_object()
        if event.organizer_id != request.user.pk and not (
            event.project_id and can_manage_project(request.user, event.project)
        ):
            raise PermissionDenied("Only the organizer or project manager can cancel this event.")
        with transaction.atomic():
            event.is_cancelled = True
            event.save(update_fields=["is_cancelled", "updated_at"])
            for participant in event.participants.select_related("user"):
                Notification.objects.create(
                    recipient=participant.user,
                    notification_type=Notification.NotificationType.SYSTEM,
                    title="Event cancelled",
                    message=event.title,
                )
        return Response(status=status.HTTP_204_NO_CONTENT)

    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request, obj)
        if self.action in {"update", "partial_update", "destroy"}:
            if obj.organizer_id != request.user.pk and not (
                obj.project_id and can_manage_project(request.user, obj.project)
            ):
                raise PermissionDenied("You cannot manage this event.")

    @action(detail=True, methods=["post"], url_path="respond")
    def respond(self, request, pk=None):
        event = self.get_object()
        try:
            invitation = event.participants.get(user=request.user)
        except EventParticipant.DoesNotExist:
            return Response({"detail": "Invitation not found."}, status=404)
        response_status = request.data.get("status")
        if response_status not in {
            EventParticipant.Status.ACCEPTED,
            EventParticipant.Status.DECLINED,
        }:
            return Response({"status": "Choose ACCEPTED or DECLINED."}, status=400)
        invitation.status = response_status
        invitation.responded_at = timezone.now()
        invitation.save(update_fields=["status", "responded_at"])
        return Response(EventSerializer(event, context=self.get_serializer_context()).data)

    @action(detail=False, methods=["get"], url_path="options")
    def options(self, request):
        user = request.user
        projects = accessible_projects(user).select_related("client").order_by("name")
        if user.role == User.Role.CLIENT:
            users = User.objects.filter(
                is_active=True,
            ).filter(
                Q(project_memberships__in=projects) | Q(managed_projects__in=projects)
            ).exclude(role=User.Role.CLIENT).distinct()
        else:
            users = User.objects.filter(is_active=True).exclude(role=User.Role.CLIENT)
            users = users | User.objects.filter(
                is_active=True,
                role=User.Role.CLIENT,
                client_profile__projects__in=projects,
            )
        candidates = [
            {"id": candidate.pk, "name": display_name(candidate), "role": candidate.role}
            for candidate in users.select_related("employee_profile", "client_profile").distinct()
        ]
        project_options = [
            {"id": project.pk, "name": project.name, "has_client": bool(project.client_id)}
            for project in projects
        ]
        return Response({"users": candidates, "projects": project_options})

    @action(detail=False, methods=["get"], url_path="upcoming")
    def upcoming(self, request):
        events = self.filter_queryset(self.get_queryset()).filter(
            start_at__gte=timezone.now()
        )[:8]
        return Response(self.get_serializer(events, many=True).data)


class GoogleCalendarConnectView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            state = signing.dumps(request.user.pk, salt="events.google.oauth")
            encrypt_token("configuration-check")
            flow = oauth_flow(state=state)
            authorization_url, _ = flow.authorization_url(
                access_type="offline",
                include_granted_scopes="false",
                prompt="consent",
            )
            return Response({"authorization_url": authorization_url})
        except GoogleCalendarError as error:
            return Response({"detail": str(error)}, status=503)


class GoogleCalendarCallbackView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        frontend_url = getattr(settings, "EVENT_FRONTEND_URL", "http://localhost:5173").rstrip("/")
        try:
            user_id = signing.loads(
                request.query_params.get("state", ""),
                salt="events.google.oauth",
                max_age=600,
            )
            user = User.objects.get(pk=user_id, is_active=True)
            calendar_path = "/client-calendar" if user.role == User.Role.CLIENT else "/calendar"
            if request.query_params.get("error"):
                return HttpResponseRedirect(f"{frontend_url}{calendar_path}?google=oauth_failed")
            flow = oauth_flow(state=request.query_params.get("state"))
            flow.fetch_token(authorization_response=request.build_absolute_uri())
            credentials = flow.credentials
            connection, _ = GoogleCalendarConnection.objects.get_or_create(user=user)
            connection.access_token_encrypted = encrypt_token(credentials.token)
            if credentials.refresh_token:
                connection.refresh_token_encrypted = encrypt_token(credentials.refresh_token)
            connection.token_expires_at = credentials.expiry
            connection.scope = " ".join(credentials.scopes or [])
            connection.status = GoogleCalendarConnection.Status.CONNECTED
            connection.last_sync_error = ""
            connection.save()
            return HttpResponseRedirect(f"{frontend_url}{calendar_path}?google=connected")
        except (
            signing.BadSignature,
            User.DoesNotExist,
            GoogleCalendarError,
            GoogleAuthError,
            OAuth2Error,
            RequestException,
            ValueError,
        ):
            return HttpResponseRedirect(f"{frontend_url}/calendar?google=oauth_failed")


class GoogleCalendarStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        connection = GoogleCalendarConnection.objects.filter(user=request.user).first()
        return Response({
            "connected": bool(
                connection
                and connection.status == GoogleCalendarConnection.Status.CONNECTED
                and connection.access_token_encrypted
            ),
            "status": connection.status if connection else "DISCONNECTED",
            "last_sync_at": connection.last_sync_at if connection else None,
            "last_sync_error": connection.last_sync_error if connection else "",
        })


class GoogleCalendarDisconnectView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        connection = GoogleCalendarConnection.objects.filter(user=request.user).first()
        if connection:
            try:
                revoke_connection(connection)
            except GoogleCalendarError as error:
                return Response({"detail": str(error)}, status=502)
            connection.access_token_encrypted = ""
            connection.refresh_token_encrypted = ""
            connection.sync_token = ""
            connection.status = GoogleCalendarConnection.Status.DISCONNECTED
            connection.last_sync_error = ""
            connection.save(update_fields=[
                "access_token_encrypted", "refresh_token_encrypted", "sync_token",
                "status", "last_sync_error", "updated_at",
            ])
        return Response({"connected": False, "status": "DISCONNECTED"})


class GoogleCalendarSyncView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        connection = GoogleCalendarConnection.objects.filter(user=request.user).first()
        if not connection:
            return Response({"detail": "Connect a Google Calendar before syncing."}, status=400)
        try:
            connection = sync_connection(connection)
        except GoogleCalendarError as error:
            return Response({"detail": str(error)}, status=502)
        return Response({
            "status": connection.status,
            "last_sync_at": connection.last_sync_at,
            "last_sync_error": connection.last_sync_error,
        })
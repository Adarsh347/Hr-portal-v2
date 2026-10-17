from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from projects.access import accessible_projects, can_access_project
from projects.models import Client, Notification, Project

from .models import Event, EventParticipant

User = get_user_model()


def display_name(user):
    employee = getattr(user, "employee_profile", None)
    if employee:
        return f"{employee.first_name} {employee.last_name}".strip()
    client = getattr(user, "client_profile", None)
    if client:
        return client.name
    return user.get_full_name() or user.username


class EventParticipantSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    display_name = serializers.SerializerMethodField()
    role = serializers.CharField(source="user.role", read_only=True)

    class Meta:
        model = EventParticipant
        fields = ["id", "user_id", "display_name", "role", "status"]

    def get_display_name(self, participant):
        return display_name(participant.user)


class EventSerializer(serializers.ModelSerializer):
    organizer_id = serializers.IntegerField(read_only=True)
    organizer_name = serializers.SerializerMethodField()
    participants = serializers.SerializerMethodField()
    participant_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        write_only=True,
        required=False,
    )
    project_name = serializers.CharField(source="project.name", read_only=True)

    class Meta:
        model = Event
        fields = [
            "id", "organizer_id", "organizer_name", "project", "project_name",
            "title", "description", "start_at", "end_at", "timezone",
            "location", "all_day", "category", "visibility", "client_visible",
            "reminder_minutes", "participants", "participant_ids", "is_cancelled",
            "created_at", "updated_at",
        ]
        read_only_fields = ["is_cancelled", "created_at", "updated_at"]

    def get_organizer_name(self, event):
        return display_name(event.organizer)

    def get_participants(self, event):
        participants = event.participants.all()
        request = self.context.get("request")
        if request and request.user.role == User.Role.CLIENT:
            participants = participants.filter(user__role=User.Role.CLIENT)
        return EventParticipantSerializer(participants, many=True).data

    def validate(self, attrs):
        start_at = attrs.get("start_at", getattr(self.instance, "start_at", None))
        end_at = attrs.get("end_at", getattr(self.instance, "end_at", None))
        if start_at and end_at and start_at >= end_at:
            raise serializers.ValidationError({"end_at": "End must be after start."})

        timezone_name = attrs.get("timezone", getattr(self.instance, "timezone", "UTC"))
        try:
            ZoneInfo(timezone_name)
        except (ZoneInfoNotFoundError, TypeError):
            raise serializers.ValidationError({"timezone": "Use a valid IANA timezone."})

        reminder = attrs.get(
            "reminder_minutes",
            getattr(self.instance, "reminder_minutes", None),
        )
        if reminder is not None and reminder > 10080:
            raise serializers.ValidationError(
                {"reminder_minutes": "Reminder must be within seven days."}
            )

        project = attrs.get("project", getattr(self.instance, "project", None))
        visibility = attrs.get(
            "visibility", getattr(self.instance, "visibility", Event.Visibility.PRIVATE)
        )
        client_visible = attrs.get(
            "client_visible", getattr(self.instance, "client_visible", False)
        )
        participant_ids = attrs.get("participant_ids")
        if participant_ids is None and self.instance:
            participant_ids = list(
                self.instance.participants.values_list("user_id", flat=True)
            )
        participant_ids = participant_ids or []

        actor = self.context["request"].user
        if project and not can_access_project(actor, project):
            raise serializers.ValidationError({"project": "You cannot access this project."})
        if visibility == Event.Visibility.PROJECT and not project:
            raise serializers.ValidationError(
                {"project": "Project events must belong to a project."}
            )
        if client_visible and (not project or not project.client_id):
            raise serializers.ValidationError(
                {"client_visible": "Client-visible events require a project with a client."}
            )

        invitees = list(
            User.objects.filter(pk__in=set(participant_ids), is_active=True)
            .select_related("client_profile")
        )
        if len(invitees) != len(set(participant_ids)):
            raise serializers.ValidationError(
                {"participant_ids": "One or more invitees are unavailable."}
            )
        if actor.pk in participant_ids:
            raise serializers.ValidationError(
                {"participant_ids": "The organizer cannot be invited to their own event."}
            )
        for invitee in invitees:
            if not self._may_invite(actor, invitee, project, client_visible):
                raise serializers.ValidationError(
                    {"participant_ids": "One or more invitees are not permitted for this event."}
                )
        if visibility == Event.Visibility.PRIVATE and participant_ids:
            raise serializers.ValidationError(
                {"participant_ids": "Private events cannot have invitees."}
            )

        attrs["_invitees"] = invitees
        return attrs

    @staticmethod
    def _may_invite(actor, invitee, project, client_visible):
        if actor.role == User.Role.CLIENT:
            if invitee.role == User.Role.CLIENT:
                actor_client = getattr(actor, "client_profile", None)
                invitee_client = getattr(invitee, "client_profile", None)
                return bool(actor_client and invitee_client and actor_client.pk == invitee_client.pk)
            return bool(project and can_access_project(invitee, project))

        if invitee.role != User.Role.CLIENT:
            return True
        client = getattr(invitee, "client_profile", None)
        return bool(
            client_visible
            and project
            and client
            and project.client_id == client.pk
        )

    def create(self, validated_data):
        invitees = validated_data.pop("_invitees", [])
        validated_data.pop("participant_ids", None)
        with transaction.atomic():
            event = Event.objects.create(**validated_data)
            self._sync_invitees(event, invitees, "invited to")
        return event

    def update(self, instance, validated_data):
        invitees = validated_data.pop("_invitees", None)
        validated_data.pop("participant_ids", None)
        with transaction.atomic():
            for field, value in validated_data.items():
                setattr(instance, field, value)
            instance.sync_source = Event.SyncSource.PORTAL
            instance.save()
            if invitees is not None:
                self._sync_invitees(instance, invitees, "updated for")
            else:
                self._notify_current(instance, "Event updated")
        return instance

    def _sync_invitees(self, event, invitees, notification_verb):
        desired_ids = {user.pk for user in invitees}
        existing = {
            row.user_id: row
            for row in event.participants.select_related("user").all()
        }
        removed = [row for user_id, row in existing.items() if user_id not in desired_ids]
        for row in removed:
            self._notify(row.user, event, "Event invitation removed")
        EventParticipant.objects.filter(pk__in=[row.pk for row in removed]).delete()

        for invitee in invitees:
            if invitee.pk in existing:
                continue
            EventParticipant.objects.create(event=event, user=invitee)
            self._notify(invitee, event, f"Event {notification_verb}")

        for user_id in desired_ids.intersection(existing):
            self._notify(existing[user_id].user, event, "Event updated")

    def _notify_current(self, event, title):
        for participant in event.participants.select_related("user"):
            self._notify(participant.user, event, title)

    def _notify(self, recipient, event, title):
        Notification.objects.create(
            recipient=recipient,
            notification_type=Notification.NotificationType.SYSTEM,
            title=title,
            message=event.title,
        )
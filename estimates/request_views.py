from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from projects.models import Project

from .models import Estimate, EstimateRequest
from .serializers import EstimateSerializer
from .request_serializers import (
    EstimateRequestCreateSerializer,
    EstimateRequestSerializer,
)


STAFF_ROLES = {"HR", "HR_ADMIN", "MANAGER", "SUPER_ADMIN"}


class IsClientOrEstimateRequestStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.role == "CLIENT":
            return getattr(user, "client_profile", None) is not None
        return user.role in STAFF_ROLES


class IsEstimateRequestStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role in STAFF_ROLES
        )


class EstimateRequestListCreateView(generics.ListCreateAPIView):
    permission_classes = [
        permissions.IsAuthenticated,
        IsClientOrEstimateRequestStaff,
    ]
    serializer_class = EstimateRequestSerializer

    def get_queryset(self):
        queryset = EstimateRequest.objects.select_related(
            "client",
            "submitted_by",
            "reviewed_by",
            "project",
        )
        if self.request.user.role == "CLIENT":
            client = getattr(self.request.user, "client_profile", None)
            return queryset.filter(client=client)
        return queryset

    def get_serializer_class(self):
        if self.request.method == "POST":
            return EstimateRequestCreateSerializer
        return EstimateRequestSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        output = EstimateRequestSerializer(
            serializer.instance,
            context=self.get_serializer_context(),
        )
        return Response(output.data, status=status.HTTP_201_CREATED)

    def perform_create(self, serializer):
        if self.request.user.role != "CLIENT":
            raise PermissionDenied("Only clients can submit estimate requests.")
        client = getattr(self.request.user, "client_profile", None)
        if not client:
            raise PermissionDenied("Client profile not found.")
        serializer.save(client=client, submitted_by=self.request.user)


class EstimateRequestDetailView(generics.RetrieveAPIView):
    permission_classes = [
        permissions.IsAuthenticated,
        IsClientOrEstimateRequestStaff,
    ]
    serializer_class = EstimateRequestSerializer

    def get_queryset(self):
        queryset = EstimateRequest.objects.select_related(
            "client",
            "submitted_by",
            "reviewed_by",
            "project",
        )
        if self.request.user.role == "CLIENT":
            return queryset.filter(client=self.request.user.client_profile)
        return queryset


class EstimateRequestStaffActionView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEstimateRequestStaff]

    def get_request_object(self, pk):
        try:
            return EstimateRequest.objects.select_for_update().get(pk=pk)
        except EstimateRequest.DoesNotExist as exc:
            raise NotFound("Estimate request not found.") from exc

    def post(self, request, pk):
        raise NotImplementedError


class EstimateRequestReviewView(EstimateRequestStaffActionView):
    @transaction.atomic
    def post(self, request, pk):
        estimate_request = self.get_request_object(pk)
        if estimate_request.status != EstimateRequest.Status.PENDING:
            raise ValidationError("Only pending requests can be moved into review.")
        estimate_request.status = EstimateRequest.Status.IN_REVIEW
        estimate_request.reviewed_by = request.user
        estimate_request.review_notes = request.data.get(
            "review_notes", estimate_request.review_notes
        )
        estimate_request.save(
            update_fields=["status", "reviewed_by", "review_notes", "updated_at"]
        )
        return Response(EstimateRequestSerializer(estimate_request).data)


class EstimateRequestApproveView(EstimateRequestStaffActionView):
    @transaction.atomic
    def post(self, request, pk):
        estimate_request = self.get_request_object(pk)
        if estimate_request.status != EstimateRequest.Status.IN_REVIEW:
            raise ValidationError("Only requests in review can be approved.")
        estimate_request.status = EstimateRequest.Status.APPROVED
        estimate_request.reviewed_by = request.user
        estimate_request.reviewed_at = timezone.now()
        if "review_notes" in request.data:
            estimate_request.review_notes = request.data["review_notes"]
        estimate_request.save(
            update_fields=[
                "status", "reviewed_by", "reviewed_at", "review_notes", "updated_at"
            ]
        )
        return Response(EstimateRequestSerializer(estimate_request).data)


class EstimateRequestRejectView(EstimateRequestStaffActionView):
    @transaction.atomic
    def post(self, request, pk):
        estimate_request = self.get_request_object(pk)
        if estimate_request.status != EstimateRequest.Status.IN_REVIEW:
            raise ValidationError("Only requests in review can be rejected.")
        reason = str(request.data.get("rejection_reason", "")).strip()
        if not reason:
            raise ValidationError({"rejection_reason": "A rejection reason is required."})
        estimate_request.status = EstimateRequest.Status.REJECTED
        estimate_request.rejection_reason = reason
        estimate_request.reviewed_by = request.user
        estimate_request.reviewed_at = timezone.now()
        if "review_notes" in request.data:
            estimate_request.review_notes = request.data["review_notes"]
        estimate_request.save(
            update_fields=[
                "status", "rejection_reason", "reviewed_by", "reviewed_at",
                "review_notes", "updated_at"
            ]
        )
        return Response(EstimateRequestSerializer(estimate_request).data)


class EstimateRequestGenerateProjectView(EstimateRequestStaffActionView):
    @transaction.atomic
    def post(self, request, pk):
        estimate_request = self.get_request_object(pk)
        if estimate_request.project_id:
            return Response(EstimateRequestSerializer(estimate_request).data)
        if estimate_request.status != EstimateRequest.Status.APPROVED:
            raise ValidationError("Only approved requests can generate a project.")

        project_code = f"ER-{estimate_request.pk:06d}"
        base_code = project_code
        suffix = 1
        while Project.objects.filter(code=project_code).exists():
            project_code = f"{base_code}-{suffix}"
            suffix += 1

        try:
            project = Project.objects.create(
                name=estimate_request.requested_project_name,
                code=project_code,
                description=estimate_request.description,
                client=estimate_request.client,
                start_date=estimate_request.desired_start_date,
                deadline=estimate_request.desired_deadline,
                status=Project.Status.PLANNING,
                budget=estimate_request.requested_budget or 0,
            )
        except IntegrityError as exc:
            raise ValidationError("Could not generate a unique project code.") from exc

        estimate_request.project = project
        estimate_request.status = EstimateRequest.Status.PROJECT_CREATED
        estimate_request.save(update_fields=["project", "status", "updated_at"])
        return Response(
            EstimateRequestSerializer(estimate_request).data,
            status=status.HTTP_201_CREATED,
        )


class EstimateRequestCreateEstimateView(EstimateRequestStaffActionView):
    @transaction.atomic
    def post(self, request, pk):
        estimate_request = self.get_request_object(pk)
        if estimate_request.status != EstimateRequest.Status.APPROVED:
            raise ValidationError("Only approved requests can create an estimate.")
        existing = Estimate.objects.filter(source_request=estimate_request).first()
        if existing:
            return Response(EstimateSerializer(existing).data)

        serializer = EstimateSerializer(
            data={
                "client": estimate_request.client_id,
                "issue_date": timezone.localdate().isoformat(),
                "notes": estimate_request.description,
                "items": [],
            }
        )
        serializer.is_valid(raise_exception=True)
        estimate = serializer.save(created_by=request.user)
        estimate.source_request = estimate_request
        estimate.save(update_fields=["source_request", "updated_at"])
        return Response(
            EstimateSerializer(estimate).data,
            status=status.HTTP_201_CREATED,
        )

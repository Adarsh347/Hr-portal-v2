from django.core.mail import EmailMessage
from django.db import transaction
from django.conf import settings
from django.shortcuts import get_object_or_404
from django.http import FileResponse
from rest_framework import generics, permissions, status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from projects.models import Project

from .models import Estimate
from .pdf import generate_estimate_pdf
from .serializers import EstimateSerializer


ESTIMATE_STAFF_ROLES = {"HR", "HR_ADMIN", "MANAGER", "SUPER_ADMIN"}


class IsEstimateStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        return (
            bool(request.user and request.user.is_authenticated)
            and request.user.role in ESTIMATE_STAFF_ROLES
        )


class IsEstimateClient(permissions.BasePermission):
    def has_permission(self, request, view):
        return (
            bool(request.user and request.user.is_authenticated)
            and request.user.role == "CLIENT"
            and getattr(request.user, "client_profile", None) is not None
        )


class EstimateListCreateView(generics.ListCreateAPIView):
    serializer_class = EstimateSerializer
    permission_classes = [permissions.IsAuthenticated, IsEstimateStaff]

    def get_queryset(self):
        queryset = Estimate.objects.select_related(
            "client",
            "project",
            "created_by",
        ).prefetch_related("items", "invoices")

        client_id = self.request.query_params.get("client")
        project_id = self.request.query_params.get("project")
        status = self.request.query_params.get("status")

        if client_id:
            queryset = queryset.filter(
                client_id=client_id
            )

        if project_id:
            queryset = queryset.filter(
                project_id=project_id
            )

        if status:
            queryset = queryset.filter(
                status=status
            )

        return queryset

    def perform_create(self, serializer):
        serializer.save(
            created_by=self.request.user
        )


class EstimateDetailView(
    generics.RetrieveUpdateDestroyAPIView
):
    serializer_class = EstimateSerializer
    permission_classes = [permissions.IsAuthenticated, IsEstimateStaff]

    def get_queryset(self):
        return Estimate.objects.select_related(
            "client",
            "project",
            "created_by",
        ).prefetch_related("items", "invoices")


class ClientEstimateListView(generics.ListAPIView):
    serializer_class = EstimateSerializer
    permission_classes = [permissions.IsAuthenticated, IsEstimateClient]

    def get_queryset(self):
        client = self.request.user.client_profile

        return (
            Estimate.objects
            .filter(client=client)
            .select_related(
                "client",
                "project",
                "created_by",
            )
            .prefetch_related("items", "invoices")
        )


class ClientEstimateDetailView(generics.RetrieveAPIView):
    serializer_class = EstimateSerializer
    permission_classes = [permissions.IsAuthenticated, IsEstimateClient]

    def get_queryset(self):
        client = self.request.user.client_profile

        return (
            Estimate.objects
            .filter(client=client)
            .select_related(
                "client",
                "project",
                "created_by",
            )
            .prefetch_related("items", "invoices")
        )


class EstimatePDFView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEstimateStaff]

    def get(self, request, pk):
        estimate = get_object_or_404(
            Estimate.objects.select_related("client", "project").prefetch_related("items"),
            pk=pk,
        )
        return FileResponse(
            generate_estimate_pdf(estimate),
            as_attachment=True,
            filename=f"estimate-{estimate.estimate_number}.pdf",
            content_type="application/pdf",
        )


class ClientEstimatePDFView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEstimateClient]

    def get(self, request, pk):
        estimate = get_object_or_404(
            Estimate.objects.select_related("client", "project")
            .prefetch_related("items"),
            pk=pk,
            client=request.user.client_profile,
        )
        return FileResponse(
            generate_estimate_pdf(estimate),
            as_attachment=True,
            filename=f"estimate-{estimate.estimate_number}.pdf",
            content_type="application/pdf",
        )


class EstimateSendView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEstimateStaff]

    def post(self, request, pk):
        with transaction.atomic():
            estimate = get_object_or_404(
                Estimate.objects.select_for_update(),
                pk=pk,
            )

            if estimate.status != Estimate.Status.DRAFT:
                raise ValidationError(
                    {"status": "Only draft estimates can be sent."}
                )

            client_email = (estimate.client.email or "").strip()

            if not client_email:
                raise ValidationError(
                    {"client": "The client does not have an email address."}
                )

            pdf_buffer = generate_estimate_pdf(estimate)

            email = EmailMessage(
                subject=f"Estimate {estimate.estimate_number}",
                body=(
                    f"Dear {estimate.client.name},\n\n"
                    f"Please find attached estimate "
                    f"{estimate.estimate_number}.\n\n"
                    f"Estimate total: INR {estimate.total:,.2f}\n"
                    f"Issue date: {estimate.issue_date}\n"
                    f"Expiry date: "
                    f"{estimate.expiry_date or 'Not specified'}\n\n"
                    "Please review the attached estimate and let us know "
                    "if you have any questions.\n\n"
                    "Regards,\n"
                    "HR Portal"
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                to=[client_email],
            )

            email.attach(
                f"estimate-{estimate.estimate_number}.pdf",
                pdf_buffer.getvalue(),
                "application/pdf",
            )

            email.send(fail_silently=False)

            estimate.status = Estimate.Status.SENT
            estimate.save(update_fields=["status", "updated_at"])

        return Response(EstimateSerializer(estimate).data)


class EstimateCreateProjectView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEstimateStaff]

    @transaction.atomic
    def post(self, request, pk):
        estimate = get_object_or_404(
            Estimate.objects.select_for_update(of=("self",)).select_related(
                "client", "source_request", "project"
            ),
            pk=pk,
        )
        if estimate.project_id:
            return Response(EstimateSerializer(estimate).data)
        if estimate.status != Estimate.Status.ACCEPTED:
            raise ValidationError(
                {"status": "Only accepted estimates can create a project."}
            )

        source_request = estimate.source_request
        if source_request and source_request.project_id:
            estimate.project = source_request.project
            estimate.save(update_fields=["project", "updated_at"])
            return Response(EstimateSerializer(estimate).data)

        base_code = f"{estimate.estimate_number}-PROJECT"
        project_code = base_code
        suffix = 1
        while Project.objects.filter(code=project_code).exists():
            project_code = f"{base_code}-{suffix}"
            suffix += 1

        project_name = (
            source_request.requested_project_name
            if source_request
            else f"{estimate.client.name} - {estimate.estimate_number}"
        )[:200]
        project = Project.objects.create(
            name=project_name,
            code=project_code,
            description=(source_request.description if source_request else estimate.notes),
            client=estimate.client,
            start_date=(source_request.desired_start_date if source_request else None),
            deadline=(source_request.desired_deadline if source_request else None),
            status=Project.Status.PLANNING,
            budget=estimate.total,
        )
        estimate.project = project
        estimate.save(update_fields=["project", "updated_at"])
        return Response(
            EstimateSerializer(estimate).data,
            status=status.HTTP_201_CREATED,
        )



class ClientEstimateDecisionView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsEstimateClient]
    decision_status = None

    def post(self, request, pk):
        with transaction.atomic():
            estimate = Estimate.objects.select_for_update().filter(
                pk=pk,
                client=request.user.client_profile,
            ).first()
            if estimate is None:
                raise NotFound("Estimate not found.")
            if estimate.status != Estimate.Status.SENT:
                raise ValidationError({"status": "Only sent estimates can be accepted or declined."})
            estimate.status = self.decision_status
            estimate.save(update_fields=["status", "updated_at"])
        return Response(EstimateSerializer(estimate).data)


class ClientEstimateAcceptView(ClientEstimateDecisionView):
    decision_status = Estimate.Status.ACCEPTED


class ClientEstimateDeclineView(ClientEstimateDecisionView):
    decision_status = Estimate.Status.DECLINED

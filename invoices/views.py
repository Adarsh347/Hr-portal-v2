from rest_framework import generics, permissions
from rest_framework.permissions import IsAuthenticated

from .models import Invoice, InvoiceItem, RecurringInvoice
from .serializers import InvoiceSerializer, RecurringInvoiceSerializer

from datetime import timedelta
from io import BytesIO

from django.db import transaction
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from estimates.models import Estimate
from .services import RecurringInvoiceNotReady, generate_recurring_invoice
from .pdf import generate_invoice_pdf

INVOICE_STAFF_ROLES = {"HR", "HR_ADMIN", "MANAGER", "SUPER_ADMIN", "FINANCE"}


class IsInvoiceStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        return (
            request.user
            and request.user.is_authenticated
            and request.user.role in INVOICE_STAFF_ROLES
        )


class InvoiceFromEstimateView(APIView):
    permission_classes = [IsAuthenticated, IsInvoiceStaff]

    @transaction.atomic
    def post(self, request, estimate_id):
        try:
            estimate = (
                Estimate.objects.select_for_update(of=("self",))
                .select_related("client", "project")
                .prefetch_related("items")
                .get(pk=estimate_id)
            )
        except Estimate.DoesNotExist as exc:
            return Response(
                {"detail": "Estimate not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        existing_invoice = (
            Invoice.objects.filter(estimate=estimate).order_by("id").first()
        )
        if existing_invoice:
            return Response(InvoiceSerializer(existing_invoice).data)
        if estimate.status != Estimate.Status.ACCEPTED:
            raise ValidationError(
                {"status": "Only accepted estimates can create an invoice."}
            )
        estimate_items = list(estimate.items.all())
        if not estimate_items:
            raise ValidationError(
                {"items": "Add at least one estimate line item before invoicing."}
            )

        issue_date = timezone.localdate()
        base_number = f"INV-{estimate.estimate_number}"[:46]
        invoice_number = base_number
        suffix = 1
        while Invoice.objects.filter(invoice_number=invoice_number).exists():
            invoice_number = f"{base_number[:45]}-{suffix}"
            suffix += 1

        invoice = Invoice.objects.create(
            invoice_number=invoice_number,
            client=estimate.client,
            project=estimate.project,
            estimate=estimate,
            issue_date=issue_date,
            due_date=issue_date + timedelta(days=30),
            status=Invoice.Status.DRAFT,
            notes=estimate.notes,
            terms=estimate.terms,
            subtotal=estimate.subtotal,
            discount=estimate.discount,
            tax=estimate.tax,
            total=estimate.total,
            amount_paid=0,
            created_by=request.user,
        )
        InvoiceItem.objects.bulk_create([
            InvoiceItem(
                invoice=invoice,
                description=item.description,
                quantity=item.quantity,
                unit_price=item.unit_price,
                amount=item.amount,
            )
            for item in estimate_items
        ])
        return Response(
            InvoiceSerializer(invoice).data,
            status=status.HTTP_201_CREATED,
        )



class RecurringInvoiceGenerateView(generics.GenericAPIView):
    permission_classes = [IsAuthenticated, IsInvoiceStaff]

    def post(self, request, pk):
        try:
            invoice = generate_recurring_invoice(pk, request.user)
        except RecurringInvoice.DoesNotExist:
            return Response(
                {"detail": "Recurring invoice not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        except RecurringInvoiceNotReady as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        if invoice is None:
            return Response(
                {"detail": "Recurring invoice has reached its end date."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            InvoiceSerializer(invoice).data,
            status=status.HTTP_201_CREATED,
        )

class InvoiceListCreateView(generics.ListCreateAPIView):
    serializer_class = InvoiceSerializer
    permission_classes = [permissions.IsAuthenticated, IsInvoiceStaff]

    def get_queryset(self):
        queryset = (
            Invoice.objects
            .select_related(
                "client",
                "project",
                "estimate",
                "created_by",
            )
            .prefetch_related("items")
        )

        client_id = self.request.query_params.get(
            "client"
        )

        project_id = self.request.query_params.get(
            "project"
        )

        estimate_id = self.request.query_params.get(
            "estimate"
        )

        status = self.request.query_params.get(
            "status"
        )

        if client_id:
            queryset = queryset.filter(
                client_id=client_id
            )

        if project_id:
            queryset = queryset.filter(
                project_id=project_id
            )

        if estimate_id:
            queryset = queryset.filter(
                estimate_id=estimate_id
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


class InvoiceDetailView(
    generics.RetrieveUpdateDestroyAPIView
):
    serializer_class = InvoiceSerializer
    permission_classes = [permissions.IsAuthenticated, IsInvoiceStaff]

    def get_queryset(self):
        return (
            Invoice.objects
            .select_related(
                "client",
                "project",
                "estimate",
                "created_by",
            )
            .prefetch_related("items")
        )


class InvoicePDFView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated, IsInvoiceStaff]

    def get(self, request, pk):
        invoice = get_object_or_404(
            Invoice.objects.select_related("client", "project")
            .prefetch_related("items"),
            pk=pk,
        )
        return FileResponse(
            BytesIO(generate_invoice_pdf(invoice)),
            as_attachment=True,
            filename=f"invoice-{invoice.invoice_number}.pdf",
        )


class ClientInvoiceListView(generics.ListAPIView):
    serializer_class = InvoiceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            return Invoice.objects.none()

        client = getattr(
            self.request.user,
            "client_profile",
            None,
        )

        if not client:
            return Invoice.objects.none()

        return (
            Invoice.objects
            .filter(client=client)
            .select_related(
                "client",
                "project",
                "estimate",
                "created_by",
            )
            .prefetch_related("items")
        )


class ClientInvoiceDetailView(generics.RetrieveAPIView):
    serializer_class = InvoiceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            return Invoice.objects.none()

        client = getattr(
            self.request.user,
            "client_profile",
            None,
        )

        if not client:
            return Invoice.objects.none()

        return (
            Invoice.objects
            .filter(client=client)
            .select_related(
                "client",
                "project",
                "estimate",
                "created_by",
            )
            .prefetch_related("items")
        )


class ClientInvoicePDFView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        if request.user.role != "CLIENT":
            return Response(
                {"detail": "You do not have access to this invoice."},
                status=status.HTTP_403_FORBIDDEN,
            )
        client = getattr(request.user, "client_profile", None)
        if client is None:
            return Response(
                {"detail": "Client profile not found."},
                status=status.HTTP_403_FORBIDDEN,
            )
        invoice = get_object_or_404(
            Invoice.objects.select_related("client", "project")
            .prefetch_related("items"),
            pk=pk,
            client=client,
        )
        return FileResponse(
            BytesIO(generate_invoice_pdf(invoice)),
            as_attachment=True,
            filename=f"invoice-{invoice.invoice_number}.pdf",
        )


class RecurringInvoiceListCreateView(generics.ListCreateAPIView):
    serializer_class = RecurringInvoiceSerializer
    permission_classes = [IsAuthenticated, IsInvoiceStaff]

    def get_queryset(self):
        queryset = RecurringInvoice.objects.select_related(
            "client",
            "project",
            "estimate",
            "created_by",
        ).prefetch_related("items")

        client = self.request.query_params.get("client")
        project = self.request.query_params.get("project")
        frequency = self.request.query_params.get("frequency")
        is_active = self.request.query_params.get("is_active")

        if client:
            queryset = queryset.filter(client_id=client)

        if project:
            queryset = queryset.filter(project_id=project)

        if frequency:
            queryset = queryset.filter(frequency=frequency)

        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() == "true")

        return queryset

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class RecurringInvoiceDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = RecurringInvoiceSerializer
    permission_classes = [IsAuthenticated, IsInvoiceStaff]

    def get_queryset(self):
        return RecurringInvoice.objects.select_related(
            "client",
            "project",
            "estimate",
            "created_by",
        ).prefetch_related("items")

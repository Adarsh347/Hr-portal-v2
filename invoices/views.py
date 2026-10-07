from rest_framework import generics, permissions
from rest_framework.permissions import IsAuthenticated

from .models import Invoice, InvoiceItem, RecurringInvoice
from .serializers import InvoiceSerializer, RecurringInvoiceSerializer

from datetime import timedelta
from dateutil.relativedelta import relativedelta

from django.db import transaction
from django.utils import timezone
from rest_framework.response import Response
from rest_framework import status



def get_next_recurring_date(current_date, frequency):
    if frequency == RecurringInvoice.Frequency.WEEKLY:
        return current_date + timedelta(days=7)

    if frequency == RecurringInvoice.Frequency.MONTHLY:
        return current_date + relativedelta(months=1)

    if frequency == RecurringInvoice.Frequency.QUARTERLY:
        return current_date + relativedelta(months=3)

    if frequency == RecurringInvoice.Frequency.YEARLY:
        return current_date + relativedelta(years=1)

    return current_date


class RecurringInvoiceGenerateView(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        try:
            recurring_invoice = (
                RecurringInvoice.objects
                .select_related("client", "project", "estimate")
                .prefetch_related("items")
                .get(pk=pk)
            )
        except RecurringInvoice.DoesNotExist:
            return Response(
                {"detail": "Recurring invoice not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if not recurring_invoice.is_active:
            return Response(
                {"detail": "This recurring invoice is inactive."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        today = timezone.localdate()

        if recurring_invoice.end_date:
            if recurring_invoice.next_invoice_date > recurring_invoice.end_date:
                recurring_invoice.is_active = False
                recurring_invoice.save(update_fields=["is_active", "updated_at"])

                return Response(
                    {"detail": "Recurring invoice has reached its end date."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        last_invoice = Invoice.objects.order_by("-id").first()

        if last_invoice:
            try:
                last_number = int(
                    last_invoice.invoice_number.split("-")[-1]
                )
                next_number = last_number + 1
            except (ValueError, IndexError):
                next_number = last_invoice.id + 1
        else:
            next_number = 1

        invoice_number = f"INV-{next_number:03d}"

        invoice_date = recurring_invoice.next_invoice_date
        due_date = invoice_date + timedelta(
            days=recurring_invoice.due_days
        )

        subtotal = sum(
            item.quantity * item.unit_price
            for item in recurring_invoice.items.all()
        )

        discount = recurring_invoice.discount
        tax = recurring_invoice.tax
        taxable_amount = max(subtotal - discount, 0)
        total = taxable_amount + tax

        invoice = Invoice.objects.create(
            invoice_number=invoice_number,
            client=recurring_invoice.client,
            project=recurring_invoice.project,
            estimate=recurring_invoice.estimate,
            issue_date=invoice_date,
            due_date=due_date,
            status=Invoice.Status.DRAFT,
            notes=recurring_invoice.notes,
            terms=recurring_invoice.terms,
            subtotal=subtotal,
            discount=discount,
            tax=tax,
            total=total,
            amount_paid=0,
            created_by=request.user,
        )

        for item in recurring_invoice.items.all():
            InvoiceItem.objects.create(
                invoice=invoice,
                description=item.description,
                quantity=item.quantity,
                unit_price=item.unit_price,
                amount=item.quantity * item.unit_price,
            )

        next_date = get_next_recurring_date(
            recurring_invoice.next_invoice_date,
            recurring_invoice.frequency,
        )

        recurring_invoice.next_invoice_date = next_date

        if recurring_invoice.end_date and next_date > recurring_invoice.end_date:
            recurring_invoice.is_active = False

        recurring_invoice.save(
            update_fields=[
                "next_invoice_date",
                "is_active",
                "updated_at",
            ]
        )

        return Response(
            InvoiceSerializer(invoice).data,
            status=status.HTTP_201_CREATED,
        )

class InvoiceListCreateView(generics.ListCreateAPIView):
    serializer_class = InvoiceSerializer
    permission_classes = [
        permissions.IsAuthenticated
    ]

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
    permission_classes = [
        permissions.IsAuthenticated
    ]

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


class RecurringInvoiceListCreateView(generics.ListCreateAPIView):
    serializer_class = RecurringInvoiceSerializer
    permission_classes = [IsAuthenticated]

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
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return RecurringInvoice.objects.select_related(
            "client",
            "project",
            "estimate",
            "created_by",
        ).prefetch_related("items")

from django.db import transaction
from django.utils import timezone
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated

from invoices.models import Invoice
from .models import Payment
from .serializers import PaymentSerializer

def sync_invoice_payment_state(invoice):
    total_paid = sum(
        payment.amount
        for payment in invoice.payments.all()
    )

    invoice.amount_paid = min(total_paid, invoice.total)

    if invoice.amount_paid >= invoice.total and invoice.total > 0:
        invoice.status = Invoice.Status.PAID

    elif invoice.amount_paid > 0:
        invoice.status = Invoice.Status.PARTIALLY_PAID

    elif (
        invoice.due_date
        and invoice.due_date < timezone.localdate()
        and invoice.status != Invoice.Status.CANCELLED
    ):
        invoice.status = Invoice.Status.OVERDUE

    elif invoice.status in [
        Invoice.Status.PAID,
        Invoice.Status.PARTIALLY_PAID,
        Invoice.Status.OVERDUE,
    ]:
        invoice.status = Invoice.Status.DRAFT

    invoice.save(
        update_fields=[
            "amount_paid",
            "status",
            "updated_at",
        ]
    )


class PaymentListCreateView(generics.ListCreateAPIView):
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = (
            Payment.objects
            .select_related(
                "invoice",
                "invoice__client",
                "invoice__project",
                "created_by",
            )
        )

        invoice = self.request.query_params.get("invoice")
        client = self.request.query_params.get("client")
        method = self.request.query_params.get("method")

        if invoice:
            queryset = queryset.filter(invoice_id=invoice)

        if client:
            queryset = queryset.filter(
                invoice__client_id=client
            )

        if method:
            queryset = queryset.filter(method=method)

        return queryset

    @transaction.atomic
    def perform_create(self, serializer):
        payment = serializer.save(
            created_by=self.request.user
        )

        invoice = (
            Invoice.objects
            .select_for_update()
            .get(pk=payment.invoice_id)
        )

        sync_invoice_payment_state(invoice)


class PaymentDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            Payment.objects
            .select_related(
                "invoice",
                "invoice__client",
                "invoice__project",
                "created_by",
            )
        )

    @transaction.atomic
    def perform_update(self, serializer):
        old_invoice_id = self.get_object().invoice_id

        payment = serializer.save()

        invoice_ids = {
            old_invoice_id,
            payment.invoice_id,
        }

        invoices = (
            Invoice.objects
            .select_for_update()
            .filter(pk__in=invoice_ids)
        )

        for invoice in invoices:
            sync_invoice_payment_state(invoice)

    @transaction.atomic
    def perform_destroy(self, instance):
        invoice_id = instance.invoice_id

        instance.delete()

        invoice = (
            Invoice.objects
            .select_for_update()
            .get(pk=invoice_id)
        )

        sync_invoice_payment_state(invoice)


class ClientPaymentListView(generics.ListAPIView):
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            return Payment.objects.none()

        client = getattr(self.request.user, "client_profile", None)

        if not client:
            return Payment.objects.none()

        return (
            Payment.objects
            .filter(invoice__client=client)
            .select_related(
                "invoice",
                "invoice__client",
                "invoice__project",
                "created_by",
            )
        )


class ClientPaymentDetailView(generics.RetrieveAPIView):
    serializer_class = PaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            return Payment.objects.none()

        client = getattr(self.request.user, "client_profile", None)

        if not client:
            return Payment.objects.none()

        return (
            Payment.objects
            .filter(invoice__client=client)
            .select_related(
                "invoice",
                "invoice__client",
                "invoice__project",
                "created_by",
            )
        )
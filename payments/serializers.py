from decimal import Decimal

from rest_framework import serializers

from invoices.models import Invoice

from .models import Payment


class PaymentSerializer(serializers.ModelSerializer):
    invoice_number = serializers.CharField(
        source="invoice.invoice_number",
        read_only=True,
    )

    client_name = serializers.CharField(
        source="invoice.client.name",
        read_only=True,
    )

    project_name = serializers.CharField(
        source="invoice.project.name",
        read_only=True,
    )

    created_by_name = serializers.CharField(
        source="created_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = Payment
        fields = [
            "id",
            "invoice",
            "invoice_number",
            "client_name",
            "project_name",
            "payment_date",
            "amount",
            "method",
            "reference",
            "notes",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate_amount(self, value):
        if value <= Decimal("0"):
            raise serializers.ValidationError(
                "Payment amount must be greater than zero."
            )

        return value

    def validate(self, attrs):
        invoice = attrs.get("invoice")

        # When editing an existing payment, use its
        # current invoice if invoice wasn't supplied.
        if invoice is None and self.instance:
            invoice = self.instance.invoice

        if invoice is None:
            return attrs

        if invoice.status == Invoice.Status.CANCELLED:
            raise serializers.ValidationError({
                "invoice": "Payments cannot be recorded on a cancelled invoice."
            })

        # Get all payments for this invoice.
        existing_payments = invoice.payments.all()

        # When editing, exclude the payment being edited.
        # This is important because its old amount should
        # not count against the new amount.
        if self.instance:
            existing_payments = existing_payments.exclude(
                pk=self.instance.pk
            )

        already_paid = sum(
            payment.amount
            for payment in existing_payments
        )

        balance_available = (
            invoice.total - already_paid
        )

        new_amount = attrs.get("amount")

        # If amount wasn't changed during an update,
        # use the existing amount.
        if new_amount is None and self.instance:
            new_amount = self.instance.amount

        if new_amount is not None and new_amount > balance_available:
            raise serializers.ValidationError(
                {
                    "amount": (
                        f"Payment cannot exceed the "
                        f"remaining invoice balance of "
                        f"{balance_available}."
                    )
                }
            )

        return attrs

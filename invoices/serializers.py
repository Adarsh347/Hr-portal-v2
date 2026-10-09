from decimal import Decimal

from rest_framework import serializers

from estimates.models import Estimate

from .models import (
    Invoice,
    InvoiceItem,
    RecurringInvoice,
    RecurringInvoiceItem,
)

class InvoiceItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InvoiceItem
        fields = [
            "id",
            "description",
            "quantity",
            "unit_price",
            "amount",
        ]
        read_only_fields = ["amount"]

    def validate_quantity(self, value):
        if value <= 0:
            raise serializers.ValidationError(
                "Quantity must be greater than 0."
            )
        return value

    def validate_unit_price(self, value):
        if value < 0:
            raise serializers.ValidationError(
                "Unit price cannot be negative."
            )
        return value


class InvoiceSerializer(serializers.ModelSerializer):
    items = InvoiceItemSerializer(many=True, required=False)

    client_name = serializers.CharField(
        source="client.name",
        read_only=True,
    )

    project_name = serializers.CharField(
        source="project.name",
        read_only=True,
    )

    estimate_number = serializers.CharField(
        source="estimate.estimate_number",
        read_only=True,
    )

    created_by_name = serializers.SerializerMethodField()

    balance_due = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = [
            "id",
            "invoice_number",
            "client",
            "client_name",
            "project",
            "project_name",
            "estimate",
            "estimate_number",
            "issue_date",
            "due_date",
            "status",
            "pre_payment_status",
            "notes",
            "terms",
            "subtotal",
            "discount",
            "tax",
            "total",
            "amount_paid",
            "balance_due",
            "pre_payment_status",
            "created_by",
            "created_by_name",
            "items",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "created_by",
            "created_by_name",
            "subtotal",
            "total",
            "amount_paid",
            "balance_due",
            "created_at",
            "updated_at",
        ]

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return None

        employee = getattr(
            obj.created_by,
            "employee_profile",
            None,
        )

        if employee:
            return f"{employee.first_name} {employee.last_name}".strip()

        return obj.created_by.username

    def get_balance_due(self, obj):
        total = obj.total or Decimal("0.00")
        paid = obj.amount_paid or Decimal("0.00")
        return max(total - paid, Decimal("0.00"))

    def validate(self, attrs):
        estimate = attrs.get("estimate", getattr(self.instance, "estimate", None))
        client = attrs.get("client", getattr(self.instance, "client", None))
        if estimate is None:
            return attrs
        if estimate.status != Estimate.Status.ACCEPTED:
            raise serializers.ValidationError({
                "estimate": "Only accepted estimates can be invoiced."
            })
        if client and estimate.client_id != client.id:
            raise serializers.ValidationError({
                "client": "The invoice client must match the estimate client."
            })
        existing = Invoice.objects.filter(estimate=estimate)
        if self.instance:
            existing = existing.exclude(pk=self.instance.pk)
        if existing.exists():
            raise serializers.ValidationError({
                "estimate": "An invoice already exists for this estimate."
            })
        return attrs

    def create(self, validated_data):
        items_data = validated_data.pop("items", [])

        invoice = Invoice.objects.create(
            **validated_data
        )

        self._create_items_and_calculate(
            invoice,
            items_data,
        )

        return invoice

    def update(self, instance, validated_data):
        items_data = validated_data.pop(
            "items",
            None,
        )

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        instance.save()

        if items_data is not None:
            instance.items.all().delete()

            self._create_items_and_calculate(
                instance,
                items_data,
            )
        else:
            self._calculate_totals(instance)

        return instance

    def _create_items_and_calculate(
        self,
        invoice,
        items_data,
    ):
        subtotal = Decimal("0.00")

        for item_data in items_data:
            quantity = item_data["quantity"]
            unit_price = item_data["unit_price"]

            amount = quantity * unit_price

            InvoiceItem.objects.create(
                invoice=invoice,
                description=item_data["description"],
                quantity=quantity,
                unit_price=unit_price,
                amount=amount,
            )

            subtotal += amount

        invoice.subtotal = subtotal

        self._calculate_totals(
            invoice,
            save=False,
        )

        invoice.save(
            update_fields=[
                "subtotal",
                "total",
                "updated_at",
            ]
        )

    def _calculate_totals(
        self,
        invoice,
        save=True,
    ):
        subtotal = invoice.subtotal or Decimal("0.00")
        discount = invoice.discount or Decimal("0.00")
        tax = invoice.tax or Decimal("0.00")

        taxable_amount = max(
            subtotal - discount,
            Decimal("0.00"),
        )

        invoice.total = taxable_amount + tax

        if save:
            invoice.save(
                update_fields=[
                    "total",
                    "updated_at",
                ]
            )

class RecurringInvoiceItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = RecurringInvoiceItem
        fields = [
            "id",
            "description",
            "quantity",
            "unit_price",
        ]

    def validate_quantity(self, value):
        if value <= 0:
            raise serializers.ValidationError("Quantity must be greater than 0.")
        return value

    def validate_unit_price(self, value):
        if value < 0:
            raise serializers.ValidationError("Unit price cannot be negative.")
        return value


class RecurringInvoiceSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    project_name = serializers.CharField(source="project.name", read_only=True)
    estimate_number = serializers.CharField(
        source="estimate.estimate_number",
        read_only=True,
    )
    created_by_name = serializers.CharField(
        source="created_by.get_full_name",
        read_only=True,
    )
    items = RecurringInvoiceItemSerializer(many=True, allow_empty=False)

    class Meta:
        model = RecurringInvoice
        fields = [
            "id",
            "name",
            "client",
            "client_name",
            "project",
            "project_name",
            "estimate",
            "estimate_number",
            "frequency",
            "start_date",
            "end_date",
            "next_invoice_date",
            "due_days",
            "discount",
            "tax",
            "notes",
            "terms",
            "is_active",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
            "items",
        ]
        read_only_fields = [
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate_due_days(self, value):
        if value < 1:
            raise serializers.ValidationError("Due days must be at least one.")
        return value

    def validate_discount(self, value):
        if value < 0:
            raise serializers.ValidationError("Discount cannot be negative.")
        return value

    def validate_tax(self, value):
        if value < 0:
            raise serializers.ValidationError("Tax cannot be negative.")
        return value

    def validate(self, attrs):
        start_date = attrs.get("start_date", getattr(self.instance, "start_date", None))
        next_date = attrs.get(
            "next_invoice_date", getattr(self.instance, "next_invoice_date", None)
        )
        end_date = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start_date and next_date and next_date < start_date:
            raise serializers.ValidationError(
                {"next_invoice_date": "Next invoice date cannot precede the start date."}
            )
        if end_date and start_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": "End date cannot precede the start date."}
            )
        if end_date and next_date and end_date < next_date:
            raise serializers.ValidationError(
                {"end_date": "End date cannot precede the next invoice date."}
            )

        items = attrs.get("items")
        discount = attrs.get("discount", getattr(self.instance, "discount", Decimal("0")))
        if items is not None:
            subtotal = sum(
                (item.get("quantity", Decimal("1")) * item.get("unit_price", Decimal("0")) for item in items),
                Decimal("0"),
            )
        elif self.instance is not None:
            subtotal = sum(
                (item.quantity * item.unit_price for item in self.instance.items.all()),
                Decimal("0"),
            )
        else:
            subtotal = Decimal("0")
        if discount > subtotal:
            raise serializers.ValidationError(
                {"discount": "Discount cannot exceed the recurring invoice subtotal."}
            )
        return attrs

    def create(self, validated_data):
        items_data = validated_data.pop("items", [])
        recurring_invoice = RecurringInvoice.objects.create(
            **validated_data
        )

        for item_data in items_data:
            RecurringInvoiceItem.objects.create(
                recurring_invoice=recurring_invoice,
                **item_data,
            )

        return recurring_invoice

    def update(self, instance, validated_data):
        items_data = validated_data.pop("items", None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        instance.save()

        if items_data is not None:
            instance.items.all().delete()

            for item_data in items_data:
                RecurringInvoiceItem.objects.create(
                    recurring_invoice=instance,
                    **item_data,
                )

        return instance

import re
from decimal import Decimal

from django.db import transaction
from rest_framework import serializers

from .models import Estimate, EstimateItem, EstimateNumberCounter, EstimateRequest


class EstimateItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = EstimateItem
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


class EstimateSerializer(serializers.ModelSerializer):
    items = EstimateItemSerializer(
        many=True,
        required=False,
    )

    client_name = serializers.CharField(
        source="client.name",
        read_only=True,
    )

    project_name = serializers.CharField(
        source="project.name",
        read_only=True,
    )

    source_request = serializers.PrimaryKeyRelatedField(
        queryset=EstimateRequest.objects.all(),
        required=False,
        allow_null=True,
    )
    invoice = serializers.SerializerMethodField()

    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Estimate
        fields = [
            "id",
            "estimate_number",
            "client",
            "client_name",
            "project",
            "project_name",
            "source_request",
            "invoice",
            "issue_date",
            "expiry_date",
            "status",
            "notes",
            "terms",
            "subtotal",
            "discount",
            "tax",
            "total",
            "created_by",
            "created_by_name",
            "items",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "estimate_number",
            "source_request",
            "invoice",
            "created_by",
            "created_by_name",
            "subtotal",
            "total",
            "created_at",
            "updated_at",
        ]

    def validate_status(self, value):
        if self.instance is None:
            if value != Estimate.Status.DRAFT:
                raise serializers.ValidationError(
                    "New estimates must start as drafts."
                )
            return value

        if value == self.instance.status:
            return value

        if (
            self.instance.status == Estimate.Status.SENT
            and value == Estimate.Status.EXPIRED
        ):
            return value

        raise serializers.ValidationError(
            "Use the estimate lifecycle actions to change status."
        )

    def get_invoice(self, obj):
        invoices = list(obj.invoices.all())
        invoice = min(invoices, key=lambda item: item.id, default=None)
        return invoice.id if invoice else None

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return None

        employee = getattr(
            obj.created_by,
            "employee_profile",
            None,
        )

        if employee:
            return (
                f"{employee.first_name} "
                f"{employee.last_name}"
            ).strip()

        return obj.created_by.username

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop("items", [])
        counter = EstimateNumberCounter.objects.select_for_update().get(pk=1)

        # Reconcile with existing numbers as a safeguard for legacy or
        # manually inserted records while the counter row serializes creators.
        highest_existing_number = 0
        for existing_number in Estimate.objects.values_list(
            "estimate_number", flat=True
        ):
            match = re.fullmatch(r"EST-(\d+)", existing_number)
            if match:
                highest_existing_number = max(
                    highest_existing_number,
                    int(match.group(1)),
                )

        number_to_use = max(
            counter.next_number,
            highest_existing_number + 1,
        )
        validated_data["estimate_number"] = f"EST-{number_to_use:03d}"
        counter.next_number = number_to_use + 1
        counter.save(update_fields=["next_number"])

        estimate = Estimate.objects.create(
            **validated_data
        )

        self._create_items_and_calculate(
            estimate,
            items_data,
        )

        return estimate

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
        estimate,
        items_data,
    ):
        subtotal = Decimal("0.00")

        for item_data in items_data:
            quantity = item_data["quantity"]
            unit_price = item_data["unit_price"]

            amount = quantity * unit_price

            EstimateItem.objects.create(
                estimate=estimate,
                description=item_data["description"],
                quantity=quantity,
                unit_price=unit_price,
                amount=amount,
            )

            subtotal += amount

        estimate.subtotal = subtotal
        self._calculate_totals(
            estimate,
            save=False,
        )

        estimate.save(
            update_fields=[
                "subtotal",
                "total",
                "updated_at",
            ]
        )

    def _calculate_totals(
        self,
        estimate,
        save=True,
    ):
        subtotal = estimate.subtotal or Decimal("0.00")
        discount = estimate.discount or Decimal("0.00")
        tax = estimate.tax or Decimal("0.00")

        taxable_amount = max(
            subtotal - discount,
            Decimal("0.00"),
        )

        total = taxable_amount + tax

        estimate.total = total

        if save:
            estimate.save(
                update_fields=[
                    "total",
                    "updated_at",
                ]
            )

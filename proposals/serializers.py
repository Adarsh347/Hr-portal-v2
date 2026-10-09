from decimal import Decimal

from rest_framework import serializers

from .models import Proposal, ProposalItem


class ProposalItemSerializer(serializers.ModelSerializer):
    quantity = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0.01")
    )
    unit_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0")
    )

    class Meta:
        model = ProposalItem
        fields = [
            "id",
            "description",
            "quantity",
            "unit_price",
            "amount",
        ]
        read_only_fields = [
            "amount",
        ]


class ProposalSerializer(serializers.ModelSerializer):
    items = ProposalItemSerializer(
        many=True
    )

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

    created_by_name = serializers.CharField(
        source="created_by.get_full_name",
        read_only=True,
    )

    class Meta:
        model = Proposal
        fields = [
            "id",
            "proposal_number",
            "client",
            "client_name",
            "project",
            "project_name",
            "estimate",
            "estimate_number",
            "issue_date",
            "expiry_date",
            "status",
            "notes",
            "terms",
            "subtotal",
            "discount",
            "tax",
            "total",
            "items",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "subtotal",
            "total",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate_discount(self, value):
        if value < 0:
            raise serializers.ValidationError("Discount cannot be negative.")
        return value

    def validate_tax(self, value):
        if value < 0:
            raise serializers.ValidationError("Tax cannot be negative.")
        return value

    def validate(self, attrs):
        issue_date = attrs.get(
            "issue_date", getattr(self.instance, "issue_date", None)
        )
        expiry_date = attrs.get(
            "expiry_date", getattr(self.instance, "expiry_date", None)
        )
        if issue_date and expiry_date and expiry_date < issue_date:
            raise serializers.ValidationError({"expiry_date": "Expiry date cannot be before the issue date."})
        items = attrs.get("items")
        discount = attrs.get("discount", getattr(self.instance, "discount", Decimal("0")))
        if items is not None:
            subtotal = sum(
                (
                    item.get("quantity", Decimal("1"))
                    * item.get("unit_price", Decimal("0"))
                    for item in items
                ),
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
                {"discount": "Discount cannot exceed the subtotal."}
            )
        return attrs

    def calculate_totals(self, items_data, discount, tax):
        subtotal = Decimal("0")

        for item_data in items_data:
            quantity = Decimal(
                str(item_data.get("quantity", 1))
            )

            unit_price = Decimal(
                str(item_data.get("unit_price", 0))
            )

            amount = quantity * unit_price

            item_data["amount"] = amount
            subtotal += amount

        discount = Decimal(str(discount or 0))
        tax = Decimal(str(tax or 0))

        taxable_amount = max(
            subtotal - discount,
            Decimal("0"),
        )

        total = taxable_amount + tax

        return subtotal, total

    def create(self, validated_data):
        items_data = validated_data.pop(
            "items",
            [],
        )

        discount = validated_data.get(
            "discount",
            Decimal("0"),
        )

        tax = validated_data.get(
            "tax",
            Decimal("0"),
        )

        subtotal, total = self.calculate_totals(
            items_data,
            discount,
            tax,
        )

        proposal = Proposal.objects.create(
            subtotal=subtotal,
            total=total,
            **validated_data,
        )

        for item_data in items_data:
            ProposalItem.objects.create(
                proposal=proposal,
                **item_data,
            )

        return proposal

    def update(self, instance, validated_data):
        items_data = validated_data.pop(
            "items",
            None,
        )

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        if items_data is not None:
            discount = validated_data.get("discount", instance.discount)
            tax = validated_data.get("tax", instance.tax)
            subtotal, total = self.calculate_totals(items_data, discount, tax)
            instance.subtotal = subtotal
            instance.total = total
            instance.save()
            instance.items.all().delete()
            for item_data in items_data:
                ProposalItem.objects.create(
                    proposal=instance,
                    **item_data,
                )
        else:
            subtotal = sum(
                (item.quantity * item.unit_price for item in instance.items.all()),
                Decimal("0"),
            )
            instance.subtotal = subtotal
            instance.total = (
                max(subtotal - instance.discount, Decimal("0")) + instance.tax
            )
            instance.save()

        return instance

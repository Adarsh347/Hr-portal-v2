from rest_framework import serializers

from .models import EstimateRequest


class EstimateRequestCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = EstimateRequest
        fields = [
            "requested_project_name",
            "description",
            "requested_budget",
            "desired_start_date",
            "desired_deadline",
        ]

    def validate_requested_budget(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError(
                "Requested budget cannot be negative."
            )
        return value

    def validate(self, attrs):
        start_date = attrs.get("desired_start_date")
        deadline = attrs.get("desired_deadline")
        if start_date and deadline and deadline < start_date:
            raise serializers.ValidationError({
                "desired_deadline": "Deadline cannot be before the desired start date."
            })
        return attrs


class EstimateRequestSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(
        source="client.name",
        read_only=True,
    )
    submitted_by_name = serializers.CharField(
        source="submitted_by.get_full_name",
        read_only=True,
    )
    reviewed_by_name = serializers.CharField(
        source="reviewed_by.get_full_name",
        read_only=True,
    )
    project_name = serializers.CharField(
        source="project.name",
        read_only=True,
    )
    project_code = serializers.CharField(
        source="project.code",
        read_only=True,
    )
    estimate = serializers.SerializerMethodField()

    def get_estimate(self, obj):
        estimate = getattr(obj, "generated_estimate", None)
        return estimate.id if estimate else None

    class Meta:
        model = EstimateRequest
        fields = [
            "id",
            "client",
            "client_name",
            "submitted_by",
            "submitted_by_name",
            "requested_project_name",
            "description",
            "requested_budget",
            "desired_start_date",
            "desired_deadline",
            "status",
            "review_notes",
            "rejection_reason",
            "reviewed_by",
            "reviewed_by_name",
            "reviewed_at",
            "project",
            "project_name",
            "project_code",
            "estimate",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

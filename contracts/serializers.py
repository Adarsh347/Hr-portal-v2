from rest_framework import serializers
from .models import Contract


class ContractSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(
        source="client.name",
        read_only=True,
    )
    project_name = serializers.CharField(
        source="project.name",
        read_only=True,
        default=None,
    )
    proposal_number = serializers.CharField(
        source="proposal.proposal_number",
        read_only=True,
        default=None,
    )

    class Meta:
        model = Contract
        fields = [
            "id",
            "contract_number",
            "title",
            "client",
            "client_name",
            "project",
            "project_name",
            "proposal",
            "proposal_number",
            "status",
            "start_date",
            "end_date",
            "value",
            "terms",
            "notes",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "contract_number",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        start_date = attrs.get(
            "start_date",
            getattr(self.instance, "start_date", None),
        )
        end_date = attrs.get(
            "end_date",
            getattr(self.instance, "end_date", None),
        )

        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError({
                "end_date": "End date cannot be earlier than start date."
            })

        client = attrs.get(
            "client",
            getattr(self.instance, "client", None),
        )
        project = attrs.get(
            "project",
            getattr(self.instance, "project", None),
        )
        proposal = attrs.get(
            "proposal",
            getattr(self.instance, "proposal", None),
        )

        if proposal and client and proposal.client_id != client.id:
            raise serializers.ValidationError({
                "proposal": "The proposal must belong to the selected client."
            })

        if (
            project
            and client
            and project.client_id
            and project.client_id != client.id
        ):
            raise serializers.ValidationError({
                "project": "The project must belong to the selected client."
            })

        return attrs

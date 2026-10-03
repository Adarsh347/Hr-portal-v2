from rest_framework import generics
from rest_framework.permissions import IsAuthenticated

from .models import Proposal
from .serializers import ProposalSerializer


class ProposalListCreateView(
    generics.ListCreateAPIView
):
    serializer_class = ProposalSerializer
    permission_classes = [
        IsAuthenticated,
    ]

    def get_queryset(self):
        queryset = (
            Proposal.objects
            .select_related(
                "client",
                "project",
                "estimate",
                "created_by",
            )
            .prefetch_related("items")
        )

        client = self.request.query_params.get(
            "client"
        )

        project = self.request.query_params.get(
            "project"
        )

        estimate = self.request.query_params.get(
            "estimate"
        )

        status = self.request.query_params.get(
            "status"
        )

        if client:
            queryset = queryset.filter(
                client_id=client
            )

        if project:
            queryset = queryset.filter(
                project_id=project
            )

        if estimate:
            queryset = queryset.filter(
                estimate_id=estimate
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


class ProposalDetailView(
    generics.RetrieveUpdateDestroyAPIView
):
    serializer_class = ProposalSerializer
    permission_classes = [
        IsAuthenticated,
    ]

    def get_queryset(self):
        return (
            Proposal.objects
            .select_related(
                "client",
                "project",
                "estimate",
                "created_by",
            )
            .prefetch_related("items")
        )
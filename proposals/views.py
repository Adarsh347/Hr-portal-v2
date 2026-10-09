from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions

from .models import Proposal
from .serializers import ProposalSerializer
from rest_framework.response import Response
from rest_framework import status
from django.utils import timezone


PROPOSAL_STAFF_ROLES = {"HR", "HR_ADMIN", "MANAGER", "SUPER_ADMIN"}


class IsProposalStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        return (
            bool(request.user and request.user.is_authenticated)
            and request.user.role in PROPOSAL_STAFF_ROLES
        )


class IsProposalClient(permissions.BasePermission):
    def has_permission(self, request, view):
        return (
            bool(request.user and request.user.is_authenticated)
            and request.user.role == "CLIENT"
            and getattr(request.user, "client_profile", None) is not None
        )


class ProposalListCreateView(
    generics.ListCreateAPIView
):
    serializer_class = ProposalSerializer
    permission_classes = [permissions.IsAuthenticated, IsProposalStaff]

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
    permission_classes = [permissions.IsAuthenticated, IsProposalStaff]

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

class ClientProposalListView(generics.ListAPIView):
    serializer_class = ProposalSerializer
    permission_classes = [permissions.IsAuthenticated, IsProposalClient]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            return Proposal.objects.none()

        client = getattr(
            self.request.user,
            "client_profile",
            None,
        )

        if not client:
            return Proposal.objects.none()

        return (
            Proposal.objects
            .filter(client=client)
            .select_related(
                "client",
                "project",
                "estimate",
                "created_by",
            )
            .prefetch_related("items")
        )


class ClientProposalDetailView(generics.RetrieveAPIView):
    serializer_class = ProposalSerializer
    permission_classes = [permissions.IsAuthenticated, IsProposalClient]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            return Proposal.objects.none()

        client = getattr(
            self.request.user,
            "client_profile",
            None,
        )

        if not client:
            return Proposal.objects.none()

        return (
            Proposal.objects
            .filter(client=client)
            .select_related(
                "client",
                "project",
                "estimate",
                "created_by",
            )
            .prefetch_related("items")
        )

class ClientProposalActionView(generics.GenericAPIView):
    serializer_class = ProposalSerializer
    permission_classes = [permissions.IsAuthenticated, IsProposalClient]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            return Proposal.objects.none()

        client = getattr(
            self.request.user,
            "client_profile",
            None,
        )

        if not client:
            return Proposal.objects.none()

        return Proposal.objects.filter(
            client=client
        )

    @transaction.atomic
    def post(self, request, pk):
        proposal = get_object_or_404(
            self.get_queryset().select_for_update(), pk=pk
        )

        action = request.data.get("action")

        if action not in ["ACCEPT", "DECLINE"]:
            return Response(
                {
                    "detail": (
                        "Action must be ACCEPT or DECLINE."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if proposal.status != Proposal.Status.SENT:
            return Response(
                {
                    "detail": (
                        "Only sent proposals can be "
                        "accepted or declined."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if (
            proposal.expiry_date
            and proposal.expiry_date
            < timezone.localdate()
        ):
            proposal.status = Proposal.Status.EXPIRED
            proposal.save(
                update_fields=[
                    "status",
                    "updated_at",
                ]
            )

            return Response(
                {
                    "detail": "This proposal has expired."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action == "ACCEPT":
            proposal.status = Proposal.Status.ACCEPTED
        else:
            proposal.status = Proposal.Status.DECLINED

        proposal.save(
            update_fields=[
                "status",
                "updated_at",
            ]
        )

        return Response(
            ProposalSerializer(proposal).data
        )

from rest_framework import generics, permissions

from .models import Estimate
from .serializers import EstimateSerializer


class EstimateListCreateView(generics.ListCreateAPIView):
    serializer_class = EstimateSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = Estimate.objects.select_related(
            "client",
            "project",
            "created_by",
        ).prefetch_related("items")

        client_id = self.request.query_params.get("client")
        project_id = self.request.query_params.get("project")
        status = self.request.query_params.get("status")

        if client_id:
            queryset = queryset.filter(
                client_id=client_id
            )

        if project_id:
            queryset = queryset.filter(
                project_id=project_id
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


class EstimateDetailView(
    generics.RetrieveUpdateDestroyAPIView
):
    serializer_class = EstimateSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Estimate.objects.select_related(
            "client",
            "project",
            "created_by",
        ).prefetch_related("items")


class ClientEstimateListView(generics.ListAPIView):
    serializer_class = EstimateSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            return Estimate.objects.none()

        client = getattr(
            self.request.user,
            "client_profile",
            None,
        )

        if not client:
            return Estimate.objects.none()

        return (
            Estimate.objects
            .filter(client=client)
            .select_related(
                "client",
                "project",
                "created_by",
            )
            .prefetch_related("items")
        )


class ClientEstimateDetailView(generics.RetrieveAPIView):
    serializer_class = EstimateSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            return Estimate.objects.none()

        client = getattr(
            self.request.user,
            "client_profile",
            None,
        )

        if not client:
            return Estimate.objects.none()

        return (
            Estimate.objects
            .filter(client=client)
            .select_related(
                "client",
                "project",
                "created_by",
            )
            .prefetch_related("items")
        )
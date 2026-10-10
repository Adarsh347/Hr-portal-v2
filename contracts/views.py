from django.http import HttpResponse
from rest_framework import generics
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.views import APIView
from rest_framework.exceptions import NotFound

from .models import Contract
from .serializers import ContractSerializer
from .pdf import generate_contract_pdf


STAFF_ROLES = {
    "SUPER_ADMIN",
    "HR_ADMIN",
    "MANAGER",
    "FINANCE",
}


class IsContractStaff(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role in STAFF_ROLES
        )


class IsContractClient(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role == "CLIENT"
            and hasattr(request.user, "client_profile")
        )


def contract_pdf_response(contract):
    pdf_content = generate_contract_pdf(contract)
    response = HttpResponse(pdf_content, content_type="application/pdf")
    response["Content-Disposition"] = (
        f'attachment; filename="{contract.contract_number}.pdf"'
    )
    return response


class ContractStaffListCreateView(generics.ListCreateAPIView):
    serializer_class = ContractSerializer
    permission_classes = [IsAuthenticated, IsContractStaff]

    def get_queryset(self):
        queryset = Contract.objects.select_related(
            "client", "project", "proposal", "created_by"
        )

        status = self.request.query_params.get("status")
        if status:
            queryset = queryset.filter(status=status.upper())

        return queryset

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class ContractStaffDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ContractSerializer
    permission_classes = [IsAuthenticated, IsContractStaff]

    def get_queryset(self):
        return Contract.objects.select_related(
            "client", "project", "proposal", "created_by"
        )


class ContractStaffPDFView(APIView):
    permission_classes = [IsAuthenticated, IsContractStaff]

    def get(self, request, pk):
        contract = generics.get_object_or_404(
            Contract.objects.select_related(
                "client", "project", "proposal", "created_by"
            ),
            pk=pk,
        )
        return contract_pdf_response(contract)


class ContractClientListView(generics.ListAPIView):
    serializer_class = ContractSerializer
    permission_classes = [IsAuthenticated, IsContractClient]

    def get_queryset(self):
        return Contract.objects.filter(
            client=self.request.user.client_profile
        ).select_related("client", "project", "proposal")


class ContractClientDetailView(generics.RetrieveAPIView):
    serializer_class = ContractSerializer
    permission_classes = [IsAuthenticated, IsContractClient]

    def get_queryset(self):
        return Contract.objects.filter(
            client=self.request.user.client_profile
        ).select_related("client", "project", "proposal")


class ContractClientPDFView(APIView):
    permission_classes = [IsAuthenticated, IsContractClient]

    def get(self, request, pk):
        contract = Contract.objects.filter(
            client=request.user.client_profile
        ).select_related("client", "project", "proposal").filter(pk=pk).first()

        if contract is None:
            raise NotFound("Contract not found.")

        return contract_pdf_response(contract)

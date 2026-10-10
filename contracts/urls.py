from django.urls import path

from .views import (
    ContractStaffListCreateView,
    ContractStaffDetailView,
    ContractStaffPDFView,
    ContractClientListView,
    ContractClientDetailView,
    ContractClientPDFView,
)


urlpatterns = [
    path("", ContractStaffListCreateView.as_view(), name="contract-list-create"),
    path("client/", ContractClientListView.as_view(), name="contract-client-list"),
    path(
        "client/<int:pk>/",
        ContractClientDetailView.as_view(),
        name="contract-client-detail",
    ),
    path(
        "client/<int:pk>/pdf/",
        ContractClientPDFView.as_view(),
        name="contract-client-pdf",
    ),
    path("<int:pk>/pdf/", ContractStaffPDFView.as_view(), name="contract-pdf"),
    path("<int:pk>/", ContractStaffDetailView.as_view(), name="contract-detail"),
]

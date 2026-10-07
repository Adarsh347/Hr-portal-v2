from django.urls import path

from .views import (
    InvoiceListCreateView,
    InvoiceDetailView,
    ClientInvoiceListView,
    ClientInvoiceDetailView,
    RecurringInvoiceListCreateView,
    RecurringInvoiceDetailView,
    RecurringInvoiceGenerateView,
)

urlpatterns = [
    path(
        "",
        InvoiceListCreateView.as_view(),
        name="invoice-list-create",
    ),

    path(
        "client/",
        ClientInvoiceListView.as_view(),
        name="client-invoice-list",
    ),

    path(
        "client/<int:pk>/",
        ClientInvoiceDetailView.as_view(),
        name="client-invoice-detail",
    ),

    path(
        "<int:pk>/",
        InvoiceDetailView.as_view(),
        name="invoice-detail",
    ),

    path(
        "recurring/",
        RecurringInvoiceListCreateView.as_view(),
        name="recurring-invoice-list-create",
    ),

    path(
        "recurring/<int:pk>/",
        RecurringInvoiceDetailView.as_view(),
        name="recurring-invoice-detail",
    ),

    path(
        "recurring/<int:pk>/generate/",
        RecurringInvoiceGenerateView.as_view(),
        name="recurring-invoice-generate",
    ),
]
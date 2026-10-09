from django.urls import path

from .views import (
    InvoiceListCreateView,
    InvoiceDetailView,
    ClientInvoiceListView,
    ClientInvoiceDetailView,
    RecurringInvoiceListCreateView,
    RecurringInvoiceDetailView,
    RecurringInvoiceGenerateView,
    InvoiceFromEstimateView,
    InvoicePDFView,
    ClientInvoicePDFView,
)

urlpatterns = [
    path(
        "from-estimate/<int:estimate_id>/",
        InvoiceFromEstimateView.as_view(),
        name="invoice-from-estimate",
    ),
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
        "client/<int:pk>/pdf/",
        ClientInvoicePDFView.as_view(),
        name="client-invoice-pdf",
    ),
    path(
        "<int:pk>/pdf/",
        InvoicePDFView.as_view(),
        name="invoice-pdf",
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

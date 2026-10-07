from django.urls import path

from .views import (
    PaymentListCreateView,
    PaymentDetailView,
    ClientPaymentListView,
    ClientPaymentDetailView,
)


urlpatterns = [
    path(
        "",
        PaymentListCreateView.as_view(),
        name="payment-list-create",
    ),
    path(
        "client/",
        ClientPaymentListView.as_view(),
        name="client-payment-list",
    ),
    path(
        "client/<int:pk>/",
        ClientPaymentDetailView.as_view(),
        name="client-payment-detail",
    ),
    path(
        "<int:pk>/",
        PaymentDetailView.as_view(),
        name="payment-detail",
    ),
]
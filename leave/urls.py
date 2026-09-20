from django.urls import path

from .views import (
    LeaveBalanceListView,
    LeaveRequestApproveView,
    LeaveRequestCancelView,
    LeaveRequestListCreateView,
    LeaveRequestRejectView,
    LeaveTypeListView,
)

urlpatterns = [
    path(
        "types/",
        LeaveTypeListView.as_view(),
        name="leave-types",
    ),
    path(
        "balances/",
        LeaveBalanceListView.as_view(),
        name="leave-balances",
    ),
    path(
        "requests/",
        LeaveRequestListCreateView.as_view(),
        name="leave-requests",
    ),
    path(
        "requests/<int:pk>/approve/",
        LeaveRequestApproveView.as_view(),
        name="leave-request-approve",
    ),

    path(
        "requests/<int:pk>/reject/",
        LeaveRequestRejectView.as_view(),
        name="leave-request-reject",
    ),
    path(
        "requests/<int:pk>/cancel/",
        LeaveRequestCancelView.as_view(),
        name="leave-request-cancel",
    ),
]
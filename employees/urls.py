from django.urls import path

from .views import (
    EmployeeDetailView,
    EmployeeListCreateView,
    EmployeeStatusUpdateView,
)

urlpatterns = [
    path(
        "",
        EmployeeListCreateView.as_view(),
        name="employee-list-create",
    ),
    path(
        "<int:pk>/",
        EmployeeDetailView.as_view(),
        name="employee-detail",
    ),
    path(
        "<int:pk>/status/",
        EmployeeStatusUpdateView.as_view(),
        name="employee-status-update",
    ),
]
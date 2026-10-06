from django.urls import path

from .views import (
    AttendanceReportView,
    ClientDashboardView,
    HRDashboardView,
    MyDashboardView,
    PayrollReportView,
)


urlpatterns = [
    path("hr/", HRDashboardView.as_view(), name="hr-dashboard"),
    path("my/", MyDashboardView.as_view(), name="my-dashboard"),
    path(
        "reports/attendance/",
        AttendanceReportView.as_view(),
        name="attendance-report",
    ),
    path(
        "reports/payroll/",
        PayrollReportView.as_view(),
        name="payroll-report",
    ),
    path(
        "client/",
        ClientDashboardView.as_view(),
        name="client-dashboard",
    ),
]
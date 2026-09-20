from django.urls import path

from .views import (
    AttendanceAdminListView,
    AttendanceAdminManageView,
    AttendanceAdminSummaryView,
    AttendanceHistoryView,
    AttendanceSummaryView,
    AttendanceTodayView,
    CheckInView,
    CheckOutView,
)

urlpatterns = [
    path(
        "today/",
        AttendanceTodayView.as_view(),
        name="attendance-today",
    ),
    path(
        "history/",
        AttendanceHistoryView.as_view(),
        name="attendance-history",
    ),
    path(
        "check-in/",
        CheckInView.as_view(),
        name="check-in",
    ),
    path(
        "check-out/",
        CheckOutView.as_view(),
        name="check-out",
    ),
    path(
        "summary/",
        AttendanceSummaryView.as_view(),
        name="attendance-summary",
    ),
    path(
        "admin/",
        AttendanceAdminListView.as_view(),
        name="attendance-admin",
    ),
    path(
        "admin/summary/",
        AttendanceAdminSummaryView.as_view(),
        name="attendance-admin-summary",
    ),
    path(
        "admin/manage/",
        AttendanceAdminManageView.as_view(),
        name="attendance-admin-manage",
    ),
]
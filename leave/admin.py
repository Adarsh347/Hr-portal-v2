from django.contrib import admin

from .models import LeaveBalance, LeaveRequest, LeaveType


@admin.register(LeaveType)
class LeaveTypeAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "default_days",
        "is_paid",
        "is_active",
    )

    list_filter = (
        "is_paid",
        "is_active",
    )

    search_fields = (
        "name",
        "description",
    )


@admin.register(LeaveBalance)
class LeaveBalanceAdmin(admin.ModelAdmin):
    list_display = (
        "employee",
        "leave_type",
        "year",
        "allocated_days",
        "used_days",
        "remaining_days",
    )

    list_filter = (
        "year",
        "leave_type",
    )

    search_fields = (
        "employee__first_name",
        "employee__last_name",
        "employee__employee_id",
    )


@admin.register(LeaveRequest)
class LeaveRequestAdmin(admin.ModelAdmin):
    list_display = (
        "employee",
        "leave_type",
        "start_date",
        "end_date",
        "days",
        "status",
        "reviewed_by",
    )

    list_filter = (
        "status",
        "leave_type",
        "start_date",
    )

    search_fields = (
        "employee__first_name",
        "employee__last_name",
        "employee__employee_id",
        "reason",
    )

    readonly_fields = (
        "created_at",
        "updated_at",
        "reviewed_at",
    )
from django.contrib import admin

from .models import Employee


@admin.register(Employee)
class EmployeeAdmin(admin.ModelAdmin):
    list_display = (
        "employee_code",
        "first_name",
        "last_name",
        "department",
        "designation",
        "employment_status",
        "employment_type",
        "manager",
    )

    list_filter = (
        "employment_status",
        "employment_type",
        "department",
        "designation",
        "location",
    )

    search_fields = (
        "employee_code",
        "first_name",
        "last_name",
        "user__email",
    )

    autocomplete_fields = (
        "user",
        "department",
        "designation",
        "location",
        "manager",
    )
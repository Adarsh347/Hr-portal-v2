from django.contrib import admin
from .models import Contract


@admin.register(Contract)
class ContractAdmin(admin.ModelAdmin):
    list_display = (
        "contract_number",
        "title",
        "client",
        "status",
        "start_date",
        "end_date",
        "value",
    )
    list_filter = ("status", "start_date")
    search_fields = (
        "contract_number",
        "title",
        "client__name",
    )
    readonly_fields = (
        "contract_number",
        "created_at",
        "updated_at",
    )
    ordering = ("-created_at",)

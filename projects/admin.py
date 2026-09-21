from django.contrib import admin

from .models import (
    Project,
    Milestone,
    Task,
    RecurringTask,
    TaskChecklistItem,
    TaskLabel,
    TaskLabelAssignment,
    TaskTimeEntry,
)


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = (
        "code",
        "name",
        "client_name",
        "status",
        "progress",
        "deadline",
        "project_manager",
    )
    list_filter = ("status",)
    search_fields = ("code", "name", "client_name")


@admin.register(Milestone)
class MilestoneAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "project",
        "status",
        "due_date",
    )
    list_filter = ("status",)
    search_fields = ("name", "project__name")


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "project",
        "assigned_to",
        "status",
        "priority",
        "due_date",
    )
    list_filter = ("status", "priority")
    search_fields = (
        "title",
        "description",
        "project__name",
    )


@admin.register(RecurringTask)
class RecurringTaskAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "project",
        "assigned_to",
        "frequency",
        "next_run",
        "is_active",
    )
    list_filter = ("frequency", "is_active")
    search_fields = ("title", "project__name")


@admin.register(TaskChecklistItem)
class TaskChecklistItemAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "task",
        "is_completed",
    )
    list_filter = ("is_completed",)
    search_fields = ("title", "task__title")


@admin.register(TaskLabel)
class TaskLabelAdmin(admin.ModelAdmin):
    list_display = ("name",)
    search_fields = ("name",)


@admin.register(TaskLabelAssignment)
class TaskLabelAssignmentAdmin(admin.ModelAdmin):
    list_display = (
        "task",
        "label",
    )
    search_fields = (
        "task__title",
        "label__name",
    )


@admin.register(TaskTimeEntry)
class TaskTimeEntryAdmin(admin.ModelAdmin):
    list_display = (
        "task",
        "user",
        "date",
        "hours",
    )
    list_filter = ("date",)
    search_fields = (
        "task__title",
        "user__username",
    )
from django.urls import path

from .views import (
    ProjectListCreateView,
    ProjectDetailView,
    MilestoneListCreateView,
    MilestoneDetailView,
    TaskCommentListCreateView,
    TaskListCreateView,
    TaskDetailView,
    RecurringTaskListCreateView,
    RecurringTaskDetailView,
    TaskChecklistItemListCreateView,
    TaskChecklistItemDetailView,
    TaskLabelListCreateView,
    TaskLabelDetailView,
    TaskLabelAssignmentListCreateView,
    TaskLabelAssignmentDetailView,
    TaskTimeEntryListCreateView,
    TaskTimeEntryDetailView,
    ProjectTeamMemberListView,
)


urlpatterns = [
    path("", ProjectListCreateView.as_view(), name="project-list"),
    path("<int:pk>/", ProjectDetailView.as_view(), name="project-detail"),

    path("milestones/", MilestoneListCreateView.as_view(), name="milestone-list"),
    path(
        "milestones/<int:pk>/",
        MilestoneDetailView.as_view(),
        name="milestone-detail",
    ),

    path("tasks/", TaskListCreateView.as_view(), name="task-list"),
    path("tasks/<int:pk>/", TaskDetailView.as_view(), name="task-detail"),

    path(
        "recurring-tasks/",
        RecurringTaskListCreateView.as_view(),
        name="recurring-task-list",
    ),
    path(
        "recurring-tasks/<int:pk>/",
        RecurringTaskDetailView.as_view(),
        name="recurring-task-detail",
    ),

    path(
        "checklist/",
        TaskChecklistItemListCreateView.as_view(),
        name="checklist-list",
    ),
    path(
        "checklist/<int:pk>/",
        TaskChecklistItemDetailView.as_view(),
        name="checklist-detail",
    ),

    path("labels/", TaskLabelListCreateView.as_view(), name="label-list"),
    path(
        "labels/<int:pk>/",
        TaskLabelDetailView.as_view(),
        name="label-detail",
    ),

    path(
        "label-assignments/",
        TaskLabelAssignmentListCreateView.as_view(),
        name="label-assignment-list",
    ),
    path(
        "label-assignments/<int:pk>/",
        TaskLabelAssignmentDetailView.as_view(),
        name="label-assignment-detail",
    ),

    path(
        "time-entries/",
        TaskTimeEntryListCreateView.as_view(),
        name="time-entry-list",
    ),
    path(
        "time-entries/<int:pk>/",
        TaskTimeEntryDetailView.as_view(),
        name="time-entry-detail",
    ),
    path(
        "team-members/",
        ProjectTeamMemberListView.as_view(),
        name="project-team-members",
    ),
    path(
        "milestones/",
        MilestoneListCreateView.as_view(),
        name="milestone-list-create",
    ),

    path(
        "tasks/",
        TaskListCreateView.as_view(),
        name="task-list-create",
    ),

    path(
        "recurring-tasks/",
        RecurringTaskListCreateView.as_view(),
        name="recurring-task-list-create",
    ),

    path(
        "time-entries/",
        TaskTimeEntryListCreateView.as_view(),
        name="task-time-entry-list-create",
    ),

    path(
        "comments/",
        TaskCommentListCreateView.as_view(),
        name="task-comment-list-create",
    ),
]

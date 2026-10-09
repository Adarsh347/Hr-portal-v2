from django.urls import path

from .views import (
    MentionableUserListView,
    ProjectListCreateView,
    ProjectDetailView,
    MilestoneListCreateView,
    MilestoneDetailView,
    TaskListCreateView,
    TaskDetailView,
    TaskCloneView,
    RecurringTaskListCreateView,
    RecurringTaskDetailView,
    TaskChecklistListCreateView,
    TaskChecklistDetailView,
    TaskLabelListCreateView,
    TaskLabelDetailView,
    TaskLabelAssignmentListCreateView,
    TaskLabelAssignmentDetailView,
    TaskTimeEntryListCreateView,
    TaskTimeEntryDetailView,
    ProjectTeamMemberListView,
    TaskCommentListCreateView,
    TaskCommentMentionListCreateView,
    TaskCommentMentionDetailView,
    TaskAttachmentListCreateView,
    MentionableUserListView,
    NotificationListView,
    NotificationDetailView,
    NotificationMarkAllReadView,
    ClientListCreateView,
    ClientDetailView,
    ClientProjectsListView,
    ClientProjectFeedbackListCreateView,
    ClientProjectFeedbackDetailView,
    ProjectFeedbackListView,
)


urlpatterns = [
    # Projects
    path(
        "",
        ProjectListCreateView.as_view(),
        name="project-list",
    ),

    path("clients/", ClientListCreateView.as_view(), name="client-list-create"),
    path("clients/<int:pk>/projects/", ClientProjectsListView.as_view(), name="client-projects"),
    path("clients/<int:pk>/", ClientDetailView.as_view(), name="client-detail"),

    path(
        "<int:pk>/",
        ProjectDetailView.as_view(),
        name="project-detail",
    ),

    # Milestones
    path(
        "milestones/",
        MilestoneListCreateView.as_view(),
        name="milestone-list-create",
    ),
    path(
        "milestones/<int:pk>/",
        MilestoneDetailView.as_view(),
        name="milestone-detail",
    ),

    # Tasks
    path(
        "tasks/",
        TaskListCreateView.as_view(),
        name="task-list-create",
    ),
    path(
        "tasks/<int:pk>/",
        TaskDetailView.as_view(),
        name="task-detail",
    ),
    path(
        "tasks/<int:pk>/clone/",
        TaskCloneView.as_view(),
        name="task-clone",
    ),

    # Recurring Tasks
    path(
        "recurring-tasks/",
        RecurringTaskListCreateView.as_view(),
        name="recurring-task-list-create",
    ),
    path(
        "recurring-tasks/<int:pk>/",
        RecurringTaskDetailView.as_view(),
        name="recurring-task-detail",
    ),

    # Checklist
    path(
        "checklist/",
        TaskChecklistListCreateView.as_view(),
        name="task-checklist-list-create",
    ),
    path(
        "checklist/<int:pk>/",
        TaskChecklistDetailView.as_view(),
        name="task-checklist-detail",
    ),

    # Labels
    path(
        "labels/",
        TaskLabelListCreateView.as_view(),
        name="task-label-list-create",
    ),
    path(
        "labels/<int:pk>/",
        TaskLabelDetailView.as_view(),
        name="task-label-detail",
    ),

    # Label Assignments
    path(
        "label-assignments/",
        TaskLabelAssignmentListCreateView.as_view(),
        name="task-label-assignment-list-create",
    ),
    path(
        "label-assignments/<int:pk>/",
        TaskLabelAssignmentDetailView.as_view(),
        name="task-label-assignment-detail",
    ),

    # Time Entries
    path(
        "time-entries/",
        TaskTimeEntryListCreateView.as_view(),
        name="task-time-entry-list-create",
    ),
    path(
        "time-entries/<int:pk>/",
        TaskTimeEntryDetailView.as_view(),
        name="task-time-entry-detail",
    ),

    # Team Members
    path(
        "team-members/",
        ProjectTeamMemberListView.as_view(),
        name="project-team-members",
    ),

    # Comments
    path(
        "comments/",
        TaskCommentListCreateView.as_view(),
        name="task-comment-list-create",
    ),

    # Comment Mentions
    path(
        "comment-mentions/",
        TaskCommentMentionListCreateView.as_view(),
        name="task-comment-mention-list-create",
    ),
    path(
        "comment-mentions/<int:pk>/",
        TaskCommentMentionDetailView.as_view(),
        name="task-comment-mention-detail",
    ),

    # Attachments
    path(
        "attachments/",
        TaskAttachmentListCreateView.as_view(),
        name="task-attachment-list-create",
    ),

    path(
        "mentionable-users/",
        MentionableUserListView.as_view(),
        name="mentionable-user-list",
    ),

    path(
        "notifications/",
        NotificationListView.as_view(),
        name="notification-list",
    ),

    path(
        "notifications/mark-all-read/",
        NotificationMarkAllReadView.as_view(),
        name="notification-mark-all-read",
    ),

    path(
        "notifications/<int:pk>/",
        NotificationDetailView.as_view(),
        name="notification-detail",
    ),
    path(
        "client-feedback/",
        ClientProjectFeedbackListCreateView.as_view(),
        name="client-project-feedback-list-create",
    ),
    path(
        "client-feedback/<int:pk>/",
        ClientProjectFeedbackDetailView.as_view(),
        name="client-project-feedback-detail",
    ),
    path(
        "feedback/",
        ProjectFeedbackListView.as_view(),
        name="project-feedback-list",
    ),
]
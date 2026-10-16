from rest_framework import generics, permissions, serializers ,status
from rest_framework.permissions import BasePermission, SAFE_METHODS
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied
from employees.models import Employee
from accounts.models import User
from django.db import transaction
from django.utils import timezone
from django.db.models import Q
from rest_framework.response import Response
from .models import ProjectFeedback
from .serializers import ProjectFeedbackSerializer
from project_chat.services import sync_project_chat_members
from .access import (
    CLIENT_CONTACT_ROLES,
    accessible_projects,
    can_access_project,
    can_manage_project,
    is_project_admin,
    scope_to_accessible_projects,
)



from .models import (
    Project,
    Milestone,
    Task,
    RecurringTask,
    TaskChecklistItem,
    TaskLabel,
    TaskLabelAssignment,
    TaskTimeEntry,
    TaskComment,
    TaskAttachment,
    TaskCommentMention,
    Notification,
    Client,
)
from .serializers import (
    ProjectSerializer,
    ProjectTeamMemberSerializer,
    MilestoneSerializer,
    TaskSerializer,
    RecurringTaskSerializer,
    TaskChecklistItemSerializer,
    TaskLabelSerializer,
    TaskLabelAssignmentSerializer,
    TaskTimeEntrySerializer,
    TaskCommentSerializer,
    TaskAttachmentSerializer,
    TaskCommentMentionSerializer,
    NotificationSerializer,
    ClientSerializer,
)



class ProjectScopedQuerysetMixin:
    project_lookup = "project"

    def get_queryset(self):
        queryset = super().get_queryset()
        return scope_to_accessible_projects(
            queryset,
            self.request.user,
            self.project_lookup,
        )

    def require_project_access(self, project):
        if not can_access_project(self.request.user, project):
            raise PermissionDenied("You do not have access to this project.")

    def require_project_manager(self, project):
        self.require_project_access(project)
        if not can_manage_project(self.request.user, project):
            raise PermissionDenied("Only project managers can manage this project.")

    def require_project_contributor(self, project):
        self.require_project_access(project)
        if self.request.user.role == "CLIENT":
            raise PermissionDenied("Only project team members can change project work.")


def validate_project_team(project_manager=None, members=()):
    team = [project_manager, *members]
    if any(user and user.role == "CLIENT" for user in team):
        raise serializers.ValidationError(
            "Client accounts cannot be assigned to project teams."
        )


def validate_project_assignee(assignee, project):
    if assignee and (
        assignee.role == "CLIENT"
        or not can_access_project(assignee, project)
    ):
        raise serializers.ValidationError({
            "assigned_to": "The assignee must be an internal member of this project."
        })


class ProjectListCreateView(generics.ListCreateAPIView):
    queryset = Project.objects.all().prefetch_related("members")
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return accessible_projects(self.request.user).prefetch_related("members")

    @transaction.atomic
    def perform_create(self, serializer):
        if not is_project_admin(self.request.user):
            raise PermissionDenied("Only project administrators can create projects.")

        validate_project_team(
            serializer.validated_data.get("project_manager"),
            serializer.validated_data.get("members", ()),
        )

        project = serializer.save()

        sync_project_chat_members(
            project,
            created_by=self.request.user,
            include_creator=True,
        )



class ProjectDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Project.objects.all().prefetch_related("members")
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return accessible_projects(self.request.user).prefetch_related("members")

    @transaction.atomic
    def perform_update(self, serializer):
        project = self.get_object()
        if self.request.user.role == "CLIENT":
            raise PermissionDenied("Clients cannot update projects.")

        protected_fields = {"budget", "project_manager", "members", "client", "code"}
        if (
            not can_manage_project(self.request.user, project)
            and protected_fields.intersection(self.request.data)
        ):
            raise PermissionDenied(
                "Only project managers can change project administration fields."
            )

        if {"project_manager", "members"}.intersection(serializer.validated_data):
            validate_project_team(
                serializer.validated_data.get("project_manager", project.project_manager),
                serializer.validated_data.get("members", project.members.all()),
            )

        project = serializer.save()

        sync_project_chat_members(
            project,
            include_creator=False,
        )

    def perform_destroy(self, instance):
        if not can_manage_project(self.request.user, instance):
            raise PermissionDenied("Only project managers can delete projects.")
        instance.delete()


class TaskDetailView(
    ProjectScopedQuerysetMixin,
    generics.RetrieveUpdateDestroyAPIView
):
    queryset = Task.objects.all()
    serializer_class = TaskSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_update(self, serializer):
        task_before_update = self.get_object()
        user = self.request.user
        can_manage = can_manage_project(user, task_before_update.project)

        if not can_manage:
            if task_before_update.assigned_to_id != user.id:
                raise PermissionDenied("Only the assigned employee can update this task.")
            if set(self.request.data) - {"status"}:
                raise PermissionDenied(
                    "Employees may only update the status of their assigned tasks."
                )

        new_project = serializer.validated_data.get(
            "project",
            task_before_update.project,
        )
        if new_project != task_before_update.project and not can_manage_project(
            user,
            new_project,
        ):
            raise PermissionDenied("Only project managers can move tasks between projects.")

        assignee = serializer.validated_data.get(
            "assigned_to",
            task_before_update.assigned_to,
        )
        if {"assigned_to", "project"}.intersection(serializer.validated_data):
            validate_project_assignee(assignee, new_project)

        old_assignee = task_before_update.assigned_to
        old_status = task_before_update.status
        new_status = serializer.validated_data.get("status", old_status)

        if new_status == Task.Status.COMPLETED:
            completed_at = (
                task_before_update.completed_at
                if old_status == Task.Status.COMPLETED
                else timezone.now()
            )
        else:
            completed_at = None

        task = serializer.save(completed_at=completed_at)
        task.project.recalculate_progress()

        new_assignee = task.assigned_to
        new_status = task.status

        # Notify when task is assigned to a different user
        if (
            new_assignee
            and new_assignee != old_assignee
            and new_assignee != self.request.user
        ):
            Notification.objects.create(
                recipient=new_assignee,
                notification_type=Notification.NotificationType.TASK,
                title="Task assigned to you",
                message=(
                    f'You have been assigned the task "{task.title}".'
                ),
                task=task,
            )

        # Notify assigned user when task status changes
        if (
            old_status != new_status
            and new_assignee
            and new_assignee != self.request.user
        ):
            Notification.objects.create(
                recipient=new_assignee,
                notification_type=Notification.NotificationType.TASK,
                title="Task status updated",
                message=(
                    f'The task "{task.title}" status changed '
                    f'from "{old_status}" to "{new_status}".'
                ),
                task=task,
            )

    def perform_destroy(self, instance):
        if not can_manage_project(self.request.user, instance.project):
            raise PermissionDenied("Only project managers can delete tasks.")
        project = instance.project
        instance.delete()
        project.recalculate_progress()


class RecurringTaskListCreateView(generics.ListCreateAPIView):
    queryset = RecurringTask.objects.all()
    serializer_class = RecurringTaskSerializer
    permission_classes = [permissions.IsAuthenticated]


class RecurringTaskDetailView(
    ProjectScopedQuerysetMixin,
    generics.RetrieveUpdateDestroyAPIView,
):
    queryset = RecurringTask.objects.all()
    serializer_class = RecurringTaskSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_update(self, serializer):
        recurring_task = self.get_object()
        project = serializer.validated_data.get("project", recurring_task.project)
        self.require_project_manager(recurring_task.project)
        self.require_project_manager(project)
        if {"assigned_to", "project"}.intersection(serializer.validated_data):
            validate_project_assignee(
                serializer.validated_data.get("assigned_to", recurring_task.assigned_to),
                project,
            )
        serializer.save()

    def perform_destroy(self, instance):
        self.require_project_manager(instance.project)
        instance.delete()


class TaskChecklistItemListCreateView(generics.ListCreateAPIView):
    queryset = TaskChecklistItem.objects.all()
    serializer_class = TaskChecklistItemSerializer
    permission_classes = [permissions.IsAuthenticated]


class TaskChecklistItemDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = TaskChecklistItem.objects.all()
    serializer_class = TaskChecklistItemSerializer
    permission_classes = [permissions.IsAuthenticated]


class TaskLabelListCreateView(generics.ListCreateAPIView):
    queryset = TaskLabel.objects.all()
    serializer_class = TaskLabelSerializer
    permission_classes = [permissions.IsAuthenticated]


class TaskLabelDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = TaskLabel.objects.all()
    serializer_class = TaskLabelSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_update(self, serializer):
        if not is_project_admin(self.request.user):
            raise PermissionDenied("Only project administrators can edit labels.")
        serializer.save()

    def perform_destroy(self, instance):
        if not is_project_admin(self.request.user):
            raise PermissionDenied("Only project administrators can delete labels.")
        instance.delete()


class TaskLabelAssignmentListCreateView(generics.ListCreateAPIView):
    queryset = TaskLabelAssignment.objects.all()
    serializer_class = TaskLabelAssignmentSerializer
    permission_classes = [permissions.IsAuthenticated]


class TaskLabelAssignmentDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = TaskLabelAssignment.objects.all()
    serializer_class = TaskLabelAssignmentSerializer
    permission_classes = [permissions.IsAuthenticated]


class ProjectTeamMemberListView(generics.ListAPIView):
    queryset = Employee.objects.filter(
        employment_status="ACTIVE"
    ).select_related("user")

    serializer_class = ProjectTeamMemberSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = super().get_queryset()
        if is_project_admin(self.request.user):
            return queryset

        if self.request.user.role == "CLIENT":
            raise PermissionDenied("Clients cannot browse project team members.")

        project_ids = accessible_projects(self.request.user).values("pk")
        return queryset.filter(
            user__project_memberships__pk__in=project_ids
        ).distinct()

    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)


class MilestoneListCreateView(ProjectScopedQuerysetMixin, generics.ListCreateAPIView):
    queryset = Milestone.objects.select_related("project")
    serializer_class = MilestoneSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = super().get_queryset()
        project_id = self.request.query_params.get("project")
        if project_id:
            queryset = queryset.filter(project_id=project_id)
        return queryset

    def perform_create(self, serializer):
        self.require_project_manager(serializer.validated_data["project"])
        serializer.save()

class MilestoneDetailView(ProjectScopedQuerysetMixin, generics.RetrieveUpdateDestroyAPIView):
    queryset = Milestone.objects.select_related("project")
    serializer_class = MilestoneSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_update(self, serializer):
        milestone = self.get_object()
        project = serializer.validated_data.get("project", milestone.project)
        self.require_project_manager(milestone.project)
        self.require_project_manager(project)
        serializer.save()

    def perform_destroy(self, instance):
        self.require_project_manager(instance.project)
        instance.delete()



class TaskListCreateView(ProjectScopedQuerysetMixin, generics.ListCreateAPIView):
    serializer_class = TaskSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        project_id = self.request.query_params.get(
            "project"
        )

        milestone_id = self.request.query_params.get(
            "milestone"
        )

        assigned_to = self.request.query_params.get(
            "assigned_to"
        )

        queryset = Task.objects.select_related(
            "project",
            "milestone",
            "assigned_to",
            "created_by",
        )

        if project_id:
            queryset = queryset.filter(
                project_id=project_id
            )

        if milestone_id:
            queryset = queryset.filter(
                milestone_id=milestone_id
            )

        if assigned_to is not None:
            if self.request.user.role == "EMPLOYEE" and str(self.request.user.id) != str(assigned_to):
                return queryset.none()
            queryset = queryset.filter(
                assigned_to_id=assigned_to
            )

        return scope_to_accessible_projects(
            queryset,
            self.request.user,
            "project",
        )

    def perform_create(self, serializer):
        project = serializer.validated_data["project"]
        self.require_project_manager(project)
        assignee = serializer.validated_data.get("assigned_to")
        validate_project_assignee(assignee, project)
        task = serializer.save(
            created_by=self.request.user
        )
        task.project.recalculate_progress()

        if task.assigned_to and task.assigned_to != self.request.user:
            Notification.objects.create(
                recipient=task.assigned_to,
                notification_type=Notification.NotificationType.TASK,
                title="New task assigned",
                message=(
                    f'You have been assigned the task "{task.title}".'
                ),
                task=task,
            )


class TaskCloneView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, *args, **kwargs):
        original = generics.get_object_or_404(
            scope_to_accessible_projects(
                Task.objects.select_related("project", "milestone", "assigned_to"),
                request.user,
                "project",
            ),
            pk=kwargs["pk"],
        )
        if not can_manage_project(request.user, original.project):
            raise PermissionDenied("Only project managers can clone tasks.")
        cloned = Task.objects.create(
            project=original.project,
            milestone=original.milestone,
            title=f"{original.title} (Copy)",
            description=original.description,
            assigned_to=original.assigned_to,
            created_by=request.user,
            status=Task.Status.TODO,
            priority=original.priority,
            start_date=original.start_date,
            due_date=original.due_date,
            estimated_hours=original.estimated_hours,
        )

        TaskChecklistItem.objects.bulk_create([
            TaskChecklistItem(
                task=cloned,
                title=item.title,
                is_completed=False,
            )
            for item in original.checklist_items.all()
        ])
        TaskLabelAssignment.objects.bulk_create([
            TaskLabelAssignment(task=cloned, label=assignment.label)
            for assignment in original.label_assignments.select_related("label")
        ])

        cloned.project.recalculate_progress()

        if cloned.assigned_to and cloned.assigned_to != request.user:
            Notification.objects.create(
                recipient=cloned.assigned_to,
                notification_type=Notification.NotificationType.TASK,
                title="Task assigned to you",
                message=f'You have been assigned the task "{cloned.title}".',
                task=cloned,
            )

        return Response(TaskSerializer(cloned).data, status=status.HTTP_201_CREATED)


class RecurringTaskListCreateView(generics.ListCreateAPIView):
    queryset = RecurringTask.objects.select_related("project", "assigned_to")
    serializer_class = RecurringTaskSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        project_id = self.request.query_params.get("project")

        queryset = scope_to_accessible_projects(
            super().get_queryset(),
            self.request.user,
            "project",
        )

        if project_id:
            queryset = queryset.filter(project_id=project_id)

        return queryset

    def perform_create(self, serializer):
        project = serializer.validated_data["project"]
        if not can_manage_project(self.request.user, project):
            raise PermissionDenied("Only project managers can create recurring tasks.")
        validate_project_assignee(
            serializer.validated_data.get("assigned_to"),
            project,
        )
        serializer.save()



class TaskTimeEntryListCreateView(ProjectScopedQuerysetMixin, generics.ListCreateAPIView):
    serializer_class = TaskTimeEntrySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        task_id = self.request.query_params.get("task")
        project_id = self.request.query_params.get("project")

        queryset = TaskTimeEntry.objects.select_related(
            "task__project",
            "user",
        )

        if task_id:
            queryset = queryset.filter(task_id=task_id)

        if project_id:
            queryset = queryset.filter(
                task__project_id=project_id
            )

        return scope_to_accessible_projects(
            queryset,
            self.request.user,
            "task__project",
        )

    def perform_create(self, serializer):
        self.require_project_contributor(serializer.validated_data["task"].project)
        serializer.save(user=self.request.user)

class CanManageTaskTimeEntry(BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        user = request.user
        return (
            obj.user_id == user.id
            or user.role in {"MANAGER", "HR_ADMIN", "SUPER_ADMIN"}
            or obj.task.project.project_manager_id == user.id
        )


class TaskTimeEntryDetailView(
    ProjectScopedQuerysetMixin,
    generics.RetrieveUpdateDestroyAPIView,
):
    project_lookup = "task__project"
    queryset = TaskTimeEntry.objects.select_related(
        "task__project",
        "user",
    )
    serializer_class = TaskTimeEntrySerializer
    permission_classes = [permissions.IsAuthenticated, CanManageTaskTimeEntry]



class TaskCommentListCreateView(ProjectScopedQuerysetMixin, generics.ListCreateAPIView):
    serializer_class = TaskCommentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        task_id = self.request.query_params.get("task")
        project_id = self.request.query_params.get("project")

        queryset = TaskComment.objects.select_related(
            "task",
            "user",
        )

        if task_id:
            queryset = queryset.filter(
                task_id=task_id
            )

        if project_id:
            queryset = queryset.filter(
                task__project_id=project_id
            )

        return scope_to_accessible_projects(
            queryset,
            self.request.user,
            "task__project",
        )

    def perform_create(self, serializer):
        self.require_project_contributor(serializer.validated_data["task"].project)
        comment = serializer.save(
            user=self.request.user
        )

        task = comment.task
        assigned_user = task.assigned_to

        # Notify the assigned employee about the new comment
        if (
            assigned_user
            and assigned_user != self.request.user
        ):
            Notification.objects.create(
                recipient=assigned_user,
                notification_type=Notification.NotificationType.COMMENT,
                title="New comment on your task",
                message=(
                    f'{self.request.user.username} commented on '
                    f'"{task.title}".'
                ),
                task=task,
                comment=comment,
            )

class TaskAttachmentListCreateView(ProjectScopedQuerysetMixin, generics.ListCreateAPIView):
    serializer_class = TaskAttachmentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        task_id = self.request.query_params.get("task")
        project_id = self.request.query_params.get("project")

        queryset = TaskAttachment.objects.select_related(
            "task",
            "uploaded_by",
        )

        if task_id:
            queryset = queryset.filter(task_id=task_id)

        if project_id:
            queryset = queryset.filter(
                task__project_id=project_id
            )

        return scope_to_accessible_projects(
            queryset,
            self.request.user,
            "task__project",
        )

    def perform_create(self, serializer):
        self.require_project_contributor(serializer.validated_data["task"].project)
        uploaded_file = self.request.FILES.get("file")

        serializer.save(
            uploaded_by=self.request.user,
            original_name=uploaded_file.name if uploaded_file else "",
            file_size=uploaded_file.size if uploaded_file else 0,
        )

class TaskChecklistListCreateView(ProjectScopedQuerysetMixin, generics.ListCreateAPIView):
    project_lookup = "task__project"
    queryset = TaskChecklistItem.objects.select_related("task", "task__project")
    serializer_class = TaskChecklistItemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        task_id = self.request.query_params.get("task")

        queryset = super().get_queryset()

        if task_id:
            queryset = queryset.filter(task_id=task_id)

        return scope_to_accessible_projects(
            queryset,
            self.request.user,
            "task__project",
        )

    def perform_create(self, serializer):
        self.require_project_contributor(serializer.validated_data["task"].project)
        serializer.save()


class TaskChecklistDetailView(
    ProjectScopedQuerysetMixin,
    generics.RetrieveUpdateDestroyAPIView,
):
    project_lookup = "task__project"
    queryset = TaskChecklistItem.objects.select_related("task", "task__project")
    serializer_class = TaskChecklistItemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_update(self, serializer):
        item = self.get_object()
        self.require_project_contributor(item.task.project)
        if set(self.request.data) - {"title", "is_completed"}:
            raise PermissionDenied("Checklist items cannot be moved by project members.")
        serializer.save()

    def perform_destroy(self, instance):
        self.require_project_contributor(instance.task.project)
        instance.delete()


class TaskLabelListCreateView(generics.ListCreateAPIView):
    queryset = TaskLabel.objects.all().order_by("name")
    serializer_class = TaskLabelSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        if not is_project_admin(self.request.user):
            raise PermissionDenied("Only project administrators can create labels.")
        serializer.save()


class TaskLabelAssignmentListCreateView(
    ProjectScopedQuerysetMixin,
    generics.ListCreateAPIView,
):
    project_lookup = "task__project"
    serializer_class = TaskLabelAssignmentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        task_id = self.request.query_params.get("task")

        queryset = TaskLabelAssignment.objects.select_related(
            "task",
            "label",
        )

        if task_id:
            queryset = queryset.filter(task_id=task_id)

        return scope_to_accessible_projects(
            queryset,
            self.request.user,
            "task__project",
        )

    def perform_create(self, serializer):
        self.require_project_contributor(serializer.validated_data["task"].project)
        serializer.save()


class TaskLabelAssignmentDetailView(
    ProjectScopedQuerysetMixin,
    generics.RetrieveUpdateDestroyAPIView
):
    project_lookup = "task__project"
    queryset = TaskLabelAssignment.objects.select_related(
        "task",
        "label",
    )
    serializer_class = TaskLabelAssignmentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_update(self, serializer):
        assignment = self.get_object()
        self.require_project_contributor(assignment.task.project)
        new_task = serializer.validated_data.get("task", assignment.task)
        self.require_project_contributor(new_task.project)
        if new_task != assignment.task and not can_manage_project(
            self.request.user,
            assignment.task.project,
        ):
            raise PermissionDenied("Only project managers can move label assignments.")
        serializer.save()

    def perform_destroy(self, instance):
        self.require_project_contributor(instance.task.project)
        instance.delete()

class TaskCommentMentionListCreateView(
    ProjectScopedQuerysetMixin,
    generics.ListCreateAPIView
):
    project_lookup = "comment__task__project"
    serializer_class = TaskCommentMentionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        comment_id = self.request.query_params.get("comment")

        queryset = TaskCommentMention.objects.select_related(
            "comment",
            "comment__task",
            "mentioned_user",
        )

        if comment_id:
            queryset = queryset.filter(
                comment_id=comment_id
            )

        return scope_to_accessible_projects(
            queryset,
            self.request.user,
            "comment__task__project",
        )

    def perform_create(self, serializer):
        comment = serializer.validated_data["comment"]
        project = comment.task.project
        self.require_project_contributor(project)
        mentioned_user = serializer.validated_data["mentioned_user"]
        if (
            mentioned_user.role == "CLIENT"
            or not can_access_project(mentioned_user, project)
        ):
            raise PermissionDenied("You can only mention members of this project.")

        mention = serializer.save()

        comment = mention.comment
        task = comment.task
        mentioned_user = mention.mentioned_user

        Notification.objects.create(
            recipient=mentioned_user,
            notification_type=Notification.NotificationType.MENTION,
            title="You were mentioned",
            message=(
                f"{self.request.user.username} "
                f"mentioned you in a comment on "
                f'"{task.title}"'
            ),
            task=task,
            comment=comment,
        )

class TaskCommentMentionDetailView(
    ProjectScopedQuerysetMixin,
    generics.RetrieveDestroyAPIView
):
    project_lookup = "comment__task__project"
    queryset = TaskCommentMention.objects.select_related(
        "comment",
        "mentioned_user",
    )
    serializer_class = TaskCommentMentionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_destroy(self, instance):
        user = self.request.user
        if (
            instance.comment.user_id != user.id
            and instance.mentioned_user_id != user.id
            and not can_manage_project(user, instance.comment.task.project)
        ):
            raise PermissionDenied("Only the comment author, mentioned user, or project manager can remove a mention.")
        instance.delete()



class MentionableUserListView(generics.ListAPIView):
    serializer_class = serializers.Serializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        search = self.request.query_params.get("search", "").strip()

        if is_project_admin(self.request.user):
            project_ids = accessible_projects(self.request.user).values("pk")
        else:
            project_ids = accessible_projects(self.request.user).values("pk")

        queryset = User.objects.filter(
            is_active=True,
        ).exclude(
            role="CLIENT",
        ).filter(
            Q(project_memberships__in=project_ids)
            | Q(managed_projects__in=project_ids)
        ).distinct().order_by("username")

        if search:
            queryset = queryset.filter(
                Q(username__icontains=search)
                | Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
            )

        return queryset[:10]

    def list(self, request, *args, **kwargs):
        queryset = self.get_queryset()

        data = [
            {
                "id": user.id,
                "username": user.username,
                "name": user.get_full_name() or user.username,
            }
            for user in queryset
        ]

        return Response(data)


class NotificationListView(generics.ListAPIView):
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.filter(
            recipient=self.request.user
        ).select_related(
            "task",
            "comment",
        )


class NotificationDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.filter(
            recipient=self.request.user
        )

    def perform_update(self, serializer):
        serializer.save()


class NotificationMarkAllReadView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, *args, **kwargs):
        updated_count = Notification.objects.filter(
            recipient=request.user,
            is_read=False,
        ).update(is_read=True)

        return Response({
            "message": "All notifications marked as read.",
            "updated_count": updated_count,
        })




class ClientListCreateView(generics.ListCreateAPIView):
    queryset = Client.objects.all()
    serializer_class = ClientSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role in CLIENT_CONTACT_ROLES:
            return Client.objects.all()
        if user.role == "CLIENT":
            client = getattr(user, "client_profile", None)
            return Client.objects.filter(pk=getattr(client, "pk", None))
        raise PermissionDenied("You do not have access to client contact records.")

    def perform_create(self, serializer):
        if self.request.user.role not in ["HR_ADMIN", "SUPER_ADMIN"]:
            raise PermissionDenied(
                "Only HR or Super Admin can create clients."
            )

        serializer.save()



class ClientDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Client.objects.all()
    serializer_class = ClientSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role in CLIENT_CONTACT_ROLES:
            return Client.objects.all()
        if user.role == "CLIENT":
            client = getattr(user, "client_profile", None)
            return Client.objects.filter(pk=getattr(client, "pk", None))
        raise PermissionDenied("You do not have access to client contact records.")

    def perform_update(self, serializer):
        if self.request.user.role not in ["HR_ADMIN", "SUPER_ADMIN"]:
            raise PermissionDenied(
                "Only HR or Super Admin can update clients."
            )

        serializer.save()

    def perform_destroy(self, instance):
        if self.request.user.role not in ["HR_ADMIN", "SUPER_ADMIN"]:
            raise PermissionDenied(
                "Only HR or Super Admin can delete clients."
            )

        instance.delete()


class ClientProjectsListView(generics.ListAPIView):
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return accessible_projects(self.request.user).filter(
            client_id=self.kwargs["pk"]
        ).select_related(
            "client",
            "project_manager",
        ).prefetch_related(
            "members"
        )


class ClientProjectFeedbackListCreateView(generics.ListCreateAPIView):
    serializer_class = ProjectFeedbackSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            raise PermissionDenied(
                "Only clients can access their project feedback."
            )

        client = getattr(
            self.request.user,
            "client_profile",
            None,
        )

        if not client:
            raise PermissionDenied("Client profile not found.")

        queryset = ProjectFeedback.objects.filter(
            client=client
        ).select_related(
            "client",
            "project",
        )

        project_id = self.request.query_params.get("project")

        if project_id:
            queryset = queryset.filter(
                project_id=project_id
            )

        return queryset

    def perform_create(self, serializer):
        if self.request.user.role != "CLIENT":
            raise PermissionDenied(
                "Only clients can submit project feedback."
            )

        client = getattr(
            self.request.user,
            "client_profile",
            None,
        )

        if not client:
            raise PermissionDenied(
                "Client profile not found."
            )

        project = serializer.validated_data["project"]

        if project.client_id != client.id:
            raise PermissionDenied(
                "You can only provide feedback for your own projects."
            )

        serializer.save(client=client)


class ClientProjectFeedbackDetailView(
    generics.RetrieveUpdateDestroyAPIView
):
    serializer_class = ProjectFeedbackSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role != "CLIENT":
            raise PermissionDenied(
                "Only clients can access their project feedback."
            )

        client = getattr(
            self.request.user,
            "client_profile",
            None,
        )

        if not client:
            raise PermissionDenied("Client profile not found.")

        return ProjectFeedback.objects.filter(
            client=client
        ).select_related(
            "client",
            "project",
        )


class ProjectFeedbackListView(generics.ListAPIView):
    serializer_class = ProjectFeedbackSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.role not in [
            "HR_ADMIN",
            "HR",
            "MANAGER",
            "SUPER_ADMIN",
        ]:
            raise PermissionDenied(
                "You do not have permission to review client feedback."
            )

        queryset = (
            ProjectFeedback.objects
            .select_related("project", "client")
            .all()
        )

        project_id = self.request.query_params.get("project")
        client_id = self.request.query_params.get("client")

        if project_id:
            queryset = queryset.filter(project_id=project_id)

        if client_id:
            queryset = queryset.filter(client_id=client_id)

        return queryset

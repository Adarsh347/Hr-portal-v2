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



class ProjectListCreateView(generics.ListCreateAPIView):
    queryset = Project.objects.all().prefetch_related("members")
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def perform_create(self, serializer):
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

    @transaction.atomic
    def perform_update(self, serializer):
        project = serializer.save()

        sync_project_chat_members(
            project,
            include_creator=False,
        )


class TaskDetailView(
    generics.RetrieveUpdateDestroyAPIView
):
    queryset = Task.objects.all()
    serializer_class = TaskSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_update(self, serializer):
        task_before_update = self.get_object()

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
        project = instance.project
        instance.delete()
        project.recalculate_progress()


class RecurringTaskListCreateView(generics.ListCreateAPIView):
    queryset = RecurringTask.objects.all()
    serializer_class = RecurringTaskSerializer
    permission_classes = [permissions.IsAuthenticated]


class RecurringTaskDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = RecurringTask.objects.all()
    serializer_class = RecurringTaskSerializer
    permission_classes = [permissions.IsAuthenticated]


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


class MilestoneListCreateView(generics.ListCreateAPIView):
    serializer_class = MilestoneSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        project_id = self.request.query_params.get(
            "project"
        )

        queryset = Milestone.objects.select_related(
            "project"
        )

        if project_id:
            queryset = queryset.filter(
                project_id=project_id
            )

        return queryset

    def perform_create(self, serializer):
        serializer.save()


class MilestoneDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Milestone.objects.select_related("project")
    serializer_class = MilestoneSerializer
    permission_classes = [permissions.IsAuthenticated]



class TaskListCreateView(generics.ListCreateAPIView):
    serializer_class = TaskSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        project_id = self.request.query_params.get(
            "project"
        )

        milestone_id = self.request.query_params.get(
            "milestone"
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

        return queryset

    def perform_create(self, serializer):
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
            Task.objects.select_related("project", "milestone", "assigned_to"),
            pk=kwargs["pk"],
        )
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
    serializer_class = RecurringTaskSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        project_id = self.request.query_params.get("project")

        queryset = RecurringTask.objects.select_related(
            "project",
            "assigned_to",
        )

        if project_id:
            queryset = queryset.filter(project_id=project_id)

        return queryset



class TaskTimeEntryListCreateView(generics.ListCreateAPIView):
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

        return queryset

    def perform_create(self, serializer):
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


class TaskTimeEntryDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = TaskTimeEntry.objects.select_related(
        "task__project",
        "user",
    )
    serializer_class = TaskTimeEntrySerializer
    permission_classes = [permissions.IsAuthenticated, CanManageTaskTimeEntry]



class TaskCommentListCreateView(generics.ListCreateAPIView):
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

        return queryset

    def perform_create(self, serializer):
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

class TaskAttachmentListCreateView(generics.ListCreateAPIView):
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

        return queryset

    def perform_create(self, serializer):
        uploaded_file = self.request.FILES.get("file")

        serializer.save(
            uploaded_by=self.request.user,
            original_name=uploaded_file.name if uploaded_file else "",
            file_size=uploaded_file.size if uploaded_file else 0,
        )

class TaskChecklistListCreateView(generics.ListCreateAPIView):
    serializer_class = TaskChecklistItemSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        task_id = self.request.query_params.get("task")

        queryset = TaskChecklistItem.objects.select_related("task")

        if task_id:
            queryset = queryset.filter(task_id=task_id)

        return queryset

class TaskChecklistDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = TaskChecklistItem.objects.all()
    serializer_class = TaskChecklistItemSerializer
    permission_classes = [permissions.IsAuthenticated]


class TaskLabelListCreateView(generics.ListCreateAPIView):
    queryset = TaskLabel.objects.all().order_by("name")
    serializer_class = TaskLabelSerializer
    permission_classes = [permissions.IsAuthenticated]


class TaskLabelAssignmentListCreateView(generics.ListCreateAPIView):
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

        return queryset


class TaskLabelAssignmentDetailView(
    generics.RetrieveUpdateDestroyAPIView
):
    queryset = TaskLabelAssignment.objects.select_related(
        "task",
        "label",
    )
    serializer_class = TaskLabelAssignmentSerializer
    permission_classes = [permissions.IsAuthenticated]

class TaskCommentMentionListCreateView(
    generics.ListCreateAPIView
):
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

        return queryset

    def perform_create(self, serializer):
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
    generics.RetrieveDestroyAPIView
):
    queryset = TaskCommentMention.objects.select_related(
        "comment",
        "mentioned_user",
    )
    serializer_class = TaskCommentMentionSerializer
    permission_classes = [permissions.IsAuthenticated]



class MentionableUserListView(generics.ListAPIView):
    serializer_class = serializers.Serializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        search = self.request.query_params.get("search", "").strip()

        queryset = User.objects.filter(
            is_active=True
        ).order_by("username")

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
        return Project.objects.filter(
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

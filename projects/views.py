from rest_framework import generics, permissions
from employees.models import Employee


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
)


class ProjectListCreateView(generics.ListCreateAPIView):
    queryset = Project.objects.all().prefetch_related("members")
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        serializer.save()


class ProjectDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Project.objects.all().prefetch_related("members")
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated]


class MilestoneListCreateView(generics.ListCreateAPIView):
    queryset = Milestone.objects.all()
    serializer_class = MilestoneSerializer
    permission_classes = [permissions.IsAuthenticated]


class MilestoneDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Milestone.objects.all()
    serializer_class = MilestoneSerializer
    permission_classes = [permissions.IsAuthenticated]


class TaskListCreateView(generics.ListCreateAPIView):
    queryset = Task.objects.all()
    serializer_class = TaskSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class TaskDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Task.objects.all()
    serializer_class = TaskSerializer
    permission_classes = [permissions.IsAuthenticated]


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


class TaskTimeEntryListCreateView(generics.ListCreateAPIView):
    queryset = TaskTimeEntry.objects.all()
    serializer_class = TaskTimeEntrySerializer
    permission_classes = [permissions.IsAuthenticated]


class TaskTimeEntryDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = TaskTimeEntry.objects.all()
    serializer_class = TaskTimeEntrySerializer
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
        serializer.save(
            created_by=self.request.user
        )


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
            "task",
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
            queryset = queryset.filter(task_id=task_id)

        if project_id:
            queryset = queryset.filter(
                task__project_id=project_id
            )

        return queryset

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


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
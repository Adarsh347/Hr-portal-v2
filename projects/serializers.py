from rest_framework import serializers
from employees.models import Employee
from .access import CLIENT_CONTACT_ROLES, can_manage_project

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
    TaskCommentMention,
    TaskAttachment,
    Notification,
    Client,
    ProjectFeedback,
)


class ClientSerializer(serializers.ModelSerializer):
    project_count = serializers.SerializerMethodField()

    def get_project_count(self, obj):
        return obj.projects.count()

    class Meta:
        model = Client
        fields = [
            "id",
            "name",
            "company",
            "email",
            "phone",
            "address",
            "is_active",
            "project_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "project_count",
            "created_at",
            "updated_at",
        ]


class ProjectSerializer(serializers.ModelSerializer):
    client_details = ClientSerializer(
        source="client",
        read_only=True,
    )

    project_manager_name = serializers.CharField(
        source="project_manager.get_full_name",
        read_only=True,
    )

    member_ids = serializers.PrimaryKeyRelatedField(
        source="members",
        many=True,
        read_only=True,
    )

    class Meta:
        model = Project
        fields = [
            "id",
            "name",
            "code",
            "description",
            "client",
            "client_details",
            "start_date",
            "deadline",
            "status",
            "progress",
            "project_manager",
            "project_manager_name",
            "members",
            "member_ids",
            "budget",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["progress", "created_at", "updated_at"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            data.pop("client_details", None)
            data.pop("budget", None)
            return data

        client_details = data.get("client_details")
        if (
            client_details
            and user.role not in CLIENT_CONTACT_ROLES
            and user.role != "CLIENT"
        ):
            for field in ("email", "phone", "address"):
                client_details[field] = None

        if (
            user.role not in {"FINANCE", "CLIENT"}
            and not can_manage_project(user, instance)
        ):
            data["budget"] = None
        return data


class MilestoneSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(
        source="project.name",
        read_only=True,
    )

    class Meta:
        model = Milestone
        fields = [
            "id",
            "project",
            "project_name",
            "name",
            "description",
            "start_date",
            "due_date",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        start_date = attrs.get(
            "start_date",
            getattr(self.instance, "start_date", None),
        )
        due_date = attrs.get(
            "due_date",
            getattr(self.instance, "due_date", None),
        )
        if start_date and due_date and start_date > due_date:
            raise serializers.ValidationError({
                "start_date": "Start date must be on or before the due date."
            })
        return attrs


class TaskSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(
        source="project.name",
        read_only=True,
    )

    milestone_name = serializers.CharField(
        source="milestone.name",
        read_only=True,
    )

    assigned_to_name = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = [
            "id",
            "project",
            "project_name",
            "milestone",
            "milestone_name",
            "title",
            "description",
            "assigned_to",
            "assigned_to_name",
            "created_by",
            "created_by_name",
            "status",
            "priority",
            "start_date",
            "due_date",
            "estimated_hours",
            "completed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "created_by",
            "completed_at",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        project = attrs.get("project", getattr(self.instance, "project", None))
        milestone = attrs.get(
            "milestone",
            getattr(self.instance, "milestone", None),
        )
        if milestone and project and milestone.project_id != project.id:
            raise serializers.ValidationError({
                "milestone": "Choose a milestone belonging to this project."
            })
        return attrs

    def get_assigned_to_name(self, obj):
        if not obj.assigned_to:
            return ""

        employee = getattr(
            obj.assigned_to,
            "employee_profile",
            None,
        )

        if employee:
            return (
                f"{employee.first_name} "
                f"{employee.last_name}"
            ).strip()

        return obj.assigned_to.username

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return ""

        employee = getattr(
            obj.created_by,
            "employee_profile",
            None,
        )

        if employee:
            return (
                f"{employee.first_name} "
                f"{employee.last_name}"
            ).strip()

        return obj.created_by.username


class RecurringTaskSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(
        source="project.name",
        read_only=True,
    )

    assigned_to_name = serializers.SerializerMethodField()

    class Meta:
        model = RecurringTask
        fields = [
            "id",
            "project",
            "project_name",
            "title",
            "description",
            "assigned_to",
            "assigned_to_name",
            "frequency",
            "next_run",
            "end_date",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "created_at",
            "updated_at",
        ]

    def get_assigned_to_name(self, obj):
        if not obj.assigned_to:
            return ""

        employee = getattr(
            obj.assigned_to,
            "employee_profile",
            None,
        )

        if employee:
            return (
                f"{employee.first_name} "
                f"{employee.last_name}"
            ).strip()

        return obj.assigned_to.username


class TaskChecklistItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskChecklistItem
        fields = [
            "id",
            "task",
            "title",
            "is_completed",
            "created_at",
        ]
        read_only_fields = [
            "created_at",
        ]


class TaskLabelSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskLabel
        fields = [
            "id",
            "name",
        ]


class TaskLabelAssignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskLabelAssignment
        fields = [
            "id",
            "task",
            "label",
        ]


class ProjectTeamMemberSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(
        source="user.id",
        read_only=True,
    )

    name = serializers.SerializerMethodField()

    class Meta:
        model = Employee
        fields = [
            "id",
            "user_id",
            "employee_code",
            "name",
        ]

    def get_name(self, obj):
        return f"{obj.first_name} {obj.last_name}".strip()


class TaskTimeEntrySerializer(serializers.ModelSerializer):
    task_title = serializers.CharField(
        source="task.title",
        read_only=True,
    )

    user_name = serializers.SerializerMethodField()
    can_edit = serializers.SerializerMethodField()

    class Meta:
        model = TaskTimeEntry
        fields = [
            "id",
            "task",
            "task_title",
            "user",
            "user_name",
            "can_edit",
            "date",
            "hours",
            "description",
            "created_at",
        ]
        read_only_fields = [
            "user",
            "created_at",
        ]

    def get_user_name(self, obj):
        employee = getattr(
            obj.user,
            "employee_profile",
            None,
        )

        if employee:
            return (
                f"{employee.first_name} "
                f"{employee.last_name}"
            ).strip()

        return obj.user.username

    def get_can_edit(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        user = request.user
        return (
            obj.user_id == user.id
            or user.role in {"MANAGER", "HR_ADMIN", "SUPER_ADMIN"}
            or obj.task.project.project_manager_id == user.id
        )

    def validate_hours(self, value):
        if value <= 0:
            raise serializers.ValidationError("Hours must be greater than zero.")
        return value


class TaskCommentSerializer(serializers.ModelSerializer):
    task_title = serializers.CharField(
        source="task.title",
        read_only=True,
    )

    user_name = serializers.SerializerMethodField()

    class Meta:
        model = TaskComment
        fields = [
            "id",
            "task",
            "task_title",
            "user",
            "user_name",
            "comment",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "user",
            "created_at",
            "updated_at",
        ]

    def get_user_name(self, obj):
        employee = getattr(
            obj.user,
            "employee_profile",
            None,
        )

        if employee:
            return (
                f"{employee.first_name} "
                f"{employee.last_name}"
            ).strip()

        return obj.user.username


class TaskCommentMentionSerializer(serializers.ModelSerializer):
    mentioned_user_name = serializers.SerializerMethodField()

    def get_mentioned_user_name(self, obj):
        return (
            obj.mentioned_user.get_full_name()
            or obj.mentioned_user.username
        )

    class Meta:
        model = TaskCommentMention
        fields = [
            "id",
            "comment",
            "mentioned_user",
            "mentioned_user_name",
            "created_at",
        ]
        read_only_fields = [
            "created_at",
        ]


class TaskAttachmentSerializer(serializers.ModelSerializer):
    task_title = serializers.CharField(
        source="task.title",
        read_only=True,
    )

    uploaded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = TaskAttachment
        fields = [
            "id",
            "task",
            "task_title",
            "uploaded_by",
            "uploaded_by_name",
            "file",
            "original_name",
            "file_size",
            "uploaded_at",
        ]
        read_only_fields = [
            "uploaded_by",
            "original_name",
            "file_size",
            "uploaded_at",
        ]

    def get_uploaded_by_name(self, obj):
        employee = getattr(
            obj.uploaded_by,
            "employee_profile",
            None,
        )

        if employee:
            return (
                f"{employee.first_name} "
                f"{employee.last_name}"
            ).strip()

        return obj.uploaded_by.username


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = [
            "id",
            "recipient",
            "notification_type",
            "title",
            "message",
            "task",
            "comment",
            "is_read",
            "created_at",
        ]
        read_only_fields = [
            "recipient",
            "created_at",
        ]


class ProjectFeedbackSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(
        source="client.name",
        read_only=True,
    )
    project_name = serializers.CharField(
        source="project.name",
        read_only=True,
    )

    class Meta:
        model = ProjectFeedback
        fields = [
            "id",
            "project",
            "project_name",
            "client",
            "client_name",
            "rating",
            "comment",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "client",
            "client_name",
            "created_at",
            "updated_at",
        ]

    def validate_rating(self, value):
        if value is not None and not 1 <= value <= 5:
            raise serializers.ValidationError(
                "Rating must be between 1 and 5."
            )
        return value

    def validate(self, attrs):
        request = self.context.get("request")

        if request and request.user.role == "CLIENT":
            client = getattr(
                request.user,
                "client_profile",
                None,
            )

            project = attrs.get(
                "project",
                getattr(self.instance, "project", None),
            )
            if not client:
                raise serializers.ValidationError({
                    "detail": "Client profile not found."
                })
            if project and project.client_id != client.id:
                raise serializers.ValidationError({
                    "project": "You can only provide feedback for your own projects."
                })
            if self.instance and project and project.id != self.instance.project_id:
                raise serializers.ValidationError({
                    "project": "Feedback cannot be moved to another project."
                })
            if project:
                existing_feedback = ProjectFeedback.objects.filter(
                    client=client,
                    project=project,
                )
                if self.instance:
                    existing_feedback = existing_feedback.exclude(
                        pk=self.instance.pk
                    )
                if existing_feedback.exists():
                    raise serializers.ValidationError({
                        "detail": "You have already submitted feedback for this project."
                    })

        return attrs

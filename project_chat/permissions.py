from rest_framework.permissions import BasePermission

from .models import ProjectChatParticipant


INTERNAL_CHAT_ROLES = {
    "SUPER_ADMIN",
    "HR_ADMIN",
    "MANAGER",
    "EMPLOYEE",
    "FINANCE",
    "RECRUITER",
}


def is_internal_chat_user(user):
    return bool(
        user
        and user.is_authenticated
        and getattr(user, "role", None) in INTERNAL_CHAT_ROLES
    )


def is_project_chat_participant(user, conversation):
    if not is_internal_chat_user(user):
        return False

    return ProjectChatParticipant.objects.filter(
        conversation=conversation,
        user=user,
    ).exists()


class IsInternalProjectChatUser(BasePermission):
    """Allow authenticated internal staff, never client accounts."""

    def has_permission(self, request, view):
        return is_internal_chat_user(request.user)


class IsProjectChatParticipant(BasePermission):
    """Allow access only to participants of the relevant project chat."""

    def has_permission(self, request, view):
        return is_internal_chat_user(request.user)

    def has_object_permission(self, request, view, obj):
        conversation = getattr(obj, "conversation", obj)

        return is_project_chat_participant(
            request.user,
            conversation,
        )
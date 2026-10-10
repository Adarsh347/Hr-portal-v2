
from rest_framework.permissions import BasePermission

from .models import ChatConversationParticipant, ClientChatPermission


INTERNAL_CHAT_ROLES = {
    "SUPER_ADMIN",
    "HR_ADMIN",
    "MANAGER",
    "EMPLOYEE",
    "FINANCE",
    "RECRUITER",
}


def is_client(user):
    return bool(
        user
        and user.is_authenticated
        and user.role == "CLIENT"
    )


def is_internal_chat_user(user):
    return bool(
        user
        and user.is_authenticated
        and user.role in INTERNAL_CHAT_ROLES
    )


def get_chat_permission(user):
    if not is_internal_chat_user(user):
        return None

    if user.role == "SUPER_ADMIN":
        return None

    return ClientChatPermission.objects.filter(
        role=user.role
    ).first()


def can_start_client_conversation(user):
    if not is_internal_chat_user(user):
        return False

    if user.role == "SUPER_ADMIN":
        return True

    permission = get_chat_permission(user)

    return bool(
        permission and permission.can_start_conversations
    )


def can_message_clients(user):
    if not is_internal_chat_user(user):
        return False

    if user.role == "SUPER_ADMIN":
        return True

    permission = get_chat_permission(user)

    return bool(
        permission and permission.can_message_clients
    )


def can_view_shared_inbox(user):
    return bool(
        user
        and user.is_authenticated
        and user.role in {"SUPER_ADMIN", "HR_ADMIN"}
    )


def can_access_conversation(user, conversation):
    if not user or not user.is_authenticated:
        return False

    if is_client(user):
        return conversation.client.user_id == user.id

    return ChatConversationParticipant.objects.filter(
        conversation=conversation,
        user=user,
    ).exists()


class IsChatUser(BasePermission):
    def has_permission(self, request, view):
        user = request.user

        return bool(
            user
            and user.is_authenticated
            and (
                user.role == "CLIENT"
                or user.role in INTERNAL_CHAT_ROLES
            )
        )

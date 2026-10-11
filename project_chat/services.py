
from django.db import transaction

from .models import ProjectChatConversation, ProjectChatParticipant


INTERNAL_ROLES = {
    "SUPER_ADMIN",
    "HR_ADMIN",
    "MANAGER",
    "EMPLOYEE",
    "FINANCE",
    "RECRUITER",
}


@transaction.atomic
def sync_project_chat_members(project, created_by=None, include_creator=False):
    """
    Create the project chat if needed and synchronize its participants.

    The creator is added only when include_creator=True, normally
    during initial project creation.
    """
    conversation, _ = ProjectChatConversation.objects.get_or_create(
        project=project,
        defaults={"created_by": created_by},
    )

    desired_users = set(project.members.all())

    if project.project_manager_id:
        desired_users.add(project.project_manager)

    if (
        include_creator
        and created_by
        and created_by.is_authenticated
        and created_by.role in {"SUPER_ADMIN", "HR_ADMIN"}
    ):
        desired_users.add(created_by)

    desired_users = {
        user
        for user in desired_users
        if user.is_active and user.role in INTERNAL_ROLES
    }

    existing_ids = set(
        conversation.participant_links.values_list("user_id", flat=True)
    )
    desired_ids = {user.pk for user in desired_users}

    # Remove users who are no longer on the project.
    conversation.participant_links.exclude(
        user_id__in=desired_ids
    ).delete()

    # Add new participants without duplicating existing ones.
    new_participants = [
        ProjectChatParticipant(conversation=conversation, user=user)
        for user in desired_users
        if user.pk not in existing_ids
    ]

    if new_participants:
        ProjectChatParticipant.objects.bulk_create(new_participants)

    return conversation

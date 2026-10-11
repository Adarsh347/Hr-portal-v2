from django.conf import settings
from django.db import models


class ProjectChatConversation(models.Model):
    """One dedicated group chat for each project."""

    project = models.OneToOneField(
        "projects.Project",
        on_delete=models.CASCADE,
        related_name="team_chat",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_project_chats",
    )
    participants = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        through="ProjectChatParticipant",
        related_name="project_chat_conversations",
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return f"Project Chat: {self.project.name}"


class ProjectChatParticipant(models.Model):
    """Users who are allowed to access a project chat."""

    conversation = models.ForeignKey(
        ProjectChatConversation,
        on_delete=models.CASCADE,
        related_name="participant_links",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="project_chat_participations",
    )
    can_send_messages = models.BooleanField(default=True)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["conversation", "user"],
                name="unique_project_chat_participant",
            )
        ]
        ordering = ["joined_at"]

    def __str__(self):
        return f"{self.user} in project chat #{self.conversation_id}"


class ProjectChatMessage(models.Model):
    """Text messages and optional attachments in a project chat."""

    conversation = models.ForeignKey(
        ProjectChatConversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="project_chat_messages",
    )
    body = models.TextField(max_length=5000, blank=True)
    attachment = models.FileField(
        upload_to="project_chat_attachments/",
        blank=True,
        null=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.sender} - Project chat #{self.conversation_id}"
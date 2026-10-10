from django.conf import settings
from django.db import models


class ChatConversation(models.Model):
    client = models.ForeignKey(
        "projects.Client",
        on_delete=models.CASCADE,
        related_name="chat_conversations",
    )
    participants = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        through="ChatConversationParticipant",
        related_name="client_chat_conversations",
        blank=True,
    )
    subject = models.CharField(max_length=200, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return f"Chat #{self.pk} - {self.client}"


class ChatConversationParticipant(models.Model):
    conversation = models.ForeignKey(
        ChatConversation,
        on_delete=models.CASCADE,
        related_name="participant_links",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="client_chat_participations",
    )
    can_send_messages = models.BooleanField(default=True)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["conversation", "user"],
                name="unique_chat_conversation_participant",
            )
        ]
        ordering = ["joined_at"]

    def __str__(self):
        return f"{self.user} in conversation #{self.conversation_id}"



class ChatMessage(models.Model):
    conversation = models.ForeignKey(
        ChatConversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="client_chat_messages",
    )
    body = models.TextField(max_length=5000, blank=True)
    attachment = models.FileField(
        upload_to="chat_attachments/",
        blank=True,
        null=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.sender} - {self.created_at}"


class ClientChatPermission(models.Model):
    """
    Controls which internal team roles may start client conversations.
    Individual conversation participation is controlled separately.
    """

    role = models.CharField(max_length=20, unique=True)
    can_start_conversations = models.BooleanField(default=False)
    can_message_clients = models.BooleanField(default=False)

    class Meta:
        ordering = ["role"]

    def __str__(self):
        return self.role


class ClientChatPresence(models.Model):
    """
    Records the last activity of a client account.
    Online status is calculated from recent authenticated activity.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="client_chat_presence",
    )
    last_seen_at = models.DateTimeField()

    def __str__(self):
        return f"Presence for {self.user}"
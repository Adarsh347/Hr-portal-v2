from rest_framework import serializers

from .models import (
    ProjectChatConversation,
    ProjectChatParticipant,
    ProjectChatMessage,
)


class ProjectChatParticipantSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    name = serializers.SerializerMethodField()

    class Meta:
        model = ProjectChatParticipant
        fields = [
            "id",
            "user_id",
            "email",
            "name",
            "can_send_messages",
            "joined_at",
        ]

    def get_name(self, obj):
        return obj.user.get_full_name() or obj.user.email


class ProjectChatMessageSerializer(serializers.ModelSerializer):
    sender_email = serializers.EmailField(
        source="sender.email",
        read_only=True,
    )
    sender_name = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    attachment_url = serializers.SerializerMethodField()

    class Meta:
        model = ProjectChatMessage
        fields = [
            "id",
            "conversation",
            "sender",
            "sender_email",
            "sender_name",
            "is_mine",
            "body",
            "attachment",
            "attachment_url",
            "created_at",
            "read_at",
        ]
        read_only_fields = [
            "id",
            "conversation",
            "sender",
            "sender_email",
            "sender_name",
            "is_mine",
            "attachment_url",
            "created_at",
            "read_at",
        ]

    def get_sender_name(self, obj):
        return obj.sender.get_full_name() or obj.sender.email

    def get_is_mine(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.sender_id == request.user.id)

    def get_attachment_url(self, obj):
        if not obj.attachment:
            return None

        request = self.context.get("request")
        url = obj.attachment.url

        return request.build_absolute_uri(url) if request else url

    def validate(self, attrs):
        body = attrs.get("body", "").strip()
        attachment = attrs.get("attachment")

        if not body and not attachment:
            raise serializers.ValidationError(
                "A message must contain text or an attachment."
            )

        if attachment and attachment.size > 10 * 1024 * 1024:
            raise serializers.ValidationError(
                "Attachments cannot exceed 10 MB."
            )

        return attrs


class ProjectChatConversationSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(
        source="project.name",
        read_only=True,
    )
    project_code = serializers.CharField(
        source="project.code",
        read_only=True,
    )
    participants = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = ProjectChatConversation
        fields = [
            "id",
            "project",
            "project_name",
            "project_code",
            "created_by",
            "participants",
            "last_message",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_participants(self, obj):
        participants = obj.participant_links.select_related("user").all()
        return ProjectChatParticipantSerializer(
            participants,
            many=True,
            context=self.context,
        ).data

    def get_last_message(self, obj):
        message = obj.messages.select_related("sender").order_by("-created_at").first()

        if not message:
            return None

        return ProjectChatMessageSerializer(
            message,
            context=self.context,
        ).data
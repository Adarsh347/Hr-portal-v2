from rest_framework import serializers

from .models import (
    ChatConversation,
    ChatMessage,
    ChatConversationParticipant,
)


class ChatParticipantSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    name = serializers.SerializerMethodField()

    class Meta:
        model = ChatConversationParticipant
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



class ChatMessageSerializer(serializers.ModelSerializer):
    sender_email = serializers.EmailField(
        source="sender.email",
        read_only=True,
    )
    sender_name = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    attachment_url = serializers.SerializerMethodField()

    class Meta:
        model = ChatMessage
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
        return bool(
            request
            and request.user.is_authenticated
            and obj.sender_id == request.user.id
        )

    def get_attachment_url(self, obj):
        if not obj.attachment:
            return None

        request = self.context.get("request")
        url = obj.attachment.url

        if request:
            return request.build_absolute_uri(url)

        return url


class ChatConversationSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    client_company = serializers.CharField(source="client.company", read_only=True)
    client_user_id = serializers.IntegerField(source="client.user_id", read_only=True)
    participants = ChatParticipantSerializer(
        source="participant_links",
        many=True,
        read_only=True,
    )
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()

    class Meta:
        model = ChatConversation
        fields = [
            "id",
            "client",
            "client_name",
            "client_company",
            "client_user_id",
            "subject",
            "is_active",
            "participants",
            "last_message",
            "unread_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_last_message(self, obj):
        message = obj.messages.order_by("-created_at").first()
        if not message:
            return None
        return ChatMessageSerializer(message, context=self.context).data

    def get_unread_count(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return 0
        return obj.messages.exclude(sender=request.user).filter(read_at__isnull=True).count()
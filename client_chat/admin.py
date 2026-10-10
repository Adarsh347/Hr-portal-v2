from django.contrib import admin

from .models import (
    ChatConversation,
    ChatConversationParticipant,
    ChatMessage,
    ClientChatPermission,
    ClientChatPresence,
)


class ChatConversationParticipantInline(admin.TabularInline):
    model = ChatConversationParticipant
    extra = 0


@admin.register(ChatConversation)
class ChatConversationAdmin(admin.ModelAdmin):
    list_display = ("id", "client", "subject", "is_active", "updated_at")
    list_filter = ("is_active", "created_at")
    search_fields = ("client__name", "subject")
    inlines = [ChatConversationParticipantInline]


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    list_display = ("id", "conversation", "sender", "created_at", "read_at")
    list_filter = ("created_at", "read_at")
    search_fields = ("body", "sender__email")


@admin.register(ClientChatPermission)
class ClientChatPermissionAdmin(admin.ModelAdmin):
    list_display = ("role", "can_start_conversations", "can_message_clients")
    list_editable = ("can_start_conversations", "can_message_clients")


@admin.register(ClientChatPresence)
class ClientChatPresenceAdmin(admin.ModelAdmin):
    list_display = ("user", "last_seen_at")
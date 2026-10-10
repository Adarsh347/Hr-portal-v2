
from django.urls import path

from .views import (
    ChatConversationDetailView,
    ChatConversationListCreateView,
    ChatConversationParticipantsView,
    ChatMessageListCreateView,
    ChatMessageReadView,
    ClientChatPermissionsView,
    ClientChatPresenceView,
)

urlpatterns = [
    path(
        "conversations/",
        ChatConversationListCreateView.as_view(),
        name="chat-conversation-list-create",
    ),
    path(
        "conversations/<int:pk>/",
        ChatConversationDetailView.as_view(),
        name="chat-conversation-detail",
    ),
    path(
        "conversations/<int:conversation_id>/participants/",
        ChatConversationParticipantsView.as_view(),
        name="chat-conversation-participants",
    ),
    path(
        "conversations/<int:conversation_id>/messages/",
        ChatMessageListCreateView.as_view(),
        name="chat-message-list-create",
    ),
    path(
        "conversations/<int:conversation_id>/read/",
        ChatMessageReadView.as_view(),
        name="chat-message-read",
    ),
    path(
        "presence/",
        ClientChatPresenceView.as_view(),
        name="client-chat-presence",
    ),
    path(
        "permissions/",
        ClientChatPermissionsView.as_view(),
        name="client-chat-permissions",
    ),
]

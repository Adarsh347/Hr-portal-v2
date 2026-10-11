from django.urls import path

from .views import (
    ProjectChatConversationListView,
    ProjectChatMessageListCreateView,
    ProjectChatMarkReadView,
)

urlpatterns = [
    path(
        "conversations/",
        ProjectChatConversationListView.as_view(),
        name="project-chat-conversations",
    ),
    path(
        "conversations/<int:conversation_id>/messages/",
        ProjectChatMessageListCreateView.as_view(),
        name="project-chat-messages",
    ),
    path(
        "conversations/<int:conversation_id>/read/",
        ProjectChatMarkReadView.as_view(),
        name="project-chat-mark-read",
    ),
]
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import JSONParser, FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    ProjectChatConversation,
    ProjectChatParticipant,
    ProjectChatMessage,
)
from .permissions import is_internal_chat_user
from .serializers import (
    ProjectChatConversationSerializer,
    ProjectChatMessageSerializer,
)


def get_user_conversation(user, conversation_id):
    if not is_internal_chat_user(user):
        raise PermissionDenied("Internal project chat access only.")

    return get_object_or_404(
        ProjectChatConversation.objects.select_related("project"),
        pk=conversation_id,
        participant_links__user=user,
    )


class ProjectChatConversationListView(generics.ListAPIView):
    serializer_class = ProjectChatConversationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user

        if not is_internal_chat_user(user):
            raise PermissionDenied("Internal project chat access only.")

        return (
            ProjectChatConversation.objects
            .filter(participant_links__user=user)
            .select_related("project", "created_by")
            .prefetch_related("participant_links__user")
            .distinct()
            .order_by("-updated_at")
        )


class ProjectChatMessageListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get(self, request, conversation_id):
        conversation = get_user_conversation(
            request.user,
            conversation_id,
        )

        messages = (
            conversation.messages
            .select_related("sender")
            .order_by("created_at")
        )

        serializer = ProjectChatMessageSerializer(
            messages,
            many=True,
            context={"request": request},
        )
        return Response(serializer.data)

    def post(self, request, conversation_id):
        conversation = get_user_conversation(
            request.user,
            conversation_id,
        )

        participant = get_object_or_404(
            ProjectChatParticipant,
            conversation=conversation,
            user=request.user,
        )

        if not participant.can_send_messages:
            raise PermissionDenied("You cannot send messages in this chat.")

        serializer = ProjectChatMessageSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            serializer.save(
                conversation=conversation,
                sender=request.user,
            )
            conversation.updated_at = timezone.now()
            conversation.save(update_fields=["updated_at"])

        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED,
        )


class ProjectChatMarkReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, conversation_id):
        conversation = get_user_conversation(
            request.user,
            conversation_id,
        )

        now = timezone.now()

        updated_count = conversation.messages.exclude(
            sender=request.user,
        ).filter(
            read_at__isnull=True,
        ).update(read_at=now)

        return Response({
            "detail": "Messages marked as read.",
            "updated_count": updated_count,
        })
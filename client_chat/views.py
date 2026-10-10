
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from projects.models import Client

from .models import (
    ChatConversation,
    ChatConversationParticipant,
    ChatMessage,
    ClientChatPermission,
    ClientChatPresence,
)
from .permissions import (
    IsChatUser,
    can_access_conversation,
    can_message_clients,
    can_start_client_conversation,
    can_view_shared_inbox,
    is_client,
)
from .serializers import (
    ChatConversationSerializer,
    ChatMessageSerializer,
)


HR_ROLES = {"SUPER_ADMIN", "HR_ADMIN"}
ASSIGNABLE_ROLES = {
    "SUPER_ADMIN",
    "HR_ADMIN",
    "MANAGER",
    "EMPLOYEE",
    "FINANCE",
    "RECRUITER",
}


def is_hr_admin(user):
    return (
        user.is_authenticated
        and user.role in HR_ROLES
    )


def get_conversation_for_user(user, conversation_id):
    conversation = get_object_or_404(
        ChatConversation.objects.select_related(
            "client",
            "client__user",
        ),
        pk=conversation_id,
        is_active=True,
    )

    # HR/Admin can oversee all conversations.
    if is_hr_admin(user):
        return conversation

    # Clients can access only their own conversations.
    if is_client(user):
        if not can_access_conversation(user, conversation):
            raise PermissionDenied(
                "You do not have access to this conversation."
            )
        return conversation

    # All other staff must be assigned to this conversation.
    if not can_access_conversation(user, conversation):
        raise PermissionDenied(
            "HR must assign you to this conversation before you can access it."
        )

    return conversation


class ChatConversationListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsChatUser]

    def get(self, request):
        user = request.user

        if is_client(user):
            client = get_object_or_404(
                Client,
                user=user,
                is_active=True,
            )

            conversations = ChatConversation.objects.filter(
                client=client,
                is_active=True,
            )

        elif is_hr_admin(user):
            # HR/Admin can oversee every active conversation.
            conversations = ChatConversation.objects.filter(
                is_active=True,
            )

        else:
            # Other staff see only conversations assigned to them.
            conversations = ChatConversation.objects.filter(
                participant_links__user=user,
                is_active=True,
            )

        conversations = (
            conversations
            .select_related("client", "client__user")
            .prefetch_related(
                "participant_links",
                "participant_links__user",
            )
            .order_by("-updated_at", "-id")
            .distinct()
        )

        return Response(
            ChatConversationSerializer(
                conversations,
                many=True,
                context={"request": request},
            ).data
        )

    @transaction.atomic
    def post(self, request):
        user = request.user

        if is_client(user):
            client = get_object_or_404(
                Client,
                user=user,
                is_active=True,
            )
        else:
            # Only HR/Admin can open or create a client conversation.
            # Other staff must wait for HR to assign them.
            if not is_hr_admin(user):
                raise PermissionDenied(
                    "Only HR admins and super admins can open client "
                    "conversations. Ask HR to assign you to one."
                )

            if not can_start_client_conversation(user):
                raise PermissionDenied(
                    "You are not allowed to open client conversations."
                )

            client_id = request.data.get("client")

            if not client_id:
                raise ValidationError({
                    "client": "This field is required."
                })

            client = get_object_or_404(
                Client,
                pk=client_id,
                is_active=True,
            )

        conversation = (
            ChatConversation.objects
            .select_for_update()
            .filter(
                client=client,
                is_active=True,
            )
            .order_by("created_at", "id")
            .first()
        )

        created = conversation is None

        if created:
            conversation = ChatConversation.objects.create(
                client=client,
                subject="",
            )

        # Ensure the client is a participant.
        if client.user_id:
            ChatConversationParticipant.objects.get_or_create(
                conversation=conversation,
                user=client.user,
                defaults={"can_send_messages": True},
            )

        # Only HR/Admin is automatically included when opening a chat.
        # Employees and other staff are assigned using the participants API.
        if is_hr_admin(user):
            ChatConversationParticipant.objects.get_or_create(
                conversation=conversation,
                user=user,
                defaults={"can_send_messages": True},
            )

        # A client opening their own chat is also ensured as a participant.
        elif is_client(user):
            ChatConversationParticipant.objects.get_or_create(
                conversation=conversation,
                user=user,
                defaults={"can_send_messages": True},
            )

        return Response(
            ChatConversationSerializer(
                conversation,
                context={"request": request},
            ).data,
            status=(
                status.HTTP_201_CREATED
                if created
                else status.HTTP_200_OK
            ),
        )


class ChatConversationDetailView(APIView):
    permission_classes = [IsAuthenticated, IsChatUser]

    def get(self, request, pk):
        conversation = get_conversation_for_user(
            request.user,
            pk,
        )

        return Response(
            ChatConversationSerializer(
                conversation,
                context={"request": request},
            ).data
        )


class ChatConversationParticipantsView(APIView):
    permission_classes = [IsAuthenticated, IsChatUser]

    def check_hr_access(self, user):
        if not is_hr_admin(user):
            raise PermissionDenied(
                "Only HR admins and super admins can manage participants."
            )

    def get(self, request, conversation_id):
        self.check_hr_access(request.user)

        conversation = get_object_or_404(
            ChatConversation.objects.prefetch_related(
                "participant_links",
                "participant_links__user",
            ),
            pk=conversation_id,
            is_active=True,
        )

        User = get_user_model()

        users = User.objects.filter(
            is_active=True,
            role__in=ASSIGNABLE_ROLES,
        ).order_by("email")

        eligible_users = [
            user
            for user in users
            if user.role in HR_ROLES or can_message_clients(user)
        ]

        current_links = {
            link.user_id: link
            for link in conversation.participant_links.all()
        }

        return Response({
            "participants": [
                {
                    "user_id": link.user_id,
                    "name": (
                        link.user.get_full_name()
                        or link.user.email
                    ),
                    "email": link.user.email,
                    "role": link.user.role,
                    "can_send_messages": link.can_send_messages,
                }
                for link in current_links.values()
                if link.user.role != "CLIENT"
            ],
            "eligible_users": [
                {
                    "id": user.id,
                    "name": (
                        user.get_full_name()
                        or user.email
                    ),
                    "email": user.email,
                    "role": user.role,
                    "assigned": user.id in current_links,
                    "can_send_messages": (
                        current_links[user.id].can_send_messages
                        if user.id in current_links
                        else True
                    ),
                }
                for user in eligible_users
            ],
        })

    @transaction.atomic
    def put(self, request, conversation_id):
        self.check_hr_access(request.user)

        conversation = get_object_or_404(
            ChatConversation.objects.select_for_update(),
            pk=conversation_id,
            is_active=True,
        )

        user_ids = request.data.get("user_ids", [])

        if not isinstance(user_ids, list):
            raise ValidationError({
                "user_ids": "Provide a list of user IDs."
            })

        try:
            user_ids = list({
                int(user_id)
                for user_id in user_ids
            })
        except (TypeError, ValueError):
            raise ValidationError({
                "user_ids": "Every user ID must be an integer."
            })

        User = get_user_model()

        selected_users = list(
            User.objects.filter(
                id__in=user_ids,
                is_active=True,
                role__in=ASSIGNABLE_ROLES,
            )
        )

        if len(selected_users) != len(user_ids):
            raise ValidationError({
                "user_ids": (
                    "One or more selected users are invalid or inactive."
                )
            })

        for user in selected_users:
            if (
                user.role not in HR_ROLES
                and not can_message_clients(user)
            ):
                raise ValidationError({
                    "user_ids": (
                        f"{user.email} does not have permission "
                        "to message clients."
                    )
                })

        # Remove staff who are no longer selected.
        # The client participant is preserved.
        current_staff_links = (
            ChatConversationParticipant.objects
            .filter(conversation=conversation)
            .exclude(user__role="CLIENT")
        )

        current_staff_links.exclude(
            user_id__in=user_ids,
        ).delete()

        # Add selected staff without duplicating existing participants.
        for user in selected_users:
            ChatConversationParticipant.objects.get_or_create(
                conversation=conversation,
                user=user,
                defaults={"can_send_messages": True},
            )

        return Response({
            "detail": "Conversation participants updated.",
            "user_ids": user_ids,
        })


class ChatMessageListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsChatUser]

    def get(self, request, conversation_id):
        conversation = get_conversation_for_user(
            request.user,
            conversation_id,
        )

        messages = (
            conversation.messages
            .select_related("sender")
            .all()
        )

        # Mark incoming messages as read.
        messages.filter(
            read_at__isnull=True,
        ).exclude(
            sender=request.user,
        ).update(read_at=timezone.now())

        return Response(
            ChatMessageSerializer(
                messages,
                many=True,
                context={"request": request},
            ).data
        )

    def post(self, request, conversation_id):
        conversation = get_conversation_for_user(
            request.user,
            conversation_id,
        )

        user = request.user
        body = request.data.get("body", "")
        attachment = request.FILES.get("attachment")

        if not isinstance(body, str):
            raise ValidationError({
                "body": "Message must be text."
            })

        body = body.strip()

        if not body and not attachment:
            raise ValidationError({
                "body": "Enter a message or attach a file."
            })

        if len(body) > 5000:
            raise ValidationError({
                "body": "Message cannot exceed 5000 characters."
            })

        if attachment and attachment.size > 10 * 1024 * 1024:
            raise ValidationError({
                "attachment": "Attachments must be 10 MB or smaller."
            })

        if is_client(user):
            # Clients can reply only if they are a participant.
            if not ChatConversationParticipant.objects.filter(
                conversation=conversation,
                user=user,
                can_send_messages=True,
            ).exists():
                raise PermissionDenied(
                    "You cannot send messages in this conversation."
                )

        else:
            # Staff need both role permission and conversation membership.
            if not can_message_clients(user):
                raise PermissionDenied(
                    "You are not permitted to message clients."
                )

            participant = ChatConversationParticipant.objects.filter(
                conversation=conversation,
                user=user,
                can_send_messages=True,
            ).exists()

            if not participant:
                raise PermissionDenied(
                    "HR must assign you to this conversation before you can reply."
                )

        message_kwargs = {
            "conversation": conversation,
            "sender": user,
            "body": body,
        }

        # Preserve the existing attachment behavior if the model supports it.
        if attachment:
            message_kwargs["attachment"] = attachment

        message = ChatMessage.objects.create(**message_kwargs)

        conversation.updated_at = timezone.now()
        conversation.save(update_fields=["updated_at"])

        return Response(
            ChatMessageSerializer(
                message,
                context={"request": request},
            ).data,
            status=status.HTTP_201_CREATED,
        )


class ChatMessageReadView(APIView):
    permission_classes = [IsAuthenticated, IsChatUser]

    def post(self, request, conversation_id):
        conversation = get_conversation_for_user(
            request.user,
            conversation_id,
        )

        updated = conversation.messages.filter(
            read_at__isnull=True,
        ).exclude(
            sender=request.user,
        ).update(read_at=timezone.now())

        return Response({"marked_read": updated})


class ClientChatPresenceView(APIView):
    permission_classes = [IsAuthenticated, IsChatUser]

    def post(self, request):
        if not is_client(request.user):
            raise PermissionDenied(
                "Only client accounts can update client presence."
            )

        now = timezone.now()

        ClientChatPresence.objects.update_or_create(
            user=request.user,
            defaults={"last_seen_at": now},
        )

        return Response({
            "last_seen_at": now,
            "online": True,
        })

    def get(self, request):
        user = request.user

        if is_client(user):
            now = timezone.now()

            ClientChatPresence.objects.update_or_create(
                user=user,
                defaults={"last_seen_at": now},
            )

            return Response({
                "online": True,
                "last_seen_at": now,
            })

        if not is_hr_admin(user):
            raise PermissionDenied(
                "Only HR admins and super admins can view client presence."
            )

        client_id = request.query_params.get("client")

        if not client_id:
            raise ValidationError({
                "client": "Specify a client ID."
            })

        client = get_object_or_404(
            Client,
            pk=client_id,
            is_active=True,
        )

        if not client.user_id:
            return Response({
                "online": False,
                "last_seen_at": None,
            })

        presence = ClientChatPresence.objects.filter(
            user=client.user,
        ).first()

        if not presence:
            return Response({
                "online": False,
                "last_seen_at": None,
            })

        online = presence.last_seen_at >= (
            timezone.now() - timedelta(minutes=2)
        )

        return Response({
            "online": online,
            "last_seen_at": presence.last_seen_at,
        })


class ClientChatPermissionsView(APIView):
    permission_classes = [IsAuthenticated, IsChatUser]

    def get(self, request):
        if not is_hr_admin(request.user):
            raise PermissionDenied(
                "Only HR admins and super admins can view chat permissions."
            )

        permissions = ClientChatPermission.objects.all().values(
            "id",
            "role",
            "can_start_conversations",
            "can_message_clients",
        )

        return Response(list(permissions))

    @transaction.atomic
    def post(self, request):
        if not is_hr_admin(request.user):
            raise PermissionDenied(
                "Only HR admins and super admins can update chat permissions."
            )

        role = request.data.get("role")

        if role not in {
            "HR_ADMIN",
            "MANAGER",
            "EMPLOYEE",
            "FINANCE",
            "RECRUITER",
        }:
            raise ValidationError({
                "role": "Unsupported internal role."
            })

        start_value = request.data.get(
            "can_start_conversations",
            False,
        )
        message_value = request.data.get(
            "can_message_clients",
            False,
        )

        if not isinstance(start_value, bool):
            raise ValidationError({
                "can_start_conversations": "Must be true or false."
            })

        if not isinstance(message_value, bool):
            raise ValidationError({
                "can_message_clients": "Must be true or false."
            })

        permission, _ = ClientChatPermission.objects.update_or_create(
            role=role,
            defaults={
                "can_start_conversations": start_value,
                "can_message_clients": message_value,
            },
        )

        return Response({
            "id": permission.id,
            "role": permission.role,
            "can_start_conversations": (
                permission.can_start_conversations
            ),
            "can_message_clients": (
                permission.can_message_clients
            ),
        })

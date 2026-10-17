from datetime import timedelta

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from accounts.models import User
from projects.models import Notification

from events.models import Event, EventParticipant, EventReminderSent


class EventReminderCommandTests(TestCase):
    def test_sends_once_to_organizer_and_non_declined_invitees(self):
        organizer = User.objects.create_user(
            username="reminder_owner",
            email="reminder-owner@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        accepted = User.objects.create_user(
            username="reminder_accepted",
            email="reminder-accepted@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        declined = User.objects.create_user(
            username="reminder_declined",
            email="reminder-declined@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        start = timezone.now() + timedelta(seconds=30)
        event = Event.objects.create(
            organizer=organizer,
            title="Reminder check",
            start_at=start,
            end_at=start + timedelta(hours=1),
            reminder_minutes=1,
            visibility=Event.Visibility.SHARED,
        )
        EventParticipant.objects.create(
            event=event,
            user=accepted,
            status=EventParticipant.Status.ACCEPTED,
        )
        EventParticipant.objects.create(
            event=event,
            user=declined,
            status=EventParticipant.Status.DECLINED,
        )

        call_command("send_event_reminders")
        call_command("send_event_reminders")

        self.assertEqual(EventReminderSent.objects.filter(event=event).count(), 2)
        self.assertEqual(
            Notification.objects.filter(title="Event reminder").count(),
            2,
        )
        self.assertFalse(
            Notification.objects.filter(recipient=declined, title="Event reminder").exists()
        )
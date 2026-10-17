from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from events.models import Event, EventParticipant, EventReminderSent
from projects.models import Notification


class Command(BaseCommand):
    help = "Create due event reminder notifications for organizers and invitees."

    def handle(self, *args, **options):
        now = timezone.now()
        cutoff = now + timedelta(days=7, minutes=1)
        events = Event.objects.filter(
            is_cancelled=False,
            reminder_minutes__isnull=False,
            start_at__gte=now,
            start_at__lte=cutoff,
        ).select_related("organizer").prefetch_related("participants")
        sent_count = 0

        for event in events.iterator(chunk_size=200):
            reminder_at = event.start_at - timedelta(minutes=event.reminder_minutes)
            if reminder_at > now or reminder_at < now - timedelta(minutes=1):
                continue

            recipients = {event.organizer_id}
            recipients.update(
                participant.user_id
                for participant in event.participants.all()
                if participant.status != EventParticipant.Status.DECLINED
            )
            for recipient_id in recipients:
                with transaction.atomic():
                    delivery, created = EventReminderSent.objects.get_or_create(
                        event=event,
                        user_id=recipient_id,
                    )
                    if not created:
                        continue
                    Notification.objects.create(
                        recipient_id=recipient_id,
                        notification_type=Notification.NotificationType.SYSTEM,
                        title="Event reminder",
                        message=event.title,
                    )
                    sent_count += 1

        self.stdout.write(self.style.SUCCESS(f"Created {sent_count} event reminder(s)."))
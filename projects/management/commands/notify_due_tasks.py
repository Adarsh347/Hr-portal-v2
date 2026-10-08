from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from projects.models import Task, Notification


class Command(BaseCommand):
    help = "Create notifications for due and overdue tasks."

    def handle(self, *args, **options):
        today = timezone.localdate()
        tomorrow = today + timedelta(days=1)

        tasks = Task.objects.filter(
            due_date__isnull=False,
            assigned_to__isnull=False,
        ).exclude(
            status__in=[
                Task.Status.COMPLETED,
                Task.Status.CANCELLED,
            ]
        ).select_related(
            "assigned_to",
        )

        created_count = 0

        for task in tasks:
            notification_title = None
            notification_message = None

            # Task is due tomorrow
            if task.due_date == tomorrow:
                notification_title = "Task due tomorrow"
                notification_message = (
                    f'The task "{task.title}" is due tomorrow.'
                )

            # Task is overdue
            elif task.due_date < today:
                notification_title = "Task overdue"
                notification_message = (
                    f'The task "{task.title}" is overdue. '
                    f'Its due date was {task.due_date}.'
                )

            if not notification_title:
                continue

            notification_exists = Notification.objects.filter(
                recipient=task.assigned_to,
                task=task,
                notification_type=Notification.NotificationType.TASK,
                title=notification_title,
                created_at__date=today,
            ).exists()

            if notification_exists:
                continue

            Notification.objects.create(
                recipient=task.assigned_to,
                notification_type=Notification.NotificationType.TASK,
                title=notification_title,
                message=notification_message,
                task=task,
            )

            created_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Created {created_count} due/overdue task notification(s)."
            )
        )
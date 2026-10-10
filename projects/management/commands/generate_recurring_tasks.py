from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from dateutil.relativedelta import relativedelta

from projects.models import Notification, RecurringTask, Task


def next_run_date(current_date, frequency):
    if frequency == RecurringTask.Frequency.DAILY:
        return current_date + timedelta(days=1)
    if frequency == RecurringTask.Frequency.WEEKLY:
        return current_date + timedelta(weeks=1)
    if frequency == RecurringTask.Frequency.MONTHLY:
        return current_date + relativedelta(months=1)
    if frequency == RecurringTask.Frequency.YEARLY:
        return current_date + relativedelta(years=1)
    raise ValueError(f"Unsupported recurring task frequency: {frequency}")


class Command(BaseCommand):
    help = "Generate tasks due from active recurring task schedules. Run daily."

    def handle(self, *args, **options):
        today = timezone.localdate()
        recurring_task_ids = list(
            RecurringTask.objects.filter(
                is_active=True,
                next_run__lte=today,
            ).values_list("id", flat=True)
        )
        created_count = 0

        for recurring_task_id in recurring_task_ids:
            with transaction.atomic():
                try:
                    recurring_task = (
                        RecurringTask.objects.select_for_update(of=("self",))
                        .select_related("project", "assigned_to")
                        .get(pk=recurring_task_id)
                    )
                except RecurringTask.DoesNotExist:
                    continue

                while (
                    recurring_task.is_active
                    and recurring_task.next_run <= today
                ):
                    scheduled_date = recurring_task.next_run
                    if (
                        recurring_task.end_date
                        and scheduled_date > recurring_task.end_date
                    ):
                        recurring_task.is_active = False
                        break

                    task = Task.objects.create(
                        project=recurring_task.project,
                        title=recurring_task.title,
                        description=recurring_task.description,
                        assigned_to=recurring_task.assigned_to,
                        status=Task.Status.TODO,
                        priority=Task.Priority.MEDIUM,
                        start_date=scheduled_date,
                        due_date=scheduled_date,
                    )
                    created_count += 1

                    if recurring_task.assigned_to:
                        Notification.objects.create(
                            recipient=recurring_task.assigned_to,
                            notification_type=Notification.NotificationType.TASK,
                            title="Recurring task created",
                            message=(
                                f'A recurring task "{task.title}" '
                                f'was created for {scheduled_date}.'
                            ),
                            task=task,
                        )

                    recurring_task.next_run = next_run_date(
                        scheduled_date,
                        recurring_task.frequency,
                    )
                    if (
                        recurring_task.end_date
                        and recurring_task.next_run > recurring_task.end_date
                    ):
                        recurring_task.is_active = False
                        break

                recurring_task.save(
                    update_fields=["next_run", "is_active", "updated_at"]
                )
                recurring_task.project.recalculate_progress()

        self.stdout.write(
            self.style.SUCCESS(
                f"Created {created_count} recurring task(s) through {today}."
            )
        )

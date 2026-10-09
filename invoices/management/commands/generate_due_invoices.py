from django.core.management.base import BaseCommand
from django.utils import timezone

from invoices.models import RecurringInvoice
from invoices.services import (
    RecurringInvoiceNotReady,
    generate_recurring_invoice,
)


class Command(BaseCommand):
    help = "Generate draft invoices for due recurring invoice schedules."

    def handle(self, *args, **options):
        today = timezone.localdate()
        due_ids = list(
            RecurringInvoice.objects.filter(
                is_active=True,
                next_invoice_date__lte=today,
            )
            .order_by("next_invoice_date", "id")
            .values_list("id", flat=True)
        )
        created = 0
        deactivated = 0
        errors = 0

        for recurring_id in due_ids:
            try:
                invoice = generate_recurring_invoice(recurring_id, created_by=None)
                if invoice is None:
                    deactivated += 1
                else:
                    created += 1
            except RecurringInvoiceNotReady as exc:
                errors += 1
                self.stderr.write(f"Schedule {recurring_id}: {exc}")
            except Exception as exc:
                errors += 1
                self.stderr.write(
                    self.style.ERROR(f"Schedule {recurring_id} failed: {exc}")
                )

        self.stdout.write(
            self.style.SUCCESS(
                f"Generated {created} draft invoice(s); deactivated "
                f"{deactivated} expired schedule(s); {errors} schedule(s) failed."
            )
        )

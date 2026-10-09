from datetime import timedelta

from dateutil.relativedelta import relativedelta
from django.db import transaction
from django.utils import timezone

from .models import Invoice, InvoiceItem, RecurringInvoice


class RecurringInvoiceNotReady(Exception):
    """Raised when a recurring schedule cannot produce its next invoice."""


def get_next_recurring_date(current_date, frequency):
    if frequency == RecurringInvoice.Frequency.WEEKLY:
        return current_date + timedelta(days=7)
    if frequency == RecurringInvoice.Frequency.MONTHLY:
        return current_date + relativedelta(months=1)
    if frequency == RecurringInvoice.Frequency.QUARTERLY:
        return current_date + relativedelta(months=3)
    if frequency == RecurringInvoice.Frequency.YEARLY:
        return current_date + relativedelta(years=1)
    raise ValueError(f"Unsupported recurring invoice frequency: {frequency}")


@transaction.atomic
def generate_recurring_invoice(recurring_invoice_id, created_by):
    recurring = RecurringInvoice.objects.select_for_update().get(
        pk=recurring_invoice_id
    )
    if not recurring.is_active:
        raise RecurringInvoiceNotReady("This recurring invoice is inactive.")

    today = timezone.localdate()
    invoice_date = recurring.next_invoice_date
    if invoice_date > today:
        raise RecurringInvoiceNotReady(
            f"The next invoice is scheduled for {invoice_date}."
        )
    if recurring.end_date and invoice_date > recurring.end_date:
        recurring.is_active = False
        recurring.save(update_fields=["is_active", "updated_at"])
        return None

    items = list(recurring.items.all())
    if not items:
        raise RecurringInvoiceNotReady(
            "Add at least one line item before generating an invoice."
        )

    invoice_number = f"INV-R{recurring.pk}-{invoice_date:%Y%m%d}"
    if Invoice.objects.filter(invoice_number=invoice_number).exists():
        raise RecurringInvoiceNotReady(
            "An invoice already exists for this recurring schedule date."
        )

    subtotal = sum((item.quantity * item.unit_price for item in items), 0)
    discount = recurring.discount
    tax = recurring.tax
    total = max(subtotal - discount, 0) + tax
    invoice = Invoice.objects.create(
        invoice_number=invoice_number,
        client=recurring.client,
        project=recurring.project,
        estimate=recurring.estimate,
        issue_date=invoice_date,
        due_date=invoice_date + timedelta(days=recurring.due_days),
        status=Invoice.Status.DRAFT,
        notes=recurring.notes,
        terms=recurring.terms,
        subtotal=subtotal,
        discount=discount,
        tax=tax,
        total=total,
        amount_paid=0,
        created_by=created_by,
    )
    InvoiceItem.objects.bulk_create([
        InvoiceItem(
            invoice=invoice,
            description=item.description,
            quantity=item.quantity,
            unit_price=item.unit_price,
            amount=item.quantity * item.unit_price,
        )
        for item in items
    ])

    recurring.next_invoice_date = get_next_recurring_date(
        invoice_date, recurring.frequency
    )
    if recurring.end_date and recurring.next_invoice_date > recurring.end_date:
        recurring.is_active = False
    recurring.save(update_fields=["next_invoice_date", "is_active", "updated_at"])
    return invoice

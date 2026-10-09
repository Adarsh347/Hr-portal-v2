from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("invoices", "0002_recurringinvoice_recurringinvoiceitem"),
    ]

    operations = [
        migrations.AddField(
            model_name="invoice",
            name="pre_payment_status",
            field=models.CharField(
                blank=True,
                choices=[
                    ("DRAFT", "Draft"),
                    ("SENT", "Sent"),
                    ("PARTIALLY_PAID", "Partially Paid"),
                    ("PAID", "Paid"),
                    ("OVERDUE", "Overdue"),
                    ("CANCELLED", "Cancelled"),
                ],
                editable=False,
                max_length=20,
                null=True,
            ),
        ),
    ]

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models


class Contract(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        SENT = "SENT", "Sent"
        ACTIVE = "ACTIVE", "Active"
        COMPLETED = "COMPLETED", "Completed"
        TERMINATED = "TERMINATED", "Terminated"
        EXPIRED = "EXPIRED", "Expired"

    contract_number = models.CharField(max_length=30, unique=True, editable=False)
    title = models.CharField(max_length=255)
    client = models.ForeignKey(
        "projects.Client",
        on_delete=models.PROTECT,
        related_name="contracts",
    )
    project = models.ForeignKey(
        "projects.Project",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="contracts",
    )
    proposal = models.ForeignKey(
        "proposals.Proposal",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="contracts",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    value = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
    )
    terms = models.TextField(blank=True)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_contracts",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        super().clean()

        if self.end_date and self.start_date and self.end_date < self.start_date:
            raise ValidationError({
                "end_date": "End date cannot be earlier than start date."
            })

        if self.proposal_id and self.client_id:
            if self.proposal.client_id != self.client_id:
                raise ValidationError({
                    "proposal": "The proposal must belong to the selected client."
                })

        if self.project_id and self.client_id:
            if self.project.client_id and self.project.client_id != self.client_id:
                raise ValidationError({
                    "project": "The project must belong to the selected client."
                })

    def save(self, *args, **kwargs):
        if not self.contract_number:
            from django.db import connections

            database = kwargs.get("using") or self._state.db or "default"
            connection = connections[database]

            if connection.vendor != "postgresql":
                raise RuntimeError(
                    "Contract number generation requires PostgreSQL."
                )

            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT nextval('contracts_contract_number_seq')"
                )
                number = cursor.fetchone()[0]

            self.contract_number = f"CON-{number:05d}"

        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.contract_number} - {self.title}"

    class Meta:
        ordering = ["-created_at"]

from django.db import models

from employees.models import Employee


class SalaryStructure(models.Model):
    employee = models.OneToOneField(
        Employee,
        on_delete=models.CASCADE,
        related_name="salary_structure",
    )
    basic_salary = models.DecimalField(
        max_digits=12,
        decimal_places=2,
    )
    hra = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    transport_allowance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    other_allowances = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    provident_fund = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    professional_tax = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    other_deductions = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    effective_from = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-effective_from"]

    def __str__(self):
        return f"{self.employee.employee_code} Salary Structure"



class PayrollRecord(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        APPROVED = "APPROVED", "Approved"
        PAID = "PAID", "Paid"

    employee = models.ForeignKey(
        Employee,
        on_delete=models.PROTECT,
        related_name="payroll_records",
    )
    year = models.PositiveIntegerField()
    month = models.PositiveSmallIntegerField()

    basic_salary = models.DecimalField(
        max_digits=12,
        decimal_places=2,
    )
    hra = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    transport_allowance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    other_allowances = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    provident_fund = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    professional_tax = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )
    other_deductions = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    gross_salary = models.DecimalField(
        max_digits=12,
        decimal_places=2,
    )
    total_deductions = models.DecimalField(
        max_digits=12,
        decimal_places=2,
    )
    net_salary = models.DecimalField(
        max_digits=12,
        decimal_places=2,
    )

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    payment_date = models.DateField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-year", "-month"]
        constraints = [
            models.UniqueConstraint(
                fields=["employee", "year", "month"],
                name="unique_employee_payroll_per_month",
            )
        ]

    def __str__(self):
        return (
            f"{self.employee.employee_code} - "
            f"{self.year}-{self.month:02d}"
        )
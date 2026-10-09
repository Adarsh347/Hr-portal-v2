from datetime import timedelta
from datetime import date
from decimal import Decimal
from io import StringIO

from rest_framework.test import APITestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from django.core.management import call_command
from dateutil.relativedelta import relativedelta

from accounts.models import User
from estimates.models import Estimate, EstimateItem
from projects.models import Client, Project

from .models import Invoice, InvoiceItem, RecurringInvoice, RecurringInvoiceItem


class InvoiceFromEstimateTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="invoice_staff",
            email="invoice-staff@example.com",
            password="password",
            role=User.Role.HR_ADMIN,
        )
        self.client_user = User.objects.create_user(
            username="invoice_client",
            email="invoice-client@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=self.client_user,
            name="Invoice Client",
            email="invoice-client@example.com",
        )
        self.project = Project.objects.create(
            name="Invoice Project",
            code="INV-TEST-PROJECT",
            client=self.client_profile,
            budget="950.00",
        )
        self.estimate = Estimate.objects.create(
            estimate_number="EST-INVOICE-001",
            client=self.client_profile,
            project=self.project,
            issue_date="2026-10-01",
            status=Estimate.Status.ACCEPTED,
            notes="Invoice notes",
            terms="Net 30",
            subtotal="1000.00",
            discount="100.00",
            tax="50.00",
            total="950.00",
        )
        EstimateItem.objects.create(
            estimate=self.estimate,
            description="Implementation",
            quantity="2.00",
            unit_price="400.00",
            amount="800.00",
        )
        EstimateItem.objects.create(
            estimate=self.estimate,
            description="Training",
            quantity="1.00",
            unit_price="200.00",
            amount="200.00",
        )
        self.url = reverse("invoice-from-estimate", args=[self.estimate.pk])

    def test_accepted_estimate_creates_linked_invoice_and_copies_items(self):
        self.client.force_authenticate(user=self.staff)

        response = self.client.post(self.url, {}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        invoice = Invoice.objects.get(pk=response.data["id"])
        self.assertEqual(invoice.invoice_number, "INV-EST-INVOICE-001")
        self.assertEqual(invoice.client, self.client_profile)
        self.assertEqual(invoice.project, self.project)
        self.assertEqual(invoice.estimate, self.estimate)
        self.assertEqual(invoice.status, Invoice.Status.DRAFT)
        self.assertEqual(invoice.notes, self.estimate.notes)
        self.assertEqual(invoice.terms, self.estimate.terms)
        self.assertEqual(invoice.subtotal, Decimal("1000.00"))
        self.assertEqual(invoice.discount, Decimal("100.00"))
        self.assertEqual(invoice.tax, Decimal("50.00"))
        self.assertEqual(invoice.total, Decimal("950.00"))
        self.assertEqual(invoice.amount_paid, Decimal("0.00"))
        self.assertEqual(invoice.issue_date, timezone.localdate())
        self.assertEqual(invoice.due_date, timezone.localdate() + timedelta(days=30))
        self.assertEqual(invoice.created_by, self.staff)
        self.assertEqual(invoice.items.count(), 2)
        self.assertEqual(
            list(invoice.items.values_list("description", "amount")),
            [("Implementation", Decimal("800.00")), ("Training", Decimal("200.00"))],
        )

    def test_repeated_conversion_returns_existing_invoice(self):
        self.client.force_authenticate(user=self.staff)
        first = self.client.post(self.url, {}, format="json")
        repeated = self.client.post(self.url, {}, format="json")

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(repeated.status_code, status.HTTP_200_OK)
        self.assertEqual(repeated.data["id"], first.data["id"])
        self.assertEqual(Invoice.objects.count(), 1)

    def test_only_accepted_estimates_can_create_invoices(self):
        self.estimate.status = Estimate.Status.DRAFT
        self.estimate.save(update_fields=["status"])
        self.client.force_authenticate(user=self.staff)

        response = self.client.post(self.url, {}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Invoice.objects.count(), 0)

    def test_estimate_must_have_a_line_item_before_invoicing(self):
        self.estimate.items.all().delete()
        self.client.force_authenticate(user=self.staff)

        response = self.client.post(self.url, {}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Invoice.objects.count(), 0)

    def test_client_cannot_create_invoice_from_an_estimate(self):
        self.client.force_authenticate(user=self.client_user)

        response = self.client.post(self.url, {}, format="json")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Invoice.objects.count(), 0)

    def test_manual_invoice_creation_rejects_unaccepted_estimates(self):
        estimate = self.estimate
        estimate.status = Estimate.Status.DRAFT
        estimate.save(update_fields=["status"])
        self.client.force_authenticate(user=self.staff)

        response = self.client.post(
            reverse("invoice-list-create"),
            {
                "invoice_number": "INV-UNACCEPTED-ESTIMATE",
                "client": self.client_profile.id,
                "estimate": estimate.id,
                "issue_date": "2026-10-09",
                "items": [{
                    "description": "Implementation",
                    "quantity": "1.00",
                    "unit_price": "100.00",
                }],
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Invoice.objects.count(), 0)

    def test_manual_invoice_creation_rejects_a_second_invoice_for_estimate(self):
        self.client.force_authenticate(user=self.staff)
        created = self.client.post(self.url, {}, format="json")

        response = self.client.post(
            reverse("invoice-list-create"),
            {
                "invoice_number": "INV-DUPLICATE-ESTIMATE",
                "client": self.client_profile.id,
                "estimate": self.estimate.id,
                "issue_date": "2026-10-09",
                "items": [{
                    "description": "Implementation",
                    "quantity": "1.00",
                    "unit_price": "100.00",
                }],
            },
            format="json",
        )

        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Invoice.objects.count(), 1)


class RecurringInvoiceWorkflowTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="recurring_staff",
            email="recurring-staff@example.test",
            password="test-password",
            role=User.Role.HR_ADMIN,
        )
        self.employee = User.objects.create_user(
            username="recurring_employee",
            email="recurring-employee@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.client_user = User.objects.create_user(
            username="recurring_client",
            email="recurring-client@example.test",
            password="test-password",
            role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=self.client_user,
            name="Recurring Client",
            email=self.client_user.email,
        )
        self.recurring = RecurringInvoice.objects.create(
            client=self.client_profile,
            name="Monthly support",
            frequency=RecurringInvoice.Frequency.MONTHLY,
            start_date=date.today(),
            next_invoice_date=date.today(),
            due_days=15,
            discount=Decimal("50.00"),
            tax=Decimal("25.00"),
            notes="Monthly support services",
            terms="Net 15",
            created_by=self.staff,
        )
        RecurringInvoiceItem.objects.create(
            recurring_invoice=self.recurring,
            description="Support hours",
            quantity=Decimal("4.00"),
            unit_price=Decimal("100.00"),
        )
        self.generate_url = reverse(
            "recurring-invoice-generate", args=[self.recurring.pk]
        )

    def test_staff_generation_creates_correct_draft_and_advances_schedule(self):
        self.client.force_authenticate(user=self.staff)
        response = self.client.post(self.generate_url, {}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        invoice = Invoice.objects.get(pk=response.data["id"])
        self.assertEqual(invoice.invoice_number, f"INV-R{self.recurring.pk}-{date.today():%Y%m%d}")
        self.assertEqual(invoice.client, self.client_profile)
        self.assertEqual(invoice.issue_date, date.today())
        self.assertEqual(invoice.due_date, date.today() + timedelta(days=15))
        self.assertEqual(invoice.status, Invoice.Status.DRAFT)
        self.assertEqual(invoice.subtotal, Decimal("400.00"))
        self.assertEqual(invoice.discount, Decimal("50.00"))
        self.assertEqual(invoice.tax, Decimal("25.00"))
        self.assertEqual(invoice.total, Decimal("375.00"))
        self.assertEqual(invoice.items.count(), 1)
        self.assertEqual(invoice.items.get().amount, Decimal("400.00"))
        self.recurring.refresh_from_db()
        self.assertEqual(self.recurring.next_invoice_date, date.today() + relativedelta(months=1))

    def test_employee_and_client_cannot_manage_or_generate_recurring_invoices(self):
        for user in (self.employee, self.client_user):
            self.client.force_authenticate(user=user)
            self.assertEqual(
                self.client.get(reverse("recurring-invoice-list-create")).status_code,
                status.HTTP_403_FORBIDDEN,
            )
            self.assertEqual(
                self.client.post(self.generate_url, {}, format="json").status_code,
                status.HTTP_403_FORBIDDEN,
            )
            self.assertEqual(
                self.client.get(reverse("invoice-list-create")).status_code,
                status.HTTP_403_FORBIDDEN,
            )
        self.assertEqual(Invoice.objects.count(), 0)

    def test_future_and_inactive_schedules_cannot_generate(self):
        self.client.force_authenticate(user=self.staff)
        self.recurring.next_invoice_date = date.today() + timedelta(days=1)
        self.recurring.save(update_fields=["next_invoice_date"])
        future = self.client.post(self.generate_url, {}, format="json")
        self.assertEqual(future.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Invoice.objects.count(), 0)

        self.recurring.is_active = False
        self.recurring.save(update_fields=["is_active"])
        inactive = self.client.post(self.generate_url, {}, format="json")
        self.assertEqual(inactive.status_code, status.HTTP_400_BAD_REQUEST)

    def test_last_valid_occurrence_deactivates_schedule(self):
        self.recurring.end_date = date.today()
        self.recurring.save(update_fields=["end_date"])
        self.client.force_authenticate(user=self.staff)
        response = self.client.post(self.generate_url, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.recurring.refresh_from_db()
        self.assertFalse(self.recurring.is_active)

    def test_scheduled_command_generates_only_due_schedules(self):
        future = RecurringInvoice.objects.create(
            client=self.client_profile,
            name="Future schedule",
            frequency=RecurringInvoice.Frequency.YEARLY,
            start_date=date.today() + timedelta(days=1),
            next_invoice_date=date.today() + timedelta(days=1),
        )
        RecurringInvoiceItem.objects.create(
            recurring_invoice=future,
            description="Annual service",
            quantity=1,
            unit_price=100,
        )
        output = StringIO()
        call_command("generate_due_invoices", stdout=output)
        self.assertIn("Generated 1 draft invoice(s)", output.getvalue())
        self.assertEqual(Invoice.objects.count(), 1)
        self.assertFalse(Invoice.objects.filter(client=self.client_profile, issue_date=future.next_invoice_date).exists())

    def test_staff_can_create_valid_schedule_and_invalid_schedules_are_rejected(self):
        self.client.force_authenticate(user=self.staff)
        invalid = self.client.post(
            reverse("recurring-invoice-list-create"),
            {
                "name": "Bad schedule",
                "client": self.client_profile.pk,
                "frequency": "MONTHLY",
                "start_date": str(date.today()),
                "next_invoice_date": str(date.today()),
                "end_date": str(date.today() - timedelta(days=1)),
                "due_days": 0,
                "discount": "1000.00",
                "tax": "-1.00",
                "items": [],
            },
            format="json",
        )
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(RecurringInvoice.objects.count(), 1)

        response = self.client.post(
            reverse("recurring-invoice-list-create"),
            {
                "name": "Quarterly support",
                "client": self.client_profile.pk,
                "frequency": "QUARTERLY",
                "start_date": str(date.today()),
                "next_invoice_date": str(date.today()),
                "end_date": str(date.today() + timedelta(days=180)),
                "due_days": 20,
                "discount": "10.00",
                "tax": "5.00",
                "items": [{
                    "description": "Support",
                    "quantity": "2.00",
                    "unit_price": "100.00",
                }],
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        created = RecurringInvoice.objects.get(pk=response.data["id"])
        self.assertEqual(created.frequency, RecurringInvoice.Frequency.QUARTERLY)
        self.assertEqual(created.created_by, self.staff)
        self.assertEqual(created.items.count(), 1)


class InvoicePDFAccessTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="pdf_staff", email="pdf-staff@example.test",
            password="test-password", role=User.Role.HR_ADMIN,
        )
        self.client_user = User.objects.create_user(
            username="pdf_client", email="pdf-client@example.test",
            password="test-password", role=User.Role.CLIENT,
        )
        self.other_user = User.objects.create_user(
            username="pdf_other", email="pdf-other@example.test",
            password="test-password", role=User.Role.CLIENT,
        )
        self.profile = Client.objects.create(
            user=self.client_user, name="PDF Client", email=self.client_user.email,
        )
        self.other_profile = Client.objects.create(
            user=self.other_user, name="Other PDF Client", email=self.other_user.email,
        )
        self.invoice = Invoice.objects.create(
            invoice_number="INV-PDF-001", client=self.profile,
            issue_date=date.today(), total=Decimal("100.00"),
        )
        InvoiceItem.objects.create(
            invoice=self.invoice, description="PDF line item", quantity=1,
            unit_price=Decimal("100.00"), amount=Decimal("100.00"),
        )

    def test_staff_and_invoice_owner_can_download_pdf(self):
        self.client.force_authenticate(user=self.staff)
        staff_response = self.client.get(reverse("invoice-pdf", args=[self.invoice.pk]))
        self.assertEqual(staff_response.status_code, status.HTTP_200_OK)
        self.assertEqual(staff_response["Content-Type"], "application/pdf")
        self.assertTrue(b"".join(staff_response.streaming_content).startswith(b"%PDF"))

        self.client.force_authenticate(user=self.client_user)
        client_response = self.client.get(
            reverse("client-invoice-pdf", args=[self.invoice.pk])
        )
        self.assertEqual(client_response.status_code, status.HTTP_200_OK)
        self.assertTrue(b"".join(client_response.streaming_content).startswith(b"%PDF"))

    def test_client_cannot_download_another_clients_invoice(self):
        self.client.force_authenticate(user=self.other_user)
        response = self.client.get(
            reverse("client-invoice-pdf", args=[self.invoice.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

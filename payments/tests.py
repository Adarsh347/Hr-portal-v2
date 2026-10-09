from datetime import date
from decimal import Decimal

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from invoices.models import Invoice
from projects.models import Client

from .models import Payment


class PaymentLifecycleTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="payment_staff",
            email="payment-staff@example.com",
            password="password",
            role=User.Role.HR_ADMIN,
        )
        self.client_user = User.objects.create_user(
            username="payment_client",
            email="payment-client@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=self.client_user,
            name="Payment Client",
            email="payment-client@example.com",
        )
        self.other_client_user = User.objects.create_user(
            username="other_payment_client",
            email="other-payment-client@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.other_client = Client.objects.create(
            user=self.other_client_user,
            name="Other Payment Client",
        )
        self.employee = User.objects.create_user(
            username="payment_employee",
            email="payment-employee@example.com",
            password="password",
            role=User.Role.EMPLOYEE,
        )
        self.invoice = self.make_invoice(
            "INV-PAYMENT-001",
            self.client_profile,
            "1000.00",
        )
        self.other_invoice = self.make_invoice(
            "INV-PAYMENT-002",
            self.other_client,
            "500.00",
        )
        self.list_url = reverse("payment-list-create")

    def make_invoice(self, number, client, total, status_value=Invoice.Status.SENT):
        return Invoice.objects.create(
            invoice_number=number,
            client=client,
            issue_date=date(2026, 10, 1),
            due_date=date(2026, 11, 1),
            status=status_value,
            subtotal=total,
            total=total,
        )

    def payment_payload(self, invoice=None, amount="100.00", **overrides):
        payload = {
            "invoice": (invoice or self.invoice).id,
            "payment_date": "2026-10-09",
            "amount": amount,
            "method": Payment.Method.BANK_TRANSFER,
            "reference": "BANK-REF-001",
            "notes": "Test payment",
        }
        payload.update(overrides)
        return payload

    def test_partial_and_full_payments_update_balance_and_status(self):
        self.client.force_authenticate(user=self.staff)

        first = self.client.post(
            self.list_url,
            self.payment_payload(amount="400.00"),
            format="json",
        )
        self.invoice.refresh_from_db()
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.invoice.amount_paid, Decimal("400.00"))
        self.assertEqual(self.invoice.status, Invoice.Status.PARTIALLY_PAID)
        self.assertEqual(self.invoice.pre_payment_status, Invoice.Status.SENT)

        second = self.client.post(
            self.list_url,
            self.payment_payload(amount="600.00", reference="BANK-REF-002"),
            format="json",
        )
        self.invoice.refresh_from_db()
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.invoice.amount_paid, Decimal("1000.00"))
        self.assertEqual(self.invoice.status, Invoice.Status.PAID)
        self.assertEqual(self.invoice.pre_payment_status, Invoice.Status.SENT)

    def test_deleting_last_payment_restores_the_previous_invoice_status(self):
        self.client.force_authenticate(user=self.staff)
        created = self.client.post(
            self.list_url,
            self.payment_payload(amount="1000.00"),
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)

        response = self.client.delete(
            reverse("payment-detail", args=[created.data["id"]])
        )

        self.invoice.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.invoice.amount_paid, Decimal("0.00"))
        self.assertEqual(self.invoice.status, Invoice.Status.SENT)
        self.assertIsNone(self.invoice.pre_payment_status)

    def test_deleting_last_payment_restores_overdue_state(self):
        self.invoice.due_date = date(2020, 1, 1)
        self.invoice.save(update_fields=["due_date"])
        self.client.force_authenticate(user=self.staff)
        created = self.client.post(
            self.list_url,
            self.payment_payload(amount="100.00"),
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)

        self.client.delete(reverse("payment-detail", args=[created.data["id"]]))

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal("0.00"))
        self.assertEqual(self.invoice.status, Invoice.Status.OVERDUE)

    def test_editing_payment_recalculates_both_invoice_balances(self):
        self.client.force_authenticate(user=self.staff)
        created = self.client.post(
            self.list_url,
            self.payment_payload(amount="300.00"),
            format="json",
        )
        response = self.client.patch(
            reverse("payment-detail", args=[created.data["id"]]),
            {"invoice": self.other_invoice.id, "amount": "400.00"},
            format="json",
        )

        self.invoice.refresh_from_db()
        self.other_invoice.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.invoice.amount_paid, Decimal("0.00"))
        self.assertEqual(self.invoice.status, Invoice.Status.SENT)
        self.assertEqual(self.other_invoice.amount_paid, Decimal("400.00"))
        self.assertEqual(self.other_invoice.status, Invoice.Status.PARTIALLY_PAID)

    def test_zero_negative_and_over_balance_payments_are_rejected(self):
        self.client.force_authenticate(user=self.staff)
        for amount in ("0.00", "-1.00", "1000.01"):
            response = self.client.post(
                self.list_url,
                self.payment_payload(amount=amount),
                format="json",
            )
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Payment.objects.count(), 0)

    def test_cancelled_invoice_cannot_receive_a_payment(self):
        self.invoice.status = Invoice.Status.CANCELLED
        self.invoice.save(update_fields=["status"])
        self.client.force_authenticate(user=self.staff)

        response = self.client.post(
            self.list_url,
            self.payment_payload(amount="100.00"),
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Payment.objects.count(), 0)

    def test_generic_payment_management_is_staff_only(self):
        for user in (self.client_user, self.employee):
            self.client.force_authenticate(user=user)
            self.assertEqual(
                self.client.get(self.list_url).status_code,
                status.HTTP_403_FORBIDDEN,
            )
            self.assertEqual(
                self.client.post(
                    self.list_url,
                    self.payment_payload(),
                    format="json",
                ).status_code,
                status.HTTP_403_FORBIDDEN,
            )

    def test_client_payment_history_is_scoped_to_its_own_invoices(self):
        own_payment = Payment.objects.create(
            invoice=self.invoice,
            payment_date=date(2026, 10, 9),
            amount="100.00",
        )
        other_payment = Payment.objects.create(
            invoice=self.other_invoice,
            payment_date=date(2026, 10, 9),
            amount="50.00",
        )
        self.client.force_authenticate(user=self.client_user)

        response = self.client.get(reverse("client-payment-list"))
        detail = self.client.get(reverse("client-payment-detail", args=[own_payment.pk]))
        other_detail = self.client.get(
            reverse("client-payment-detail", args=[other_payment.pk])
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        payment_data = (
            response.data.get("results", response.data)
            if isinstance(response.data, dict)
            else response.data
        )
        self.assertEqual(len(payment_data), 1)
        self.assertEqual(payment_data[0]["invoice"], self.invoice.id)
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(other_detail.status_code, status.HTTP_404_NOT_FOUND)

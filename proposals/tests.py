from datetime import date, timedelta

from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from projects.models import Client
from .models import Proposal, ProposalItem


class ProposalWorkflowTests(TestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="proposal_staff", email="proposal-staff@example.test",
            password="test-password", role=User.Role.HR_ADMIN,
        )
        self.employee = User.objects.create_user(
            username="proposal_employee", email="proposal-employee@example.test",
            password="test-password", role=User.Role.EMPLOYEE,
        )
        self.client_user = User.objects.create_user(
            username="proposal_client", email="proposal-client@example.test",
            password="test-password", role=User.Role.CLIENT,
        )
        self.other_user = User.objects.create_user(
            username="other_client", email="other-client@example.test",
            password="test-password", role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=self.client_user, name="Acme Client", email=self.client_user.email,
        )
        self.other_profile = Client.objects.create(
            user=self.other_user, name="Other Client", email=self.other_user.email,
        )
        self.proposal = Proposal.objects.create(
            proposal_number="PROP-TEST-001", client=self.client_profile,
            issue_date=date.today(), expiry_date=date.today() + timedelta(days=10),
            status=Proposal.Status.SENT,
        )
        self.item = ProposalItem.objects.create(
            proposal=self.proposal, description="Implementation",
            quantity="2.00", unit_price="500.00", amount="1000.00",
        )
        self.api = APIClient()

    def test_staff_can_list_and_employee_cannot_access_staff_api(self):
        self.api.force_authenticate(self.staff)
        self.assertEqual(self.api.get("/api/proposals/").status_code, 200)

        self.api.force_authenticate(self.employee)
        self.assertEqual(self.api.get("/api/proposals/").status_code, 403)
        self.assertEqual(self.api.post("/api/proposals/", {}).status_code, 403)

    def test_client_only_sees_own_proposals_and_cannot_edit_staff_endpoint(self):
        Proposal.objects.create(
            proposal_number="PROP-TEST-002", client=self.other_profile,
            issue_date=date.today(), status=Proposal.Status.SENT,
        )
        self.api.force_authenticate(self.client_user)
        response = self.api.get("/api/proposals/client/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([p["id"] for p in response.data], [self.proposal.id])
        self.assertEqual(
            self.api.get(f"/api/proposals/client/{self.proposal.id}/").status_code,
            200,
        )
        self.assertEqual(
            self.api.get("/api/proposals/client/99999/").status_code, 404,
        )
        self.api.force_authenticate(self.other_user)
        self.assertEqual(
            self.api.post(
                f"/api/proposals/client/{self.proposal.id}/action/",
                {"action": "ACCEPT"}, format="json",
            ).status_code,
            404,
        )
        self.assertEqual(self.proposal.status, Proposal.Status.SENT)
        self.api.force_authenticate(self.client_user)
        self.assertEqual(self.api.get("/api/proposals/").status_code, 403)
        self.assertEqual(
            self.api.patch(f"/api/proposals/{self.proposal.id}/", {"status": "DRAFT"}).status_code,
            403,
        )

    def test_client_can_accept_or_decline_sent_proposal_once(self):
        self.api.force_authenticate(self.client_user)
        response = self.api.post(
            f"/api/proposals/client/{self.proposal.id}/action/",
            {"action": "ACCEPT"}, format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, Proposal.Status.ACCEPTED)

        repeated = self.api.post(
            f"/api/proposals/client/{self.proposal.id}/action/",
            {"action": "DECLINE"}, format="json",
        )
        self.assertEqual(repeated.status_code, 400)
        self.assertEqual(self.proposal.status, Proposal.Status.ACCEPTED)

    def test_expired_and_invalid_client_actions_are_rejected(self):
        self.api.force_authenticate(self.client_user)
        invalid = self.api.post(
            f"/api/proposals/client/{self.proposal.id}/action/",
            {"action": "CANCEL"}, format="json",
        )
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(self.proposal.status, Proposal.Status.SENT)

        self.proposal.expiry_date = date.today() - timedelta(days=1)
        self.proposal.save(update_fields=["expiry_date"])
        expired = self.api.post(
            f"/api/proposals/client/{self.proposal.id}/action/",
            {"action": "ACCEPT"}, format="json",
        )
        self.assertEqual(expired.status_code, 400)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.status, Proposal.Status.EXPIRED)

    def test_staff_create_calculates_totals_and_status_only_patch_keeps_totals_current(self):
        self.api.force_authenticate(self.staff)
        payload = {
            "proposal_number": "PROP-TEST-003", "client": self.client_profile.id,
            "issue_date": str(date.today()), "expiry_date": str(date.today() + timedelta(days=10)),
            "discount": "100.00", "tax": "50.00", "items": [
                {"description": "Design", "quantity": "2.00", "unit_price": "250.00"},
            ],
        }
        response = self.api.post("/api/proposals/", payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        created = Proposal.objects.get(pk=response.data["id"])
        self.assertEqual(created.subtotal, 500)
        self.assertEqual(created.total, 450)
        self.assertEqual(created.items.get().amount, 500)

        self.api.patch(f"/api/proposals/{created.id}/", {"discount": "125.00"}, format="json")
        created.refresh_from_db()
        self.assertEqual(created.total, 425)

    def test_invalid_amounts_and_dates_are_rejected(self):
        self.api.force_authenticate(self.staff)
        payload = {
            "proposal_number": "PROP-TEST-004", "client": self.client_profile.id,
            "issue_date": str(date.today()), "expiry_date": str(date.today() - timedelta(days=1)),
            "items": [{"description": "Bad quantity", "quantity": "0", "unit_price": "100"}],
        }
        response = self.api.post("/api/proposals/", payload, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Proposal.objects.filter(proposal_number="PROP-TEST-004").exists())

        self.api.force_authenticate(self.staff)
        oversized_discount = self.api.patch(
            f"/api/proposals/{self.proposal.id}/",
            {"discount": "1001.00"}, format="json",
        )
        self.assertEqual(oversized_discount.status_code, 400)
        self.proposal.refresh_from_db()
        self.assertEqual(self.proposal.discount, 0)

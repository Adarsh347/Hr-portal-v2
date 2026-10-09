from datetime import date
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
import re
from threading import Barrier
from unittest.mock import patch

from django.core import mail
from django.db import close_old_connections
from django.test import TransactionTestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from accounts.models import User
from projects.models import Client, Project

from .models import Estimate, EstimateItem, EstimateRequest


class EstimateRequestAPITests(APITestCase):
    def setUp(self):
        self.client_user = User.objects.create_user(
            username="client_one",
            email="client@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=self.client_user,
            name="Client One",
            company="Client One Ltd",
        )
        self.other_client_user = User.objects.create_user(
            username="client_two",
            email="other@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.other_client_profile = Client.objects.create(
            user=self.other_client_user,
            name="Client Two",
        )
        self.staff_user = User.objects.create_user(
            username="hr_admin",
            email="hr@example.com",
            password="password",
            role=User.Role.HR_ADMIN,
        )
        self.employee_user = User.objects.create_user(
            username="employee",
            email="employee@example.com",
            password="password",
            role=User.Role.EMPLOYEE,
        )
        self.list_url = reverse("estimate-request-list-create")

    def request_payload(self, **overrides):
        payload = {
            "requested_project_name": "Employee Portal Upgrade",
            "description": "Build a new employee self-service portal.",
            "requested_budget": "12500.00",
            "desired_start_date": "2026-11-01",
            "desired_deadline": "2027-02-01",
        }
        payload.update(overrides)
        return payload

    def submit_request(self, client_user=None, **overrides):
        self.client.force_authenticate(user=client_user or self.client_user)
        return self.client.post(
            self.list_url,
            self.request_payload(**overrides),
            format="json",
        )

    def test_client_can_submit_and_only_access_own_requests(self):
        response = self.submit_request()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], EstimateRequest.Status.PENDING)
        self.assertEqual(response.data["client"], self.client_profile.id)
        request_id = response.data["id"]

        self.client.force_authenticate(user=self.other_client_user)
        list_response = self.client.get(self.list_url)
        detail_response = self.client.get(
            reverse("estimate-request-detail", args=[request_id])
        )
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(list_response.data, [])
        self.assertEqual(detail_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_staff_can_list_and_employee_cannot_access_requests(self):
        self.submit_request()

        self.client.force_authenticate(user=self.staff_user)
        staff_response = self.client.get(self.list_url)
        self.assertEqual(staff_response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(staff_response.data), 1)

        self.client.force_authenticate(user=self.employee_user)
        employee_response = self.client.get(self.list_url)
        self.assertEqual(employee_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_review_approval_and_project_generation(self):
        created = self.submit_request()
        request_id = created.data["id"]
        self.client.force_authenticate(user=self.staff_user)

        review_response = self.client.post(
            reverse("estimate-request-review", args=[request_id]),
            {"review_notes": "Scope reviewed."},
            format="json",
        )
        self.assertEqual(review_response.status_code, status.HTTP_200_OK)
        self.assertEqual(review_response.data["status"], EstimateRequest.Status.IN_REVIEW)

        approve_response = self.client.post(
            reverse("estimate-request-approve", args=[request_id]),
            {"review_notes": "Approved for delivery."},
            format="json",
        )
        self.assertEqual(approve_response.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_response.data["status"], EstimateRequest.Status.APPROVED)

        generate_response = self.client.post(
            reverse("estimate-request-generate-project", args=[request_id]),
            {},
            format="json",
        )
        self.assertEqual(generate_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            generate_response.data["status"],
            EstimateRequest.Status.PROJECT_CREATED,
        )
        project = Project.objects.get(pk=generate_response.data["project"])
        self.assertEqual(project.name, "Employee Portal Upgrade")
        self.assertEqual(project.client, self.client_profile)
        self.assertEqual(project.description, "Build a new employee self-service portal.")
        self.assertEqual(project.budget, Decimal("12500.00"))
        self.assertEqual(project.start_date, date(2026, 11, 1))
        self.assertEqual(project.deadline, date(2027, 2, 1))
        self.assertEqual(project.status, Project.Status.PLANNING)

        second_generate_response = self.client.post(
            reverse("estimate-request-generate-project", args=[request_id]),
            {},
            format="json",
        )
        self.assertEqual(second_generate_response.status_code, status.HTTP_200_OK)
        self.assertEqual(Project.objects.count(), 1)

    def test_clients_cannot_review_and_unapproved_requests_cannot_generate_projects(self):
        created = self.submit_request()
        request_id = created.data["id"]

        review_response = self.client.post(
            reverse("estimate-request-review", args=[request_id]),
            {},
            format="json",
        )
        self.assertEqual(review_response.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.staff_user)
        generate_response = self.client.post(
            reverse("estimate-request-generate-project", args=[request_id]),
            {},
            format="json",
        )
        self.assertEqual(generate_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Project.objects.count(), 0)

    def test_staff_can_reject_after_review(self):
        created = self.submit_request()
        request_id = created.data["id"]
        self.client.force_authenticate(user=self.staff_user)
        self.client.post(
            reverse("estimate-request-review", args=[request_id]),
            {},
            format="json",
        )

        response = self.client.post(
            reverse("estimate-request-reject", args=[request_id]),
            {"rejection_reason": "The requested timeline is not feasible."},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], EstimateRequest.Status.REJECTED)
        self.assertTrue(response.data["reviewed_at"])

    def test_approved_request_creates_one_linked_draft_estimate(self):
        created = self.submit_request()
        request_id = created.data["id"]
        self.client.force_authenticate(user=self.staff_user)
        self.client.post(reverse("estimate-request-review", args=[request_id]), {}, format="json")
        self.client.post(reverse("estimate-request-approve", args=[request_id]), {}, format="json")

        url = reverse("estimate-request-create-estimate", args=[request_id])
        response = self.client.post(url, {}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        estimate = Estimate.objects.get(pk=response.data["id"])
        self.assertEqual(estimate.client, self.client_profile)
        self.assertEqual(estimate.created_by, self.staff_user)
        self.assertEqual(estimate.status, Estimate.Status.DRAFT)
        self.assertEqual(estimate.notes, "Build a new employee self-service portal.")
        self.assertEqual(estimate.source_request_id, request_id)
        self.assertEqual(response.data["source_request"], request_id)

        repeated = self.client.post(url, {}, format="json")
        self.assertEqual(repeated.status_code, status.HTTP_200_OK)
        self.assertEqual(repeated.data["id"], estimate.id)
        self.assertEqual(Estimate.objects.count(), 1)

    def test_estimate_cannot_be_created_from_unapproved_request(self):
        created = self.submit_request()
        self.client.force_authenticate(user=self.staff_user)
        response = self.client.post(
            reverse("estimate-request-create-estimate", args=[created.data["id"]]),
            {},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Estimate.objects.count(), 0)


class EstimateAccessLifecycleTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="estimate_staff",
            email="estimates@example.com",
            password="password",
            role=User.Role.HR_ADMIN,
        )
        self.client_user = User.objects.create_user(
            username="estimate_client",
            email="estimate-client@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=self.client_user,
            name="Estimate Client",
            email="estimate-client@example.com",
        )
        self.other_client_user = User.objects.create_user(
            username="other_estimate_client",
            email="other-estimate-client@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.other_client_profile = Client.objects.create(
            user=self.other_client_user,
            name="Other Estimate Client",
        )
        self.staff_list_url = reverse("estimate-list-create")
        self.client_list_url = reverse("client-estimate-list")

    def estimate_payload(self, **overrides):
        payload = {
            "estimate_number": "EST-TEST-001",
            "client": self.client_profile.id,
            "issue_date": "2026-10-08",
            "expiry_date": "2026-11-08",
            "notes": "Estimate notes",
            "terms": "Payment terms",
            "discount": "10.00",
            "tax": "5.00",
            "items": [
                {
                    "description": "Consulting",
                    "quantity": "2",
                    "unit_price": "100.00",
                }
            ],
        }
        payload.update(overrides)
        return payload

    def create_estimate(self, **overrides):
        self.client.force_authenticate(user=self.staff)
        return self.client.post(
            self.staff_list_url,
            self.estimate_payload(**overrides),
            format="json",
        )

    def test_staff_can_list_create_retrieve_update_and_delete_estimate(self):
        created = self.create_estimate()
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        estimate_id = created.data["id"]
        self.assertEqual(created.data["status"], Estimate.Status.DRAFT)
        self.assertEqual(created.data["subtotal"], "200.00")
        self.assertEqual(created.data["total"], "195.00")

        detail_url = reverse("estimate-detail", args=[estimate_id])
        self.assertEqual(self.client.get(self.staff_list_url).status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_200_OK)

        update_response = self.client.patch(
            detail_url,
            {"notes": "Updated notes"},
            format="json",
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data["notes"], "Updated notes")
        self.assertEqual(update_response.data["status"], Estimate.Status.DRAFT)

        self.assertEqual(self.client.delete(detail_url).status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Estimate.objects.filter(pk=estimate_id).exists())

    def test_accepted_estimate_creates_a_linked_project_once(self):
        created = self.create_estimate()
        estimate = Estimate.objects.get(pk=created.data["id"])
        estimate.status = Estimate.Status.ACCEPTED
        estimate.save(update_fields=["status"])
        source_request = EstimateRequest.objects.create(
            client=self.client_profile,
            submitted_by=self.client_user,
            requested_project_name="Accepted Estimate Project",
            description="Project scope from the request.",
            requested_budget="250.00",
            desired_start_date="2026-11-01",
            desired_deadline="2027-02-01",
            status=EstimateRequest.Status.APPROVED,
        )
        estimate.source_request = source_request
        estimate.save(update_fields=["source_request"])
        self.client.force_authenticate(user=self.staff)

        url = reverse("estimate-create-project", args=[estimate.pk])
        response = self.client.post(url, {}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        project = Project.objects.get(pk=response.data["project"])
        self.assertEqual(project.name, "Accepted Estimate Project")
        self.assertEqual(project.code, f"{estimate.estimate_number}-PROJECT")
        self.assertEqual(project.description, "Project scope from the request.")
        self.assertEqual(project.client, self.client_profile)
        self.assertEqual(project.budget, Decimal("195.00"))
        self.assertEqual(project.start_date, date(2026, 11, 1))
        self.assertEqual(project.deadline, date(2027, 2, 1))
        self.assertEqual(project.status, Project.Status.PLANNING)

        repeated = self.client.post(url, {}, format="json")
        self.assertEqual(repeated.status_code, status.HTTP_200_OK)
        self.assertEqual(repeated.data["project"], project.id)
        self.assertEqual(Project.objects.count(), 1)

    def test_only_accepted_estimates_can_create_projects(self):
        created = self.create_estimate()
        self.client.force_authenticate(user=self.staff)
        response = self.client.post(
            reverse("estimate-create-project", args=[created.data["id"]]),
            {},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Project.objects.count(), 0)

    def test_client_cannot_create_project_from_estimate(self):
        estimate = Estimate.objects.create(
            estimate_number="EST-CLIENT-PROJECT-001",
            client=self.client_profile,
            issue_date="2026-10-08",
            status=Estimate.Status.ACCEPTED,
        )
        self.client.force_authenticate(user=self.client_user)
        response = self.client.post(
            reverse("estimate-create-project", args=[estimate.pk]),
            {},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Project.objects.count(), 0)

    def test_all_authorized_staff_roles_can_use_general_estimate_api(self):
        for index, role in enumerate(("HR", User.Role.HR_ADMIN, User.Role.MANAGER, User.Role.SUPER_ADMIN)):
            user = User.objects.create_user(
                username=f"estimate_role_{index}",
                email=f"estimate-role-{index}@example.com",
                password="password",
                role=role,
            )
            self.client.force_authenticate(user=user)
            response = self.client.get(self.staff_list_url)
            self.assertEqual(response.status_code, status.HTTP_200_OK, role)

    def test_unauthorized_roles_cannot_use_general_estimate_endpoints(self):
        estimate = Estimate.objects.create(
            estimate_number="EST-PRIVATE-001",
            client=self.client_profile,
            issue_date="2026-10-08",
        )
        detail_url = reverse("estimate-detail", args=[estimate.pk])
        payload = self.estimate_payload(estimate_number="EST-UNAUTHORIZED")
        for index, role in enumerate((User.Role.EMPLOYEE, User.Role.FINANCE, User.Role.RECRUITER, User.Role.CLIENT)):
            user = self.client_user if role == User.Role.CLIENT else User.objects.create_user(
                username=f"unauthorized_{index}",
                email=f"unauthorized-{index}@example.com",
                password="password",
                role=role,
            )
            self.client.force_authenticate(user=user)
            self.assertEqual(self.client.get(self.staff_list_url).status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(self.client.post(self.staff_list_url, payload, format="json").status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(self.client.patch(detail_url, {"notes": "No"}, format="json").status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(self.client.delete(detail_url).status_code, status.HTTP_403_FORBIDDEN)

    def test_client_estimate_endpoints_are_scoped_and_read_only(self):
        own = Estimate.objects.create(
            estimate_number="EST-OWN-001",
            client=self.client_profile,
            issue_date="2026-10-08",
        )
        other = Estimate.objects.create(
            estimate_number="EST-OTHER-001",
            client=self.other_client_profile,
            issue_date="2026-10-08",
        )
        self.client.force_authenticate(user=self.client_user)

        list_response = self.client.get(self.client_list_url)
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in list_response.data], [own.pk])
        self.assertEqual(
            self.client.get(reverse("client-estimate-detail", args=[own.pk])).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(reverse("client-estimate-detail", args=[other.pk])).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.patch(reverse("client-estimate-detail", args=[other.pk]), {"notes": "No"}, format="json").status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )
        self.assertEqual(
            self.client.delete(reverse("client-estimate-detail", args=[other.pk])).status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def test_non_client_cannot_use_dedicated_client_estimate_endpoints(self):
        self.client.force_authenticate(user=self.staff)
        self.assertEqual(self.client.get(self.client_list_url).status_code, status.HTTP_403_FORBIDDEN)

    def test_normal_update_cannot_change_status_and_terminal_status_stays_unchanged(self):
        estimate = Estimate.objects.create(
            estimate_number="EST-STATUS-001",
            client=self.client_profile,
            issue_date="2026-10-08",
            status=Estimate.Status.SENT,
        )
        self.client.force_authenticate(user=self.staff)
        response = self.client.patch(
            reverse("estimate-detail", args=[estimate.pk]),
            {"status": Estimate.Status.ACCEPTED},
            format="json",
        )
        estimate.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(estimate.status, Estimate.Status.SENT)

        estimate.status = Estimate.Status.ACCEPTED
        estimate.save(update_fields=["status"])
        response = self.client.patch(
            reverse("estimate-detail", args=[estimate.pk]),
            {"status": Estimate.Status.DRAFT},
            format="json",
        )
        estimate.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(estimate.status, Estimate.Status.ACCEPTED)

    def test_sent_estimate_can_be_marked_expired_but_other_transitions_are_rejected(self):
        estimate = Estimate.objects.create(
            estimate_number="EST-EXPIRE-001",
            client=self.client_profile,
            issue_date="2026-10-08",
            status=Estimate.Status.SENT,
        )
        self.client.force_authenticate(user=self.staff)
        detail_url = reverse("estimate-detail", args=[estimate.pk])

        expired_response = self.client.patch(
            detail_url,
            {"status": Estimate.Status.EXPIRED},
            format="json",
        )
        self.assertEqual(expired_response.status_code, status.HTTP_200_OK)
        self.assertEqual(expired_response.data["status"], Estimate.Status.EXPIRED)

        estimate.refresh_from_db()
        invalid_response = self.client.patch(
            detail_url,
            {"status": Estimate.Status.SENT},
            format="json",
        )
        self.assertEqual(invalid_response.status_code, status.HTTP_400_BAD_REQUEST)
        estimate.refresh_from_db()
        self.assertEqual(estimate.status, Estimate.Status.EXPIRED)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend"
    )
    def test_staff_can_send_only_draft_estimates(self):
        estimate = Estimate.objects.create(
            estimate_number="EST-SEND-001",
            client=self.client_profile,
            issue_date="2026-10-08",
        )
        self.client.force_authenticate(user=self.staff)
        send_url = reverse("estimate-send", args=[estimate.pk])

        response = self.client.post(send_url, {}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], Estimate.Status.SENT)

        self.assertEqual(len(mail.outbox), 1)

        email = mail.outbox[0]
        self.assertEqual(email.to, ["estimate-client@example.com"])
        self.assertEqual(email.subject, "Estimate EST-SEND-001")
        self.assertIn("EST-SEND-001", email.body)

        self.assertEqual(len(email.attachments), 1)

        filename, content, content_type = email.attachments[0]
        self.assertEqual(filename, "estimate-EST-SEND-001.pdf")
        self.assertEqual(content_type, "application/pdf")
        self.assertTrue(content.startswith(b"%PDF"))

        invalid_response = self.client.post(send_url, {}, format="json")
        self.assertEqual(
            invalid_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_staff_cannot_send_estimate_when_client_has_no_email(self):
        estimate = Estimate.objects.create(
            estimate_number="EST-SEND-NO-EMAIL",
            client=self.other_client_profile,
            issue_date="2026-10-08",
        )
        self.client.force_authenticate(user=self.staff)

        response = self.client.post(
            reverse("estimate-send", args=[estimate.pk]),
            {},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        estimate.refresh_from_db()
        self.assertEqual(estimate.status, Estimate.Status.DRAFT)

    def test_non_staff_cannot_send_estimates(self):
        estimate = Estimate.objects.create(
            estimate_number="EST-SEND-002",
            client=self.client_profile,
            issue_date="2026-10-08",
        )
        self.client.force_authenticate(user=self.client_user)
        response = self.client.post(reverse("estimate-send", args=[estimate.pk]), {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        estimate.refresh_from_db()
        self.assertEqual(estimate.status, Estimate.Status.DRAFT)

    def test_client_can_accept_or_decline_sent_estimate(self):
        accepted = Estimate.objects.create(
            estimate_number="EST-ACCEPT-001",
            client=self.client_profile,
            issue_date="2026-10-08",
            status=Estimate.Status.SENT,
        )
        declined = Estimate.objects.create(
            estimate_number="EST-DECLINE-001",
            client=self.client_profile,
            issue_date="2026-10-08",
            status=Estimate.Status.SENT,
        )
        self.client.force_authenticate(user=self.client_user)

        accepted_response = self.client.post(
            reverse("client-estimate-accept", args=[accepted.pk]), {}, format="json"
        )
        declined_response = self.client.post(
            reverse("client-estimate-decline", args=[declined.pk]), {}, format="json"
        )
        self.assertEqual(accepted_response.status_code, status.HTTP_200_OK)
        self.assertEqual(accepted_response.data["status"], Estimate.Status.ACCEPTED)
        self.assertEqual(declined_response.status_code, status.HTTP_200_OK)
        self.assertEqual(declined_response.data["status"], Estimate.Status.DECLINED)

    def test_client_cannot_decide_draft_or_other_clients_estimate(self):
        draft = Estimate.objects.create(
            estimate_number="EST-DRAFT-001",
            client=self.client_profile,
            issue_date="2026-10-08",
        )
        sent_other = Estimate.objects.create(
            estimate_number="EST-OTHER-SENT-001",
            client=self.other_client_profile,
            issue_date="2026-10-08",
            status=Estimate.Status.SENT,
        )
        self.client.force_authenticate(user=self.client_user)

        for action in ("accept", "decline"):
            draft_response = self.client.post(
                reverse(f"client-estimate-{action}", args=[draft.pk]), {}, format="json"
            )
            other_response = self.client.post(
                reverse(f"client-estimate-{action}", args=[sent_other.pk]), {}, format="json"
            )
            self.assertEqual(draft_response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertEqual(other_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_terminal_statuses_cannot_be_sent_or_decided_again(self):
        self.client.force_authenticate(user=self.staff)
        for index, terminal in enumerate((Estimate.Status.ACCEPTED, Estimate.Status.DECLINED, Estimate.Status.EXPIRED)):
            estimate = Estimate.objects.create(
                estimate_number=f"EST-TERMINAL-{index}",
                client=self.client_profile,
                issue_date="2026-10-08",
                status=terminal,
            )
            response = self.client.post(reverse("estimate-send", args=[estimate.pk]), {}, format="json")
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend"
    )
    @patch(
        "estimates.views.EmailMessage.send",
        side_effect=OSError("Email unavailable"),
    )
    def test_email_failure_keeps_estimate_in_draft(self, mock_send):
        estimate = Estimate.objects.create(
            estimate_number="EST-SEND-FAILURE",
            client=self.client_profile,
            issue_date="2026-10-08",
        )
        self.client.force_authenticate(user=self.staff)

        with self.assertRaises(OSError):
            self.client.post(
                reverse("estimate-send", args=[estimate.pk]),
                {},
                format="json",
            )

        estimate.refresh_from_db()
        self.assertEqual(estimate.status, Estimate.Status.DRAFT)
        mock_send.assert_called_once()

        
class EstimateNumberingTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="numbering_staff",
            email="numbering-staff@example.com",
            password="password",
            role=User.Role.HR_ADMIN,
        )
        client_user = User.objects.create_user(
            username="numbering_client",
            email="numbering-client@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=client_user,
            name="Numbering Client",
        )
        self.url = reverse("estimate-list-create")
        self.client.force_authenticate(user=self.staff)

    def create_payload(self, **overrides):
        payload = {
            "client": self.client_profile.id,
            "issue_date": "2026-10-08",
            "items": [
                {
                    "description": "Consulting",
                    "quantity": "1",
                    "unit_price": "100.00",
                }
            ],
        }
        payload.update(overrides)
        return payload

    def create_estimate(self, **overrides):
        return self.client.post(
            self.url,
            self.create_payload(**overrides),
            format="json",
        )

    def test_first_generated_number_follows_existing_numeric_estimates(self):
        existing_numbers = ("EST-001", "EST-004", "EST-CLIENT-001")
        existing = [
            Estimate.objects.create(
                estimate_number=number,
                client=self.client_profile,
                issue_date="2026-10-01",
            )
            for number in existing_numbers
        ]

        response = self.create_estimate()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["estimate_number"], "EST-005")
        for estimate, number in zip(existing, existing_numbers):
            estimate.refresh_from_db()
            self.assertEqual(estimate.estimate_number, number)

    def test_numbers_are_sequential_and_unique(self):
        first = self.create_estimate()
        second = self.create_estimate()
        third = self.create_estimate()

        self.assertEqual(
            [
                first.data["estimate_number"],
                second.data["estimate_number"],
                third.data["estimate_number"],
            ],
            ["EST-001", "EST-002", "EST-003"],
        )
        self.assertEqual(
            Estimate.objects.values("estimate_number").distinct().count(),
            3,
        )

    def test_non_numeric_client_estimate_number_does_not_advance_sequence(self):
        Estimate.objects.create(
            estimate_number="EST-CLIENT-001",
            client=self.client_profile,
            issue_date="2026-10-01",
        )

        response = self.create_estimate()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["estimate_number"], "EST-001")

    def test_client_supplied_number_cannot_override_generated_value(self):
        response = self.create_estimate(estimate_number="EST-999")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["estimate_number"], "EST-001")

    def test_existing_estimate_number_cannot_be_changed_during_update(self):
        estimate = Estimate.objects.create(
            estimate_number="EST-CLIENT-001",
            client=self.client_profile,
            issue_date="2026-10-01",
        )

        response = self.client.patch(
            reverse("estimate-detail", args=[estimate.pk]),
            {"estimate_number": "EST-999", "notes": "Updated"},
            format="json",
        )

        estimate.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["estimate_number"], "EST-CLIENT-001")
        self.assertEqual(estimate.estimate_number, "EST-CLIENT-001")


class EstimateNumberingConcurrencyTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.staff = User.objects.create_user(
            username="concurrent_numbering_staff",
            email="concurrent-numbering-staff@example.com",
            password="password",
            role=User.Role.HR_ADMIN,
        )
        client_user = User.objects.create_user(
            username="concurrent_numbering_client",
            email="concurrent-numbering-client@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=client_user,
            name="Concurrent Numbering Client",
        )
        self.url = reverse("estimate-list-create")

    def test_concurrent_creation_generates_distinct_numbers(self):
        request_barrier = Barrier(6)

        def create_estimate(index):
            close_old_connections()
            try:
                api_client = APIClient()
                api_client.force_authenticate(user=self.staff)
                request_barrier.wait(timeout=10)
                response = api_client.post(
                    self.url,
                    {
                        "client": self.client_profile.pk,
                        "issue_date": "2026-10-08",
                        "estimate_number": f"EST-CLIENT-{index}",
                    },
                    format="json",
                )
                return response.status_code, response.data.get("estimate_number")
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=6) as executor:
            results = list(executor.map(create_estimate, range(6)))

        self.assertEqual([code for code, _ in results], [status.HTTP_201_CREATED] * 6)
        generated_numbers = [number for _, number in results]
        self.assertEqual(len(set(generated_numbers)), 6)
        self.assertEqual(
            set(generated_numbers),
            {f"EST-{number:03d}" for number in range(1, 7)},
        )


class EstimatePDFTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="pdf_staff",
            email="pdf-staff@example.com",
            password="password",
            role=User.Role.HR_ADMIN,
        )
        self.client_user = User.objects.create_user(
            username="pdf_client",
            email="pdf-client@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=self.client_user,
            name="PDF Client",
            company="Example Company Ltd",
            email="billing@example.com",
            phone="+91 98765 43210",
            address="10 Market Road, Bengaluru",
        )
        self.other_client_user = User.objects.create_user(
            username="other_pdf_client",
            email="other-pdf-client@example.com",
            password="password",
            role=User.Role.CLIENT,
        )
        self.other_client_profile = Client.objects.create(
            user=self.other_client_user,
            name="Other PDF Client",
        )
        self.project = Project.objects.create(
            name="Portal Refresh Project",
            code="PDF-PROJECT-001",
            client=self.client_profile,
            deadline="2027-05-20",
        )
        self.estimate = Estimate.objects.create(
            estimate_number="EST-PDF-001",
            client=self.client_profile,
            project=self.project,
            issue_date="2026-10-08",
            expiry_date="2026-11-08",
            status=Estimate.Status.SENT,
            subtotal=Decimal("2500.00"),
            discount=Decimal("100.00"),
            tax=Decimal("450.00"),
            total=Decimal("2850.00"),
            notes="Estimate notes for the client.",
            terms="Payment is due within 30 days.",
        )
        EstimateItem.objects.create(
            estimate=self.estimate,
            description="Discovery and planning",
            quantity=Decimal("2.00"),
            unit_price=Decimal("1250.00"),
            amount=Decimal("2500.00"),
        )
        self.staff_url = reverse("estimate-pdf", args=[self.estimate.pk])
        self.client_url = reverse("client-estimate-pdf", args=[self.estimate.pk])

    @staticmethod
    def pdf_bytes(response):
        return b"".join(response.streaming_content)

    def assert_pdf_response(self, response, expected_filename):
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertIn(
            f'attachment; filename="{expected_filename}"',
            response["Content-Disposition"],
        )
        content = self.pdf_bytes(response)
        self.assertTrue(content.startswith(b"%PDF-"))
        self.assertGreater(len(content), 100)
        return content

    def test_authorized_staff_can_download_pdf_with_estimate_content(self):
        self.client.force_authenticate(user=self.staff)
        content = self.assert_pdf_response(
            self.client.get(self.staff_url),
            "estimate-EST-PDF-001.pdf",
        )

        for expected_text in (
            "EST-PDF-001",
            "Issue date",
            "2026-10-08",
            "Expiry date",
            "2026-11-08",
            "Sent",
            "PDF Client",
            "Example Company Ltd",
            "billing@example.com",
            "+91 98765 43210",
            "10 Market Road, Bengaluru",
            "Portal Refresh Project",
            "PDF-PROJECT-001",
            "Discovery and planning",
            "2.00",
            "INR 1,250.00",
            "INR 2,500.00",
            "INR 100.00",
            "INR 450.00",
            "INR 2,850.00",
            "Estimate notes for the client.",
            "Payment is due within 30 days.",
        ):
            self.assertIn(expected_text.encode(), content)

    def test_all_authorized_staff_roles_can_download(self):
        for index, role in enumerate(("HR", User.Role.HR_ADMIN, User.Role.MANAGER, User.Role.SUPER_ADMIN)):
            user = User.objects.create_user(
                username=f"pdf_authorized_{index}",
                email=f"pdf-authorized-{index}@example.com",
                password="password",
                role=role,
            )
            self.client.force_authenticate(user=user)
            response = self.client.get(self.staff_url)
            self.assertEqual(response.status_code, status.HTTP_200_OK, role)
            self.assertEqual(response["Content-Type"], "application/pdf")

    def test_unauthenticated_user_cannot_download_pdf(self):
        response = self.client.get(self.staff_url)

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertNotEqual(response.get("Content-Type"), "application/pdf")

    def test_unauthorized_roles_cannot_download_staff_pdf(self):
        for index, role in enumerate((User.Role.EMPLOYEE, User.Role.FINANCE, User.Role.RECRUITER, User.Role.CLIENT)):
            user = self.client_user if role == User.Role.CLIENT else User.objects.create_user(
                username=f"pdf_unauthorized_{index}",
                email=f"pdf-unauthorized-{index}@example.com",
                password="password",
                role=role,
            )
            self.client.force_authenticate(user=user)
            response = self.client.get(self.staff_url)
            self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN, role)
            self.assertNotEqual(response.get("Content-Type"), "application/pdf")

    def test_client_can_download_own_pdf_but_not_another_clients_pdf(self):
        self.client.force_authenticate(user=self.client_user)
        own_response = self.client.get(self.client_url)
        self.assert_pdf_response(own_response, "estimate-EST-PDF-001.pdf")

        other_estimate = Estimate.objects.create(
            estimate_number="EST-PDF-OTHER",
            client=self.other_client_profile,
            issue_date="2026-10-08",
        )
        other_url = reverse("client-estimate-pdf", args=[other_estimate.pk])
        other_response = self.client.get(other_url)
        self.assertEqual(other_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertNotEqual(other_response.get("Content-Type"), "application/pdf")

    def test_optional_fields_do_not_break_pdf_and_project_deadline_is_not_expiry(self):
        estimate = Estimate.objects.create(
            estimate_number="EST-PDF-OPTIONAL",
            client=self.other_client_profile,
            issue_date="2026-10-08",
        )
        self.client.force_authenticate(user=self.staff)
        response = self.client.get(reverse("estimate-pdf", args=[estimate.pk]))
        content = self.assert_pdf_response(response, "estimate-EST-PDF-OPTIONAL.pdf")
        self.assertIn(b"Other PDF Client", content)
        self.assertNotIn(b"Expiry date", content)

    def test_long_line_item_list_generates_multiple_pdf_pages(self):
        EstimateItem.objects.bulk_create(
            [
                EstimateItem(
                    estimate=self.estimate,
                    description=f"Long service description number {index} " + ("with additional detail " * 4),
                    quantity=Decimal("1.00"),
                    unit_price=Decimal("25.00"),
                    amount=Decimal("25.00"),
                )
                for index in range(90)
            ]
        )
        self.client.force_authenticate(user=self.staff)

        response = self.client.get(self.staff_url)
        content = self.assert_pdf_response(response, "estimate-EST-PDF-001.pdf")

        self.assertGreaterEqual(len(re.findall(rb"/Type\s*/Page\b", content)), 2)

    def test_missing_estimate_returns_normal_api_error(self):
        self.client.force_authenticate(user=self.staff)

        response = self.client.get(reverse("estimate-pdf", args=[999999]))

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertNotEqual(response.get("Content-Type"), "application/pdf")

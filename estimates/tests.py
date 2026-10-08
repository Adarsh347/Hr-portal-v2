from datetime import date
from decimal import Decimal

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from projects.models import Client, Project

from .models import EstimateRequest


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

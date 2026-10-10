from datetime import date, timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from projects.models import Client
from .models import Contract


class ContractWorkflowTests(TestCase):
    def setUp(self):
        self.staff = User.objects.create_user(
            username="contract_staff",
            email="contract-staff@example.test",
            password="test-password",
            role=User.Role.HR_ADMIN,
        )
        self.employee = User.objects.create_user(
            username="contract_employee",
            email="contract-employee@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.client_user = User.objects.create_user(
            username="contract_client",
            email="contract-client@example.test",
            password="test-password",
            role=User.Role.CLIENT,
        )
        self.other_user = User.objects.create_user(
            username="other_contract_client",
            email="other-contract-client@example.test",
            password="test-password",
            role=User.Role.CLIENT,
        )

        self.client_profile = Client.objects.create(
            user=self.client_user,
            name="Contract Client",
            email=self.client_user.email,
        )
        self.other_profile = Client.objects.create(
            user=self.other_user,
            name="Other Contract Client",
            email=self.other_user.email,
        )

        self.contract = Contract.objects.create(
            title="Implementation Agreement",
            client=self.client_profile,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=30),
            value=Decimal("1500.00"),
        )
        self.api = APIClient()

    def test_staff_can_list_and_employee_is_forbidden(self):
        self.api.force_authenticate(self.staff)
        response = self.api.get("/api/contracts/")
        self.assertEqual(response.status_code, 200)

        self.api.force_authenticate(self.employee)
        self.assertEqual(self.api.get("/api/contracts/").status_code, 403)
        self.assertEqual(
            self.api.post("/api/contracts/", {}).status_code,
            403,
        )

    def test_staff_can_filter_contracts_by_status(self):
        Contract.objects.create(
            title="Active Agreement",
            client=self.client_profile,
            start_date=date.today(),
            value=Decimal("2000.00"),
            status=Contract.Status.ACTIVE,
        )

        self.api.force_authenticate(self.staff)

        response = self.api.get("/api/contracts/?status=ACTIVE")

        self.assertEqual(response.status_code, 200)
        results = response.data["results"] if isinstance(response.data, dict) else response.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["status"], Contract.Status.ACTIVE)

    def test_staff_status_filter_is_case_insensitive(self):
        self.api.force_authenticate(self.staff)

        response = self.api.get("/api/contracts/?status=draft")

        self.assertEqual(response.status_code, 200)
        results = response.data["results"] if isinstance(response.data, dict) else response.data
        self.assertTrue(
            all(item["status"] == Contract.Status.DRAFT for item in results)
        )

    def test_status_filter_does_not_change_client_contract_scope(self):
        Contract.objects.create(
            title="Other Client Active Agreement",
            client=self.other_profile,
            start_date=date.today(),
            value=Decimal("3000.00"),
            status=Contract.Status.ACTIVE,
        )

        self.api.force_authenticate(self.client_user)

        response = self.api.get("/api/contracts/client/")

        self.assertEqual(response.status_code, 200)
        results = response.data["results"] if isinstance(response.data, dict) else response.data
        self.assertEqual(
            [item["id"] for item in results],
            [self.contract.id],
        )

    def test_contract_numbers_are_unique_and_sequential(self):
        second_contract = Contract.objects.create(
            title="Second Implementation Agreement",
            client=self.client_profile,
            start_date=date.today(),
            value=Decimal("2200.00"),
        )

        first_number = int(self.contract.contract_number.removeprefix("CON-"))
        second_number = int(second_contract.contract_number.removeprefix("CON-"))

        self.assertRegex(self.contract.contract_number, r"^CON-\d{5,}$")
        self.assertRegex(second_contract.contract_number, r"^CON-\d{5,}$")
        self.assertEqual(second_number, first_number + 1)

    def test_staff_can_create_contract(self):
        self.api.force_authenticate(self.staff)
        response = self.api.post(
            "/api/contracts/",
            {
                "title": "New Service Agreement",
                "client": self.client_profile.id,
                "start_date": date.today().isoformat(),
                "value": "2500.00",
                "status": "DRAFT",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["created_by"], self.staff.id)
        self.assertTrue(response.data["contract_number"].startswith("CON-"))

    def test_client_only_sees_own_contracts(self):
        other_contract = Contract.objects.create(
            title="Other Client Agreement",
            client=self.other_profile,
            start_date=date.today(),
            value=Decimal("500.00"),
        )

        self.api.force_authenticate(self.client_user)
        response = self.api.get("/api/contracts/client/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [item["id"] for item in response.data],
            [self.contract.id],
        )
        self.assertEqual(
            self.api.get(
                f"/api/contracts/client/{self.contract.id}/"
            ).status_code,
            200,
        )
        self.assertEqual(
            self.api.get(
                f"/api/contracts/client/{other_contract.id}/"
            ).status_code,
            404,
        )

    def test_client_cannot_access_staff_endpoints_or_modify_contract(self):
        self.api.force_authenticate(self.client_user)
        self.assertEqual(self.api.get("/api/contracts/").status_code, 403)
        self.assertEqual(
            self.api.patch(
                f"/api/contracts/{self.contract.id}/",
                {"title": "Changed by client"},
                format="json",
            ).status_code,
            403,
        )

    def test_invalid_contract_dates_are_rejected_by_model_validation(self):
        invalid_contract = Contract(
            title="Invalid Date Agreement",
            client=self.client_profile,
            start_date=date.today(),
            end_date=date.today() - timedelta(days=1),
            value=Decimal("100.00"),
        )
        with self.assertRaises(ValidationError):
            invalid_contract.full_clean()

    def test_staff_can_download_contract_pdf(self):
        self.api.force_authenticate(self.staff)
        response = self.api.get(
            f"/api/contracts/{self.contract.id}/pdf/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertIn(b"%PDF", response.content[:10])
        self.assertIn(
            f'{self.contract.contract_number}.pdf',
            response["Content-Disposition"],
        )

    def test_client_can_download_only_own_contract_pdf(self):
        other_contract = Contract.objects.create(
            title="Other Client Agreement",
            client=self.other_profile,
            start_date=date.today(),
            value=Decimal("500.00"),
        )

        self.api.force_authenticate(self.client_user)

        own_response = self.api.get(
            f"/api/contracts/client/{self.contract.id}/pdf/"
        )
        self.assertEqual(own_response.status_code, 200)
        self.assertEqual(own_response["Content-Type"], "application/pdf")
        self.assertIn(b"%PDF", own_response.content[:10])

        other_response = self.api.get(
            f"/api/contracts/client/{other_contract.id}/pdf/"
        )
        self.assertEqual(other_response.status_code, 404)

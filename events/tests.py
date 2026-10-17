from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from accounts.models import User
from projects.models import Client, Notification, Project

from events.models import Event, EventParticipant


class EventAPITests(APITestCase):
    def setUp(self):
        self.organizer = User.objects.create_user(
            username="event_owner",
            email="event-owner@example.test",
            password="test-password",
            role=User.Role.MANAGER,
        )
        self.invitee = User.objects.create_user(
            username="event_invitee",
            email="event-invitee@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.other = User.objects.create_user(
            username="event_other",
            email="event-other@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.client_user = User.objects.create_user(
            username="event_client",
            email="event-client@example.test",
            password="test-password",
            role=User.Role.CLIENT,
        )
        self.client_record = Client.objects.create(
            user=self.client_user,
            name="Example Client",
        )
        self.project = Project.objects.create(
            name="Client Project",
            code="EVENT-CLIENT-PROJECT",
            client=self.client_record,
            project_manager=self.organizer,
        )
        self.project.members.add(self.invitee)
        self.api = APIClient()
        self.api.force_authenticate(self.organizer)

    def event_payload(self, **overrides):
        start = timezone.now() + timedelta(days=3)
        payload = {
            "title": "Planning meeting",
            "description": "Review milestones",
            "start_at": start.isoformat(),
            "end_at": (start + timedelta(hours=1)).isoformat(),
            "timezone": "UTC",
            "location": "Room 4",
            "category": "MEETING",
            "visibility": "PRIVATE",
        }
        payload.update(overrides)
        return payload

    def test_create_edit_delete_and_private_visibility(self):
        response = self.api.post("/api/events/", self.event_payload(), format="json")
        self.assertEqual(response.status_code, 201)
        event_id = response.data["id"]

        other_api = APIClient()
        other_api.force_authenticate(self.other)
        self.assertEqual(other_api.get(f"/api/events/{event_id}/").status_code, 404)

        response = self.api.patch(
            f"/api/events/{event_id}/",
            {"title": "Updated planning meeting"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["title"], "Updated planning meeting")

        self.assertEqual(self.api.delete(f"/api/events/{event_id}/").status_code, 204)
        self.assertFalse(self.api.get("/api/events/").data)
        self.assertTrue(Event.objects.get(pk=event_id).is_cancelled)

    def test_invalid_event_times_are_rejected(self):
        start = timezone.now() + timedelta(days=2)
        response = self.api.post(
            "/api/events/",
            self.event_payload(
                start_at=start.isoformat(),
                end_at=(start - timedelta(minutes=1)).isoformat(),
            ),
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("end_at", response.data)

    def test_shared_invitation_and_response(self):
        response = self.api.post(
            "/api/events/",
            self.event_payload(
                visibility="SHARED",
                participant_ids=[self.invitee.pk],
            ),
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        event_id = response.data["id"]
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.invitee,
                title="Event invited to",
            ).exists()
        )

        invitee_api = APIClient()
        invitee_api.force_authenticate(self.invitee)
        response = invitee_api.post(
            f"/api/events/{event_id}/respond/",
            {"status": EventParticipant.Status.ACCEPTED},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            EventParticipant.objects.get(event_id=event_id, user=self.invitee).status,
            EventParticipant.Status.ACCEPTED,
        )
        response = self.api.patch(
            f"/api/events/{event_id}/",
            {"participant_ids": []},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.invitee,
                title="Event invitation removed",
            ).exists()
        )

        declined_response = self.api.post(
            "/api/events/",
            self.event_payload(
                title="Optional workshop",
                visibility="SHARED",
                participant_ids=[self.invitee.pk],
            ),
            format="json",
        )
        self.assertEqual(declined_response.status_code, 201)
        response = invitee_api.post(
            f"/api/events/{declined_response.data['id']}/respond/",
            {"status": EventParticipant.Status.DECLINED},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            EventParticipant.objects.get(
                event_id=declined_response.data["id"], user=self.invitee
            ).status,
            EventParticipant.Status.DECLINED,
        )

    def test_project_event_access_and_client_internal_isolation(self):
        internal = Event.objects.create(
            organizer=self.organizer,
            project=self.project,
            title="Internal review",
            start_at=timezone.now() + timedelta(days=1),
            end_at=timezone.now() + timedelta(days=1, hours=1),
            visibility=Event.Visibility.PRIVATE,
        )
        project_event = Event.objects.create(
            organizer=self.organizer,
            project=self.project,
            title="Client review",
            start_at=timezone.now() + timedelta(days=2),
            end_at=timezone.now() + timedelta(days=2, hours=1),
            visibility=Event.Visibility.PROJECT,
            client_visible=True,
        )

        client_api = APIClient()
        client_api.force_authenticate(self.client_user)
        response = client_api.get("/api/events/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [project_event.pk])
        self.assertEqual(client_api.get(f"/api/events/{internal.pk}/").status_code, 404)

        member_api = APIClient()
        member_api.force_authenticate(self.invitee)
        self.assertIn(
            project_event.pk,
            [item["id"] for item in member_api.get("/api/events/").data],
        )
        unrelated_staff_api = APIClient()
        unrelated_staff_api.force_authenticate(self.other)
        self.assertEqual(
            unrelated_staff_api.get(f"/api/events/{project_event.pk}/").status_code,
            404,
        )

        unrelated = User.objects.create_user(
            username="other_client",
            email="other-client@example.test",
            password="test-password",
            role=User.Role.CLIENT,
        )
        unrelated_api = APIClient()
        unrelated_api.force_authenticate(unrelated)
        self.assertFalse(unrelated_api.get("/api/events/").data)

    def test_date_range_and_upcoming_endpoint(self):
        first = timezone.now() + timedelta(days=4)
        inside = Event.objects.create(
            organizer=self.organizer,
            title="In range",
            start_at=first,
            end_at=first + timedelta(hours=1),
        )
        outside = Event.objects.create(
            organizer=self.organizer,
            title="Out of range",
            start_at=first + timedelta(days=4),
            end_at=first + timedelta(days=4, hours=1),
        )
        response = self.api.get(
            "/api/events/",
            {
                "start": (first - timedelta(minutes=1)).isoformat(),
                "end": (first + timedelta(hours=2)).isoformat(),
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [inside.pk])
        self.assertNotIn(outside.pk, [item["id"] for item in response.data])

        response = self.api.get("/api/events/upcoming/")
        self.assertEqual(response.status_code, 200)
        self.assertIn(inside.pk, [item["id"] for item in response.data])

    def test_invitation_options_are_scoped_to_accessible_project_data(self):
        response = self.api.get("/api/events/options/")
        self.assertEqual(response.status_code, 200)
        self.assertIn(self.client_user.pk, [item["id"] for item in response.data["users"]])

        client_api = APIClient()
        client_api.force_authenticate(self.client_user)
        response = client_api.get("/api/events/options/")
        self.assertEqual(response.status_code, 200)
        candidate_ids = [item["id"] for item in response.data["users"]]
        self.assertIn(self.organizer.pk, candidate_ids)
        self.assertIn(self.invitee.pk, candidate_ids)
        self.assertNotIn(self.other.pk, candidate_ids)
        self.assertNotIn(self.client_user.pk, candidate_ids)
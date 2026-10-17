from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from cryptography.fernet import Fernet
from django.core import signing
from django.test import TestCase, override_settings
from django.utils import timezone
from googleapiclient.errors import HttpError
from rest_framework.test import APIClient

from accounts.models import User

from events.google_calendar import (
    GoogleCalendarError,
    credentials_for,
    decrypt_token,
    encrypt_token,
    sync_connection,
)
from events.models import Event, GoogleCalendarConnection


class GoogleCalendarSyncTests(TestCase):
    def setUp(self):
        self.encryption_key = Fernet.generate_key().decode("ascii")
        self.settings_override = override_settings(
            EVENT_TOKEN_ENCRYPTION_KEY=self.encryption_key,
            GOOGLE_CALENDAR_CLIENT_ID="test-client-id",
            GOOGLE_CALENDAR_CLIENT_SECRET="test-client-secret",
            GOOGLE_CALENDAR_REDIRECT_URI="https://portal.example.test/api/events/google/callback/",
        )
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)
        self.user = User.objects.create_user(
            username="google_user",
            email="google-user@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.connection = GoogleCalendarConnection.objects.create(
            user=self.user,
            access_token_encrypted=encrypt_token("access-token"),
            refresh_token_encrypted=encrypt_token("refresh-token"),
            status=GoogleCalendarConnection.Status.CONNECTED,
        )

    @patch("events.google_calendar.credentials_for", return_value=object())
    @patch("events.google_calendar.build")
    def test_incremental_import_does_not_duplicate_google_events(self, build, _credentials):
        service = build.return_value
        service.events.return_value.list.return_value.execute.side_effect = [
            {
                "items": [{
                    "id": "google-event-1",
                    "etag": "etag-1",
                    "updated": "2026-10-17T12:00:00Z",
                    "summary": "Google planning",
                    "start": {"dateTime": "2026-10-20T10:00:00+01:00", "timeZone": "Europe/London"},
                    "end": {"dateTime": "2026-10-20T11:00:00+01:00", "timeZone": "Europe/London"},
                }],
                "nextSyncToken": "sync-token-1",
            },
            {"items": [], "nextSyncToken": "sync-token-2"},
        ]

        sync_connection(self.connection)
        self.connection.refresh_from_db()
        sync_connection(self.connection)

        self.assertEqual(Event.objects.filter(
            google_connection=self.connection,
            google_event_id="google-event-1",
        ).count(), 1)
        self.assertEqual(self.connection.sync_token, "sync-token-2")
        service.events.return_value.insert.assert_not_called()

    def test_expired_access_token_refreshes_and_persists_encrypted_token(self):
        credentials = MagicMock()
        credentials.expired = True
        credentials.refresh_token = "refresh-token"
        credentials.token = "new-access-token"
        credentials.expiry = timezone.now() + timedelta(hours=1)
        with patch("events.google_calendar.Credentials", return_value=credentials), patch(
            "events.google_calendar.Request"
        ):
            credentials_for(self.connection)

        self.connection.refresh_from_db()
        credentials.refresh.assert_called_once()
        self.assertEqual(decrypt_token(self.connection.access_token_encrypted), "new-access-token")
        self.assertNotEqual(self.connection.access_token_encrypted, "new-access-token")

    @patch("events.google_calendar.credentials_for", return_value=object())
    @patch("events.google_calendar.build")
    def test_portal_event_is_exported_only_once(self, build, _credentials):
        start = timezone.now() + timedelta(days=2)
        event = Event.objects.create(
            organizer=self.user,
            title="Portal meeting",
            start_at=start,
            end_at=start + timedelta(hours=1),
            timezone="UTC",
        )
        service = build.return_value
        service.events.return_value.list.return_value.execute.side_effect = [
            {"items": [], "nextSyncToken": "sync-token-1"},
            {"items": [], "nextSyncToken": "sync-token-2"},
        ]
        service.events.return_value.insert.return_value.execute.return_value = {
            "id": "portal-google-event",
            "etag": "etag-1",
            "updated": "2026-10-17T12:00:00Z",
        }

        sync_connection(self.connection)
        sync_connection(self.connection)

        event.refresh_from_db()
        self.assertEqual(event.google_event_id, "portal-google-event")
        service.events.return_value.insert.assert_called_once()

    @patch("events.google_calendar.credentials_for", return_value=object())
    @patch("events.google_calendar.build")
    def test_expired_incremental_sync_token_rebuilds_full_sync(self, build, _credentials):
        self.connection.sync_token = "expired-token"
        self.connection.save(update_fields=["sync_token"])
        response_410 = MagicMock()
        response_410.status = 410
        build.return_value.events.return_value.list.return_value.execute.side_effect = [
            HttpError(response_410, b"expired"),
            {"items": [], "nextSyncToken": "fresh-token"},
        ]

        sync_connection(self.connection)

        self.connection.refresh_from_db()
        self.assertEqual(self.connection.sync_token, "fresh-token")
        first_args = build.return_value.events.return_value.list.call_args_list[0].kwargs
        second_args = build.return_value.events.return_value.list.call_args_list[1].kwargs
        self.assertEqual(first_args["syncToken"], "expired-token")
        self.assertNotIn("syncToken", second_args)

    @patch("events.google_calendar.credentials_for", return_value=object())
    @patch("events.google_calendar.build")
    def test_google_api_errors_are_recorded_without_exposing_provider_payload(self, build, _credentials):
        response = MagicMock()
        response.status = 500
        error = HttpError(response, b"provider response with private details")
        build.return_value.events.return_value.list.return_value.execute.side_effect = error

        with self.assertRaisesMessage(GoogleCalendarError, "Google Calendar API request failed."):
            sync_connection(self.connection)

        self.connection.refresh_from_db()
        self.assertEqual(self.connection.status, GoogleCalendarConnection.Status.ERROR)
        self.assertEqual(self.connection.last_sync_error, "Google Calendar API request failed.")

    def test_status_endpoint_does_not_return_credentials(self):
        api = APIClient()
        api.force_authenticate(self.user)
        response = api.get("/api/events/google/status/")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["connected"])
        self.assertNotIn("access_token", response.data)
        self.assertNotIn("refresh_token", response.data)
        self.assertNotIn("access_token_encrypted", response.data)

    def test_google_connect_requires_token_encryption_configuration(self):
        with patch(
            "events.google_calendar.settings",
            SimpleNamespace(EVENT_TOKEN_ENCRYPTION_KEY="", SECRET_KEY=""),
        ):
            api = APIClient()
            api.force_authenticate(self.user)
            response = api.post("/api/events/google/connect/")

        self.assertEqual(response.status_code, 503)
        self.assertIn("secret_key", response.data["detail"].lower())

    def test_django_secret_key_derives_encryption_when_dedicated_key_is_absent(self):
        with override_settings(
            EVENT_TOKEN_ENCRYPTION_KEY="",
            SECRET_KEY="stable-test-django-secret-key",
        ):
            encrypted = encrypt_token("derived-key-token")
            self.assertEqual(decrypt_token(encrypted), "derived-key-token")
            self.assertNotEqual(encrypted, "derived-key-token")

    @patch("events.views.oauth_flow")
    def test_connect_returns_oauth_url_with_django_secret_fallback(self, oauth_flow):
        with override_settings(
            EVENT_TOKEN_ENCRYPTION_KEY="",
            GOOGLE_CALENDAR_CLIENT_ID="test-client-id",
            GOOGLE_CALENDAR_CLIENT_SECRET="test-client-secret",
            GOOGLE_CALENDAR_REDIRECT_URI="https://portal.example.test/api/events/google/callback/",
        ):
            oauth_flow.return_value.authorization_url.return_value = (
                "https://accounts.google.com/mock-authorize",
                "mock-state",
            )
            api = APIClient()
            api.force_authenticate(self.user)
            response = api.post("/api/events/google/connect/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data["authorization_url"],
            "https://accounts.google.com/mock-authorize",
        )

    @patch("events.google_calendar.Request")
    def test_disconnect_revokes_google_token_and_clears_encrypted_credentials(self, request_class):
        request_class.return_value.return_value.status = 200
        api = APIClient()
        api.force_authenticate(self.user)

        response = api.post("/api/events/google/disconnect/")

        self.assertEqual(response.status_code, 200)
        request_class.return_value.assert_called_once()
        self.connection.refresh_from_db()
        self.assertEqual(self.connection.access_token_encrypted, "")
        self.assertEqual(self.connection.refresh_token_encrypted, "")
        self.assertEqual(self.connection.status, GoogleCalendarConnection.Status.DISCONNECTED)

    @patch("events.views.oauth_flow")
    def test_client_oauth_callback_returns_to_client_calendar(self, oauth_flow):
        self.user.role = User.Role.CLIENT
        self.user.save(update_fields=["role"])
        credentials = MagicMock(
            token="new-access-token",
            refresh_token="new-refresh-token",
            expiry=timezone.now() + timedelta(hours=1),
            scopes=["https://www.googleapis.com/auth/calendar.events"],
        )
        oauth_flow.return_value.credentials = credentials
        state = signing.dumps(self.user.pk, salt="events.google.oauth")

        response = APIClient().get(
            "/api/events/google/callback/",
            {"state": state, "code": "mock-code"},
        )

        self.assertEqual(response.status_code, 302)
        self.assertIn("/client-calendar?google=connected", response["Location"])
        self.connection.refresh_from_db()
        self.assertEqual(decrypt_token(self.connection.access_token_encrypted), "new-access-token")
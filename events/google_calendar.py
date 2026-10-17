from datetime import datetime, time, timedelta
from urllib.parse import urlencode
from zoneinfo import ZoneInfo
from base64 import urlsafe_b64encode

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from django.conf import settings
from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone
from google.auth.exceptions import GoogleAuthError, RefreshError
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from google_auth_oauthlib.flow import Flow

from .models import Event, GoogleCalendarConnection

GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events"


class GoogleCalendarError(Exception):
    pass


def _client_configured():
    return bool(
        getattr(settings, "GOOGLE_CALENDAR_CLIENT_ID", "")
        and getattr(settings, "GOOGLE_CALENDAR_CLIENT_SECRET", "")
        and getattr(settings, "GOOGLE_CALENDAR_REDIRECT_URI", "")
    )


def _fernet():
    key = getattr(settings, "EVENT_TOKEN_ENCRYPTION_KEY", "")
    if not key:
        master_key = getattr(settings, "SECRET_KEY", "")
        if not master_key:
            raise GoogleCalendarError(
                "Configure DJANGO_SECRET_KEY or EVENT_TOKEN_ENCRYPTION_KEY "
                "for Google Calendar token encryption."
            )
        derived_key = HKDF(
            algorithm=hashes.SHA256(),
            length=32,
            salt=b"hr-portal-google-calendar-token-v1",
            info=b"oauth-token-encryption",
        ).derive(master_key.encode("utf-8"))
        key = urlsafe_b64encode(derived_key).decode("ascii")
    try:
        return Fernet(key.encode("ascii"))
    except (ValueError, UnicodeEncodeError):
        raise GoogleCalendarError("EVENT_TOKEN_ENCRYPTION_KEY must be a valid Fernet key.")


def encrypt_token(token):
    return _fernet().encrypt(token.encode("utf-8")).decode("ascii")


def decrypt_token(token):
    if not token:
        return None
    try:
        return _fernet().decrypt(token.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError, UnicodeEncodeError):
        raise GoogleCalendarError("Stored Google Calendar credentials cannot be decrypted.")


def oauth_flow(state=None):
    if not _client_configured():
        raise GoogleCalendarError("Google Calendar OAuth credentials are not configured.")
    flow = Flow.from_client_config(
        {
            "web": {
                "client_id": settings.GOOGLE_CALENDAR_CLIENT_ID,
                "client_secret": settings.GOOGLE_CALENDAR_CLIENT_SECRET,
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": "https://oauth2.googleapis.com/token",
                "redirect_uris": [settings.GOOGLE_CALENDAR_REDIRECT_URI],
            }
        },
        scopes=[GOOGLE_CALENDAR_SCOPE],
        state=state,
        redirect_uri=settings.GOOGLE_CALENDAR_REDIRECT_URI,
    )
    return flow


def credentials_for(connection):
    credentials = Credentials(
        token=decrypt_token(connection.access_token_encrypted),
        refresh_token=decrypt_token(connection.refresh_token_encrypted),
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.GOOGLE_CALENDAR_CLIENT_ID,
        client_secret=settings.GOOGLE_CALENDAR_CLIENT_SECRET,
        scopes=[GOOGLE_CALENDAR_SCOPE],
    )
    if credentials.expired or not credentials.token:
        if not credentials.refresh_token:
            raise GoogleCalendarError("Google authorization expired. Reconnect the account.")
        try:
            credentials.refresh(Request())
        except RefreshError as error:
            raise GoogleCalendarError("Google authorization was revoked or expired. Reconnect the account.") from error
        connection.access_token_encrypted = encrypt_token(credentials.token)
        connection.token_expires_at = credentials.expiry
        connection.save(update_fields=["access_token_encrypted", "token_expires_at", "updated_at"])
    return credentials


def _as_datetime(value, timezone_name):
    if "dateTime" in value:
        parsed = datetime.fromisoformat(value["dateTime"].replace("Z", "+00:00"))
        if timezone.is_naive(parsed):
            parsed = timezone.make_aware(parsed, ZoneInfo(value.get("timeZone", timezone_name)))
        return parsed
    event_date = datetime.fromisoformat(value["date"]).date()
    return timezone.make_aware(datetime.combine(event_date, time.min), ZoneInfo(timezone_name))


def _event_body(event):
    local_start = timezone.localtime(event.start_at, ZoneInfo(event.timezone))
    local_end = timezone.localtime(event.end_at, ZoneInfo(event.timezone))
    start = {"date": local_start.date().isoformat()} if event.all_day else {
        "dateTime": local_start.isoformat(),
        "timeZone": event.timezone,
    }
    all_day_end = local_end.date()
    if event.all_day and all_day_end <= local_start.date():
        all_day_end += timedelta(days=1)
    end = {"date": all_day_end.isoformat()} if event.all_day else {
        "dateTime": local_end.isoformat(),
        "timeZone": event.timezone,
    }
    return {
        "summary": event.title,
        "description": event.description,
        "location": event.location,
        "start": start,
        "end": end,
        "extendedProperties": {"private": {"hrPortalEventId": str(event.pk)}},
    }


def _import_google_event(connection, service_event):
    event_id = service_event.get("id")
    if not event_id:
        return
    existing = Event.objects.filter(
        google_connection=connection,
        google_event_id=event_id,
    ).first()
    if existing and existing.last_synced_at and existing.updated_at > existing.last_synced_at:
        return
    if service_event.get("status") == "cancelled":
        if existing:
            existing.is_cancelled = True
            existing.sync_source = Event.SyncSource.GOOGLE
            existing.save(update_fields=["is_cancelled", "sync_source"])
            Event.objects.filter(pk=existing.pk).update(last_synced_at=timezone.now())
        return

    start_value = service_event.get("start", {})
    end_value = service_event.get("end", {})
    timezone_name = (
        start_value.get("timeZone")
        or end_value.get("timeZone")
        or "UTC"
    )
    try:
        ZoneInfo(timezone_name)
    except Exception:
        timezone_name = "UTC"
    all_day = "date" in start_value
    start_at = _as_datetime(start_value, timezone_name)
    end_at = _as_datetime(end_value, timezone_name)
    defaults = {
        "organizer": connection.user,
        "title": service_event.get("summary") or "(No title)",
        "description": service_event.get("description", ""),
        "start_at": start_at,
        "end_at": end_at,
        "timezone": timezone_name,
        "location": service_event.get("location", ""),
        "all_day": all_day,
        "category": Event.Category.OTHER,
        "visibility": Event.Visibility.PRIVATE,
        "client_visible": False,
        "google_etag": service_event.get("etag", ""),
        "google_updated_at": _google_updated_at(service_event.get("updated")),
        "sync_source": Event.SyncSource.GOOGLE,
        "is_cancelled": False,
    }
    event, _ = Event.objects.update_or_create(
        google_connection=connection,
        google_event_id=event_id,
        defaults=defaults,
    )
    Event.objects.filter(pk=event.pk).update(last_synced_at=timezone.now())


def _google_updated_at(value):
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def revoke_connection(connection):
    token = decrypt_token(connection.refresh_token_encrypted) or decrypt_token(
        connection.access_token_encrypted
    )
    if not token:
        return
    try:
        response = Request()(
            "https://oauth2.googleapis.com/revoke",
            method="POST",
            body=urlencode({"token": token}),
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
    except GoogleAuthError as error:
        raise GoogleCalendarError("Google could not revoke the calendar connection.") from error
    if response.status >= 500:
        raise GoogleCalendarError("Google could not revoke the calendar connection.")


def sync_connection(connection):
    if connection.status != GoogleCalendarConnection.Status.CONNECTED:
        raise GoogleCalendarError("Connect a Google Calendar before syncing.")
    if not _client_configured():
        raise GoogleCalendarError("Google Calendar OAuth credentials are not configured.")

    try:
        credentials = credentials_for(connection)
        service = build("calendar", "v3", credentials=credentials, cache_discovery=False)
        list_args = {"calendarId": connection.calendar_id, "maxResults": 2500}
        list_args["singleEvents"] = True
        if connection.sync_token:
            list_args["syncToken"] = connection.sync_token
        else:
            list_args["timeMin"] = (timezone.now() - timedelta(days=365)).isoformat()

        next_sync_token = ""
        while True:
            result = service.events().list(**list_args).execute()
            for google_event in result.get("items", []):
                _import_google_event(connection, google_event)
            next_page = result.get("nextPageToken")
            if next_page:
                list_args["pageToken"] = next_page
                continue
            next_sync_token = result.get("nextSyncToken", "")
            break

        connection.sync_token = next_sync_token or connection.sync_token
        with transaction.atomic():
            pending_events = Event.objects.filter(
                organizer=connection.user,
            ).filter(
                Q(last_synced_at__isnull=True) | Q(updated_at__gt=F("last_synced_at"))
            ).order_by("id")
            for event in pending_events:
                if event.google_connection_id not in (None, connection.pk):
                    continue
                if event.is_cancelled:
                    if event.google_event_id:
                        try:
                            service.events().delete(
                                calendarId=connection.calendar_id,
                                eventId=event.google_event_id,
                            ).execute()
                        except HttpError as error:
                            if error.resp.status != 404:
                                raise
                    event.last_synced_at = timezone.now()
                    event.save(update_fields=["last_synced_at"])
                    continue

                body = _event_body(event)
                if event.google_event_id:
                    saved = service.events().update(
                        calendarId=connection.calendar_id,
                        eventId=event.google_event_id,
                        body=body,
                    ).execute()
                else:
                    saved = service.events().insert(
                        calendarId=connection.calendar_id,
                        body=body,
                    ).execute()
                event.google_connection = connection
                event.google_event_id = saved.get("id", event.google_event_id)
                event.google_etag = saved.get("etag", "")
                event.google_updated_at = _google_updated_at(saved.get("updated"))
                event.last_synced_at = timezone.now()
                event.save(update_fields=[
                    "google_connection", "google_event_id", "google_etag",
                    "google_updated_at", "last_synced_at",
                ])

        connection.last_sync_at = timezone.now()
        connection.last_sync_error = ""
        connection.status = GoogleCalendarConnection.Status.CONNECTED
        connection.save(update_fields=[
            "sync_token", "last_sync_at", "last_sync_error", "status", "updated_at",
        ])
        return connection
    except HttpError as error:
        if error.resp.status == 410 and connection.sync_token:
            connection.sync_token = ""
            connection.save(update_fields=["sync_token", "updated_at"])
            return sync_connection(connection)
        connection.status = GoogleCalendarConnection.Status.ERROR
        connection.last_sync_error = "Google Calendar API request failed."
        connection.save(update_fields=["status", "last_sync_error", "updated_at"])
        raise GoogleCalendarError(connection.last_sync_error) from error
    except GoogleCalendarError as error:
        connection.status = GoogleCalendarConnection.Status.ERROR
        connection.last_sync_error = str(error)
        connection.save(update_fields=["status", "last_sync_error", "updated_at"])
        raise
    except GoogleAuthError as error:
        connection.status = GoogleCalendarConnection.Status.ERROR
        connection.last_sync_error = "Google authorization could not be refreshed."
        connection.save(update_fields=["status", "last_sync_error", "updated_at"])
        raise GoogleCalendarError(connection.last_sync_error) from error
    except Exception as error:
        connection.status = GoogleCalendarConnection.Status.ERROR
        connection.last_sync_error = "Google Calendar synchronization failed."
        connection.save(update_fields=["status", "last_sync_error", "updated_at"])
        raise GoogleCalendarError(connection.last_sync_error) from error
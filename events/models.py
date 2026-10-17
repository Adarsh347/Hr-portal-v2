from django.conf import settings
from django.db import models


class Event(models.Model):
    class Category(models.TextChoices):
        MEETING = "MEETING", "Meeting"
        INTERVIEW = "INTERVIEW", "Interview"
        DEADLINE = "DEADLINE", "Deadline"
        LEAVE = "LEAVE", "Leave"
        TRAINING = "TRAINING", "Training"
        PERSONAL = "PERSONAL", "Personal"
        OTHER = "OTHER", "Other"

    class Visibility(models.TextChoices):
        PRIVATE = "PRIVATE", "Private"
        SHARED = "SHARED", "Shared"
        PROJECT = "PROJECT", "Project"

    class SyncSource(models.TextChoices):
        PORTAL = "PORTAL", "Portal"
        GOOGLE = "GOOGLE", "Google Calendar"

    organizer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="organized_events",
    )
    project = models.ForeignKey(
        "projects.Project",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="calendar_events",
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    start_at = models.DateTimeField(db_index=True)
    end_at = models.DateTimeField(db_index=True)
    timezone = models.CharField(max_length=64, default="UTC")
    location = models.CharField(max_length=255, blank=True)
    all_day = models.BooleanField(default=False)
    category = models.CharField(
        max_length=20,
        choices=Category.choices,
        default=Category.PERSONAL,
    )
    visibility = models.CharField(
        max_length=12,
        choices=Visibility.choices,
        default=Visibility.PRIVATE,
    )
    client_visible = models.BooleanField(default=False)
    reminder_minutes = models.PositiveSmallIntegerField(null=True, blank=True)
    is_cancelled = models.BooleanField(default=False)
    google_connection = models.ForeignKey(
        "GoogleCalendarConnection",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="events",
    )
    google_event_id = models.CharField(max_length=255, blank=True)
    google_etag = models.CharField(max_length=255, blank=True)
    google_updated_at = models.DateTimeField(null=True, blank=True)
    sync_source = models.CharField(
        max_length=10,
        choices=SyncSource.choices,
        default=SyncSource.PORTAL,
    )
    last_synced_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["start_at", "id"]
        indexes = [
            models.Index(fields=["organizer", "start_at"]),
            models.Index(fields=["project", "start_at"]),
            models.Index(fields=["visibility", "start_at"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["google_connection", "google_event_id"],
                condition=~models.Q(google_event_id=""),
                name="unique_google_calendar_event",
            )
        ]

    def __str__(self):
        return self.title


class EventParticipant(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        ACCEPTED = "ACCEPTED", "Accepted"
        DECLINED = "DECLINED", "Declined"

    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name="participants",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="event_invitations",
    )
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )
    invited_at = models.DateTimeField(auto_now_add=True)
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["user__username"]
        constraints = [
            models.UniqueConstraint(
                fields=["event", "user"],
                name="unique_event_participant",
            )
        ]
        indexes = [models.Index(fields=["user", "status", "event"])]

    def __str__(self):
        return f"{self.user} - {self.event} ({self.status})"


class GoogleCalendarConnection(models.Model):
    class Status(models.TextChoices):
        CONNECTED = "CONNECTED", "Connected"
        DISCONNECTED = "DISCONNECTED", "Disconnected"
        ERROR = "ERROR", "Error"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="google_calendar_connection",
    )
    access_token_encrypted = models.TextField(blank=True)
    refresh_token_encrypted = models.TextField(blank=True)
    token_expires_at = models.DateTimeField(null=True, blank=True)
    scope = models.CharField(max_length=500, blank=True)
    calendar_id = models.CharField(max_length=255, default="primary")
    sync_token = models.TextField(blank=True)
    status = models.CharField(
        max_length=12,
        choices=Status.choices,
        default=Status.DISCONNECTED,
    )
    last_sync_at = models.DateTimeField(null=True, blank=True)
    last_sync_error = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Google Calendar: {self.user} ({self.status})"


class EventReminderSent(models.Model):
    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name="reminder_deliveries",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="event_reminder_deliveries",
    )
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["event", "user"],
                name="unique_event_reminder_recipient",
            )
        ]

    def __str__(self):
        return f"Reminder for {self.event} to {self.user}"
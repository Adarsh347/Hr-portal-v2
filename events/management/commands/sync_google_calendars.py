from django.core.management.base import BaseCommand, CommandError

from events.google_calendar import GoogleCalendarError, sync_connection
from events.models import GoogleCalendarConnection


class Command(BaseCommand):
    help = "Synchronize connected users' Google Calendars."

    def handle(self, *args, **options):
        connections = GoogleCalendarConnection.objects.filter(
            status=GoogleCalendarConnection.Status.CONNECTED
        ).select_related("user")
        failed = 0
        for connection in connections.iterator():
            try:
                sync_connection(connection)
                self.stdout.write(self.style.SUCCESS(f"Synced user {connection.user_id}."))
            except GoogleCalendarError as error:
                failed += 1
                self.stderr.write(self.style.ERROR(f"User {connection.user_id}: {error}"))
        if failed:
            raise CommandError(f"Google Calendar sync failed for {failed} connection(s).")
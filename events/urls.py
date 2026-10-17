from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import EventViewSet
from .views import (
	GoogleCalendarCallbackView,
	GoogleCalendarConnectView,
	GoogleCalendarDisconnectView,
	GoogleCalendarStatusView,
	GoogleCalendarSyncView,
)

router = SimpleRouter()
router.register("", EventViewSet, basename="event")

urlpatterns = router.urls
urlpatterns = [
	path("google/connect/", GoogleCalendarConnectView.as_view(), name="google-calendar-connect"),
	path("google/callback/", GoogleCalendarCallbackView.as_view(), name="google-calendar-callback"),
	path("google/status/", GoogleCalendarStatusView.as_view(), name="google-calendar-status"),
	path("google/disconnect/", GoogleCalendarDisconnectView.as_view(), name="google-calendar-disconnect"),
	path("google/sync/", GoogleCalendarSyncView.as_view(), name="google-calendar-sync"),
] + router.urls
from django.urls import path

from .views import (
    DepartmentListView,
    DesignationListView,
    LocationListView,
)

urlpatterns = [
    path("departments/", DepartmentListView.as_view(), name="departments"),
    path("designations/", DesignationListView.as_view(), name="designations"),
    path("locations/", LocationListView.as_view(), name="locations"),
]

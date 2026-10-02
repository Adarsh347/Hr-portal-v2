from django.urls import path

from .views import (
    EstimateListCreateView,
    EstimateDetailView,
)


urlpatterns = [
    path(
        "",
        EstimateListCreateView.as_view(),
        name="estimate-list-create",
    ),
    path(
        "<int:pk>/",
        EstimateDetailView.as_view(),
        name="estimate-detail",
    ),
]

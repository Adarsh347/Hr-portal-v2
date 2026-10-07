from django.urls import path

from .views import (
    EstimateListCreateView,
    EstimateDetailView,
    ClientEstimateListView,
    ClientEstimateDetailView,
)


urlpatterns = [
    path(
        "",
        EstimateListCreateView.as_view(),
        name="estimate-list-create",
    ),
    path(
        "client/",
        ClientEstimateListView.as_view(),
        name="client-estimate-list",
    ),
    path(
        "client/<int:pk>/",
        ClientEstimateDetailView.as_view(),
        name="client-estimate-detail",
    ),
    path(
        "<int:pk>/",
        EstimateDetailView.as_view(),
        name="estimate-detail",
    ),
    
]

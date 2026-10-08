from django.urls import path

from .views import (
    EstimateListCreateView,
    EstimateDetailView,
    ClientEstimateListView,
    ClientEstimateDetailView,
)
from .request_views import (
    EstimateRequestApproveView,
    EstimateRequestDetailView,
    EstimateRequestGenerateProjectView,
    EstimateRequestListCreateView,
    EstimateRequestRejectView,
    EstimateRequestReviewView,
)


urlpatterns = [
    path(
        "requests/",
        EstimateRequestListCreateView.as_view(),
        name="estimate-request-list-create",
    ),
    path(
        "requests/<int:pk>/",
        EstimateRequestDetailView.as_view(),
        name="estimate-request-detail",
    ),
    path(
        "requests/<int:pk>/review/",
        EstimateRequestReviewView.as_view(),
        name="estimate-request-review",
    ),
    path(
        "requests/<int:pk>/approve/",
        EstimateRequestApproveView.as_view(),
        name="estimate-request-approve",
    ),
    path(
        "requests/<int:pk>/reject/",
        EstimateRequestRejectView.as_view(),
        name="estimate-request-reject",
    ),
    path(
        "requests/<int:pk>/generate-project/",
        EstimateRequestGenerateProjectView.as_view(),
        name="estimate-request-generate-project",
    ),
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

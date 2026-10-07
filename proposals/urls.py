from django.urls import path

from .views import (
    ProposalListCreateView,
    ProposalDetailView,
    ClientProposalListView,
    ClientProposalDetailView,
    ClientProposalActionView,
)


urlpatterns = [
    path(
        "",
        ProposalListCreateView.as_view(),
        name="proposal-list-create",
    ),
    path(
        "client/",
        ClientProposalListView.as_view(),
        name="client-proposal-list",
    ),
    path(
        "client/<int:pk>/",
        ClientProposalDetailView.as_view(),
        name="client-proposal-detail",
    ),
    path(
        "client/<int:pk>/action/",
        ClientProposalActionView.as_view(),
        name="client-proposal-action",
    ),
    path(
        "<int:pk>/",
        ProposalDetailView.as_view(),
        name="proposal-detail",
    ),
]
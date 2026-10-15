from django.db.models import Q

from .models import Project


PROJECT_ADMIN_ROLES = {"SUPER_ADMIN", "HR_ADMIN", "MANAGER"}
CLIENT_CONTACT_ROLES = {
    "SUPER_ADMIN",
    "HR_ADMIN",
    "MANAGER",
    "FINANCE",
}


def is_project_admin(user):
    return bool(
        user
        and user.is_authenticated
        and user.role in PROJECT_ADMIN_ROLES
    )


def accessible_projects(user):
    if not user or not user.is_authenticated:
        return Project.objects.none()

    if is_project_admin(user):
        return Project.objects.all()

    if user.role == "CLIENT":
        client = getattr(user, "client_profile", None)
        if not client:
            return Project.objects.none()
        return Project.objects.filter(client=client)

    return Project.objects.filter(
        Q(members=user) | Q(project_manager=user)
    ).distinct()


def can_access_project(user, project):
    if not user or not user.is_authenticated:
        return False
    if is_project_admin(user):
        return True
    if user.role == "CLIENT":
        client = getattr(user, "client_profile", None)
        return bool(client and project.client_id == client.id)
    return (
        project.project_manager_id == user.id
        or project.members.filter(pk=user.pk).exists()
    )


def can_manage_project(user, project):
    return bool(
        is_project_admin(user)
        or (
            user
            and user.is_authenticated
            and project.project_manager_id == user.id
            and user.role != "CLIENT"
        )
    )


def scope_to_accessible_projects(queryset, user, project_lookup):
    if user and user.is_authenticated and user.role == "CLIENT":
        return queryset.none()
    project_ids = accessible_projects(user).values("pk")
    return queryset.filter(
        **{f"{project_lookup}__in": project_ids}
    ).distinct()
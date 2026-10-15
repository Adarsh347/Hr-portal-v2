from datetime import date
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from employees.models import Employee
from projects.models import (
    Client,
    Milestone,
    Notification,
    Project,
    ProjectFeedback,
    RecurringTask,
    Task,
    TaskAttachment,
    TaskChecklistItem,
    TaskComment,
    TaskCommentMention,
    TaskLabel,
    TaskLabelAssignment,
    TaskTimeEntry,
)


class ProjectTeamMemberAccessAPITests(TestCase):
    def setUp(self):
        self.project_manager = self.create_employee_user(
            "assigned_project_manager",
            "assigned-project-manager@example.test",
            "TEAM-MANAGER",
        )
        self.project_member = self.create_employee_user(
            "selected_project_member",
            "selected-project-member@example.test",
            "TEAM-MEMBER",
        )
        self.other_member = self.create_employee_user(
            "unrelated_project_member",
            "unrelated-project-member@example.test",
            "OTHER-MEMBER",
        )
        self.managed_project = Project.objects.create(
            name="Managed Project",
            code="TEAM-MANAGED",
            project_manager=self.project_manager,
        )
        self.managed_project.members.add(self.project_member)
        other_project = Project.objects.create(
            name="Unrelated Project",
            code="TEAM-UNRELATED",
        )
        other_project.members.add(self.other_member)

        self.api_client = APIClient()
        self.api_client.force_authenticate(user=self.project_manager)

    def create_employee_user(self, username, email, employee_code):
        user = User.objects.create_user(
            username=username,
            email=email,
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        Employee.objects.create(
            user=user,
            employee_code=employee_code,
            first_name=username,
            hire_date=date(2026, 1, 1),
        )
        return user

    def test_assigned_project_manager_gets_only_accessible_project_members(self):
        response = self.api_client.get("/api/projects/team-members/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [member["user_id"] for member in response.data],
            [self.project_member.id],
        )


class TaskWorkflowAPITests(TestCase):
    def setUp(self):
        self.actor = User.objects.create_user(
            username="task_manager",
            email="task-manager@example.test",
            password="test-password",
            role=User.Role.MANAGER,
        )
        self.assignee = User.objects.create_user(
            username="task_assignee",
            email="task-assignee@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.project = Project.objects.create(
            name="Task Workflow Project",
            code="TASK-WORKFLOW",
        )
        self.project.members.add(self.assignee)
        self.milestone = Milestone.objects.create(
            project=self.project,
            name="Milestone One",
        )
        self.task = Task.objects.create(
            project=self.project,
            milestone=self.milestone,
            title="Prepare launch plan",
            description="Coordinate launch work.",
            assigned_to=self.assignee,
            created_by=self.actor,
            status=Task.Status.IN_PROGRESS,
            priority=Task.Priority.HIGH,
            estimated_hours="4.50",
        )
        self.api_client = APIClient()
        self.api_client.force_authenticate(user=self.actor)

    def test_clone_copies_task_details_checklist_and_labels_as_new_work(self):
        TaskChecklistItem.objects.create(
            task=self.task,
            title="Confirm release notes",
            is_completed=True,
        )
        label = TaskLabel.objects.create(name="Launch")
        TaskLabelAssignment.objects.create(task=self.task, label=label)

        response = self.api_client.post(
            f"/api/projects/tasks/{self.task.pk}/clone/"
        )

        self.assertEqual(response.status_code, 201)
        clone = Task.objects.get(pk=response.data["id"])
        self.assertEqual(clone.title, "Prepare launch plan (Copy)")
        self.assertEqual(clone.project_id, self.task.project_id)
        self.assertEqual(clone.milestone_id, self.task.milestone_id)
        self.assertEqual(clone.assigned_to_id, self.assignee.id)
        self.assertEqual(clone.created_by_id, self.actor.id)
        self.assertEqual(clone.description, self.task.description)
        self.assertEqual(clone.priority, self.task.priority)
        self.assertEqual(clone.status, Task.Status.TODO)
        self.assertIsNone(clone.completed_at)

        checklist_copy = TaskChecklistItem.objects.get(task=clone)
        self.assertEqual(checklist_copy.title, "Confirm release notes")
        self.assertFalse(checklist_copy.is_completed)
        self.assertTrue(
            TaskLabelAssignment.objects.filter(task=clone, label=label).exists()
        )
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.assignee,
                task=clone,
                title="Task assigned to you",
            ).exists()
        )

    def test_status_updates_manage_completion_timestamp_and_notify_assignee(self):
        response = self.api_client.patch(
            f"/api/projects/tasks/{self.task.pk}/",
            {"status": Task.Status.COMPLETED},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.task.refresh_from_db()
        first_completed_at = self.task.completed_at
        self.assertIsNotNone(first_completed_at)
        self.assertTrue(
            Notification.objects.filter(
                recipient=self.assignee,
                task=self.task,
                title="Task status updated",
            ).exists()
        )

        response = self.api_client.patch(
            f"/api/projects/tasks/{self.task.pk}/",
            {"title": "Prepare launch checklist"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.task.refresh_from_db()
        self.assertEqual(self.task.completed_at, first_completed_at)

        response = self.api_client.patch(
            f"/api/projects/tasks/{self.task.pk}/",
            {"status": Task.Status.IN_PROGRESS},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.task.refresh_from_db()
        self.assertIsNone(self.task.completed_at)


class MilestoneWorkflowAPITests(TestCase):
    def setUp(self):
        self.manager = User.objects.create_user(
            username="milestone_manager",
            email="milestone-manager@example.test",
            password="test-password",
            role=User.Role.MANAGER,
        )
        self.project = Project.objects.create(
            name="Milestone Project",
            code="MILESTONE-PROJECT",
        )
        self.other_project = Project.objects.create(
            name="Other Milestone Project",
            code="OTHER-MILESTONE-PROJECT",
        )
        self.milestone = Milestone.objects.create(
            project=self.project,
            name="Planning",
            start_date=date(2026, 1, 1),
            due_date=date(2026, 1, 15),
        )
        self.api_client = APIClient()
        self.api_client.force_authenticate(user=self.manager)

    def test_milestone_list_can_be_filtered_by_project(self):
        Milestone.objects.create(
            project=self.other_project,
            name="Other planning",
        )

        response = self.api_client.get(
            "/api/projects/milestones/",
            {"project": self.project.id},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["id"], self.milestone.id)
        self.assertEqual(response.data[0]["project_name"], self.project.name)

    def test_milestone_can_be_created_updated_and_deleted(self):
        create_response = self.api_client.post(
            "/api/projects/milestones/",
            {
                "project": self.project.id,
                "name": "Delivery",
                "description": "Ship the deliverable.",
                "start_date": "2026-01-16",
                "due_date": "2026-01-30",
                "status": Milestone.Status.IN_PROGRESS,
            },
            format="json",
        )
        self.assertEqual(create_response.status_code, 201)
        milestone_id = create_response.data["id"]

        update_response = self.api_client.patch(
            f"/api/projects/milestones/{milestone_id}/",
            {"name": "Final Delivery", "status": Milestone.Status.COMPLETED},
            format="json",
        )
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(update_response.data["name"], "Final Delivery")
        self.assertEqual(update_response.data["status"], Milestone.Status.COMPLETED)

        task = Task.objects.create(
            project=self.project,
            milestone_id=milestone_id,
            title="Delivery task",
            created_by=self.manager,
        )
        delete_response = self.api_client.delete(
            f"/api/projects/milestones/{milestone_id}/"
        )
        self.assertEqual(delete_response.status_code, 204)
        task.refresh_from_db()
        self.assertIsNone(task.milestone_id)

    def test_milestone_rejects_start_date_after_due_date(self):
        response = self.api_client.post(
            "/api/projects/milestones/",
            {
                "project": self.project.id,
                "name": "Invalid dates",
                "start_date": "2026-02-02",
                "due_date": "2026-02-01",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("start_date", response.data)

    def test_task_cannot_be_assigned_to_another_projects_milestone(self):
        response = self.api_client.post(
            "/api/projects/tasks/",
            {
                "project": self.project.id,
                "milestone": self.other_project.milestones.create(
                    name="Foreign milestone"
                ).id,
                "title": "Mismatched task",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("milestone", response.data)


class TaskTimeEntryWorkflowAPITests(TestCase):
    def setUp(self):
        self.manager = User.objects.create_user(
            username="time_manager",
            email="time-manager@example.test",
            password="test-password",
            role=User.Role.MANAGER,
        )
        self.employee = User.objects.create_user(
            username="time_employee",
            email="time-employee@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.project = Project.objects.create(
            name="Time Tracking Project",
            code="TIME-TRACKING",
        )
        self.task = Task.objects.create(
            project=self.project,
            title="Implement time tracking",
            created_by=self.manager,
        )
        self.project.members.add(self.employee)
        self.api_client = APIClient()
        self.api_client.force_authenticate(user=self.employee)

    def test_create_sets_owner_and_rejects_non_positive_hours(self):
        response = self.api_client.post(
            "/api/projects/time-entries/",
            {
                "task": self.task.id,
                "date": "2026-10-09",
                "hours": "2.25",
                "description": "Implemented the API.",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        entry = TaskTimeEntry.objects.get(pk=response.data["id"])
        self.assertEqual(entry.user_id, self.employee.id)
        self.assertEqual(str(entry.hours), "2.25")
        self.assertTrue(response.data["can_edit"])

        for invalid_hours in ("0", "-1.25"):
            invalid_response = self.api_client.post(
                "/api/projects/time-entries/",
                {
                    "task": self.task.id,
                    "date": "2026-10-09",
                    "hours": invalid_hours,
                },
                format="json",
            )
            self.assertEqual(invalid_response.status_code, 400)
        self.assertEqual(TaskTimeEntry.objects.count(), 1)

    def test_owner_can_edit_and_delete_time_entry(self):
        entry = TaskTimeEntry.objects.create(
            task=self.task,
            user=self.employee,
            date=date(2026, 10, 8),
            hours="1.50",
        )
        update_response = self.api_client.patch(
            f"/api/projects/time-entries/{entry.id}/",
            {
                "hours": "2.75",
                "description": "Updated log.",
                "user": self.manager.id,
            },
            format="json",
        )
        self.assertEqual(update_response.status_code, 200)
        entry.refresh_from_db()
        self.assertEqual(str(entry.hours), "2.75")
        self.assertEqual(entry.description, "Updated log.")
        self.assertEqual(entry.user_id, self.employee.id)

        delete_response = self.api_client.delete(
            f"/api/projects/time-entries/{entry.id}/"
        )
        self.assertEqual(delete_response.status_code, 204)
        self.assertFalse(TaskTimeEntry.objects.filter(pk=entry.id).exists())

    def test_other_employee_cannot_change_an_entry_but_manager_can(self):
        entry = TaskTimeEntry.objects.create(
            task=self.task,
            user=self.employee,
            date=date(2026, 10, 8),
            hours="1.50",
        )
        other_employee = User.objects.create_user(
            username="other_time_employee",
            email="other-time-employee@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.api_client.force_authenticate(user=other_employee)
        denied = self.api_client.patch(
            f"/api/projects/time-entries/{entry.id}/",
            {"hours": "9.00"},
            format="json",
        )
        self.assertEqual(denied.status_code, 404)

        self.api_client.force_authenticate(user=self.manager)
        allowed = self.api_client.patch(
            f"/api/projects/time-entries/{entry.id}/",
            {"hours": "3.00"},
            format="json",
        )
        self.assertEqual(allowed.status_code, 200)
        self.assertTrue(allowed.data["can_edit"])
        entry.refresh_from_db()
        self.assertEqual(str(entry.hours), "3.00")

    def test_time_entries_can_be_filtered_by_task_or_project(self):
        other_task = Task.objects.create(
            project=self.project,
            title="Another task",
            created_by=self.manager,
        )
        entry = TaskTimeEntry.objects.create(
            task=self.task,
            user=self.employee,
            date=date(2026, 10, 8),
            hours="1.00",
        )
        TaskTimeEntry.objects.create(
            task=other_task,
            user=self.employee,
            date=date(2026, 10, 8),
            hours="2.00",
        )

        task_response = self.api_client.get(
            "/api/projects/time-entries/", {"task": self.task.id}
        )
        project_response = self.api_client.get(
            "/api/projects/time-entries/", {"project": self.project.id}
        )
        self.assertEqual(task_response.status_code, 200)
        self.assertEqual([item["id"] for item in task_response.data], [entry.id])
        self.assertEqual(project_response.status_code, 200)
        self.assertEqual(len(project_response.data), 2)


class ClientProjectFeedbackWorkflowAPITests(TestCase):
    def setUp(self):
        self.client_user = User.objects.create_user(
            username="feedback_client",
            email="feedback-client@example.test",
            password="test-password",
            role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=self.client_user,
            name="Feedback Client",
            company="Example Client",
            email=self.client_user.email,
        )
        self.other_client_user = User.objects.create_user(
            username="other_feedback_client",
            email="other-feedback-client@example.test",
            password="test-password",
            role=User.Role.CLIENT,
        )
        self.other_client = Client.objects.create(
            user=self.other_client_user,
            name="Other Client",
            company="Other Company",
        )
        self.project = Project.objects.create(
            name="Feedback Project",
            code="FEEDBACK-PROJECT",
            client=self.client_profile,
        )
        self.other_project = Project.objects.create(
            name="Other Client Project",
            code="OTHER-FEEDBACK-PROJECT",
            client=self.other_client,
        )
        self.api_client = APIClient()
        self.api_client.force_authenticate(user=self.client_user)

    def test_client_can_submit_once_and_cannot_submit_for_another_client(self):
        response = self.api_client.post(
            "/api/projects/client-feedback/",
            {
                "project": self.project.id,
                "client": self.other_client.id,
                "rating": 5,
                "comment": "Excellent delivery.",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        feedback = ProjectFeedback.objects.get(pk=response.data["id"])
        self.assertEqual(feedback.client_id, self.client_profile.id)
        self.assertEqual(feedback.project_id, self.project.id)

        duplicate = self.api_client.post(
            "/api/projects/client-feedback/",
            {
                "project": self.project.id,
                "rating": 4,
                "comment": "A second submission.",
            },
            format="json",
        )
        self.assertEqual(duplicate.status_code, 400)
        self.assertEqual(ProjectFeedback.objects.count(), 1)

        other_project = self.api_client.post(
            "/api/projects/client-feedback/",
            {
                "project": self.other_project.id,
                "rating": 4,
                "comment": "Not my project.",
            },
            format="json",
        )
        self.assertEqual(other_project.status_code, 400)
        self.assertEqual(ProjectFeedback.objects.count(), 1)

    def test_client_can_only_list_and_edit_own_feedback(self):
        own_feedback = ProjectFeedback.objects.create(
            project=self.project,
            client=self.client_profile,
            rating=3,
            comment="Initial review.",
        )
        other_feedback = ProjectFeedback.objects.create(
            project=self.other_project,
            client=self.other_client,
            rating=2,
            comment="Private review.",
        )

        list_response = self.api_client.get(
            "/api/projects/client-feedback/"
        )
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual([item["id"] for item in list_response.data], [own_feedback.id])

        update_response = self.api_client.patch(
            f"/api/projects/client-feedback/{own_feedback.id}/",
            {"rating": 5, "comment": "Updated review."},
            format="json",
        )
        self.assertEqual(update_response.status_code, 200)
        own_feedback.refresh_from_db()
        self.assertEqual(own_feedback.rating, 5)
        self.assertEqual(own_feedback.comment, "Updated review.")

        wrong_project_update = self.api_client.patch(
            f"/api/projects/client-feedback/{own_feedback.id}/",
            {"project": self.other_project.id},
            format="json",
        )
        self.assertEqual(wrong_project_update.status_code, 400)

        inaccessible = self.api_client.get(
            f"/api/projects/client-feedback/{other_feedback.id}/"
        )
        self.assertEqual(inaccessible.status_code, 404)

    def test_rating_must_be_between_one_and_five_and_comment_required(self):
        for rating in (0, 6):
            response = self.api_client.post(
                "/api/projects/client-feedback/",
                {
                    "project": self.project.id,
                    "rating": rating,
                    "comment": "Rating validation.",
                },
                format="json",
            )
            self.assertEqual(response.status_code, 400)

        empty_comment = self.api_client.post(
            "/api/projects/client-feedback/",
            {"project": self.project.id, "rating": 5, "comment": "  "},
            format="json",
        )
        self.assertEqual(empty_comment.status_code, 400)

    def test_staff_can_review_feedback_but_regular_employees_cannot(self):
        feedback = ProjectFeedback.objects.create(
            project=self.project,
            client=self.client_profile,
            rating=4,
            comment="Staff review check.",
        )
        manager = User.objects.create_user(
            username="feedback_manager",
            email="feedback-manager@example.test",
            password="test-password",
            role=User.Role.MANAGER,
        )
        self.api_client.force_authenticate(user=manager)
        manager_response = self.api_client.get("/api/projects/feedback/")
        self.assertEqual(manager_response.status_code, 200)
        self.assertEqual(manager_response.data[0]["id"], feedback.id)

        admin = User.objects.create_user(
            username="feedback_admin",
            email="feedback-admin@example.test",
            password="test-password",
            role=User.Role.SUPER_ADMIN,
        )
        self.api_client.force_authenticate(user=admin)
        admin_response = self.api_client.get("/api/projects/feedback/")
        self.assertEqual(admin_response.status_code, 200)

        employee = User.objects.create_user(
            username="feedback_employee",
            email="feedback-employee@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.api_client.force_authenticate(user=employee)
        denied = self.api_client.get("/api/projects/feedback/")
        self.assertEqual(denied.status_code, 403)

    def test_non_client_cannot_submit_feedback(self):
        manager = User.objects.create_user(
            username="feedback_submit_manager",
            email="feedback-submit-manager@example.test",
            password="test-password",
            role=User.Role.MANAGER,
        )
        self.api_client.force_authenticate(user=manager)
        response = self.api_client.post(
            "/api/projects/client-feedback/",
            {
                "project": self.project.id,
                "rating": 5,
                "comment": "Not a client submission.",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 403)


class ProjectAccessControlAPITests(TestCase):
    def setUp(self):
        self.manager = User.objects.create_user(
            username="access_manager",
            email="access-manager@example.test",
            password="test-password",
            role=User.Role.MANAGER,
        )
        self.hr_admin = User.objects.create_user(
            username="access_hr",
            email="access-hr@example.test",
            password="test-password",
            role=User.Role.HR_ADMIN,
        )
        self.employee = User.objects.create_user(
            username="access_employee",
            email="access-employee@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.other_employee = User.objects.create_user(
            username="other_access_employee",
            email="other-access-employee@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.client_user = User.objects.create_user(
            username="access_client",
            email="access-client@example.test",
            password="test-password",
            role=User.Role.CLIENT,
        )
        self.client_profile = Client.objects.create(
            user=self.client_user,
            name="Access Client",
            company="Access Company",
            email="client-contact@example.test",
            phone="555-0100",
            address="10 Example Street",
        )
        self.project = Project.objects.create(
            name="Employee Project",
            code="EMPLOYEE-PROJECT",
            client=self.client_profile,
            budget="2500.00",
        )
        self.project.members.add(self.employee)
        self.other_project = Project.objects.create(
            name="Other Project",
            code="OTHER-PROJECT",
            budget="9000.00",
        )
        self.task = Task.objects.create(
            project=self.project,
            title="Assigned task",
            assigned_to=self.employee,
            created_by=self.manager,
        )
        self.other_task = Task.objects.create(
            project=self.other_project,
            title="Foreign task",
            assigned_to=self.other_employee,
            created_by=self.manager,
        )
        self.api_client = APIClient()
        self.api_client.force_authenticate(user=self.employee)

    def test_employee_only_lists_authorized_projects_and_cannot_create(self):
        response = self.api_client.get("/api/projects/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [self.project.id])
        self.assertIsNone(response.data[0]["client_details"]["email"])
        self.assertIsNone(response.data[0]["client_details"]["phone"])
        self.assertIsNone(response.data[0]["budget"])

        denied = self.api_client.post(
            "/api/projects/",
            {"name": "Unauthorized", "code": "UNAUTHORIZED"},
            format="json",
        )
        self.assertEqual(denied.status_code, 403)

        self.api_client.force_authenticate(user=self.manager)
        manager_response = self.api_client.get("/api/projects/")
        self.assertEqual(manager_response.status_code, 200)
        self.assertEqual(len(manager_response.data), 2)
        create_response = self.api_client.post(
            "/api/projects/",
            {"name": "Manager Project", "code": "MANAGER-PROJECT"},
            format="json",
        )
        self.assertEqual(create_response.status_code, 201)

        self.api_client.force_authenticate(user=self.hr_admin)
        hr_response = self.api_client.get("/api/projects/")
        self.assertEqual(hr_response.status_code, 200)
        self.assertEqual(len(hr_response.data), 3)

    def test_employee_project_reads_and_writes_are_scoped(self):
        self.assertEqual(
            self.api_client.get(f"/api/projects/{self.other_project.id}/").status_code,
            404,
        )
        self.assertEqual(
            self.api_client.delete(f"/api/projects/{self.project.id}/").status_code,
            403,
        )
        budget_update = self.api_client.patch(
            f"/api/projects/{self.project.id}/",
            {"budget": "1.00"},
            format="json",
        )
        self.assertEqual(budget_update.status_code, 403)
        self.project.refresh_from_db()
        self.assertEqual(str(self.project.budget), "2500.00")

        self.api_client.force_authenticate(user=self.manager)
        manager_update = self.api_client.patch(
            f"/api/projects/{self.project.id}/",
            {"budget": "3000.00"},
            format="json",
        )
        self.assertEqual(manager_update.status_code, 200)

    def test_employee_task_access_is_scoped_and_assignment_controls_updates(self):
        task_list = self.api_client.get("/api/projects/tasks/")
        self.assertEqual(task_list.status_code, 200)
        self.assertEqual([item["id"] for item in task_list.data], [self.task.id])
        self.assertEqual(
            self.api_client.get(f"/api/projects/tasks/{self.other_task.id}/").status_code,
            404,
        )

        status_update = self.api_client.patch(
            f"/api/projects/tasks/{self.task.id}/",
            {"status": Task.Status.IN_PROGRESS},
            format="json",
        )
        self.assertEqual(status_update.status_code, 200)
        self.assertEqual(
            self.api_client.delete(f"/api/projects/tasks/{self.task.id}/").status_code,
            403,
        )
        self.assertEqual(
            self.api_client.post(
                "/api/projects/tasks/",
                {"project": self.project.id, "title": "Unauthorized task"},
                format="json",
            ).status_code,
            403,
        )

        reassignment = self.api_client.patch(
            f"/api/projects/tasks/{self.task.id}/",
            {"assigned_to": self.other_employee.id},
            format="json",
        )
        self.assertEqual(reassignment.status_code, 403)

        self.api_client.force_authenticate(user=self.other_employee)
        self.assertEqual(
            self.api_client.patch(
                f"/api/projects/tasks/{self.task.id}/",
                {"status": Task.Status.COMPLETED},
                format="json",
            ).status_code,
            404,
        )

        self.api_client.force_authenticate(user=self.manager)
        manager_update = self.api_client.patch(
            f"/api/projects/tasks/{self.task.id}/",
            {"assigned_to": self.manager.id},
            format="json",
        )
        self.assertEqual(manager_update.status_code, 200)

    def test_client_contacts_are_not_visible_to_employees(self):
        self.assertEqual(
            self.api_client.get("/api/projects/clients/").status_code,
            403,
        )
        self.api_client.force_authenticate(user=self.manager)
        manager_clients = self.api_client.get("/api/projects/clients/")
        self.assertEqual(manager_clients.status_code, 200)
        self.assertEqual(manager_clients.data[0]["email"], self.client_profile.email)

        self.api_client.force_authenticate(user=self.client_user)
        own_clients = self.api_client.get("/api/projects/clients/")
        self.assertEqual(own_clients.status_code, 200)
        self.assertEqual([item["id"] for item in own_clients.data], [self.client_profile.id])
        self.assertEqual(self.api_client.get("/api/projects/tasks/").data, [])
        own_projects = self.api_client.get("/api/projects/")
        self.assertEqual([item["id"] for item in own_projects.data], [self.project.id])

    def test_employee_cannot_access_related_tools_for_another_project(self):
        foreign_milestone = Milestone.objects.create(
            project=self.other_project,
            name="Foreign milestone",
        )
        foreign_recurring_task = RecurringTask.objects.create(
            project=self.other_project,
            title="Foreign recurring task",
            frequency=RecurringTask.Frequency.WEEKLY,
            next_run=date(2026, 10, 16),
        )
        foreign_checklist = TaskChecklistItem.objects.create(
            task=self.other_task,
            title="Foreign checklist",
        )
        label = TaskLabel.objects.create(name="Access label")
        foreign_assignment = TaskLabelAssignment.objects.create(
            task=self.other_task,
            label=label,
        )
        other_label = TaskLabel.objects.create(name="Other access label")
        foreign_comment = TaskComment.objects.create(
            task=self.other_task,
            user=self.other_employee,
            comment="Foreign comment",
        )
        foreign_mention = TaskCommentMention.objects.create(
            comment=foreign_comment,
            mentioned_user=self.employee,
        )
        foreign_attachment = TaskAttachment.objects.create(
            task=self.other_task,
            uploaded_by=self.other_employee,
            file="task_attachments/foreign.txt",
            original_name="foreign.txt",
            file_size=1,
        )

        foreign_detail_urls = [
            f"/api/projects/milestones/{foreign_milestone.id}/",
            f"/api/projects/recurring-tasks/{foreign_recurring_task.id}/",
            f"/api/projects/checklist/{foreign_checklist.id}/",
            f"/api/projects/label-assignments/{foreign_assignment.id}/",
            f"/api/projects/comment-mentions/{foreign_mention.id}/",
        ]
        for url in foreign_detail_urls:
            with self.subTest(url=url):
                self.assertEqual(self.api_client.get(url).status_code, 404)

        for url, params in (
            ("/api/projects/milestones/", {"project": self.other_project.id}),
            ("/api/projects/recurring-tasks/", {"project": self.other_project.id}),
            ("/api/projects/comments/", {"task": self.other_task.id}),
            ("/api/projects/attachments/", {"task": self.other_task.id}),
            ("/api/projects/checklist/", {"task": self.other_task.id}),
            ("/api/projects/label-assignments/", {"task": self.other_task.id}),
            ("/api/projects/comment-mentions/", {"comment": foreign_comment.id}),
        ):
            with self.subTest(url=url):
                response = self.api_client.get(url, params)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data, [])

        denied_creates = [
            (
                "/api/projects/milestones/",
                {"project": self.other_project.id, "name": "Unauthorized milestone"},
            ),
            (
                "/api/projects/recurring-tasks/",
                {
                    "project": self.other_project.id,
                    "title": "Unauthorized recurring task",
                    "frequency": RecurringTask.Frequency.WEEKLY,
                    "next_run": "2026-10-16",
                },
            ),
            (
                "/api/projects/tasks/",
                {"project": self.other_project.id, "title": "Unauthorized task"},
            ),
            (
                "/api/projects/comments/",
                {"task": self.other_task.id, "comment": "Unauthorized comment"},
            ),
            (
                "/api/projects/checklist/",
                {"task": self.other_task.id, "title": "Unauthorized checklist"},
            ),
            (
                "/api/projects/label-assignments/",
                {"task": self.other_task.id, "label": other_label.id},
            ),
            (
                "/api/projects/comment-mentions/",
                {"comment": foreign_comment.id, "mentioned_user": self.manager.id},
            ),
        ]
        for url, payload in denied_creates:
            with self.subTest(url=url):
                response = self.api_client.post(url, payload, format="json")
                self.assertEqual(response.status_code, 403)

        self.assertEqual(
            self.api_client.post(
                "/api/projects/clients/",
                {"name": "Unauthorized client"},
                format="json",
            ).status_code,
            403,
        )


class ProjectProgressAndRecurringTaskTests(TestCase):
    def setUp(self):
        self.manager = User.objects.create_user(
            username="progress_manager",
            email="progress-manager@example.test",
            password="test-password",
            role=User.Role.MANAGER,
        )
        self.assignee = User.objects.create_user(
            username="recurring_assignee",
            email="recurring-assignee@example.test",
            password="test-password",
            role=User.Role.EMPLOYEE,
        )
        self.project = Project.objects.create(
            name="Project Automation",
            code="PROJECT-AUTOMATION",
        )
        self.api_client = APIClient()
        self.api_client.force_authenticate(user=self.manager)

    def test_project_progress_recalculates_for_create_status_and_delete(self):
        first = Task.objects.create(
            project=self.project,
            title="First task",
            created_by=self.manager,
        )
        self.project.recalculate_progress()
        self.project.refresh_from_db()
        self.assertEqual(self.project.progress, 0)

        response = self.api_client.patch(
            f"/api/projects/tasks/{first.pk}/",
            {"status": Task.Status.COMPLETED},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.project.refresh_from_db()
        self.assertEqual(self.project.progress, 100)

        response = self.api_client.post(
            "/api/projects/tasks/",
            {"project": self.project.pk, "title": "Second task"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.project.refresh_from_db()
        self.assertEqual(self.project.progress, 50)
        second_id = response.data["id"]

        response = self.api_client.patch(
            f"/api/projects/tasks/{second_id}/",
            {"status": Task.Status.CANCELLED},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.project.refresh_from_db()
        self.assertEqual(self.project.progress, 100)

        response = self.api_client.delete(
            f"/api/projects/tasks/{first.pk}/"
        )
        self.assertEqual(response.status_code, 204)
        self.project.refresh_from_db()
        self.assertEqual(self.project.progress, 0)

    def test_recurring_command_catches_up_and_advances_without_duplicates(self):
        recurring = RecurringTask.objects.create(
            project=self.project,
            title="Daily review",
            assigned_to=self.assignee,
            frequency=RecurringTask.Frequency.DAILY,
            next_run=date(2026, 10, 7),
        )
        output = StringIO()
        with patch(
            "projects.management.commands.generate_recurring_tasks.timezone.localdate",
            return_value=date(2026, 10, 9),
        ):
            call_command("generate_recurring_tasks", stdout=output)
            call_command("generate_recurring_tasks", stdout=output)

        tasks = list(Task.objects.filter(project=self.project).order_by("due_date"))
        self.assertEqual(
            [task.due_date for task in tasks],
            [date(2026, 10, 7), date(2026, 10, 8), date(2026, 10, 9)],
        )
        self.assertTrue(all(task.status == Task.Status.TODO for task in tasks))
        self.assertEqual(
            Notification.objects.filter(
                recipient=self.assignee,
                title="Recurring task created",
            ).count(),
            3,
        )
        recurring.refresh_from_db()
        self.assertEqual(recurring.next_run, date(2026, 10, 10))
        self.assertIn("Created 0 recurring task(s)", output.getvalue())

    def test_recurring_schedule_honors_end_date_and_month_end(self):
        recurring = RecurringTask.objects.create(
            project=self.project,
            title="Final daily review",
            frequency=RecurringTask.Frequency.DAILY,
            next_run=date(2026, 10, 8),
            end_date=date(2026, 10, 9),
        )
        with patch(
            "projects.management.commands.generate_recurring_tasks.timezone.localdate",
            return_value=date(2026, 10, 15),
        ):
            call_command("generate_recurring_tasks", verbosity=0)

        self.assertEqual(Task.objects.filter(project=self.project).count(), 2)
        recurring.refresh_from_db()
        self.assertFalse(recurring.is_active)
        self.assertEqual(recurring.next_run, date(2026, 10, 10))

    def test_monthly_and_yearly_rules_clamp_calendar_dates(self):
        from projects.management.commands.generate_recurring_tasks import next_run_date

        self.assertEqual(
            next_run_date(date(2026, 1, 31), RecurringTask.Frequency.MONTHLY),
            date(2026, 2, 28),
        )
        self.assertEqual(
            next_run_date(date(2024, 2, 29), RecurringTask.Frequency.YEARLY),
            date(2025, 2, 28),
        )

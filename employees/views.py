from rest_framework import status
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Employee
from .serializers import EmployeeSerializer

from django.db import transaction
from django.contrib.auth import get_user_model


class IsHROrSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role in [
                "HR_ADMIN",
                "SUPER_ADMIN",
            ]
        )


class EmployeeListCreateView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    def get(self, request):
        employees = Employee.objects.select_related(
            "user",
            "department",
            "designation",
            "location",
            "manager",
        ).all()

        department_id = request.query_params.get("department")
        designation_id = request.query_params.get("designation")
        location_id = request.query_params.get("location")
        employment_status = request.query_params.get(
            "employment_status"
        )
        employment_type = request.query_params.get(
            "employment_type"
        )
        search = request.query_params.get("search")

        if department_id:
            try:
                department_id = int(department_id)
            except ValueError:
                return Response(
                    {"message": "department must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            employees = employees.filter(
                department_id=department_id
            )

        if designation_id:
            try:
                designation_id = int(designation_id)
            except ValueError:
                return Response(
                    {"message": "designation must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            employees = employees.filter(
                designation_id=designation_id
            )

        if location_id:
            try:
                location_id = int(location_id)
            except ValueError:
                return Response(
                    {"message": "location must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            employees = employees.filter(
                location_id=location_id
            )

        if employment_status:
            employees = employees.filter(
                employment_status=employment_status
            )

        if employment_type:
            employees = employees.filter(
                employment_type=employment_type
            )

        if search:
            employees = employees.filter(
                first_name__icontains=search
            ) | employees.filter(
                last_name__icontains=search
            ) | employees.filter(
                employee_code__icontains=search
            ) | employees.filter(
                user__email__icontains=search
            )

        employees = employees.order_by("employee_code")

        serializer = EmployeeSerializer(
            employees,
            many=True,
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        User = get_user_model()

        email = request.data.get("email")
        password = request.data.get("password")
        username = request.data.get("username")

        if not email:
            return Response(
                {"message": "email is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not password:
            return Response(
                {"message": "password is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not username:
            username = email

        if User.objects.filter(email=email).exists():
            return Response(
                {"message": "A user with this email already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if User.objects.filter(username=username).exists():
            return Response(
                {"message": "A user with this username already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        employee_data = request.data.copy()

        employee_data.pop("email", None)
        employee_data.pop("password", None)
        employee_data.pop("username", None)
        employee_data.pop("user", None)

        serializer = EmployeeSerializer(
            data=employee_data
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            role=User.Role.EMPLOYEE,
        )

        employee = serializer.save(user=user)

        return Response(
            EmployeeSerializer(employee).data,
            status=status.HTTP_201_CREATED,
        )
class EmployeeDetailView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    def get_object(self, pk):
        try:
            return Employee.objects.select_related(
                "user",
                "department",
                "designation",
                "location",
                "manager",
            ).get(pk=pk)
        except Employee.DoesNotExist:
            return None

    def get(self, request, pk):
        employee = self.get_object(pk)

        if not employee:
            return Response(
                {"message": "Employee not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = EmployeeSerializer(employee)

        return Response(serializer.data)

    @transaction.atomic
    def put(self, request, pk):
        employee = self.get_object(pk)

        if not employee:
            return Response(
                {"message": "Employee not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        data = request.data.copy()

        # User relationship is managed internally.
        data.pop("user", None)

        serializer = EmployeeSerializer(
            employee,
            data=data,
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST,
            )

        employee = serializer.save()

        email = request.data.get("email")

        if email and email != employee.user.email:
            User = get_user_model()

            if User.objects.filter(
                email=email
            ).exclude(
                pk=employee.user_id
            ).exists():
                return Response(
                    {
                        "message": "A user with this email already exists."
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            employee.user.email = email
            employee.user.save(
                update_fields=["email"]
            )

        return Response(
            EmployeeSerializer(employee).data
        )

    @transaction.atomic
    def patch(self, request, pk):
        employee = self.get_object(pk)

        if not employee:
            return Response(
                {"message": "Employee not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        data = request.data.copy()

        # User relationship is managed internally.
        data.pop("user", None)

        serializer = EmployeeSerializer(
            employee,
            data=data,
            partial=True,
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST,
            )

        employee = serializer.save()

        email = request.data.get("email")

        if email and email != employee.user.email:
            User = get_user_model()

            if User.objects.filter(
                email=email
            ).exclude(
                pk=employee.user_id
            ).exists():
                return Response(
                    {
                        "message": "A user with this email already exists."
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            employee.user.email = email
            employee.user.save(
                update_fields=["email"]
            )

        return Response(
            EmployeeSerializer(employee).data
        )


class EmployeeStatusUpdateView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    @transaction.atomic
    def patch(self, request, pk):
        employee = Employee.objects.select_related("user").filter(
            pk=pk
        ).first()

        if not employee:
            return Response(
                {"message": "Employee not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        new_status = request.data.get("employment_status")

        valid_statuses = [
            choice[0]
            for choice in Employee.EmploymentStatus.choices
        ]

        if new_status not in valid_statuses:
            return Response(
                {
                    "message": "Invalid employment status.",
                    "valid_statuses": valid_statuses,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        employee.employment_status = new_status
        employee.save(update_fields=["employment_status", "updated_at"])

        return Response(
            EmployeeSerializer(employee).data
        )
from rest_framework import serializers
from .models import Employee


class EmployeeSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(
        source="user.email",
        read_only=True,
    )
    department_name = serializers.CharField(
        source="department.name",
        read_only=True,
    )
    designation_name = serializers.CharField(
        source="designation.name",
        read_only=True,
    )
    location_name = serializers.CharField(
        source="location.name",
        read_only=True,
    )
    manager_name = serializers.SerializerMethodField()

    class Meta:
        model = Employee
        fields = [
            "id",
            "user",
            "user_email",
            "employee_code",
            "first_name",
            "last_name",
            "phone",
            "date_of_birth",
            "gender",
            "hire_date",
            "employment_type",
            "employment_status",
            "department",
            "department_name",
            "designation",
            "designation_name",
            "location",
            "location_name",
            "manager",
            "manager_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "user",
            "user_email",
            "department_name",
            "designation_name",
            "location_name",
            "manager_name",
            "created_at",
            "updated_at",
        ]

    def get_manager_name(self, obj):
        if not obj.manager:
            return None

        return (
            f"{obj.manager.first_name} "
            f"{obj.manager.last_name}"
        ).strip()
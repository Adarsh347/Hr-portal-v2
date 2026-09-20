from rest_framework import serializers

from .models import PayrollRecord, SalaryStructure

class SalaryStructureSerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    employee_code = serializers.CharField(
        source="employee.employee_code",
        read_only=True,
    )

    class Meta:
        model = SalaryStructure
        fields = [
            "id",
            "employee",
            "employee_code",
            "employee_name",
            "basic_salary",
            "hra",
            "transport_allowance",
            "other_allowances",
            "provident_fund",
            "professional_tax",
            "other_deductions",
            "effective_from",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "employee_code",
            "employee_name",
            "created_at",
            "updated_at",
        ]

    def get_employee_name(self, obj):
        return (
            f"{obj.employee.first_name} "
            f"{obj.employee.last_name}"
        ).strip()

class PayrollRecordSerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    employee_code = serializers.CharField(
        source="employee.employee_code",
        read_only=True,
    )

    class Meta:
        model = PayrollRecord
        fields = [
            "id",
            "employee",
            "employee_code",
            "employee_name",
            "year",
            "month",
            "basic_salary",
            "hra",
            "transport_allowance",
            "other_allowances",
            "gross_salary",
            "provident_fund",
            "professional_tax",
            "other_deductions",
            "total_deductions",
            "net_salary",
            "status",
            "payment_date",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "employee_code",
            "employee_name",
            "gross_salary",
            "total_deductions",
            "net_salary",
            "created_at",
            "updated_at",
        ]

    def get_employee_name(self, obj):
        return (
            f"{obj.employee.first_name} "
            f"{obj.employee.last_name}"
        ).strip()
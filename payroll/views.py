from django.db import transaction
from rest_framework import status
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import PayrollRecordSerializer, SalaryStructureSerializer
from .models import PayrollRecord, SalaryStructure


class IsHROrSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role in [
                "HR_ADMIN",
                "SUPER_ADMIN",
            ]
        )


class SalaryStructureListCreateView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    def get(self, request):
        salaries = SalaryStructure.objects.select_related(
            "employee"
        ).all()

        employee_id = request.query_params.get("employee")

        if employee_id:
            try:
                employee_id = int(employee_id)
            except ValueError:
                return Response(
                    {"message": "employee must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            salaries = salaries.filter(
                employee_id=employee_id
            )

        serializer = SalaryStructureSerializer(
            salaries,
            many=True,
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        employee_id = request.data.get("employee")

        if not employee_id:
            return Response(
                {"message": "employee is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if SalaryStructure.objects.filter(
            employee_id=employee_id
        ).exists():
            return Response(
                {
                    "message": (
                        "Salary structure already exists "
                        "for this employee."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = SalaryStructureSerializer(
            data=request.data
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST,
            )

        salary = serializer.save()

        return Response(
            SalaryStructureSerializer(salary).data,
            status=status.HTTP_201_CREATED,
        )


class SalaryStructureDetailView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    def get_object(self, pk):
        try:
            return SalaryStructure.objects.select_related(
                "employee"
            ).get(pk=pk)
        except SalaryStructure.DoesNotExist:
            return None

    def get(self, request, pk):
        salary = self.get_object(pk)

        if not salary:
            return Response(
                {"message": "Salary structure not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(
            SalaryStructureSerializer(salary).data
        )

    @transaction.atomic
    def patch(self, request, pk):
        salary = self.get_object(pk)

        if not salary:
            return Response(
                {"message": "Salary structure not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        data = request.data.copy()

        # Employee relationship is managed internally.
        data.pop("employee", None)

        serializer = SalaryStructureSerializer(
            salary,
            data=data,
            partial=True,
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST,
            )

        salary = serializer.save()

        return Response(
            SalaryStructureSerializer(salary).data
        )


class PayrollGenerateView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    @transaction.atomic
    def post(self, request):
        employee_id = request.data.get("employee")
        year = request.data.get("year")
        month = request.data.get("month")

        if not employee_id:
            return Response(
                {"message": "employee is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not year:
            return Response(
                {"message": "year is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not month:
            return Response(
                {"message": "month is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            employee_id = int(employee_id)
            year = int(year)
            month = int(month)
        except ValueError:
            return Response(
                {
                    "message": (
                        "employee, year and month "
                        "must be integers."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if month < 1 or month > 12:
            return Response(
                {"message": "month must be between 1 and 12."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if PayrollRecord.objects.filter(
            employee_id=employee_id,
            year=year,
            month=month,
        ).exists():
            return Response(
                {
                    "message": (
                        "Payroll already exists "
                        "for this employee and month."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            salary = SalaryStructure.objects.get(
                employee_id=employee_id
            )
        except SalaryStructure.DoesNotExist:
            return Response(
                {
                    "message": (
                        "Salary structure not found "
                        "for this employee."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        gross_salary = (
            salary.basic_salary
            + salary.hra
            + salary.transport_allowance
            + salary.other_allowances
        )

        total_deductions = (
            salary.provident_fund
            + salary.professional_tax
            + salary.other_deductions
        )

        net_salary = gross_salary - total_deductions

        payroll = PayrollRecord.objects.create(
            employee_id=employee_id,
            year=year,
            month=month,
            basic_salary=salary.basic_salary,
            hra=salary.hra,
            transport_allowance=salary.transport_allowance,
            other_allowances=salary.other_allowances,
            provident_fund=salary.provident_fund,
            professional_tax=salary.professional_tax,
            other_deductions=salary.other_deductions,
            gross_salary=gross_salary,
            total_deductions=total_deductions,
            net_salary=net_salary,
            status=PayrollRecord.Status.DRAFT,
        )

        return Response(
            {
                "id": payroll.id,
                "employee": payroll.employee_id,
                "year": payroll.year,
                "month": payroll.month,
                "basic_salary": payroll.basic_salary,
                "hra": payroll.hra,
                "transport_allowance": payroll.transport_allowance,
                "other_allowances": payroll.other_allowances,
                "gross_salary": payroll.gross_salary,
                "provident_fund": payroll.provident_fund,
                "professional_tax": payroll.professional_tax,
                "other_deductions": payroll.other_deductions,
                "total_deductions": payroll.total_deductions,
                "net_salary": payroll.net_salary,
                "status": payroll.status,
            },
            status=status.HTTP_201_CREATED,
        )



class PayrollRecordListView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    def get(self, request):
        records = PayrollRecord.objects.select_related(
            "employee"
        ).all()

        employee_id = request.query_params.get("employee")
        year = request.query_params.get("year")
        month = request.query_params.get("month")
        payroll_status = request.query_params.get("status")

        if employee_id:
            try:
                employee_id = int(employee_id)
            except ValueError:
                return Response(
                    {"message": "employee must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            records = records.filter(employee_id=employee_id)

        if year:
            try:
                year = int(year)
            except ValueError:
                return Response(
                    {"message": "year must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            records = records.filter(year=year)

        if month:
            try:
                month = int(month)
            except ValueError:
                return Response(
                    {"message": "month must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if month < 1 or month > 12:
                return Response(
                    {"message": "month must be between 1 and 12."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            records = records.filter(month=month)

        if payroll_status:
            records = records.filter(status=payroll_status)

        serializer = PayrollRecordSerializer(
            records,
            many=True,
        )

        return Response(serializer.data)


class PayrollRecordDetailView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    def get_object(self, pk):
        try:
            return PayrollRecord.objects.select_related(
                "employee"
            ).get(pk=pk)
        except PayrollRecord.DoesNotExist:
            return None

    def get(self, request, pk):
        payroll = self.get_object(pk)

        if not payroll:
            return Response(
                {"message": "Payroll record not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(
            PayrollRecordSerializer(payroll).data
        )


class PayrollApproveView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    @transaction.atomic
    def post(self, request, pk):
        try:
            payroll = PayrollRecord.objects.select_for_update().get(pk=pk)
        except PayrollRecord.DoesNotExist:
            return Response(
                {"message": "Payroll record not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if payroll.status != PayrollRecord.Status.DRAFT:
            return Response(
                {
                    "message": (
                        "Only DRAFT payroll can be approved."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        payroll.status = PayrollRecord.Status.APPROVED
        payroll.save(update_fields=["status", "updated_at"])

        return Response(
            PayrollRecordSerializer(payroll).data,
            status=status.HTTP_200_OK,
        )


class PayrollPayView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    @transaction.atomic
    def post(self, request, pk):
        try:
            payroll = PayrollRecord.objects.select_for_update().get(pk=pk)
        except PayrollRecord.DoesNotExist:
            return Response(
                {"message": "Payroll record not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if payroll.status != PayrollRecord.Status.APPROVED:
            return Response(
                {
                    "message": (
                        "Only APPROVED payroll can be marked as paid."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        from django.utils import timezone

        payroll.status = PayrollRecord.Status.PAID
        payroll.payment_date = timezone.localdate()
        payroll.save(
            update_fields=[
                "status",
                "payment_date",
                "updated_at",
            ]
        )

        return Response(
            PayrollRecordSerializer(payroll).data,
            status=status.HTTP_200_OK,
        )


class MyPayrollView(APIView):
    permission_classes = [
        IsAuthenticated,
    ]

    def get(self, request):
        try:
            employee = request.user.employee_profile
        except Exception:
            return Response(
                {"message": "Employee profile not found."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        records = PayrollRecord.objects.select_related(
            "employee"
        ).filter(
            employee=employee
        )

        year = request.query_params.get("year")
        month = request.query_params.get("month")
        payroll_status = request.query_params.get("status")

        if year:
            try:
                year = int(year)
            except ValueError:
                return Response(
                    {"message": "year must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            records = records.filter(year=year)

        if month:
            try:
                month = int(month)
            except ValueError:
                return Response(
                    {"message": "month must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if month < 1 or month > 12:
                return Response(
                    {"message": "month must be between 1 and 12."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            records = records.filter(month=month)

        if payroll_status:
            records = records.filter(status=payroll_status)

        serializer = PayrollRecordSerializer(
            records,
            many=True,
        )

        return Response(serializer.data)

class MyPayslipView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        employee = request.user.employee_profile

        try:
            record = PayrollRecord.objects.get(
                pk=pk,
                employee=employee,
            )
        except PayrollRecord.DoesNotExist:
            return Response(
                {"detail": "Payroll record not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = PayrollRecordSerializer(record)

        return Response({
            "employee": {
                "id": employee.id,
                "employee_code": employee.employee_code,
                "name": f"{employee.first_name} {employee.last_name}".strip(),
            },
            "pay_period": {
                "year": record.year,
                "month": record.month,
            },
            "earnings": {
                "basic_salary": serializer.data["basic_salary"],
                "hra": serializer.data["hra"],
                "transport_allowance": serializer.data["transport_allowance"],
                "other_allowances": serializer.data["other_allowances"],
                "gross_salary": serializer.data["gross_salary"],
            },
            "deductions": {
                "provident_fund": serializer.data["provident_fund"],
                "professional_tax": serializer.data["professional_tax"],
                "other_deductions": serializer.data["other_deductions"],
                "total_deductions": serializer.data["total_deductions"],
            },
            "net_pay": serializer.data["net_salary"],
            "status": record.status,
            "payment_date": record.payment_date,
        })
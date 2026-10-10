from django.db.models import Sum
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from attendance.models import Attendance
from employees.models import Employee
from leave.models import LeaveRequest
from payroll.models import PayrollRecord
from datetime import timedelta



def money(value):
    if value is None:
        return "0.00"
    return f"{value:.2f}"


def upcoming_employee_events(employees, today, days=30):
    end_date = today + timedelta(days=days)
    events = []

    def date_in_year(value, year):
        try:
            return value.replace(year=year)
        except ValueError:
            # Handle February 29 in non-leap years.
            return value.replace(year=year, day=28)

    for employee in employees:
        name = f"{employee.first_name} {employee.last_name}".strip()

        if employee.date_of_birth:
            birthday = date_in_year(
                employee.date_of_birth, today.year
            )
            if birthday < today:
                birthday = date_in_year(
                    employee.date_of_birth, today.year + 1
                )

            if today <= birthday <= end_date:
                events.append({
                    "type": "BIRTHDAY",
                    "employee_id": employee.id,
                    "employee_name": name,
                    "date": birthday.isoformat(),
                    "days_until": (birthday - today).days,
                })

        if employee.hire_date:
            anniversary = date_in_year(
                employee.hire_date, today.year
            )
            if anniversary < today:
                anniversary = date_in_year(
                    employee.hire_date, today.year + 1
                )

            years = anniversary.year - employee.hire_date.year

            if today <= anniversary <= end_date and years > 0:
                events.append({
                    "type": "WORK_ANNIVERSARY",
                    "employee_id": employee.id,
                    "employee_name": name,
                    "date": anniversary.isoformat(),
                    "years": years,
                    "days_until": (anniversary - today).days,
                })

    return sorted(
        events,
        key=lambda event: (event["date"], event["employee_name"]),
    )



class IsHROrSuperAdmin:
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role in ["HR_ADMIN", "SUPER_ADMIN"]
        )


class HRDashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not IsHROrSuperAdmin().has_permission(request, self):
            return Response(
                {"message": "You do not have permission to access the HR dashboard."},
                status=403,
            )

        today = timezone.localdate()

        employees = Employee.objects.all()


        upcoming_events = upcoming_employee_events(
            employees.filter(
                employment_status=Employee.EmploymentStatus.ACTIVE
            ).only(
                "id",
                "first_name",
                "last_name",
                "date_of_birth",
                "hire_date",
            ),
            today,
        )

        total_employees = employees.count()
        active_employees = employees.filter(
            employment_status=Employee.EmploymentStatus.ACTIVE
        ).count()
        employees_on_leave = employees.filter(
            employment_status=Employee.EmploymentStatus.ON_LEAVE
        ).count()

        today_attendance = Attendance.objects.filter(date=today)

        attendance_summary = {
            "present": today_attendance.filter(
                status=Attendance.Status.PRESENT
            ).count(),
            "absent": today_attendance.filter(
                status=Attendance.Status.ABSENT
            ).count(),
            "half_day": today_attendance.filter(
                status=Attendance.Status.HALF_DAY
            ).count(),
            "late": today_attendance.filter(
                status=Attendance.Status.LATE
            ).count(),
            "on_leave": today_attendance.filter(
                status=Attendance.Status.ON_LEAVE
            ).count(),
        }

        pending_leave_requests = LeaveRequest.objects.filter(
            status=LeaveRequest.Status.PENDING
        ).count()

        current_year = today.year
        current_month = today.month

        payroll_records = PayrollRecord.objects.filter(
            year=current_year,
            month=current_month,
        )

        payroll_summary = {
            "year": current_year,
            "month": current_month,
            "records": payroll_records.count(),
            "draft": payroll_records.filter(
                status=PayrollRecord.Status.DRAFT
            ).count(),
            "approved": payroll_records.filter(
                status=PayrollRecord.Status.APPROVED
            ).count(),
            "paid": payroll_records.filter(
                status=PayrollRecord.Status.PAID
            ).count(),
            "gross_total": money(
                payroll_records.aggregate(
                    total=Sum("gross_salary")
                )["total"]
            ),
            "deductions_total": money(
                payroll_records.aggregate(
                    total=Sum("total_deductions")
                )["total"]
            ),
            "net_total": money(
                payroll_records.aggregate(
                    total=Sum("net_salary")
                )["total"]
            ),
        }

        return Response(
            {
                "date": today,
                "employees": {
                    "total": total_employees,
                    "active": active_employees,
                    "on_leave": employees_on_leave,
                },
                "attendance_today": attendance_summary,
                "pending_leave_requests": pending_leave_requests,
                "payroll": payroll_summary,
                "upcoming_events": upcoming_events,
            }
        )


class MyDashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee = getattr(request.user, "employee_profile", None)

        if not employee:
            return Response(
                {"message": "Employee profile not found."},
                status=400,
            )

        today = timezone.localdate()

        attendance = Attendance.objects.filter(
            employee=employee,
            date=today,
        ).first()

        leave_balances = employee.leave_balances.filter(
            year=today.year
        ).select_related("leave_type")

        recent_leave_requests = LeaveRequest.objects.filter(
            employee=employee
        ).select_related("leave_type")[:5]

        latest_payroll = PayrollRecord.objects.filter(
            employee=employee
        ).order_by("-year", "-month").first()

        attendance_data = None

        if attendance:
            attendance_data = {
                "id": attendance.id,
                "date": attendance.date,
                "check_in": attendance.check_in,
                "check_out": attendance.check_out,
                "working_hours": attendance.working_hours,
                "status": attendance.status,
                "notes": attendance.notes,
            }

        leave_data = [
            {
                "leave_type": balance.leave_type.name,
                "allocated_days": balance.allocated_days,
                "used_days": balance.used_days,
                "remaining_days": balance.remaining_days,
            }
            for balance in leave_balances
        ]

        recent_leave_data = [
            {
                "id": leave_request.id,
                "leave_type": leave_request.leave_type.name,
                "start_date": leave_request.start_date,
                "end_date": leave_request.end_date,
                "days": leave_request.days,
                "status": leave_request.status,
                "reason": leave_request.reason,
                "rejection_reason": leave_request.rejection_reason,
            }
            for leave_request in recent_leave_requests
        ]

        payroll_data = None

        if latest_payroll:
            payroll_data = {
                "id": latest_payroll.id,
                "year": latest_payroll.year,
                "month": latest_payroll.month,
                "gross_salary": money(latest_payroll.gross_salary),
                "total_deductions": money(latest_payroll.total_deductions),
                "net_salary": money(latest_payroll.net_salary),
                "status": latest_payroll.status,
                "payment_date": latest_payroll.payment_date,
            }

        return Response(
            {
                "date": today,
                "employee": {
                    "id": employee.id,
                    "employee_code": employee.employee_code,
                    "name": f"{employee.first_name} {employee.last_name}".strip(),
                    "email": employee.user.email,
                    "role": employee.user.role,
                    "phone": employee.phone,
                    "department": employee.department.name if employee.department else None,
                    "designation": employee.designation.name if employee.designation else None,
                    "location": employee.location.name if employee.location else None,
                    "employment_type": employee.employment_type,
                    "employment_status": employee.employment_status,
                    "hire_date": employee.hire_date,
                },
                "attendance_today": attendance_data,
                "leave_balances": leave_data,
                "recent_leave_requests": recent_leave_data,
                "latest_payroll": payroll_data,
            }
        )


class ClientDashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != "CLIENT":
            return Response(
                {"message": "You do not have permission to access the client dashboard."},
                status=403,
            )

        client = getattr(request.user, "client_profile", None)

        if not client:
            return Response(
                {"message": "Client profile not found."},
                status=400,
            )

        projects = client.projects.all()

        project_data = [
            {
                "id": project.id,
                "name": project.name,
                "code": project.code,
                "description": project.description,
                "start_date": project.start_date,
                "deadline": project.deadline,
                "status": project.status,
                "progress": project.progress,
                "budget": money(project.budget),
            }
            for project in projects
        ]

        return Response(
            {
                "client": {
                    "id": client.id,
                    "name": client.name,
                    "company": client.company,
                    "email": client.email,
                    "phone": client.phone,
                    "address": client.address,
                },
                "projects": project_data,
            }
        )


class AttendanceReportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not IsHROrSuperAdmin().has_permission(request, self):
            return Response(
                {"message": "You do not have permission to access attendance reports."},
                status=403,
            )

        try:
            year = int(request.query_params.get("year", timezone.localdate().year))
            month = int(request.query_params.get("month", timezone.localdate().month))
        except (TypeError, ValueError):
            return Response(
                {"message": "year and month must be integers."},
                status=400,
            )

        if month < 1 or month > 12:
            return Response(
                {"message": "month must be between 1 and 12."},
                status=400,
            )

        attendance = Attendance.objects.filter(
            date__year=year,
            date__month=month,
        )

        employees = Employee.objects.select_related(
            "department",
            "designation",
        ).order_by("employee_code")

        report = []

        for employee in employees:
            employee_attendance = attendance.filter(employee=employee)

            report.append(
                {
                    "employee_id": employee.id,
                    "employee_code": employee.employee_code,
                    "employee_name": (
                        f"{employee.first_name} {employee.last_name}"
                    ).strip(),
                    "department": (
                        employee.department.name
                        if employee.department
                        else None
                    ),
                    "designation": (
                        employee.designation.name
                        if employee.designation
                        else None
                    ),
                    "present_days": employee_attendance.filter(
                        status=Attendance.Status.PRESENT
                    ).count(),
                    "absent_days": employee_attendance.filter(
                        status=Attendance.Status.ABSENT
                    ).count(),
                    "half_days": employee_attendance.filter(
                        status=Attendance.Status.HALF_DAY
                    ).count(),
                    "late_days": employee_attendance.filter(
                        status=Attendance.Status.LATE
                    ).count(),
                    "leave_days": employee_attendance.filter(
                        status=Attendance.Status.ON_LEAVE
                    ).count(),
                    "total_records": employee_attendance.count(),
                }
            )

        return Response(
            {
                "year": year,
                "month": month,
                "employees": report,
            }
        )


class PayrollReportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not IsHROrSuperAdmin().has_permission(request, self):
            return Response(
                {"message": "You do not have permission to access payroll reports."},
                status=403,
            )

        try:
            year = int(
                request.query_params.get(
                    "year",
                    timezone.localdate().year,
                )
            )
            month = int(
                request.query_params.get(
                    "month",
                    timezone.localdate().month,
                )
            )
        except (TypeError, ValueError):
            return Response(
                {"message": "year and month must be integers."},
                status=400,
            )

        if month < 1 or month > 12:
            return Response(
                {"message": "month must be between 1 and 12."},
                status=400,
            )

        payroll_records = PayrollRecord.objects.filter(
            year=year,
            month=month,
        ).select_related(
            "employee",
            "employee__department",
            "employee__designation",
        )

        report = []

        for record in payroll_records:
            report.append(
                {
                    "id": record.id,
                    "employee_id": record.employee.id,
                    "employee_code": record.employee.employee_code,
                    "employee_name": (
                        f"{record.employee.first_name} "
                        f"{record.employee.last_name}"
                    ).strip(),
                    "department": (
                        record.employee.department.name
                        if record.employee.department
                        else None
                    ),
                    "basic_salary": money(record.basic_salary),
                    "gross_salary": money(record.gross_salary),
                    "total_deductions": money(record.total_deductions),
                    "net_salary": money(record.net_salary),
                    "status": record.status,
                    "payment_date": record.payment_date,
                }
            )

        summary = payroll_records.aggregate(
            gross_total=Sum("gross_salary"),
            deductions_total=Sum("total_deductions"),
            net_total=Sum("net_salary"),
        )

        return Response(
            {
                "year": year,
                "month": month,
                "summary": {
                    "records": payroll_records.count(),
                    "draft": payroll_records.filter(
                        status=PayrollRecord.Status.DRAFT
                    ).count(),
                    "approved": payroll_records.filter(
                        status=PayrollRecord.Status.APPROVED
                    ).count(),
                    "paid": payroll_records.filter(
                        status=PayrollRecord.Status.PAID
                    ).count(),
                    "gross_total": money(summary["gross_total"]),
                    "deductions_total": money(summary["deductions_total"]),
                    "net_total": money(summary["net_total"]),
                },
                "employees": report,
            }
        )
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.permissions import (
    BasePermission,
    IsAuthenticated,
)
from employees.models import Employee

from .models import Attendance
from .serializers import AttendanceSerializer


def get_employee_for_user(user):
    return getattr(user, "employee_profile", None)

class IsHROrSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role in [
                "HR_ADMIN",
                "SUPER_ADMIN",
            ]
        )

class AttendanceTodayView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee = get_employee_for_user(request.user)
        
        if not employee:
            return Response(
                {"message": "Employee profile not found."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        today = timezone.localdate()

        attendance = Attendance.objects.filter(
            employee=employee,
            date=today,
        ).first()

        if not attendance:
            return Response(
                {
                    "message": "No attendance record for today."
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(
            AttendanceSerializer(attendance).data
        )


class CheckInView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        employee = get_employee_for_user(request.user)
        
        if not employee:
            return Response(
                {"message": "Employee profile not found."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        today = timezone.localdate()

        attendance, created = Attendance.objects.get_or_create(
            employee=employee,
            date=today,
        )

        if attendance.check_in:
            return Response(
                {
                    "message": "Already checked in."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        attendance.check_in = timezone.now()
        attendance.status = Attendance.Status.PRESENT
        attendance.save()

        return Response(
            AttendanceSerializer(attendance).data,
            status=status.HTTP_201_CREATED,
        )


class CheckOutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        employee = get_employee_for_user(request.user)
        
        if not employee:
            return Response(
                {"message": "Employee profile not found."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        today = timezone.localdate()

        attendance = Attendance.objects.filter(
            employee=employee,
            date=today,
        ).first()

        if not attendance:
            return Response(
                {
                    "message": "You have not checked in today."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if attendance.check_out:
            return Response(
                {
                    "message": "Already checked out."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        attendance.check_out = timezone.now()

        if attendance.check_in:
            if attendance.check_out < attendance.check_in:
                return Response(
                    {
                        "message": "Check-out time cannot be before check-in time."
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            attendance.working_hours = (
                attendance.check_out - attendance.check_in
            )

        attendance.save()

        return Response(
            AttendanceSerializer(attendance).data
        )



class AttendanceHistoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee = get_employee_for_user(request.user)

        if not employee:
            return Response(
                {"message": "Employee profile not found."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        attendance_records = Attendance.objects.filter(
            employee=employee
        ).order_by("-date")

        serializer = AttendanceSerializer(
            attendance_records,
            many=True,
        )

        return Response(serializer.data)


class AttendanceSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee = get_employee_for_user(request.user)

        if not employee:
            return Response(
                {"message": "Employee profile not found."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        today = timezone.localdate()

        try:
            year = int(request.query_params.get("year", today.year))
            month = int(request.query_params.get("month", today.month))
        except ValueError:
            return Response(
                {
                    "message": "year and month must be integers."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if month < 1 or month > 12:
            return Response(
                {
                    "message": "month must be between 1 and 12."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        attendance_records = Attendance.objects.filter(
            employee=employee,
            date__year=year,
            date__month=month,
        )

        present_days = attendance_records.filter(
            status=Attendance.Status.PRESENT
        ).count()

        absent_days = attendance_records.filter(
            status=Attendance.Status.ABSENT
        ).count()

        leave_days = attendance_records.filter(
            status=Attendance.Status.ON_LEAVE
        ).count()

        late_days = attendance_records.filter(
            status=Attendance.Status.LATE
        ).count()

        half_days = attendance_records.filter(
    status=Attendance.Status.HALF_DAY
).count()

        total_working_seconds = 0

        for record in attendance_records:
            if record.working_hours:
                total_working_seconds += (
                    record.working_hours.total_seconds()
                )

        total_hours = int(total_working_seconds // 3600)

        total_minutes = int(
            (total_working_seconds % 3600) // 60
        )

        return Response(
            {
                "employee": employee.id,
                "employee_name": employee.first_name,
                "year": year,
                "month": month,
                "present_days": present_days,
                "absent_days": absent_days,
                "leave_days": leave_days,
                "late_days": late_days,
                "half_days": half_days,
                "total_working_hours": total_hours,
                "total_working_minutes": total_minutes,
            }
        )



class AttendanceAdminListView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    def get(self, request):
        attendance_records = Attendance.objects.select_related(
            "employee"
        ).all()

        year = request.query_params.get("year")
        month = request.query_params.get("month")
        employee_id = request.query_params.get("employee")

        if year:
            try:
                year = int(year)
            except ValueError:
                return Response(
                    {"message": "year must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            attendance_records = attendance_records.filter(
                date__year=year
            )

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

            attendance_records = attendance_records.filter(
                date__month=month
            )

        if employee_id:
            try:
                employee_id = int(employee_id)
            except ValueError:
                return Response(
                    {"message": "employee must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            attendance_records = attendance_records.filter(
                employee_id=employee_id
            )

        attendance_records = attendance_records.order_by(
            "-date",
            "employee__employee_code",
        )

        serializer = AttendanceSerializer(
            attendance_records,
            many=True,
        )

        return Response(serializer.data)


class AttendanceAdminSummaryView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    def get(self, request):
        today = timezone.localdate()

        try:
            year = int(request.query_params.get("year", today.year))
            month = int(request.query_params.get("month", today.month))
        except ValueError:
            return Response(
                {"message": "year and month must be integers."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if month < 1 or month > 12:
            return Response(
                {"message": "month must be between 1 and 12."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        employee_id = request.query_params.get("employee")

        employees = Employee.objects.all().order_by("employee_code")

        if employee_id:
            try:
                employee_id = int(employee_id)
            except ValueError:
                return Response(
                    {"message": "employee must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            employees = employees.filter(id=employee_id)

        summaries = []

        for employee in employees:
            attendance_records = Attendance.objects.filter(
                employee=employee,
                date__year=year,
                date__month=month,
            )

            present_days = attendance_records.filter(
                status=Attendance.Status.PRESENT
            ).count()

            absent_days = attendance_records.filter(
                status=Attendance.Status.ABSENT
            ).count()

            leave_days = attendance_records.filter(
                status=Attendance.Status.ON_LEAVE
            ).count()

            late_days = attendance_records.filter(
                status=Attendance.Status.LATE
            ).count()

            half_days = attendance_records.filter(
                status=Attendance.Status.HALF_DAY
            ).count()

            total_working_seconds = 0

            for record in attendance_records:
                if record.working_hours:
                    total_working_seconds += record.working_hours.total_seconds()

            total_hours = int(total_working_seconds // 3600)
            total_minutes = int(
                (total_working_seconds % 3600) // 60
            )

            summaries.append(
                {
                    "employee": employee.id,
                    "employee_name": employee.first_name,
                    "employee_code": employee.employee_code,
                    "year": year,
                    "month": month,
                    "present_days": present_days,
                    "absent_days": absent_days,
                    "leave_days": leave_days,
                    "late_days": late_days,
                    "half_days": half_days,
                    "total_working_hours": total_hours,
                    "total_working_minutes": total_minutes,
                }
            )

        return Response(summaries)


class AttendanceAdminManageView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    def post(self, request):
        employee_id = request.data.get("employee")
        date = request.data.get("date")
        attendance_status = request.data.get(
            "status",
            Attendance.Status.PRESENT,
        )
        notes = request.data.get("notes", "")

        if not employee_id:
            return Response(
                {"message": "employee is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not date:
            return Response(
                {"message": "date is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            employee = Employee.objects.get(id=employee_id)
        except Employee.DoesNotExist:
            return Response(
                {"message": "Employee not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        valid_statuses = [
            choice[0] for choice in Attendance.Status.choices
        ]

        if attendance_status not in valid_statuses:
            return Response(
                {
                    "message": "Invalid attendance status.",
                    "valid_statuses": valid_statuses,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        attendance, created = Attendance.objects.update_or_create(
            employee=employee,
            date=date,
            defaults={
                "status": attendance_status,
                "notes": notes,
            },
        )

        return Response(
            AttendanceSerializer(attendance).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )
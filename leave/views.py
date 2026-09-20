from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated, BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import LeaveBalance, LeaveRequest, LeaveType
from .serializers import (
    LeaveBalanceSerializer,
    LeaveRequestSerializer,
    LeaveTypeSerializer,
)


class IsHROrSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        return (
            request.user.is_authenticated
            and request.user.role in [
                "HR_ADMIN",
                "SUPER_ADMIN",
            ]
        )
    

class LeaveTypeListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        leave_types = LeaveType.objects.filter(
            is_active=True
        )

        serializer = LeaveTypeSerializer(
            leave_types,
            many=True,
        )

        return Response(serializer.data)


class LeaveBalanceListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        employee = getattr(request.user, "employee_profile", None)

        if not employee:
            return Response(
                {"message": "Employee profile not found."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        year = int(
            request.query_params.get(
                "year",
                timezone.localdate().year,
            )
        )

        balances = LeaveBalance.objects.filter(
            employee=employee,
            year=year,
        ).select_related("leave_type")

        serializer = LeaveBalanceSerializer(
            balances,
            many=True,
        )

        return Response(serializer.data)


class LeaveRequestListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role in [
            "HR_ADMIN",
            "SUPER_ADMIN",
        ]:
            requests = LeaveRequest.objects.all()
        else:
            employee = getattr(
                request.user,
                "employee_profile",
                None,
            )

            if not employee:
                return Response(
                    {"message": "Employee profile not found."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            requests = LeaveRequest.objects.filter(
                employee=employee
            )

        status_filter = request.query_params.get("status")

        if status_filter:
            requests = requests.filter(
                status=status_filter.upper()
            )

        year = request.query_params.get("year")

        if year:
            try:
                year = int(year)
                requests = requests.filter(
                    start_date__year=year
                )
            except ValueError:
                return Response(
                    {"message": "Invalid year."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        requests = requests.select_related(
            "employee",
            "leave_type",
        ).order_by("-created_at")

        serializer = LeaveRequestSerializer(
            requests,
            many=True,
        )

        return Response(serializer.data)


    def post(self, request):
        employee = request.user.employee_profile

        serializer = LeaveRequestSerializer(
            data=request.data
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST,
            )

        leave_type = serializer.validated_data[
            "leave_type"
        ]

        start_date = serializer.validated_data[
            "start_date"
        ]

        end_date = serializer.validated_data[
            "end_date"
        ]

        if end_date < start_date:
            return Response(
                {
                    "message": (
                        "End date cannot be before "
                        "start date."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        days = (end_date - start_date).days + 1

        balance = LeaveBalance.objects.filter(
            employee=employee,
            leave_type=leave_type,
            year=start_date.year,
        ).first()

        if not balance:
            return Response(
                {
                    "message": (
                        "No leave balance found for "
                        "this leave type."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if balance.remaining_days < days:
            return Response(
                {
                    "message": "Insufficient leave balance.",
                    "remaining_days": balance.remaining_days,
                    "requested_days": days,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        leave_request = serializer.save(
            employee=employee,
            days=days,
        )

        return Response(
            LeaveRequestSerializer(
                leave_request
            ).data,
            status=status.HTTP_201_CREATED,
        )

class LeaveRequestApproveView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    @transaction.atomic
    def post(self, request, pk):
        try:
            leave_request = (
                LeaveRequest.objects
                .select_for_update()
                .select_related(
                    "employee",
                    "leave_type",
                )
                .get(pk=pk)
            )
        except LeaveRequest.DoesNotExist:
            return Response(
                {
                    "message": "Leave request not found."
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if leave_request.status != LeaveRequest.Status.PENDING:
            return Response(
                {
                    "message": (
                        "Only pending requests "
                        "can be approved."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        balance = (
            LeaveBalance.objects
            .select_for_update()
            .filter(
                employee=leave_request.employee,
                leave_type=leave_request.leave_type,
                year=leave_request.start_date.year,
            )
            .first()
        )

        if not balance:
            return Response(
                {
                    "message": "Leave balance not found."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if balance.remaining_days < leave_request.days:
            return Response(
                {
                    "message": "Insufficient leave balance.",
                    "remaining_days": balance.remaining_days,
                    "requested_days": leave_request.days,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        balance.used_days += leave_request.days
        balance.save(
            update_fields=[
                "used_days",
            ]
        )

        reviewer = getattr(
            request.user,
            "employee_profile",
            None,
        )

        leave_request.status = LeaveRequest.Status.APPROVED
        leave_request.reviewed_by = reviewer
        leave_request.reviewed_at = timezone.now()
        leave_request.save(
            update_fields=[
                "status",
                "reviewed_by",
                "reviewed_at",
            ]
        )

        return Response(
            LeaveRequestSerializer(
                leave_request
            ).data
        )


    

class LeaveRequestRejectView(APIView):
    permission_classes = [
        IsAuthenticated,
        IsHROrSuperAdmin,
    ]

    def post(self, request, pk):
        try:
            leave_request = LeaveRequest.objects.get(
                pk=pk
            )
        except LeaveRequest.DoesNotExist:
            return Response(
                {
                    "message": "Leave request not found."
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if leave_request.status != LeaveRequest.Status.PENDING:
            return Response(
                {
                    "message": (
                        "Only pending requests "
                        "can be rejected."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        rejection_reason = request.data.get(
            "rejection_reason",
            "",
        )

        if not rejection_reason:
            return Response(
                {
                    "message": (
                        "Rejection reason is required."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        reviewer = getattr(
            request.user,
            "employee_profile",
            None,
        )

        leave_request.status = LeaveRequest.Status.REJECTED
        leave_request.reviewed_by = reviewer
        leave_request.reviewed_at = timezone.now()
        leave_request.rejection_reason = rejection_reason
        leave_request.save()

        return Response(
            LeaveRequestSerializer(
                leave_request
            ).data
        )



class LeaveRequestCancelView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        employee = getattr(request.user, "employee_profile", None)

        if not employee:
            return Response(
                {"message": "Employee profile not found."},
                status=400,
            )

        try:
            leave_request = LeaveRequest.objects.select_for_update().get(
                pk=pk,
                employee=employee,
            )
        except LeaveRequest.DoesNotExist:
            return Response(
                {"message": "Leave request not found."},
                status=404,
            )

        if leave_request.status != LeaveRequest.Status.PENDING:
            return Response(
                {"message": "Only pending requests can be cancelled."},
                status=400,
            )

        leave_request.status = LeaveRequest.Status.CANCELLED
        leave_request.save(update_fields=["status", "updated_at"])

        return Response(LeaveRequestSerializer(leave_request).data)
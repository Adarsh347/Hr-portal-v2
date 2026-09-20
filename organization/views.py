from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Department, Designation, Location


class DepartmentListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        departments = Department.objects.all()

        return Response([
            {
                "id": department.id,
                "name": department.name,
                "description": department.description,
            }
            for department in departments
        ])


class DesignationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        designations = Designation.objects.all()

        return Response([
            {
                "id": designation.id,
                "name": designation.name,
                "description": designation.description,
            }
            for designation in designations
        ])


class LocationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        locations = Location.objects.all()

        return Response([
            {
                "id": location.id,
                "name": location.name,
                "address": location.address,
            }
            for location in locations
        ])

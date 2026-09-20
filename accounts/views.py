from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        current_password = request.data.get("current_password")
        new_password = request.data.get("new_password")

        if not current_password or not new_password:
            return Response(
                {
                    "detail": "Current password and new password are required."
                },
                status=400,
            )

        if not request.user.check_password(current_password):
            return Response(
                {
                    "detail": "Current password is incorrect."
                },
                status=400,
            )

        if len(new_password) < 8:
            return Response(
                {
                    "detail": "New password must be at least 8 characters."
                },
                status=400,
            )

        request.user.set_password(new_password)
        request.user.save()

        return Response(
            {
                "detail": "Password changed successfully."
            }
        )
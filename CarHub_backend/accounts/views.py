from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .serializers import UserSerializer
from .serializers import CustomerRegisterSerializer, ProfileUpdateSerializer, ChangePasswordSerializer, StaffProfileSerializer
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from cars.models import ReferralCode
from .roles import AnyStaffRole, access_of, role_name_of, role_of

@api_view(['GET'])
@permission_classes([AnyStaffRole])
def user_list(request):
    users = User.objects.all()
    serializer = UserSerializer(users, many=True)
    return Response(serializer.data)

@api_view(['POST'])
def register_customer(request):
    serializer = CustomerRegisterSerializer(data=request.data)
    if serializer.is_valid():
        serializer.save()
        return Response(
            {"message": "Customer registered successfully"},
            status=status.HTTP_201_CREATED
        )
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

def _profile_data(user, profile):
    return {
        "username": user.username,
        "email": user.email,
        "phone": profile.phone,
        "address": profile.address,
        "gender": profile.gender,
        "id_card": profile.id_card,
        "member_since": user.date_joined,
    }


@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def customer_profile(request):
    """GET: my profile. PATCH {email?, phone?, address?, gender?}: change it (only the keys sent)."""
    user = request.user
    profile = getattr(user, 'customer_profile', None)
    if profile is None:
        # staff accounts made with createsuperuser have no customer profile
        return Response({"error": "This account has no customer profile."}, status=404)

    if request.method == 'GET':
        return Response(_profile_data(user, profile))

    serializer = ProfileUpdateSerializer(data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    # DRF ignores unknown keys; refuse them so a typo (or "username") is not silently lost
    unknown = set(request.data) - set(serializer.fields)
    if unknown:
        return Response({"error": f"These fields cannot be changed here: {', '.join(sorted(unknown))}."}, status=400)

    data = serializer.validated_data
    if 'email' in data:
        user.email = data['email'].strip()
        user.save(update_fields=['email'])
    for field in ('phone', 'address', 'gender'):
        if field in data:
            setattr(profile, field, data[field].strip())
    profile.save()
    return Response(_profile_data(user, profile))


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def change_password(request):
    """{current_password, new_password}. The new one must pass Django's password rules
    (AUTH_PASSWORD_VALIDATORS: at least 8 characters, not too common, not only numbers, not like the username)."""
    serializer = ChangePasswordSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = request.user
    if not user.check_password(serializer.validated_data['current_password']):
        return Response({"error": "Your current password is wrong."}, status=400)
    new_password = serializer.validated_data['new_password']
    try:
        validate_password(new_password, user)
    except ValidationError as e:
        return Response({"error": " ".join(e.messages)}, status=400)
    user.set_password(new_password)
    user.save(update_fields=['password'])
    return Response({"message": "Password changed."})


@api_view(['GET', 'PATCH'])
@permission_classes([AnyStaffRole])
def staff_me(request):
    """GET: who am I. PATCH {first_name?, last_name?, email?}: change my own profile (only the keys sent)."""
    user = request.user
    if request.method == 'PATCH':
        serializer = StaffProfileSerializer(user, data=request.data, partial=True)
        unknown = set(request.data) - set(serializer.fields)
        if unknown:
            return Response({"detail": f"These fields cannot be changed here: {', '.join(sorted(unknown))}."}, status=400)
        serializer.is_valid(raise_exception=True)
        serializer.save()
    return Response({
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "is_superuser": user.is_superuser,
        "role": role_of(user),  # admin | sales | stock | any role made on the Roles page
        "role_name": role_name_of(user),
        "access": access_of(user),  # {"orders": "edit", "used_cars": "view"}
        # staff can refer customers too; same code table as customers
        "referral_code": ReferralCode.for_user(user).code,
    })
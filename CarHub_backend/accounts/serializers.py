from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from .models import CustomerProfile

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email']

class CustomerRegisterSerializer(serializers.ModelSerializer):
    phone = serializers.CharField(required=False)
    address = serializers.CharField(required=False)
    gender = serializers.CharField(required=False)
    id_card = serializers.CharField(required=False)

    class Meta:
        model = User
        fields = (
            'username',
            'email',
            'password',
            'phone',
            'address',
            'gender',
            'id_card'
        )
        extra_kwargs = {
            'password': {'write_only': True}
        }

    def validate(self, attrs):
        # Same rules as change-password (AUTH_PASSWORD_VALIDATORS in settings.py): at least 8 characters,
        # not too common, not only numbers, not too like the username or email.
        # An unsaved User is passed so the "too like the username" rule can compare with it.
        candidate = User(username=attrs.get('username', ''), email=attrs.get('email', ''))
        try:
            validate_password(attrs.get('password', ''), candidate)
        except DjangoValidationError as e:
            raise serializers.ValidationError({'password': [' '.join(e.messages)]})
        return attrs

    def create(self, validated_data):
        phone = validated_data.pop('phone', '')
        address = validated_data.pop('address', '')
        gender = validated_data.pop('gender', '')
        id_card = validated_data.pop('id_card', '')

        user = User.objects.create_user(**validated_data)

        CustomerProfile.objects.create(
            user=user,
            phone=phone,
            address=address,
            gender=gender,
            id_card=id_card
        )

        return user

class ProfileUpdateSerializer(serializers.Serializer):
    """What a customer may change about themselves (PATCH /api/accounts/me/).
    Username is the login name and id_card is checked by staff, so neither is here."""
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(required=False, allow_blank=True, max_length=20)
    address = serializers.CharField(required=False, allow_blank=True)
    gender = serializers.CharField(required=False, allow_blank=True, max_length=20)


class StaffProfileSerializer(serializers.ModelSerializer):
    """What a staff member may change about themselves (PATCH /api/accounts/staff/me/).
    Role and active are changed by an administrator on the Users page."""
    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'email']


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField()
    new_password = serializers.CharField()

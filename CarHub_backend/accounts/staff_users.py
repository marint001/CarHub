"""Users page of the admin dashboard (Admin role only).

  GET   /api/accounts/staff/users/                      list: ?type=staff|customer ?role= ?active=1|0 ?search=
  POST  /api/accounts/staff/users/                      create (role '' = customer)
  GET   /api/accounts/staff/users/<id>/
  PATCH /api/accounts/staff/users/<id>/                 change details, role, VIP, active
  POST  /api/accounts/staff/users/<id>/reset-password/  {new_password}

No delete: orders and payments point to users, so an account is deactivated instead (it can no longer log in).
"""
from django.contrib.auth.models import Group, User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import filters, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from .models import CustomerProfile, StaffRole
from .roles import ADMIN, VIP_GROUP, AdminOnly, role_name_of, role_of, set_role


def check_password_rules(password, user):
    try:
        validate_password(password, user)
    except DjangoValidationError as e:
        raise serializers.ValidationError({'password': [' '.join(e.messages)]})


class StaffUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False)
    role = serializers.CharField(allow_blank=True, required=False, write_only=True)  # slug of a role
    is_vip = serializers.BooleanField(required=False, write_only=True)
    phone = serializers.CharField(max_length=20, allow_blank=True, required=False, write_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email', 'is_active', 'is_staff', 'is_superuser',
                  'last_login', 'date_joined', 'password', 'role', 'is_vip', 'phone']
        read_only_fields = ['is_staff', 'is_superuser', 'last_login', 'date_joined']

    def to_representation(self, user):
        data = super().to_representation(user)
        profile = getattr(user, 'customer_profile', None)
        # '' = customer, 'none' = staff account nobody gave a role yet
        data['role'] = (role_of(user) or 'none') if user.is_staff else ''
        data['role_name'] = role_name_of(user)
        data['is_vip'] = any(g.name == VIP_GROUP for g in user.groups.all())
        data['phone'] = profile.phone if profile else ''
        data['has_password'] = user.has_usable_password()
        return data

    def validate_role(self, value):
        if value and not StaffRole.objects.filter(slug=value).exists():
            raise serializers.ValidationError('This role does not exist (any more). Reload the page.')
        return value

    def validate_phone(self, value):
        value = value.strip()
        current = getattr(getattr(self.instance, 'customer_profile', None), 'phone', '')
        if value and value != current:
            same = CustomerProfile.objects.filter(phone=value).select_related('user').first()
            if same:
                raise serializers.ValidationError(f'A customer with this phone already exists ({same.user.username}).')
        return value

    def validate(self, attrs):
        user, me = self.instance, self.context['request'].user
        if user is None:
            check_password_rules(attrs.get('password', ''), User(
                username=attrs['username'], email=attrs.get('email', ''),
                first_name=attrs.get('first_name', ''), last_name=attrs.get('last_name', '')))
        else:
            old_role = self.to_representation(user)['role']
            new_role = attrs.get('role', old_role)
            if 'password' in attrs:
                raise serializers.ValidationError({'password': ['Use "Reset password" to change it.']})
            if attrs.get('username', user.username) != user.username:
                raise serializers.ValidationError({'username': ['The username cannot be changed.']})
            if user == me and (new_role != old_role or attrs.get('is_active') is False):
                raise serializers.ValidationError(
                    {'role': ['You cannot change your own role or deactivate yourself. Ask another administrator.']})
            if user.is_superuser and new_role != 'admin':
                raise serializers.ValidationError({'role': ['This is a main administrator (superuser): always Admin.']})
        is_staff = bool(attrs['role']) if 'role' in attrs else bool(user and user.is_staff)
        if attrs.get('phone') and is_staff and not getattr(user, 'customer_profile', None):
            raise serializers.ValidationError({'phone': ['A phone number is only kept for customers.']})
        return attrs

    @transaction.atomic
    def _save(self, user, data):
        role, vip, phone = data.pop('role', None), data.pop('is_vip', None), data.pop('phone', None)
        password = data.pop('password', None)
        for field, value in data.items():
            setattr(user, field, value)
        if password:
            user.set_password(password)
        user.save()
        if role is not None:
            set_role(user, role)
        if vip is not None:
            group = Group.objects.get_or_create(name=VIP_GROUP)[0]
            (user.groups.add if vip else user.groups.remove)(group)
        if not user.is_staff:
            # the website needs a profile for every customer (cart, orders)
            CustomerProfile.objects.get_or_create(user=user)
        if phone is not None:
            CustomerProfile.objects.filter(user=user).update(phone=phone)
        return User.objects.get(pk=user.pk)

    def create(self, validated_data):
        return self._save(User(), validated_data)

    def update(self, instance, validated_data):
        return self._save(instance, validated_data)


class StaffUserViewSet(viewsets.ModelViewSet):
    permission_classes = [AdminOnly]
    serializer_class = StaffUserSerializer
    http_method_names = ['get', 'post', 'patch', 'head', 'options']
    filter_backends = [filters.SearchFilter]
    search_fields = ['username', 'first_name', 'last_name', 'email', 'customer_profile__phone']

    def get_queryset(self):
        qs = User.objects.select_related('customer_profile').prefetch_related('groups__staff_role__group').order_by('-date_joined', '-id')
        params = self.request.query_params
        if params.get('type') in ('staff', 'customer'):
            qs = qs.filter(is_staff=params['type'] == 'staff')
        if params.get('active') in ('1', '0'):
            qs = qs.filter(is_active=params['active'] == '1')
        role = params.get('role')
        if role:
            ids = set(User.objects.filter(is_staff=True, groups__staff_role__slug=role).values_list('id', flat=True))
            if role == ADMIN:
                ids |= set(User.objects.filter(is_staff=True, is_superuser=True).values_list('id', flat=True))
            qs = qs.filter(id__in=ids)
        return qs

    def _refuse_superuser(self, user):
        # otherwise an Admin could take over a superuser account by resetting its password or email
        if user.is_superuser and not self.request.user.is_superuser:
            raise PermissionDenied('Only a main administrator (superuser) can change this account.')

    def perform_update(self, serializer):
        self._refuse_superuser(serializer.instance)
        serializer.save()

    @action(detail=True, methods=['post'], url_path='reset-password')
    def reset_password(self, request, pk=None):
        user = self.get_object()
        self._refuse_superuser(user)
        password = request.data.get('new_password')
        check_password_rules(password if isinstance(password, str) else '', user)
        user.set_password(password)
        user.save(update_fields=['password'])
        return Response({'message': f'New password saved for {user.username}.'})

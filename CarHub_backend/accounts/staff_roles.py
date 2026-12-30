"""Roles page of the admin dashboard (Admin role only).

  GET    /api/accounts/staff/roles/        list, with the number of people in each role
  POST   /api/accounts/staff/roles/        {name, description?, access: {area: 'view' | 'edit'}}
  PATCH  /api/accounts/staff/roles/<id>/
  DELETE /api/accounts/staff/roles/<id>/   refused while somebody still has the role
  GET    /api/accounts/staff/roles/areas/  what can be ticked
"""
from django.contrib.auth.models import Group
from django.db import transaction
from django.utils.text import slugify
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from .models import StaffRole
from .roles import ADMIN, AREAS, VIP_GROUP, AdminOnly, full_access, levels_of

RESERVED_NAMES = {VIP_GROUP.lower(), 'customer', 'none', 'staff without a role'}


def new_slug(name):
    """'Service desk' -> 'service-desk'. Khmer letters give no slug, so those become 'role', 'role-2'..."""
    base = slugify(name)[:40] or 'role'
    if base in RESERVED_NAMES:
        base = f'{base}-role'
    slug, n = base, 2
    while StaffRole.objects.filter(slug=slug).exists():
        slug, n = f'{base}-{n}', n + 1
    return slug


class StaffRoleSerializer(serializers.ModelSerializer):
    name = serializers.CharField(max_length=60)
    access = serializers.JSONField(required=False)
    is_locked = serializers.SerializerMethodField()
    people = serializers.SerializerMethodField()

    class Meta:
        model = StaffRole
        fields = ['id', 'slug', 'name', 'description', 'access', 'is_locked', 'people']
        read_only_fields = ['slug']

    def get_is_locked(self, role):
        return role.slug == ADMIN

    def get_people(self, role):
        return role.group.user_set.filter(is_staff=True).count()

    def to_representation(self, role):
        data = super().to_representation(role)
        if role.slug == ADMIN:
            data['access'] = full_access()
        return data

    def validate_name(self, value):
        value = ' '.join(value.split())
        same = Group.objects.filter(name__iexact=value)
        if self.instance:
            same = same.exclude(pk=self.instance.group_id)
        if value.lower() in RESERVED_NAMES or same.exists():
            raise serializers.ValidationError('This name is already used. Choose another one.')
        return value

    def validate_access(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError('Must look like {"orders": "edit"}.')
        clean = {}
        for area, level in value.items():
            if area not in AREAS:
                raise serializers.ValidationError(f'Unknown area: {area}.')
            if level in ('', None):
                continue  # no access
            if level not in levels_of(area):
                raise serializers.ValidationError(f'"{level}" is not possible for {AREAS[area][0]}.')
            clean[area] = level
        return clean

    @transaction.atomic
    def create(self, data):
        name = data.pop('name')
        return StaffRole.objects.create(group=Group.objects.create(name=name), slug=new_slug(name), **data)

    @transaction.atomic
    def update(self, role, data):
        name = data.pop('name', None)
        if name:
            role.group.name = name
            role.group.save(update_fields=['name'])
        return super().update(role, data)


class StaffRoleViewSet(viewsets.ModelViewSet):
    permission_classes = [AdminOnly]
    serializer_class = StaffRoleSerializer
    pagination_class = None
    filter_backends = []
    queryset = StaffRole.objects.select_related('group').order_by('id')

    def _refuse_admin(self, role):
        if role.slug == ADMIN:
            raise ValidationError({'detail': 'The Admin role always has full access and cannot be changed.'})

    def perform_update(self, serializer):
        self._refuse_admin(serializer.instance)
        serializer.save()

    def perform_destroy(self, role):
        self._refuse_admin(role)
        people = role.group.user_set.count()
        if people:
            raise ValidationError({'detail': f'{people} user(s) still have this role. Give them another role first.'})
        role.group.delete()  # the StaffRole row goes with it

    @action(detail=False, methods=['get'])
    def areas(self, request):
        return Response([{'key': key, 'label': label, 'help': text, 'levels': levels_of(key)}
                         for key, (label, text) in AREAS.items()])

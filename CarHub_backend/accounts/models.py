from django.db import models
from django.contrib.auth.models import Group, User

class CustomerProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='customer_profile')
    phone = models.CharField(max_length=20, blank=True)
    address = models.TextField(blank=True)
    gender = models.CharField(max_length=20, blank=True)
    id_card = models.CharField(max_length=50, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.user.username


class StaffRole(models.Model):
    """What a staff role may do in the admin dashboard; rules in accounts/roles.py. The people are in the group."""
    group = models.OneToOneField(Group, on_delete=models.CASCADE, related_name='staff_role')
    slug = models.SlugField(unique=True)  # fixed when created, so renaming a role breaks nothing
    description = models.CharField(max_length=200, blank=True)
    access = models.JSONField(default=dict, blank=True)  # {"orders": "edit", "used_cars": "view"}

    @property
    def name(self):
        return self.group.name

    def __str__(self):
        return self.name

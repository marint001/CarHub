"""Staff roles for the admin dashboard. One role per staff account, stored as a Django group.

  Admin : everything, including users, settings and reports (a superuser always counts as Admin)
  Sales : orders, customers, deliveries, service and warranty
  Stock : cars, car parts, accessories, purchases, suppliers

A staff account without a role can open nothing, so forgetting to choose one never gives access by accident.
"""
from django.contrib.auth.models import Group
from rest_framework.permissions import BasePermission, SAFE_METHODS

ADMIN, SALES, STOCK = 'admin', 'sales', 'stock'
ROLE_GROUPS = {ADMIN: 'Admin', SALES: 'Sales', STOCK: 'Stock'}  # role -> name of the Django group
VIP_GROUP = 'VIP'


def roles_of(user):
    """Set of roles; empty for customers and for staff without a role."""
    if not (user and user.is_authenticated and user.is_staff):
        return set()
    if user.is_superuser:
        return {ADMIN}
    names = {g.name for g in user.groups.all()}
    return {role for role, name in ROLE_GROUPS.items() if name in names}


def role_of(user):
    """The one role to show, or None."""
    roles = roles_of(user)
    return next((r for r in ROLE_GROUPS if r in roles), None)


def set_role(user, role):
    """role = admin | sales | stock, or '' to make the account a normal customer."""
    user.groups.remove(*Group.objects.filter(name__in=ROLE_GROUPS.values()))
    if role:
        user.groups.add(Group.objects.get_or_create(name=ROLE_GROUPS[role])[0])
    user.is_staff = bool(role)
    user.save(update_fields=['is_staff'])


def staff_role(*roles, read=()):
    """Permission class: Admin always passes, `roles` may do everything, `read` may only look (GET).

    @permission_classes([staff_role(SALES)])            -> Admin and Sales
    @permission_classes([staff_role(STOCK, read=[SALES])]) -> Sales can see it, Stock can change it
    @permission_classes([staff_role()])                 -> Admin only
    """
    class HasStaffRole(BasePermission):
        message = 'Your staff role does not allow this. Ask an administrator.'

        def has_permission(self, request, view):
            allowed = {ADMIN, *roles}
            if request.method in SAFE_METHODS:
                allowed |= set(read)
            return bool(request.user and request.user.is_active and roles_of(request.user) & allowed)

    return HasStaffRole


AnyStaffRole = staff_role(SALES, STOCK)

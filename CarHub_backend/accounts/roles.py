"""Staff roles for the admin dashboard. An Admin creates and edits them on the Roles page (accounts/staff_roles.py).

A role = one StaffRole row + its Django group. The group says who has the role, StaffRole.access says what it may do:
    {"orders": "edit", "used_cars": "view"}     an area that is missing = no access
Admin is fixed: always everything, cannot be edited or deleted. A superuser always counts as Admin.
A staff account without a role can open nothing, so forgetting to choose one never gives access by accident.

To protect a new endpoint: choose its area below and use staff_can('<area>').
"""
from rest_framework.permissions import BasePermission, SAFE_METHODS

ADMIN = 'admin'      # slug of the fixed role
VIP_GROUP = 'VIP'    # a customer group, not a role
VIEW, EDIT = 'view', 'edit'

# key -> (label, what is in it). The Roles page draws its table from this list.
AREAS = {
    'orders': ('Orders and customers', 'Orders, in-store sales, payments, deliveries, customers, referral codes, leads'),
    'commissions': ('Commissions', 'View: see referral commissions. Edit: mark them paid'),
    'service': ('Service and warranty', 'Service jobs, customer cars, warranty claims, service prices'),
    'new_cars': ('New cars', 'New car models with their options and photos, cars in stock'),
    'used_cars': ('Used cars', 'Used cars and their photos'),
    'parts': ('Brands, car parts and features', 'Brands, car names, engines, colors, wheels, features...'),
    'accessories': ('Accessories', 'Accessories, their photos and which cars they fit'),
    'purchases': ('Buying stock', 'Purchases, suppliers and payments to suppliers'),
    'reports': ('Reports', 'All reports and exports, including costs and profit'),
    'website': ('Website', 'Testimonials and footer links of the customer website'),
    'settings': ('Shop settings', 'Deposit, referral, warranty and service settings'),
}
LEVELS = {'reports': [VIEW], 'settings': [EDIT]}  # reports have nothing to change; every role may read the settings


def levels_of(area):
    return LEVELS.get(area, [VIEW, EDIT])


def full_access():
    return {area: levels_of(area)[-1] for area in AREAS}


def staff_role_of(user):
    """The StaffRole row of a staff member, or None. Uses prefetched groups when there are any."""
    if not (user and user.is_authenticated and user.is_staff):
        return None
    for group in user.groups.all():
        role = getattr(group, 'staff_role', None)
        if role:
            return role
    return None


def role_of(user):
    """Slug of the role ('admin', 'sales', ...), or None."""
    if user and user.is_authenticated and user.is_staff and user.is_superuser:
        return ADMIN
    role = staff_role_of(user)
    return role.slug if role else None


def role_name_of(user):
    if role_of(user) == ADMIN:
        return 'Admin'
    role = staff_role_of(user)
    return role.name if role else ''


def access_of(user):
    """{area: 'view' | 'edit'} for this person; empty for customers and staff without a role."""
    if role_of(user) == ADMIN:
        return full_access()
    role = staff_role_of(user)
    return {a: level for a, level in role.access.items() if a in AREAS} if role else {}


def set_role(user, slug):
    """slug of a role, or '' to make the account a normal customer."""
    from .models import StaffRole
    role = StaffRole.objects.select_related('group').get(slug=slug) if slug else None
    user.groups.remove(*user.groups.filter(staff_role__isnull=False))
    if role:
        user.groups.add(role.group)
    user.is_staff = bool(role)
    user.save(update_fields=['is_staff'])


def _permission(check):
    class HasStaffRole(BasePermission):
        message = 'Your staff role does not allow this. Ask an administrator.'

        def has_permission(self, request, view):
            return bool(request.user and request.user.is_active and check(request))

    return HasStaffRole


def staff_can(area, read_for=()):
    """Permission class: looking (GET) needs View or Edit on the area, changing anything needs Edit.

    read_for = other areas that also need to READ this one, e.g. the order page lists cars to choose from.

    @permission_classes([staff_can('orders')])
    @permission_classes([staff_can('used_cars', read_for=['orders'])])
    """
    unknown = {area, *read_for} - set(AREAS)
    if unknown:
        raise ValueError(f'Unknown area: {unknown}')

    def check(request):
        access = access_of(request.user)
        if request.method in SAFE_METHODS:
            return any(a in access for a in (area, *read_for))
        return access.get(area) == EDIT

    return _permission(check)


AdminOnly = _permission(lambda request: role_of(request.user) == ADMIN)
AnyStaffRole = _permission(lambda request: role_of(request.user) is not None)

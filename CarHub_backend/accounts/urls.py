from django.urls import path
from rest_framework.routers import DefaultRouter
from .staff_roles import StaffRoleViewSet
from .staff_users import StaffUserViewSet
from .views import user_list, register_customer, customer_profile, change_password, staff_me

router = DefaultRouter()
router.register('staff/users', StaffUserViewSet, basename='staff-user')
router.register('staff/roles', StaffRoleViewSet, basename='staff-role')

urlpatterns = [
    path('users/', user_list),
    path('register/', register_customer),
    path('me/', customer_profile),
    path('change-password/', change_password),
    path('staff/me/', staff_me)
]

urlpatterns += router.urls


from django.urls import path
from .views import user_list, register_customer, customer_profile, change_password, staff_me

urlpatterns = [
    path('users/', user_list),
    path('register/', register_customer),
    path('me/', customer_profile),
    path('change-password/', change_password),
    path('staff/me/', staff_me)
]

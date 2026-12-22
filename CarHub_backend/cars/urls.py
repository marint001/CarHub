from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .staff_crud import RESOURCES, make_viewset, crud_index
from .staff_views import StaffUsedCarViewSet, StaffOrderViewSet, used_car_options, site_settings, dashboard_stats, StaffUnitViewSet, unit_options, unit_choices, order_item_assign_unit, order_item_suggestions, order_add_payment, payment_delete
from .views import (accessory_detail, accessory_list, car_detail, car_list, calculate_configuration, add_to_cart, clear_cart, place_order, remove_cart_item, view_cart, update_cart_quantity,
                    used_car_list, used_car_detail, pay_order_deposit)

router = DefaultRouter()
router.register('staff/used-cars', StaffUsedCarViewSet, basename='staff-used-car')
router.register('staff/units', StaffUnitViewSet, basename='staff-unit')
router.register('staff/orders', StaffOrderViewSet, basename='staff-order')

for _slug in RESOURCES:
    router.register(f'staff/crud/{_slug}', make_viewset(_slug), basename=f'crud-{_slug}')

urlpatterns = [
    path('staff/crud/', crud_index),
    path('staff/used-car-options/', used_car_options),
    path('staff/settings/', site_settings),
    path('staff/unit-options/', unit_options),
    path('staff/unit-choices/', unit_choices),
    path('staff/order-items/<int:pk>/unit/', order_item_assign_unit),
    path('staff/order-items/<int:pk>/suggestions/', order_item_suggestions),
    path('staff/orders/<int:pk>/payments/', order_add_payment),
    path('staff/payments/<int:pk>/', payment_delete),
    path('staff/dashboard/', dashboard_stats),
    path('', car_list),
    path('cars/<int:pk>/', car_detail),
    path('configurator/', calculate_configuration),
    path('cart/add/', add_to_cart),
    path('cart/', view_cart),
    path('cart/item/<int:item_id>/remove/', remove_cart_item),
    path('cart/item/<int:item_id>/update/', update_cart_quantity),
    path('cart/clear/', clear_cart),
    path('used-cars/', used_car_list),
    path('used-cars/<int:pk>/', used_car_detail),
    path('accessories/', accessory_list),
    path('accessories/<int:pk>/', accessory_detail),
    path('orders/place/', place_order),
    path('orders/<int:order_id>/pay-deposit/', pay_order_deposit),
]

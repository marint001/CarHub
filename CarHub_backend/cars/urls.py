from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .staff_crud import RESOURCES, make_viewset, crud_index
from . import reports
from . import service_views as sv
from . import purchase_views as pv
from .staff_views import StaffUsedCarViewSet, StaffOrderViewSet, used_car_options, site_settings, dashboard_stats, StaffUnitViewSet, unit_options, unit_choices, order_item_assign_unit, order_item_suggestions, order_add_payment, payment_delete, purchase_receive, purchase_cancel, order_add_used_car, order_used_car_delete, StaffCommissionViewSet, StaffCustomerViewSet, order_create_walk_in, order_cancel
from .views import (add_stock_car_to_cart, stock_list, stock_detail, accessory_detail, accessory_list, car_detail, car_list, calculate_configuration, add_to_cart, clear_cart, place_order, remove_cart_item, view_cart, update_cart_quantity,
                    used_car_list, used_car_detail, pay_order_deposit, my_orders, my_order_detail, cancel_my_order,
                    add_accessory_to_cart, update_cart_accessory, remove_cart_accessory,
                    add_used_car_to_cart, remove_cart_used_car, my_referral, check_referral)

router = DefaultRouter()
router.register('staff/used-cars', StaffUsedCarViewSet, basename='staff-used-car')
router.register('staff/units', StaffUnitViewSet, basename='staff-unit')
router.register('staff/orders', StaffOrderViewSet, basename='staff-order')
router.register('staff/commissions', StaffCommissionViewSet, basename='staff-commission')
router.register('staff/customers', StaffCustomerViewSet, basename='staff-customer')
router.register('staff/customer-cars', sv.StaffCustomerCarViewSet, basename='staff-customer-car')
router.register('staff/service-jobs', sv.StaffServiceJobViewSet, basename='staff-service-job')
router.register('staff/warranty-claims', sv.StaffWarrantyClaimViewSet, basename='staff-warranty-claim')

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
    path('staff/orders/new/', order_create_walk_in),
    path('staff/orders/<int:pk>/payments/', order_add_payment),
    path('staff/orders/<int:pk>/cancel/', order_cancel),
    path('staff/orders/<int:pk>/used-cars/', order_add_used_car),
    path('staff/order-used-cars/<int:pk>/', order_used_car_delete),
    path('staff/payments/<int:pk>/', payment_delete),
    path('staff/purchases/', pv.purchase_list),
    path('staff/purchases/new/', pv.purchase_create),
    path('staff/purchases/<int:pk>/', pv.purchase_detail),
    path('staff/purchases/<int:pk>/payments/', pv.purchase_add_payment),
    path('staff/supplier-payments/<int:pk>/', pv.supplier_payment_delete),
    path('staff/purchase-options/', pv.purchase_options),
    path('staff/suppliers/', pv.supplier_list),
    path('staff/suppliers/<int:pk>/', pv.supplier_detail),
    path('staff/suppliers/<int:pk>/pay/', pv.supplier_pay),
    path('staff/purchases/<int:pk>/receive/', purchase_receive),
    path('staff/purchases/<int:pk>/cancel/', purchase_cancel),
    path('staff/dashboard/', dashboard_stats),
    path('staff/service-lines/<int:pk>/', sv.service_line_delete),
    path('service-types/', sv.service_types),
    path('my-cars/', sv.my_cars),
    path('services/', sv.my_services),
    path('services/book/', sv.book_service),
    path('services/<int:pk>/cancel/', sv.cancel_my_service),
    path('staff/reports/options/', reports.options),
    path('staff/reports/sales/', reports.sales),
    path('staff/reports/best-sellers/', reports.best_sellers),
    path('staff/reports/stock/', reports.stock),
    path('staff/reports/money/', reports.money_flow),
    path('staff/reports/purchases/', reports.purchases),
    path('staff/reports/service/', reports.service_jobs),
    path('staff/reports/warranty/', reports.warranty),
    path('', car_list),
    path('cars/<int:pk>/', car_detail),
    path('configurator/', calculate_configuration),
    path('cart/add/', add_to_cart),
    path('cart/', view_cart),
    path('cart/item/<int:item_id>/remove/', remove_cart_item),
    path('cart/item/<int:item_id>/update/', update_cart_quantity),
    path('cart/clear/', clear_cart),
    path('cart/accessories/add/', add_accessory_to_cart),
    path('cart/accessories/<int:line_id>/update/', update_cart_accessory),
    path('cart/accessories/<int:line_id>/remove/', remove_cart_accessory),
    path('cart/used-cars/add/', add_used_car_to_cart),
    path('cart/stock/add/', add_stock_car_to_cart),
    path('stock/', stock_list),
    path('stock/<int:unit_id>/', stock_detail),
    path('cart/used-cars/<int:line_id>/remove/', remove_cart_used_car),
    path('used-cars/', used_car_list),
    path('used-cars/<int:pk>/', used_car_detail),
    path('accessories/', accessory_list),
    path('accessories/<int:pk>/', accessory_detail),
    path('referral/', my_referral),
    path('referral/check/', check_referral),
    path('orders/', my_orders),
    path('orders/place/', place_order),
    path('orders/<int:order_id>/', my_order_detail),
    path('orders/<int:order_id>/pay-deposit/', pay_order_deposit),
    path('orders/<int:order_id>/cancel/', cancel_my_order),
]

# staff API routes (registered on the router above)
urlpatterns += router.urls

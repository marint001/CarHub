from django.contrib import admin
from django import forms
from django.db import transaction
from django.contrib import messages

from .auto_select import only_choice_features, standard_features
from .models import (OrderUsedCar, ReferralCode, Commission, CustomerCar, ServiceType, ServiceJob, ServiceJobLine, ServicePayment, WarrantyClaim, Brand, Car, CarModel, CarUnit, Engine, CarModelEngine, FeatureCategory, Feature, Payment, Transmission, CarModelTransmission, Brake, CarModelBrake, Exhaust, CarModelExhaust, CarModelWheelPackage,
                      WheelPackage, WheelDesign, Tyre, WheelSize, TyreSize, Color, CarModelFeature, CarModelSpecification, CarModelImage, UsedCar, UsedCarImage, Accessory, AccessoryImage, AccessoryCompatibility, 
                      CarModelColor, SiteSettings, Order, OrderItem, Supplier, Purchase, PurchaseItem, OrderAccessory, Delivery,
                      SupplierPayment)
from .deposit import confirm_deposit, expire_if_overdue
from .purchasing import receive_purchase, cancel_purchase
from .final_payment import check_final_payment_allowed, complete_if_paid


class CarModelEngineInline(admin.TabularInline):
    model = CarModelEngine
    extra = 1

class CarModelTransmissionInline(admin.TabularInline):
    model = CarModelTransmission
    extra = 1

class CarModelBrakeInline(admin.TabularInline):
    model = CarModelBrake
    extra = 1

class CarModelExhaustInline(admin.TabularInline):
    model = CarModelExhaust
    extra = 1

class CarModelWheelPackageInline(admin.TabularInline):
    model = CarModelWheelPackage
    extra = 1

class CarModelFeatureInline(admin.TabularInline):
    model = CarModelFeature
    extra = 1
    ordering = ('feature__category__display_order', 'feature__category__name')

class CarModelSpecificationInline(admin.TabularInline):
    model = CarModelSpecification
    extra = 1

class CarModelImageInline(admin.TabularInline):
    model = CarModelImage
    extra = 1

class CarModelColorInline(admin.TabularInline):
    model = CarModelColor
    extra = 1


class CarModelAdmin(admin.ModelAdmin):
    inlines = [CarModelColorInline, 
               CarModelEngineInline, 
               CarModelTransmissionInline, 
               CarModelBrakeInline, 
               CarModelExhaustInline, 
               CarModelWheelPackageInline, 
               CarModelFeatureInline, 
               CarModelSpecificationInline,
               CarModelImageInline]

    list_display = (
        'id',
        'code',
        'car',
        'year',
        'cost',
        'vip_price',
        'price',
    )

    list_filter = (
        'car__brand__name',
        'year',
    )

    search_fields = (
        'code',
        'car__name',
        'car__brand__name',
    )

    readonly_fields = (
        'created_at',
        'updated_at',
    )


class UsedCarImageInline(admin.TabularInline):
    model = UsedCarImage
    extra = 1


class UsedCarAdmin(admin.ModelAdmin):
    inlines = [UsedCarImageInline]

    list_display = (
        'id',
        'code',
        'car',
        'year',
        'cost',
        'vip_price',
        'price',
        'status',
        'condition',
    )

    list_filter = (
        'status',
        'condition',
        'fuel_type',
        'car__brand__name',
    )

    search_fields = (
        'code',
        'vin',
        'car__name',
        'car__brand__name',
    )

    readonly_fields = (
        'created_at',
        'updated_at',
    )


class AccessoryImageInline(admin.TabularInline):
    model = AccessoryImage
    extra = 1


class AccessoryCompatibilityInline(admin.TabularInline):
    model = AccessoryCompatibility
    extra = 1


class AccessoryAdmin(admin.ModelAdmin):
    inlines = [AccessoryImageInline, AccessoryCompatibilityInline]

    list_display = (
        'id',
        'code',
        'name',
        'price',
        'vip_price',
        'requires_installation',
        'installation_fee',
    )

    list_filter = (
        'requires_installation',
    )

    search_fields = (
        'code',
        'name',
    )

    readonly_fields = (
        'created_at',
        'updated_at',
    )


class BrandAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
    )

    search_fields = (
        'name',
    )


class CarAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'brand',
        'name',
    )

    list_filter = (
        'brand',
    )

    search_fields = (
        'name',
        'brand__name',
    )


class EngineAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'engine_type',
        'fuel_type',
        'horsepower',
    )

    list_filter = (
        'fuel_type',
    )

    search_fields = (
        'engine_type',
    )


class CarModelEngineAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'car_model',
        'engine',
        'price',
    )

    list_filter = (
        'engine__fuel_type',
    )

    search_fields = (
        'car_model__car__name',
        'engine__engine_type',
    )


class FeatureCategoryAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
        'display_order',
        'is_configurable',
    )

    list_filter = (
        'is_configurable',
    )

    search_fields = (
        'name',
    )


class FeatureAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
        'category',
    )

    list_filter = (
        'category',
    )

    search_fields = (
        'name',
        'category__name',
    )


class TransmissionAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
    )

    search_fields = (
        'name',
    )


class CarModelTransmissionAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'car_model',
        'transmission',
        'price',
    )

    list_filter = (
        'transmission',
    )

    search_fields = (
        'car_model__car__name',
        'transmission__name',
    )


class BrakeAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
    )

    search_fields = (
        'name',
    )


class CarModelBrakeAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'car_model',
        'brake',
        'price',
    )

    list_filter = (
        'brake',
    )

    search_fields = (
        'car_model__car__name',
        'brake__name',
    )


class ExhaustAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
    )

    search_fields = (
        'name',
    )


class CarModelExhaustAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'car_model',
        'exhaust',
        'price',
    )

    list_filter = (
        'exhaust',
    )

    search_fields = (
        'car_model__car__name',
        'exhaust__name',
    )

class WheelDesignAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
    )

    search_fields = (
        'name',
    )


class WheelSizeAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'size_inch',
    )


class TyreAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
    )

    search_fields = (
        'name',
    )


class TyreSizeAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'size',
    )

    search_fields = (
        'size',
    )


class ColorAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
        'hex_code',
    )

    search_fields = (
        'name',
    )

class CarModelColorAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'car_model',
        'color',
        'price',
    )

    list_filter = (
        'color',
    )

    search_fields = (
        'car_model__car__name',
        'color__name',
    )


class WheelPackageAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'wheel_design',
        'wheel_size',
        'tyre',
        'tyre_size',
        'color',
    )

    list_filter = (
        'wheel_design',
        'wheel_size',
    )

    search_fields = (
        'wheel_design__name',
        'tyre__name',
    )


class CarModelWheelPackageAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'car_model',
        'package',
        'price',
    )

    search_fields = (
        'car_model__car__name',
    )


class CarModelFeatureAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'car_model',
        'feature',
        'price',
    )

    list_filter = (
        'feature__category',
    )

    search_fields = (
        'car_model__car__name',
        'feature__name',
    )


class CarModelSpecificationAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'car_model',
        'interior_length',
        'interior_width',
        'interior_height',
        'exterior_length',
        'exterior_width',
        'exterior_height',
    )

    search_fields = (
        'car_model__car__name',
    )
    
class SiteSettingsAdmin(admin.ModelAdmin):
    list_display = ['__str__', 'deposit_percent']

    def has_add_permission(self, request):
        return not SiteSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False

class CarUnitForm(forms.ModelForm):
    def clean_features(self):
        features = self.cleaned_data['features']
        seen = set()

        for f in features:
            category = f.feature.category

            if not f.feature.category.is_configurable:
                continue  # Skip non-configurable categories

            if category.id in seen:
                raise forms.ValidationError(
                    f'Only one feature can be selected from {category.name}.'
                )
            seen.add(category.id)

        return features

class CarUnitAdmin(admin.ModelAdmin):
    form = CarUnitForm
    list_display = (
        'code',
        'car_model',
        'color',
        'source',
        'status',
        'vin',
    )

    list_filter = (
        'status',
        'source',
    )

    search_fields = (
        'code',
        'vin',
        'car_model__car__name',
    )

    def get_fields(self, request, obj=None):
        if obj is None:
            return ['car_model', 'source', 'status']
        return super().get_fields(request, obj)

    # Edit page: only show options belonging to this car model
    def get_form(self, request, obj=None, **kwargs):
        form = super().get_form(request, obj, **kwargs)
        if obj:
            for name in ['engine', 'transmission', 'brake', 'exhaust', 'wheel_package', 'color', 'features']:
                if name in form.base_fields:
                    field = form.base_fields[name]
                    field.queryset = field.queryset.filter(car_model=obj.car_model)

        if 'features' in form.base_fields:
            field = form.base_fields['features']
            field.queryset = field.queryset.order_by(
                'feature__category__display_order',
                'feature__category__name',
                'feature__name',
            )
            field.label_from_instance = lambda f: str(f.feature)
            field.help_text = 'Pick at most one from each category.'
            
        return form

    filter_horizontal = ('features',)

    # Lock the car model after creation
    def get_readonly_fields(self, request, obj=None):
        return ['car_model'] if obj else []

    def save_related(self, request, form, formsets, change):
        super().save_related(request, form, formsets, change)
        # New unit: pre-select standard and only-choice features
        if not change:
            car = form.instance.car_model
            chosen = list(standard_features(car)) + only_choice_features(car)
            form.instance.features.set(chosen)

class OrderItemInline(admin.StackedInline):
    model = OrderItem
    extra = 0
    filter_horizontal = ('features',)

    readonly_fields = ('car_model', 'engine', 'transmission', 'brake', 'exhaust',
                       'wheel_package', 'color', 'features', 'price',
                       'base_price', 'engine_price', 'transmission_price', 'brake_price', 'exhaust_price',
                       'wheel_package_price', 'color_price', 'features_price')
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False


class PaymentInline(admin.TabularInline):
    model = Payment
    extra = 0


class OrderAccessoryInline(admin.TabularInline):
    # staff add accessories bought in store; saving a new line takes stock and adds to the order total
    model = OrderAccessory
    extra = 0
    fields = ('accessory', 'quantity', 'unit_price')

    def get_readonly_fields(self, request, obj=None):
        # existing lines cannot be edited (stock would go wrong): delete and add again instead
        return ('accessory', 'quantity', 'unit_price') if obj else ()

    def has_change_permission(self, request, obj=None):
        return False


class OrderUsedCarInline(admin.TabularInline):
    # used cars come from the customer's cart; shown here, not edited
    model = OrderUsedCar
    extra = 0
    fields = ('used_car', 'price', 'reserved')
    readonly_fields = ('used_car', 'price', 'reserved')
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False


class DeliveryInline(admin.StackedInline):
    model = Delivery
    extra = 0
    readonly_fields = ('delivered_at',)


class OrderAdminForm(forms.ModelForm):
    class Meta:
        model = Order
        fields = '__all__'

    def clean(self):
        data = super().clean()
        old, new = self.instance.status, data.get('status')
        cancel = (Order.Status.CANCELLED_BY_CUSTOMER, Order.Status.CANCELLED_BY_SHOP)
        if self.instance.pk and new != old:
            if new in cancel:
                if new == Order.Status.CANCELLED_BY_SHOP and not (data.get('cancel_reason') or '').strip():
                    self.add_error('cancel_reason', 'Give a reason: the customer will see it.')
            elif not ({old, new} <= {Order.Status.RESERVED, Order.Status.READY_FOR_PICKUP}):
                self.add_error('status', 'Only reserved <-> ready for pickup can be changed by hand. '
                                         'Choose a cancelled status to cancel; an order is completed by its final payment.')
        return data


class OrderAdmin(admin.ModelAdmin):
    form = OrderAdminForm
    list_display = (
        'id',
        'customer',
        'status',
        'total_price',
        'deposit_amount',
        'delivery_status',
        'created_at',
    )
    list_filter = ('status', 'delivery__status')
    search_fields = (
        'customer__user__username',
        'customer__user__email',
    )
    inlines = [OrderItemInline, OrderUsedCarInline, OrderAccessoryInline, DeliveryInline, PaymentInline]

    readonly_fields = ('customer', 'total_price', 'deposit_percent', 'deposit_amount',
                       'referral_code', 'referrer', 'discount_percent', 'discount_amount', 'commission_percent',
                       'cancelled_at', 'cancelled_by', 'kept_amount')

    def has_add_permission(self, request):
        return False

    def save_model(self, request, obj, form, change):
        # a cancel chosen in the status list goes through cars/cancel.py after the inlines are saved
        request._cancel_by = None
        if change and 'status' in form.changed_data and obj.status in (
                Order.Status.CANCELLED_BY_CUSTOMER, Order.Status.CANCELLED_BY_SHOP):
            request._cancel_by = 'customer' if obj.status == Order.Status.CANCELLED_BY_CUSTOMER else 'shop'
            obj.status = form.initial['status']
        super().save_model(request, obj, form, change)

    @admin.display(description='Delivery')
    def delivery_status(self, obj):
        delivery = getattr(obj, 'delivery', None)
        return delivery.get_status_display() if delivery else 'Pickup'

    def save_related(self, request, form, formsets, change):
        super().save_related(request, form, formsets, change)

        order = Order.objects.select_for_update().get(pk=form.instance.id)

        has_deposit = order.payments.filter(kind='deposit').exists()

        if has_deposit and expire_if_overdue(order):
            messages.warning(request, "This order has expired. The deposit payment was recorded but no car was reserved. Refund it or ask the customer to place a new order.")
        elif has_deposit and order.status == Order.Status.PENDING_DEPOSIT:
            try:
                confirm_deposit(order)
            except ValueError as e:
                # e.g. an accessory ran out: undo this save (payment included) and tell staff why
                transaction.set_rollback(True)
                messages.error(request, f"Deposit not recorded: {e}")

        # stage payments: only after the deposit, and they must leave something for the final payment
        if order.payments.filter(kind='stage').exists():
            if order.status == Order.Status.PENDING_DEPOSIT or (order.balance_due <= 0 and order.status != Order.Status.COMPLETED):
                transaction.set_rollback(True)
                messages.error(request, "Stage payment not recorded: it needs the deposit first and must be less than what is still to pay.")
                return

        if order.payments.filter(kind='final').exists() and order.status != Order.Status.COMPLETED:
            try:
                check_final_payment_allowed(order)
                if complete_if_paid(order):
                    messages.success(request, "Paid in full: order completed and its cars marked sold.")
                else:
                    messages.info(request, f"Part payment recorded. Still to pay: {order.balance_due}")
            except ValueError as e:
                transaction.set_rollback(True)
                messages.error(request, f"Final payment not recorded: {e}")

        if getattr(request, '_cancel_by', None):
            from .cancel import cancel_order
            try:
                order = cancel_order(order.pk, request._cancel_by, order.cancel_reason, request.user)
                messages.success(request, f"Order cancelled. Kept: {order.kept_amount}. "
                                          f"Refund due: {order.refund_due} (record it as a refund payment).")
            except ValueError as e:
                transaction.set_rollback(True)
                messages.error(request, f"Not cancelled: {e}")

admin.site.register(Brand, BrandAdmin)
admin.site.register(Car, CarAdmin)
admin.site.register(CarModel, CarModelAdmin)
admin.site.register(UsedCar, UsedCarAdmin)
admin.site.register(Accessory, AccessoryAdmin)
admin.site.register(Engine, EngineAdmin)
admin.site.register(CarModelEngine, CarModelEngineAdmin)
admin.site.register(FeatureCategory, FeatureCategoryAdmin)
admin.site.register(Feature, FeatureAdmin)
admin.site.register(Transmission, TransmissionAdmin)
admin.site.register(CarModelTransmission, CarModelTransmissionAdmin)
admin.site.register(Brake, BrakeAdmin)
admin.site.register(CarModelBrake, CarModelBrakeAdmin)
admin.site.register(Exhaust, ExhaustAdmin)
admin.site.register(CarModelExhaust, CarModelExhaustAdmin)
admin.site.register(CarModelWheelPackage, CarModelWheelPackageAdmin)
admin.site.register(WheelPackage, WheelPackageAdmin)
admin.site.register(WheelDesign, WheelDesignAdmin)
admin.site.register(Tyre, TyreAdmin)
admin.site.register(WheelSize, WheelSizeAdmin)
admin.site.register(TyreSize, TyreSizeAdmin)
admin.site.register(Color, ColorAdmin)
admin.site.register(CarModelColor, CarModelColorAdmin)
admin.site.register(CarModelFeature, CarModelFeatureAdmin)
admin.site.register(CarModelSpecification, CarModelSpecificationAdmin)
admin.site.register(SiteSettings, SiteSettingsAdmin)
admin.site.register(CarUnit, CarUnitAdmin)
admin.site.register(Order, OrderAdmin)


class SupplierAdmin(admin.ModelAdmin):
    list_display = ['name', 'contact_name', 'phone', 'email', 'is_active']
    list_filter = ['is_active']
    search_fields = ['name', 'contact_name', 'phone', 'email']

class PurchaseItemInline(admin.TabularInline):
    model = PurchaseItem
    extra = 1

class SupplierPaymentInline(admin.TabularInline):
    # read-only here: payments are added in the admin React app (Purchases page), which checks the amounts
    model = SupplierPayment
    extra = 0
    can_delete = False
    readonly_fields = ['kind', 'method', 'amount', 'paid_on', 'note', 'created_by']
    fields = readonly_fields

    def has_add_permission(self, request, obj=None):
        return False


class PurchaseAdmin(admin.ModelAdmin):
    list_display = ['id', 'supplier', 'status', 'expected_date', 'received_date', 'total_cost', 'amount_paid', 'balance_due']
    list_filter = ['status', 'supplier']
    search_fields = ['supplier__name', 'note']
    inlines = [PurchaseItemInline, SupplierPaymentInline]
    readonly_fields = ['status', 'received_date']
    actions = ['mark_received', 'mark_cancelled']

    @admin.action(description='Mark selected purchases as received (adds stock)')
    def mark_received(self, request, queryset):
        for purchase in queryset:
            try:
                receive_purchase(purchase.id)
                self.message_user(request, f"Purchase #{purchase.id} received, stock added.")
            except ValueError as e:
                self.message_user(request, f"Purchase #{purchase.id}: {e}", level=messages.ERROR)

    @admin.action(description='Cancel selected purchases')
    def mark_cancelled(self, request, queryset):
        for purchase in queryset:
            try:
                cancel_purchase(purchase.id)
            except ValueError as e:
                self.message_user(request, f"Purchase #{purchase.id}: {e}", level=messages.ERROR)

admin.site.register(Supplier, SupplierAdmin)
admin.site.register(Purchase, PurchaseAdmin)


class DeliveryAdmin(admin.ModelAdmin):
    list_display = ['order', 'status', 'scheduled_date', 'fee', 'driver_name', 'delivered_at']
    list_filter = ['status']
    search_fields = ['order__id', 'address', 'phone', 'order__customer__user__username']
    readonly_fields = ['delivered_at']

admin.site.register(Delivery, DeliveryAdmin)


class ReferralCodeAdmin(admin.ModelAdmin):
    list_display = ['code', 'user', 'created_at']
    search_fields = ['code', 'user__username']
    readonly_fields = ['user']


class CommissionAdmin(admin.ModelAdmin):
    list_display = ['order', 'referrer', 'amount', 'status', 'paid_at', 'created_at']
    list_filter = ['status']
    search_fields = ['referrer__username', 'order__id']
    readonly_fields = ['order', 'referrer', 'base_amount', 'percent', 'amount', 'created_at']


admin.site.register(ReferralCode, ReferralCodeAdmin)


# Maintenance: read-mostly here; the rules (stock, free credits, statuses) run through the admin React app / API.
class ServiceJobLineInline(admin.TabularInline):
    model = ServiceJobLine
    extra = 0
    can_delete = False
    readonly_fields = ('kind', 'service_type', 'accessory', 'description', 'quantity', 'unit_price', 'free')

    def has_add_permission(self, request, obj=None):
        return False


class ServicePaymentInline(admin.TabularInline):
    model = ServicePayment
    extra = 0
    can_delete = False
    readonly_fields = ('kind', 'method', 'amount', 'created_at')

    def has_add_permission(self, request, obj=None):
        return False


class ServiceJobAdmin(admin.ModelAdmin):
    list_display = ['id', 'car', 'status', 'scheduled_date', 'mileage', 'is_warranty', 'created_at']
    list_filter = ['status', 'is_warranty']
    search_fields = ['id', 'car__plate', 'car__vin', 'car__customer__user__username']
    readonly_fields = ['status', 'is_warranty', 'done_at', 'collected_at']
    inlines = [ServiceJobLineInline, ServicePaymentInline]


class CustomerCarAdmin(admin.ModelAdmin):
    list_display = ['id', '__str__', 'plate', 'sold_at', 'warranty_until', 'free_service_until', 'next_service_date']
    search_fields = ['plate', 'vin', 'description', 'customer__user__username']
    readonly_fields = ['order', 'unit', 'used_car', 'sold_at', 'warranty_until', 'free_service_until',
                       'free_regular_total', 'free_big_total']


admin.site.register(ServiceType)
admin.site.register(CustomerCar, CustomerCarAdmin)
admin.site.register(ServiceJob, ServiceJobAdmin)
admin.site.register(WarrantyClaim)
admin.site.register(Commission, CommissionAdmin)


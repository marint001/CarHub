from django.contrib import admin
from django import forms
from django.db import transaction
from django.contrib import messages

from .auto_select import only_choice_features, standard_features
from .models import (Brand, Car, CarModel, CarUnit, Engine, CarModelEngine, FeatureCategory, Feature, Payment, Transmission, CarModelTransmission, Brake, CarModelBrake, Exhaust, CarModelExhaust, CarModelWheelPackage,
                      WheelPackage, WheelDesign, Tyre, WheelSize, TyreSize, Color, CarModelFeature, CarModelSpecification, CarModelImage, UsedCar, UsedCarImage, Accessory, AccessoryImage, AccessoryCompatibility, 
                      CarModelColor, SiteSettings, Order, OrderItem)
from .deposit import confirm_deposit, expire_if_overdue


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
                       'wheel_package', 'color', 'features', 'price')
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False


class PaymentInline(admin.TabularInline):
    model = Payment
    extra = 0


class OrderAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'customer',
        'status',
        'total_price',
        'deposit_amount',
        'created_at',
    )
    list_filter = ('status',)
    search_fields = (
        'customer__user__username',
        'customer__user__email',
    )
    inlines = [OrderItemInline, PaymentInline]

    readonly_fields = ('customer', 'total_price', 'deposit_percent', 'deposit_amount')

    def has_add_permission(self, request):
        return False

    def save_related(self, request, form, formsets, change):
        super().save_related(request, form, formsets, change)

        order = Order.objects.select_for_update().get(pk=form.instance.id)

        has_deposit = order.payments.filter(kind='deposit').exists()

        if has_deposit and expire_if_overdue(order):
            messages.warning(request, "This order has expired. The deposit payment was recorded but no car was reserved. Refund it or ask the customer to place a new order.")
        elif has_deposit and order.status == Order.Status.PENDING_DEPOSIT:
            confirm_deposit(order)    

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
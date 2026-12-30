from rest_framework import serializers, viewsets, filters
from rest_framework.decorators import api_view, permission_classes, action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response

from accounts.roles import AREAS, AnyStaffRole, staff_can
from django.shortcuts import get_object_or_404

from .models import UsedCar, UsedCarImage, Car, Transmission, Color, FuelType


class StaffUsedCarImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = UsedCarImage
        fields = ['id', 'image', 'is_primary', 'order']


class StaffUsedCarSerializer(serializers.ModelSerializer):
    brand = serializers.CharField(source='car.brand.name', read_only=True)
    model = serializers.CharField(source='car.name', read_only=True)
    transmission_name = serializers.CharField(source='transmission.name', read_only=True)
    exterior_color_name = serializers.CharField(source='exterior_color.name', read_only=True)
    images = StaffUsedCarImageSerializer(many=True, read_only=True)
    uploaded_images = serializers.ListField(
        child=serializers.ImageField(), write_only=True, required=False
    )

    class Meta:
        model = UsedCar
        fields = [
            'id', 'code', 'car', 'brand', 'model', 'year', 'mileage', 'condition',
            'status', 'cost', 'price', 'vip_price', 'vin', 'transmission',
            'transmission_name', 'fuel_type', 'exterior_color', 'exterior_color_name',
            'description', 'created_at', 'images', 'uploaded_images',
        ]
        read_only_fields = ['code', 'created_at']

    def _add_images(self, used_car, files):
        has_primary = used_car.images.filter(is_primary=True).exists()
        start = used_car.images.count()
        for i, f in enumerate(files):
            UsedCarImage.objects.create(
                used_car=used_car, image=f, order=start + i,
                is_primary=(not has_primary and i == 0),
            )

    def create(self, validated_data):
        files = validated_data.pop('uploaded_images', [])
        used_car = super().create(validated_data)
        self._add_images(used_car, files)
        return used_car

    def update(self, instance, validated_data):
        files = validated_data.pop('uploaded_images', [])
        used_car = super().update(instance, validated_data)
        self._add_images(used_car, files)
        return used_car


class StaffUsedCarViewSet(viewsets.ModelViewSet):
    permission_classes = [staff_can('used_cars', read_for=['orders', 'service', 'purchases'])]
    serializer_class = StaffUsedCarSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['code', 'vin', 'car__name', 'car__brand__name']
    ordering_fields = ['created_at', 'price', 'year', 'mileage']
    ordering = ['-created_at']
    filterset_fields = ['status']

    def get_queryset(self):
        qs = UsedCar.objects.select_related(
            'car', 'car__brand', 'transmission', 'exterior_color'
        ).prefetch_related('images')
        status = self.request.query_params.get('status')
        if status:
            qs = qs.filter(status=status)
        return qs

    @action(detail=True, methods=['delete'], url_path=r'images/(?P<image_id>\d+)')
    def delete_image(self, request, pk=None, image_id=None):
        image = get_object_or_404(UsedCarImage, pk=image_id, used_car_id=pk)
        image.delete()
        return Response(status=204)


@api_view(['GET'])
@permission_classes([staff_can('used_cars', read_for=['orders', 'service', 'purchases'])])
def used_car_options(request):
    """Dropdown data for the used-car form."""
    return Response({
        'cars': [{'id': c.id, 'name': str(c)} for c in Car.objects.select_related('brand').order_by('brand__name', 'name')],
        'transmissions': list(Transmission.objects.values('id', 'name')),
        'colors': list(Color.objects.values('id', 'name', 'hex_code')),
        'fuel_types': [{'value': v, 'label': l} for v, l in FuelType.choices],
        'conditions': [{'value': v, 'label': l} for v, l in UsedCar.Condition.choices],
        'statuses': [{'value': v, 'label': l} for v, l in UsedCar.Status.choices],
    })


# ---------- Orders ----------
from django.db.models import Sum
from .models import Order, OrderItem, Payment, Purchase, OrderAccessory, Delivery, OrderUsedCar


def _opt(obj):
    # CarModelX.__str__ is "<car model> - <option>"; keep only the option part.
    return str(obj).split(' - ', 1)[-1] if obj else None


class StaffOrderItemSerializer(serializers.ModelSerializer):
    car = serializers.SerializerMethodField()
    unit_code = serializers.CharField(source='unit.code', read_only=True, default=None)
    unit_status = serializers.CharField(source='unit.status', read_only=True, default=None)
    options = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = ['id', 'car', 'price', 'list_price', 'unit', 'unit_code', 'unit_status', 'options']

    def get_car(self, obj):
        m = obj.car_model
        return f"{m.car.brand.name} {m.car.name} {m.year}"

    def get_options(self, obj):
        return {
            'engine': _opt(obj.engine), 'transmission': _opt(obj.transmission),
            'brake': _opt(obj.brake), 'exhaust': _opt(obj.exhaust),
            'wheel_package': _opt(obj.wheel_package), 'color': _opt(obj.color),
            'features': [_opt(f) for f in obj.features.all()],
        }


class StaffPaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ['id', 'kind', 'method', 'amount', 'created_at']


class StaffOrderAccessorySerializer(serializers.ModelSerializer):
    name = serializers.CharField(source='accessory.name', read_only=True)

    class Meta:
        model = OrderAccessory
        fields = ['id', 'accessory', 'name', 'quantity', 'unit_price', 'list_price']


class StaffOrderUsedCarSerializer(serializers.ModelSerializer):
    car = serializers.SerializerMethodField()
    code = serializers.CharField(source='used_car.code', read_only=True)
    vin = serializers.CharField(source='used_car.vin', read_only=True)
    status = serializers.CharField(source='used_car.status', read_only=True)

    class Meta:
        model = OrderUsedCar
        fields = ['id', 'used_car', 'car', 'code', 'vin', 'status', 'price', 'list_price', 'reserved']

    def get_car(self, obj):
        u = obj.used_car
        return f"{u.car.brand.name} {u.car.name} {u.year}"


class StaffDeliverySerializer(serializers.ModelSerializer):
    class Meta:
        model = Delivery
        fields = ['id', 'status', 'address', 'phone', 'fee', 'scheduled_date', 'delivered_at', 'driver_name', 'note']


class StaffOrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.user.username', read_only=True)
    customer_email = serializers.CharField(source='customer.user.email', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)
    items = StaffOrderItemSerializer(many=True, read_only=True)
    payments = StaffPaymentSerializer(many=True, read_only=True)
    accessories = StaffOrderAccessorySerializer(many=True, read_only=True)
    used_cars = StaffOrderUsedCarSerializer(many=True, read_only=True)
    delivery = StaffDeliverySerializer(read_only=True)
    balance_due = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    paid = serializers.SerializerMethodField()
    item_count = serializers.SerializerMethodField()
    referrer_name = serializers.CharField(source='referrer.username', read_only=True, default=None)
    created_by_name = serializers.CharField(source='created_by.username', read_only=True, default=None)
    cancelled_by_name = serializers.CharField(source='cancelled_by.username', read_only=True, default=None)
    refund_due = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    commission = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'id', 'status', 'customer_name', 'customer_email', 'customer_phone',
            'total_price', 'deposit_percent', 'deposit_amount', 'paid', 'item_count',
            'created_at', 'items', 'used_cars', 'accessories', 'delivery', 'balance_due', 'payments',
            'referral_code', 'referrer_name', 'discount_percent', 'discount_amount', 'commission_percent', 'commission',
            'created_by_name', 'cancel_reason', 'cancelled_at', 'cancelled_by_name', 'kept_amount', 'refund_due',
        ]
        read_only_fields = [f for f in fields if f != 'status']

    def validate_status(self, value):
        # cancel goes through the Cancel buttons (cars/cancel.py), completed through the final payment
        current = self.instance.status if self.instance else None
        allowed = {Order.Status.RESERVED, Order.Status.READY_FOR_PICKUP}
        if value == current:
            return value
        if current not in allowed or value not in allowed:
            raise serializers.ValidationError(
                'Only reserved <-> ready for pickup can be changed here. Use Cancel to cancel; '
                'an order is completed by its final payment.')
        return value

    def get_paid(self, obj):
        total = 0
        for p in obj.payments.all():
            total += -p.amount if p.kind == 'refund' else p.amount
        return total

    def get_commission(self, obj):
        c = getattr(obj, 'commission', None)
        return {'id': c.id, 'amount': c.amount, 'status': c.status} if c else None

    def get_item_count(self, obj):
        return len(obj.items.all()) + len(obj.used_cars.all())


class StaffOrderViewSet(viewsets.ModelViewSet):
    """List/detail/status update. No create or delete: orders come from customers."""
    permission_classes = [staff_can('orders')]
    serializer_class = StaffOrderSerializer
    http_method_names = ['get', 'patch', 'head', 'options']
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['customer__user__username', 'customer__user__email', 'id']
    ordering = ['-created_at']

    def get_queryset(self):
        qs = Order.objects.select_related('customer__user', 'referrer').prefetch_related(
            'items__car_model__car__brand', 'items__unit', 'items__features',
            'items__engine', 'items__transmission', 'items__brake', 'items__exhaust',
            'items__wheel_package', 'items__color', 'payments', 'accessories__accessory', 'delivery',
            'used_cars__used_car__car__brand',
        )
        status = self.request.query_params.get('status')
        if status:
            qs = qs.filter(status=status)
        delivery = self.request.query_params.get('delivery')
        if delivery == 'pickup':
            qs = qs.filter(delivery__isnull=True)
        elif delivery:
            qs = qs.filter(delivery__status=delivery)
        return qs

    @action(detail=False, methods=['get'], url_path='statuses')
    def statuses(self, request):
        return Response([{'value': v, 'label': l} for v, l in Order.Status.choices])


# ---------- Site settings ----------
from .models import SiteSettings


class SiteSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteSettings
        fields = ['deposit_percent', 'referral_discount_percent', 'own_code_discount_percent',
                  'referral_commission_percent', 'warranty_years', 'free_service_years', 'free_regular_services',
                  'free_big_services', 'service_interval_months', 'service_interval_km']


@api_view(['GET', 'PATCH'])
@permission_classes([staff_can('settings', read_for=list(AREAS))])  # every role may read them
def site_settings(request):
    settings_obj, _ = SiteSettings.objects.get_or_create(pk=1)
    if request.method == 'PATCH':
        ser = SiteSettingsSerializer(settings_obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)
    return Response(SiteSettingsSerializer(settings_obj).data)


# ---------- Dashboard ----------
from django.db.models import Count, Sum, Q
from django.db.models.functions import TruncMonth
from django.utils import timezone
from .models import CarUnit


@api_view(['GET'])
@permission_classes([AnyStaffRole])
def dashboard_stats(request):
    today = timezone.now()
    # first day of the month, 11 months back -> 12 months window
    y, m = today.year, today.month - 11
    while m <= 0:
        m += 12
        y -= 1
    start = today.replace(year=y, month=m, day=1, hour=0, minute=0, second=0, microsecond=0)

    def net(qs):
        return (qs.filter(kind__in=['deposit', 'final']).aggregate(s=Sum('amount'))['s'] or 0) - \
               (qs.filter(kind='refund').aggregate(s=Sum('amount'))['s'] or 0)

    revenue = net(Payment.objects.all())

    cancelled = [Order.Status.CANCELLED_BY_CUSTOMER, Order.Status.CANCELLED_BY_SHOP]
    sales_by_month = {
        r['month'].strftime('%Y-%m'): r['n']
        for r in Order.objects.filter(created_at__gte=start, status=Order.Status.COMPLETED)
        .annotate(month=TruncMonth('created_at')).values('month').annotate(n=Count('id'))
    }
    revenue_by_month = {}
    for r in (Payment.objects.filter(created_at__gte=start)
              .annotate(month=TruncMonth('created_at')).values('month', 'kind')
              .annotate(s=Sum('amount'))):
        key = r['month'].strftime('%Y-%m')
        sign = -1 if r['kind'] == 'refund' else 1
        revenue_by_month[key] = revenue_by_month.get(key, 0) + sign * r['s']

    labels, sales, revenue_series = [], [], []
    y, m = start.year, start.month
    for _ in range(12):
        key = f'{y}-{m:02d}'
        labels.append(['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m - 1])
        sales.append(sales_by_month.get(key, 0))
        revenue_series.append(float(revenue_by_month.get(key, 0)))
        m += 1
        if m > 12:
            m, y = 1, y + 1

    return Response({
        'used_cars_available': UsedCar.objects.filter(status='available').count(),
        'used_cars_total': UsedCar.objects.count(),
        'orders_total': Order.objects.count(),
        'orders_completed': Order.objects.filter(status=Order.Status.COMPLETED).count(),
        'orders_pending_deposit': Order.objects.filter(status=Order.Status.PENDING_DEPOSIT).count(),
        'orders_reserved': Order.objects.filter(status=Order.Status.RESERVED).count(),
        'orders_cancelled': Order.objects.filter(status__in=cancelled).count(),
        'units_available': CarUnit.objects.filter(status='available').count(),
        'units_on_order': CarUnit.objects.filter(status='on_order').count(),
        'revenue': float(revenue),
        'chart': {'labels': labels, 'sales': sales, 'revenue': revenue_series},
    })


# ---------- Car units (physical new cars) ----------
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import ProtectedError
from rest_framework import status as http
from .models import (CarModel, CarModelEngine, CarModelTransmission, CarModelBrake, CarModelExhaust,
                     CarModelWheelPackage, CarModelColor, CarModelFeature)
from .auto_select import standard_features, only_choice_features

UNIT_OPTION_FIELDS = ['engine', 'transmission', 'brake', 'exhaust', 'wheel_package', 'color']


class StaffUnitSerializer(serializers.ModelSerializer):
    features = serializers.PrimaryKeyRelatedField(
        many=True, queryset=CarModelFeature.objects.all(), required=False)
    car_model_label = serializers.SerializerMethodField()
    color_label = serializers.SerializerMethodField()

    class Meta:
        model = CarUnit
        fields = ['id', 'code', 'vin', 'car_model', 'car_model_label', 'engine', 'transmission', 'brake',
                  'exhaust', 'wheel_package', 'color', 'color_label', 'features', 'source', 'status',
                  'cost', 'created_at']
        read_only_fields = ['code', 'created_at']

    def get_car_model_label(self, obj):
        return str(obj.car_model)

    def get_color_label(self, obj):
        return _opt(obj.color)

    def validate(self, attrs):
        inst = self.instance
        car_model = attrs.get('car_model', inst.car_model if inst else None)
        if inst and 'car_model' in attrs and attrs['car_model'] != inst.car_model:
            raise serializers.ValidationError({'car_model': 'The car model cannot be changed after creation.'})
        # options must belong to this car model (same rule as CarUnit.clean)
        errors = {}
        for f in UNIT_OPTION_FIELDS:
            obj = attrs.get(f, getattr(inst, f, None) if inst else None)
            if obj and obj.car_model != car_model:
                errors[f] = f'This {f.replace("_", " ")} is not for this car model.'
        feats = attrs.get('features')
        if feats is not None:
            seen = set()
            for cf in feats:
                if cf.car_model != car_model:
                    errors['features'] = 'A feature does not belong to this car model.'
                    break
                cat = cf.feature.category
                if not cat.is_configurable:
                    continue
                if cat.id in seen:
                    errors['features'] = f'Only one feature can be selected from {cat.name}.'
                    break
                seen.add(cat.id)
        if errors:
            raise serializers.ValidationError(errors)
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        feats = validated_data.pop('features', None)
        unit = CarUnit.objects.create(**validated_data)
        if feats is None:  # new unit: pre-select standard + only-choice features
            feats = list(standard_features(unit.car_model)) + only_choice_features(unit.car_model)
        unit.features.set(feats)
        return unit


class StaffUnitViewSet(viewsets.ModelViewSet):
    permission_classes = [staff_can('new_cars', read_for=['orders', 'service', 'purchases'])]
    serializer_class = StaffUnitSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['code', 'vin', 'car_model__car__name', 'car_model__car__brand__name']
    ordering_fields = ['created_at', 'status', 'code']
    ordering = ['-created_at']

    def get_queryset(self):
        qs = CarUnit.objects.select_related(
            'car_model__car__brand', 'color__color').prefetch_related('features')
        for key in ('status', 'source', 'car_model'):
            val = self.request.query_params.get(key)
            if val:
                qs = qs.filter(**{key: val})
        return qs

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({'detail': 'Cannot delete: this unit is assigned to an order.'},
                            status=http.HTTP_400_BAD_REQUEST)


@api_view(['GET'])
@permission_classes([staff_can('new_cars', read_for=['orders', 'service', 'purchases'])])
def unit_options(request):
    """Choices for the unit form: the options offered by one car model."""
    car_model = get_object_or_404(CarModel, pk=request.query_params.get('car_model'))

    def simple(qs, label):
        return [{'id': o.id, 'label': label(o), 'price': str(o.price)} for o in qs.filter(car_model=car_model)]

    feats = CarModelFeature.objects.filter(car_model=car_model).select_related(
        'feature__category').order_by('feature__category__display_order', 'feature__category__name', 'feature__name')
    return Response({
        'engine': simple(CarModelEngine.objects.select_related('engine'), lambda o: str(o.engine)),
        'transmission': simple(CarModelTransmission.objects.select_related('transmission'), lambda o: str(o.transmission)),
        'brake': simple(CarModelBrake.objects.select_related('brake'), lambda o: str(o.brake)),
        'exhaust': simple(CarModelExhaust.objects.select_related('exhaust'), lambda o: str(o.exhaust)),
        'wheel_package': simple(CarModelWheelPackage.objects.select_related('package'), lambda o: str(o.package)),
        'color': simple(CarModelColor.objects.select_related('color'), lambda o: str(o.color)),
        'features': [{
            'id': f.id, 'name': f.feature.name, 'price': str(f.price),
            'category': f.feature.category.name, 'category_id': f.feature.category.id,
            'configurable': f.feature.category.is_configurable,
        } for f in feats],
        # what a new car gets automatically: standard (free) equipment + the only free choice of a group
        'default_feature_ids': [f.id for f in list(standard_features(car_model)) + list(only_choice_features(car_model))],
        'base_price': str(car_model.price),
        'vip_price': str(car_model.vip_price) if car_model.vip_price is not None else None,
    })


@api_view(['GET'])
@permission_classes([staff_can('new_cars', read_for=['orders', 'service', 'purchases'])])
def unit_choices(request):
    return Response({
        'statuses': [{'value': v, 'label': l} for v, l in CarUnit.Status.choices],
        'sources': [{'value': 'lot', 'label': 'Lot'}, {'value': 'factory', 'label': 'Factory'}],
        'car_models': [{'id': c.id, 'label': str(c)} for c in
                       CarModel.objects.select_related('car__brand').order_by('car__brand__name', 'car__name', 'year')],
    })


# ---------- Order items / payments ----------
def _release_unit(unit, ignore_item=None):
    """A reserved unit nobody holds any more goes back on sale."""
    if unit and unit.status == CarUnit.Status.RESERVED:
        if not unit.order_items.exclude(pk=getattr(ignore_item, 'pk', None)).exists():
            unit.status = CarUnit.Status.AVAILABLE
            unit.save(update_fields=['status', 'updated_at'])


@api_view(['PATCH'])
@permission_classes([staff_can('orders')])
def order_item_assign_unit(request, pk):
    item = get_object_or_404(OrderItem.objects.select_related('car_model', 'unit'), pk=pk)
    if 'unit' not in request.data:
        return Response({'unit': 'This field is required.'}, status=400)
    unit_id = request.data.get('unit') or None
    with transaction.atomic():
        old = item.unit
        if unit_id:
            unit = get_object_or_404(CarUnit.objects.select_for_update(), pk=unit_id)
            if unit.car_model_id != item.car_model_id:
                return Response({'unit': 'This unit is a different car model.'}, status=400)
            if unit.order_items.exclude(pk=item.pk).exists():
                return Response({'unit': 'This unit is already assigned to another order.'}, status=400)
            if unit.status == CarUnit.Status.SOLD:
                return Response({'unit': 'This unit is already sold.'}, status=400)
            item.unit = unit
            item.save(update_fields=['unit'])
            if unit.status == CarUnit.Status.AVAILABLE:
                unit.status = CarUnit.Status.RESERVED
                unit.save(update_fields=['status', 'updated_at'])
        else:
            item.unit = None
            item.save(update_fields=['unit'])
        if old and (not unit_id or old.pk != int(unit_id)):
            _release_unit(old, ignore_item=item)
    return Response(StaffOrderItemSerializer(item).data)


@api_view(['GET'])
@permission_classes([staff_can('orders')])
def order_item_suggestions(request, pk):
    """Available units with exactly the configuration this item ordered."""
    item = get_object_or_404(OrderItem.objects.prefetch_related('features'), pk=pk)
    wanted = set(item.features.values_list('id', flat=True))
    candidates = CarUnit.objects.filter(
        status=CarUnit.Status.AVAILABLE, car_model=item.car_model, engine=item.engine,
        transmission=item.transmission, brake=item.brake, exhaust=item.exhaust,
        wheel_package=item.wheel_package, color=item.color,
    ).prefetch_related('features').order_by('created_at')
    exact = [u for u in candidates if {f.id for f in u.features.all()} == wanted]
    # also offer same-model available units, as "similar"
    similar = CarUnit.objects.filter(status=CarUnit.Status.AVAILABLE, car_model=item.car_model) \
        .exclude(pk__in=[u.id for u in exact]).order_by('created_at')
    row = lambda u, exact_flag: {'id': u.id, 'label': f'{u.code} ({u.vin or "no VIN"})', 'exact': exact_flag}
    return Response([row(u, True) for u in exact] + [row(u, False) for u in similar])


@api_view(['POST'])
@permission_classes([staff_can('orders')])
def order_add_payment(request, pk):
    order = get_object_or_404(Order, pk=pk)
    kind, method = request.data.get('kind'), request.data.get('method')
    errors = {}
    if kind not in ('deposit', 'stage', 'final', 'full', 'refund'):
        errors['kind'] = 'Choose deposit, stage, final, full or refund.'
    if method not in ('cash', 'qr_code', 'card'):
        errors['method'] = 'Choose cash, qr_code or card.'
    try:
        from decimal import Decimal
        amount = Decimal(str(request.data.get('amount')))
        if amount <= 0:
            raise ValueError
    except Exception:
        errors['amount'] = 'Enter an amount greater than 0.'
    if errors:
        return Response(errors, status=400)

    from django.db import transaction
    from .deposit import confirm_deposit, expire_if_overdue
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        if kind == 'deposit':
            # same rules as the customer's online deposit and Django admin
            if expire_if_overdue(order):
                # leaving the block normally keeps the 'expired' status; no payment is recorded
                return Response({'kind': 'This order has expired, so it cannot be paid. Ask the customer to place a new order.'}, status=400)
            if order.status != Order.Status.PENDING_DEPOSIT:
                return Response({'kind': 'This order already has its deposit.'}, status=400)
            try:
                confirm_deposit(order)
            except ValueError as e:
                transaction.set_rollback(True)
                return Response({'kind': str(e)}, status=400)
        if kind == 'full':
            # walk-in: deposit and final payment in one go -> the order is completed at once
            from .final_payment import check_final_payment_allowed, complete_if_paid
            if expire_if_overdue(order):
                return Response({'kind': 'This order has expired, so it cannot be paid.'}, status=400)
            if order.status != Order.Status.PENDING_DEPOSIT:
                return Response({'kind': 'The deposit is already paid: record a final payment for the rest.'}, status=400)
            try:
                confirm_deposit(order)               # holds the cars and takes the accessory stock
                check_final_payment_allowed(order)   # every car here, delivery fee set
                if amount != order.balance_due:
                    raise ValueError(f'A full payment must be exactly {order.balance_due}.')
            except ValueError as e:
                transaction.set_rollback(True)
                msg = str(e)
                if 'not arrived' in msg:
                    msg += ' Take a deposit instead; the rest is paid when the car arrives.'
                return Response({'kind': msg}, status=400)
            Payment.objects.create(order=order, kind='final', method=method, amount=amount)
            complete_if_paid(order)
            return Response(StaffOrderSerializer(
                Order.objects.prefetch_related('payments', 'items').get(pk=order.pk)).data, status=201)
        if kind == 'stage':
            from .final_payment import check_stage_payment_allowed
            try:
                check_stage_payment_allowed(order, amount)
            except ValueError as e:
                return Response({'kind': str(e)}, status=400)
        if kind == 'refund':
            # a cancelled order: never more than what is owed back; any other order: not more than was paid
            if order.status in (Order.Status.CANCELLED_BY_CUSTOMER, Order.Status.CANCELLED_BY_SHOP):
                limit, what = order.refund_due, 'still to refund'
            else:
                limit, what = order.paid_amount, 'paid on this order'
            if limit <= 0:
                return Response({'amount': 'There is nothing to refund on this order.'}, status=400)
            if amount > limit:
                return Response({'amount': f'Only {limit} is {what}.'}, status=400)
        if kind == 'final':
            from .final_payment import check_final_payment_allowed
            try:
                check_final_payment_allowed(order)
            except ValueError as e:
                return Response({'kind': str(e)}, status=400)
            if amount > order.balance_due:
                return Response({'amount': f'Only {order.balance_due} is left to pay.'}, status=400)
        Payment.objects.create(order=order, kind=kind, method=method, amount=amount)
        if kind == 'final':
            # paid in full -> order completed, cars sold; a smaller amount is kept as a part payment
            from .final_payment import complete_if_paid
            complete_if_paid(order)
    return Response(StaffOrderSerializer(
        Order.objects.prefetch_related('payments', 'items').get(pk=order.pk)).data, status=201)


@api_view(['GET', 'POST'])
@permission_classes([staff_can('orders')])
def order_cancel(request, pk):
    """GET ?by=customer|shop: what would happen (kept / refund). POST {"by", "reason"}: cancel.
    A reason is required when the shop cancels."""
    from .cancel import cancel_order, preview
    order = get_object_or_404(Order, pk=pk)
    if request.method == 'GET':
        by = request.query_params.get('by', 'shop')
        return Response({'customer': preview(order, 'customer'), 'shop': preview(order, 'shop')} if by == 'both'
                        else preview(order, by if by in ('customer', 'shop') else 'shop'))
    try:
        cancel_order(pk, request.data.get('by'), request.data.get('reason', ''), request.user)
    except ValueError as e:
        return Response({'error': str(e)}, status=400)
    return Response(StaffOrderSerializer(Order.objects.get(pk=pk)).data)


@api_view(['POST'])
@permission_classes([staff_can('purchases')])
def purchase_receive(request, pk):
    from .purchasing import receive_purchase
    get_object_or_404(Purchase, pk=pk)
    try:
        purchase = receive_purchase(pk)
    except ValueError as e:
        return Response({'error': str(e)}, status=400)
    return Response({'id': purchase.id, 'status': purchase.status, 'received_date': purchase.received_date})


@api_view(['POST'])
@permission_classes([staff_can('purchases')])
def purchase_cancel(request, pk):
    from .purchasing import cancel_purchase
    get_object_or_404(Purchase, pk=pk)
    try:
        purchase = cancel_purchase(pk)
    except ValueError as e:
        return Response({'error': str(e)}, status=400)
    return Response({'id': purchase.id, 'status': purchase.status})


@api_view(['DELETE'])
@permission_classes([staff_can('orders')])
def payment_delete(request, pk):
    get_object_or_404(Payment, pk=pk).delete()
    return Response(status=204)



# ---------- used car added by staff to an existing order ----------

@api_view(['POST'])
@permission_classes([staff_can('orders')])
def order_add_used_car(request, pk):
    """Body {"used_car": <id>}. Price = the used car's price for this customer (VIP-aware), added to the order total.
    If the deposit is already paid the car is reserved at once; otherwise when the deposit is paid."""
    from django.db import transaction
    from django.db.models import F
    from .models import OrderUsedCar
    from .pricing import used_car_price_for
    with transaction.atomic():
        order = get_object_or_404(Order.objects.select_for_update(), pk=pk)
        if order.status in Order.CLOSED_STATUSES + (Order.Status.COMPLETED,):
            return Response({'used_car': 'This order is closed.'}, status=400)
        used = UsedCar.objects.filter(pk=request.data.get('used_car')).first()
        if used is None:
            return Response({'used_car': 'Choose a used car.'}, status=400)
        if used.status != UsedCar.Status.AVAILABLE:
            return Response({'used_car': 'This used car is not available.'}, status=400)
        line = OrderUsedCar.objects.create(order=order, used_car=used,
                                           price=used_car_price_for(order.customer.user, used))
        if order.status != Order.Status.PENDING_DEPOSIT:
            line.reserve()
        Order.objects.filter(pk=order.pk).update(total_price=F('total_price') + line.price)
    return Response(StaffOrderSerializer(Order.objects.get(pk=pk)).data, status=201)


@api_view(['DELETE'])
@permission_classes([staff_can('orders')])
def order_used_car_delete(request, pk):
    from django.db import transaction
    from django.db.models import F
    from .models import OrderUsedCar
    with transaction.atomic():
        line = get_object_or_404(OrderUsedCar.objects.select_related('order'), pk=pk)
        order = Order.objects.select_for_update().get(pk=line.order_id)
        if order.status == Order.Status.COMPLETED:
            return Response({'detail': 'A completed order cannot be changed.'}, status=400)
        if line.reserved:
            line.release()
        Order.objects.filter(pk=order.pk).update(total_price=F('total_price') - line.price)
        line.delete()
    return Response(status=204)


# ---------- commissions (referral payouts) ----------
from .models import Commission


class StaffCommissionSerializer(serializers.ModelSerializer):
    referrer_name = serializers.CharField(source='referrer.username', read_only=True)
    referrer_is_staff = serializers.BooleanField(source='referrer.is_staff', read_only=True)
    buyer_name = serializers.CharField(source='order.customer.user.username', read_only=True)
    code = serializers.CharField(source='order.referral_code', read_only=True)

    class Meta:
        model = Commission
        fields = ['id', 'order', 'referrer', 'referrer_name', 'referrer_is_staff', 'buyer_name', 'code',
                  'base_amount', 'percent', 'amount', 'status', 'paid_at', 'note', 'created_at']
        read_only_fields = [f for f in fields if f not in ('status', 'note')]

    def update(self, instance, validated_data):
        from django.utils import timezone
        status = validated_data.get('status', instance.status)
        if status == Commission.Status.PAID and instance.status != Commission.Status.PAID:
            instance.paid_at = timezone.now()
        elif status == Commission.Status.UNPAID:
            instance.paid_at = None
        return super().update(instance, validated_data)


class StaffCommissionViewSet(viewsets.ModelViewSet):
    """List and mark paid/unpaid. Commissions are created by the system when an order is completed."""
    permission_classes = [staff_can('commissions')]
    serializer_class = StaffCommissionSerializer
    http_method_names = ['get', 'patch', 'head', 'options']
    filter_backends = [filters.SearchFilter]
    search_fields = ['referrer__username', 'order__customer__user__username', 'order__referral_code', 'order__id']

    def get_queryset(self):
        qs = Commission.objects.select_related('referrer', 'order__customer__user').order_by('-created_at')
        status = self.request.query_params.get('status')
        if status:
            qs = qs.filter(status=status)
        return qs



# ---------- customers (for walk-in sales) ----------
import re
from django.contrib.auth.models import User
from accounts.models import CustomerProfile


class StaffCustomerSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    first_name = serializers.CharField(source='user.first_name', max_length=150)
    last_name = serializers.CharField(source='user.last_name', max_length=150, required=False, allow_blank=True)
    email = serializers.EmailField(source='user.email', required=False, allow_blank=True)
    phone = serializers.CharField(max_length=20)
    has_password = serializers.SerializerMethodField()
    is_vip = serializers.SerializerMethodField()

    class Meta:
        model = CustomerProfile
        fields = ['id', 'username', 'first_name', 'last_name', 'email', 'phone', 'address', 'has_password',
                  'is_vip', 'created_at']
        read_only_fields = ['created_at']

    def get_has_password(self, obj):
        # False = created by staff in store; the customer has not set up a website login yet
        return obj.user.has_usable_password()

    def get_is_vip(self, obj):
        from .pricing import is_vip
        return is_vip(obj.user)

    def validate_phone(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Enter a phone number.')
        same = CustomerProfile.objects.filter(phone=value)
        if self.instance:
            same = same.exclude(pk=self.instance.pk)
        if same.exists():
            raise serializers.ValidationError(f'A customer with this phone already exists ({same.first().user.username}).')
        return value

    @staticmethod
    def _username(first, last):
        base = re.sub(r'[^a-z0-9]', '', f"{first}{last}".lower())[:20] or 'customer'
        name, n = base, 1
        while User.objects.filter(username=name).exists():
            n += 1
            name = f"{base}{n}"
        return name

    def create(self, validated_data):
        u = validated_data.pop('user')
        user = User(username=self._username(u['first_name'], u.get('last_name', '')), first_name=u['first_name'],
                    last_name=u.get('last_name', ''), email=u.get('email', ''))
        user.set_unusable_password()  # no website login until the customer sets one up
        user.save()
        return CustomerProfile.objects.create(user=user, **validated_data)

    def update(self, instance, validated_data):
        u = validated_data.pop('user', {})
        for k, v in u.items():
            setattr(instance.user, k, v)
        instance.user.save()
        return super().update(instance, validated_data)


class StaffCustomerViewSet(viewsets.ModelViewSet):
    """Search, create and edit customers (used by the walk-in New order page). No delete: orders point to them."""
    permission_classes = [staff_can('orders', read_for=['service'])]
    serializer_class = StaffCustomerSerializer
    http_method_names = ['get', 'post', 'patch', 'head', 'options']
    filter_backends = [filters.SearchFilter]
    search_fields = ['user__username', 'user__first_name', 'user__last_name', 'user__email', 'phone']
    queryset = CustomerProfile.objects.select_related('user').order_by('-created_at')


# ---------- walk-in sale: staff create an order ----------

@api_view(['POST'])
@permission_classes([staff_can('orders')])
def order_create_walk_in(request):
    """Body: {customer, cars: [{unit} | {car_model, engine, ..., feature_ids}], used_cars: [{used_car}],
    accessories: [{accessory, quantity}], any line may have "price" ("unit_price" for accessories),
    referral_code, delivery, delivery_address, delivery_phone, preview}. preview=true only calculates."""
    from . import walkin
    try:
        plan = walkin.build(request.data)
    except ValueError as e:
        return Response({'error': str(e)}, status=400)
    if request.data.get('preview'):
        return Response(walkin.preview(plan))
    order = walkin.create(plan, request.user)
    return Response(StaffOrderSerializer(order).data, status=201)

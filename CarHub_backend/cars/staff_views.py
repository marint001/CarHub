from rest_framework import serializers, viewsets, filters
from rest_framework.decorators import api_view, permission_classes, action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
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
    permission_classes = [IsAdminUser]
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
@permission_classes([IsAdminUser])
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
from .models import Order, OrderItem, Payment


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
        fields = ['id', 'car', 'price', 'unit', 'unit_code', 'unit_status', 'options']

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


class StaffOrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.user.username', read_only=True)
    customer_email = serializers.CharField(source='customer.user.email', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)
    items = StaffOrderItemSerializer(many=True, read_only=True)
    payments = StaffPaymentSerializer(many=True, read_only=True)
    paid = serializers.SerializerMethodField()
    item_count = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            'id', 'status', 'customer_name', 'customer_email', 'customer_phone',
            'total_price', 'deposit_percent', 'deposit_amount', 'paid', 'item_count',
            'created_at', 'items', 'payments',
        ]
        read_only_fields = [f for f in fields if f != 'status']

    def get_paid(self, obj):
        total = 0
        for p in obj.payments.all():
            total += -p.amount if p.kind == 'refund' else p.amount
        return total

    def get_item_count(self, obj):
        return len(obj.items.all())


class StaffOrderViewSet(viewsets.ModelViewSet):
    """List/detail/status update. No create or delete: orders come from customers."""
    permission_classes = [IsAdminUser]
    serializer_class = StaffOrderSerializer
    http_method_names = ['get', 'patch', 'head', 'options']
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['customer__user__username', 'customer__user__email', 'id']
    ordering = ['-created_at']

    def get_queryset(self):
        qs = Order.objects.select_related('customer__user').prefetch_related(
            'items__car_model__car__brand', 'items__unit', 'items__features',
            'items__engine', 'items__transmission', 'items__brake', 'items__exhaust',
            'items__wheel_package', 'items__color', 'payments',
        )
        status = self.request.query_params.get('status')
        if status:
            qs = qs.filter(status=status)
        return qs

    @action(detail=False, methods=['get'], url_path='statuses')
    def statuses(self, request):
        return Response([{'value': v, 'label': l} for v, l in Order.Status.choices])


# ---------- Site settings ----------
from .models import SiteSettings


class SiteSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteSettings
        fields = ['deposit_percent']


@api_view(['GET', 'PATCH'])
@permission_classes([IsAdminUser])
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
@permission_classes([IsAdminUser])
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
                  'created_at']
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
    permission_classes = [IsAdminUser]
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
@permission_classes([IsAdminUser])
def unit_options(request):
    """Choices for the unit form: the options offered by one car model."""
    car_model = get_object_or_404(CarModel, pk=request.query_params.get('car_model'))

    def simple(qs, label):
        return [{'id': o.id, 'label': label(o)} for o in qs.filter(car_model=car_model)]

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
    })


@api_view(['GET'])
@permission_classes([IsAdminUser])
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
@permission_classes([IsAdminUser])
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
@permission_classes([IsAdminUser])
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
@permission_classes([IsAdminUser])
def order_add_payment(request, pk):
    order = get_object_or_404(Order, pk=pk)
    kind, method = request.data.get('kind'), request.data.get('method')
    errors = {}
    if kind not in ('deposit', 'final', 'refund'):
        errors['kind'] = 'Choose deposit, final or refund.'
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
    Payment.objects.create(order=order, kind=kind, method=method, amount=amount)
    return Response(StaffOrderSerializer(
        Order.objects.prefetch_related('payments', 'items').get(pk=order.pk)).data, status=201)


@api_view(['DELETE'])
@permission_classes([IsAdminUser])
def payment_delete(request, pk):
    get_object_or_404(Payment, pk=pk).delete()
    return Response(status=204)

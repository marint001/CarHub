"""API for maintenance and warranty. Staff routes under /api/cars/staff/..., customer routes under /api/cars/...
The rules live in cars/service.py; these views only check who is asking and turn ValueError into 400."""
from datetime import date

from rest_framework import filters, serializers, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.roles import staff_can
from django.shortcuts import get_object_or_404

from . import service
from .models import CustomerCar, ServiceJob, ServiceJobLine, ServicePayment, ServiceType, Supplier, WarrantyClaim


def _error(e):
    return Response({'error': str(e)}, status=400)


def _date(raw, name):
    if raw in (None, ''):
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise ValueError(f"'{name}' must be a date like 2026-12-31.")


# ---------- serializers ----------

class ServiceTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceType
        fields = ['id', 'name', 'kind', 'price', 'description']


class ServiceLineSerializer(serializers.ModelSerializer):
    line_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = ServiceJobLine
        fields = ['id', 'kind', 'service_type', 'accessory', 'description', 'quantity', 'unit_price', 'free', 'line_total']


class ServicePaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServicePayment
        fields = ['id', 'kind', 'method', 'amount', 'created_at']


class JobSerializer(serializers.ModelSerializer):
    """For customers: no costs, no staff note."""
    car_label = serializers.CharField(source='car.label', read_only=True)
    lines = ServiceLineSerializer(many=True, read_only=True)
    payments = ServicePaymentSerializer(many=True, read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    paid = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    balance_due = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = ServiceJob
        fields = ['id', 'car', 'car_label', 'status', 'requested_date', 'scheduled_date', 'mileage', 'mechanic_name',
                  'customer_note', 'is_warranty', 'lines', 'payments', 'total', 'paid', 'balance_due',
                  'done_at', 'collected_at', 'created_at']


class StaffJobSerializer(JobSerializer):
    customer_name = serializers.SerializerMethodField()
    customer_phone = serializers.CharField(source='car.customer.phone', read_only=True)
    cost = serializers.SerializerMethodField()
    credits = serializers.SerializerMethodField()
    warranty_claim = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta(JobSerializer.Meta):
        fields = JobSerializer.Meta.fields + ['customer_name', 'customer_phone', 'staff_note', 'cost', 'credits',
                                              'warranty_claim']
        read_only_fields = ['car', 'status', 'is_warranty', 'done_at', 'collected_at', 'created_at']

    def get_customer_name(self, obj):
        u = obj.car.customer.user
        return u.get_full_name() or u.username

    def get_cost(self, obj):
        return service.job_cost(obj)

    def get_credits(self, obj):
        return service.credits(obj.car, obj.scheduled_date or None)


class CustomerCarSerializer(serializers.ModelSerializer):
    """For customers: their car, warranty, free services left, next service, service history."""
    label = serializers.CharField(read_only=True)
    warranty = serializers.SerializerMethodField()
    free_services = serializers.SerializerMethodField()
    jobs = serializers.SerializerMethodField()

    class Meta:
        model = CustomerCar
        fields = ['id', 'label', 'plate', 'vin', 'sold_at', 'current_mileage', 'warranty_until', 'warranty',
                  'free_services', 'next_service_date', 'next_service_km', 'jobs']

    def get_warranty(self, obj):
        return service.warranty_status(obj)

    def get_free_services(self, obj):
        return service.credits(obj)

    def get_jobs(self, obj):
        jobs = obj.jobs.order_by('-created_at')
        return [{'id': j.id, 'status': j.status, 'date': j.scheduled_date or j.requested_date or j.created_at.date(),
                 'mileage': j.mileage, 'is_warranty': j.is_warranty} for j in jobs]


class StaffCustomerCarSerializer(CustomerCarSerializer):
    customer_name = serializers.SerializerMethodField()
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)

    class Meta(CustomerCarSerializer.Meta):
        fields = CustomerCarSerializer.Meta.fields + [
            'customer', 'customer_name', 'customer_phone', 'order', 'unit', 'used_car', 'description',
            'start_mileage', 'warranty_void', 'warranty_void_reason', 'free_service_until',
            'free_regular_total', 'free_big_total']
        # how the car was sold and its warranty/credits are set by the system; staff edit the rest
        read_only_fields = ['order', 'unit', 'used_car', 'sold_at', 'warranty_until', 'free_service_until',
                            'free_regular_total', 'free_big_total', 'start_mileage']

    def get_customer_name(self, obj):
        u = obj.customer.user
        return u.get_full_name() or u.username

    def validate(self, attrs):
        if self.instance is None and not (attrs.get('description') or '').strip():
            raise serializers.ValidationError({'description': 'Describe the car, e.g. "Honda Civic 2015".'})
        if attrs.get('warranty_void') and not (attrs.get('warranty_void_reason') or
                                              (self.instance and self.instance.warranty_void_reason)):
            raise serializers.ValidationError({'warranty_void_reason': 'Give a reason for voiding the warranty.'})
        return attrs

    def create(self, validated_data):
        # a car bought elsewhere: no warranty, no free services
        validated_data['start_mileage'] = validated_data.get('current_mileage', 0)
        return super().create(validated_data)


class WarrantyClaimSerializer(serializers.ModelSerializer):
    car_label = serializers.CharField(source='car.label', read_only=True)
    customer_name = serializers.SerializerMethodField()
    supplier_name = serializers.CharField(source='supplier.name', read_only=True, default=None)
    job_status = serializers.CharField(source='job.status', read_only=True, default=None)
    repair_cost = serializers.SerializerMethodField()

    class Meta:
        model = WarrantyClaim
        fields = ['id', 'car', 'car_label', 'customer_name', 'problem', 'status', 'decision_note', 'covered_by',
                  'supplier', 'supplier_name', 'job', 'job_status', 'repair_cost', 'decided_at', 'created_at']
        read_only_fields = ['status', 'decision_note', 'covered_by', 'supplier', 'job', 'decided_at', 'created_at']

    def get_customer_name(self, obj):
        u = obj.car.customer.user
        return u.get_full_name() or u.username

    def get_repair_cost(self, obj):
        return service.job_cost(obj.job) if obj.job_id else None


# ---------- staff ----------

class StaffCustomerCarViewSet(viewsets.ModelViewSet):
    """Cars the shop services. Sold cars are added automatically; staff add cars bought elsewhere."""
    permission_classes = [staff_can('service')]
    serializer_class = StaffCustomerCarSerializer
    http_method_names = ['get', 'post', 'patch', 'head', 'options']
    filter_backends = [filters.SearchFilter]
    search_fields = ['customer__user__username', 'customer__user__first_name', 'customer__user__last_name',
                     'customer__phone', 'plate', 'vin', 'description', 'unit__code', 'used_car__code',
                     'unit__car_model__car__name', 'used_car__car__name']

    def get_queryset(self):
        qs = CustomerCar.objects.select_related(
            'customer__user', 'unit__car_model__car__brand', 'used_car__car__brand').order_by('-created_at')
        customer = self.request.query_params.get('customer')
        if customer:
            qs = qs.filter(customer_id=customer)
        due = self.request.query_params.get('due')
        if due:  # ?due=1 : next service date already reached
            qs = qs.filter(next_service_date__lte=service.today())
        return qs


class StaffServiceJobViewSet(viewsets.ModelViewSet):
    permission_classes = [staff_can('service')]
    serializer_class = StaffJobSerializer
    http_method_names = ['get', 'post', 'patch', 'head', 'options']
    filter_backends = [filters.SearchFilter]
    search_fields = ['id', 'car__customer__user__username', 'car__customer__user__first_name',
                     'car__customer__phone', 'car__plate', 'car__vin', 'mechanic_name']

    def get_queryset(self):
        qs = ServiceJob.objects.select_related(
            'car__customer__user', 'car__unit__car_model__car__brand', 'car__used_car__car__brand',
        ).prefetch_related('lines', 'payments').order_by('-created_at')
        for key in ('status', 'car'):
            val = self.request.query_params.get(key)
            if val:
                qs = qs.filter(**{key: val})
        return qs

    def create(self, request, *args, **kwargs):
        """Staff book a service (phone or counter): {car, scheduled_date, customer_note}. Starts confirmed."""
        car = CustomerCar.objects.filter(pk=request.data.get('car')).first()
        if car is None:
            return Response({'error': 'Choose a car.'}, status=400)
        try:
            job = service.book(car.customer, car.id, _date(request.data.get('scheduled_date'), 'scheduled_date'),
                               request.data.get('customer_note', ''), staff_user=request.user)
        except ValueError as e:
            return _error(e)
        return Response(StaffJobSerializer(job).data, status=201)

    def partial_update(self, request, *args, **kwargs):
        job = self.get_object()
        if job.status in (ServiceJob.Status.COLLECTED, ServiceJob.Status.CANCELLED):
            return Response({'error': 'This job is closed.'}, status=400)
        return super().partial_update(request, *args, **kwargs)

    @action(detail=True, methods=['post'])
    def status(self, request, pk=None):
        try:
            service.set_status(self.get_object().pk, request.data.get('status'), request.data.get('mileage'))
        except ValueError as e:
            return _error(e)
        return Response(StaffJobSerializer(self.get_queryset().get(pk=pk)).data)

    @action(detail=True, methods=['post'])
    def lines(self, request, pk=None):
        try:
            service.add_line(self.get_object().pk, request.data)
        except ValueError as e:
            return _error(e)
        return Response(StaffJobSerializer(self.get_queryset().get(pk=pk)).data, status=201)

    @action(detail=True, methods=['post'])
    def payments(self, request, pk=None):
        try:
            service.add_payment(self.get_object().pk, request.data.get('kind', 'payment'),
                                request.data.get('method'), request.data.get('amount'))
        except ValueError as e:
            return _error(e)
        return Response(StaffJobSerializer(self.get_queryset().get(pk=pk)).data, status=201)


@api_view(['DELETE'])
@permission_classes([staff_can('service')])
def service_line_delete(request, pk):
    get_object_or_404(ServiceJobLine, pk=pk)
    try:
        service.remove_line(pk)
    except ValueError as e:
        return _error(e)
    return Response(status=204)


class StaffWarrantyClaimViewSet(viewsets.ModelViewSet):
    permission_classes = [staff_can('service')]
    serializer_class = WarrantyClaimSerializer
    http_method_names = ['get', 'post', 'head', 'options']
    filter_backends = [filters.SearchFilter]
    search_fields = ['id', 'problem', 'car__customer__user__username', 'car__plate', 'car__vin']

    def get_queryset(self):
        qs = WarrantyClaim.objects.select_related(
            'car__customer__user', 'car__unit__car_model__car__brand', 'supplier', 'job').order_by('-created_at')
        status = self.request.query_params.get('status')
        if status:
            qs = qs.filter(status=status)
        return qs

    def create(self, request, *args, **kwargs):
        car = CustomerCar.objects.filter(pk=request.data.get('car')).first()
        if car is None:
            return Response({'error': 'Choose a car.'}, status=400)
        try:
            claim = service.open_claim(car, request.data.get('problem'), request.user)
        except ValueError as e:
            return _error(e)
        return Response(WarrantyClaimSerializer(claim).data, status=201)

    @action(detail=True, methods=['post'])
    def decide(self, request, pk=None):
        """{approve: true|false, note, covered_by: shop|supplier, supplier: id}"""
        approve = request.data.get('approve') in (True, 'true', '1', 1)
        supplier = Supplier.objects.filter(pk=request.data.get('supplier')).first() if request.data.get('supplier') else None
        try:
            claim = service.decide_claim(self.get_object().pk, approve, request.data.get('note', ''),
                                         request.data.get('covered_by', 'shop'), supplier, request.user)
        except ValueError as e:
            return _error(e)
        return Response(WarrantyClaimSerializer(claim).data)


# ---------- customer (website) ----------

@api_view(['GET'])
def service_types(request):
    return Response(ServiceTypeSerializer(ServiceType.objects.filter(is_active=True).order_by('kind', 'name'), many=True).data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def my_cars(request):
    cars = CustomerCar.objects.filter(customer=request.user.customer_profile).select_related(
        'unit__car_model__car__brand', 'used_car__car__brand').order_by('-sold_at', '-created_at')
    return Response(CustomerCarSerializer(cars, many=True).data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def my_services(request):
    jobs = ServiceJob.objects.filter(car__customer=request.user.customer_profile).select_related(
        'car__unit__car_model__car__brand', 'car__used_car__car__brand').prefetch_related(
        'lines', 'payments').order_by('-created_at')
    return Response(JobSerializer(jobs, many=True).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def book_service(request):
    """{car, requested_date (optional), note}. Staff confirm the date."""
    try:
        job = service.book(request.user.customer_profile, request.data.get('car'),
                           _date(request.data.get('requested_date'), 'requested_date'), request.data.get('note', ''))
    except ValueError as e:
        return _error(e)
    return Response(JobSerializer(job).data, status=201)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def cancel_my_service(request, pk):
    job = get_object_or_404(ServiceJob, pk=pk, car__customer=request.user.customer_profile)
    if job.status not in (ServiceJob.Status.REQUESTED, ServiceJob.Status.CONFIRMED):
        return Response({'error': 'The work has started; call the shop to cancel.'}, status=400)
    try:
        service.set_status(job.pk, ServiceJob.Status.CANCELLED)
    except ValueError as e:
        return _error(e)
    return Response({'message': 'Service cancelled'})

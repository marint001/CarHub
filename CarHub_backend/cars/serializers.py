from rest_framework import serializers
from datetime import timedelta
from .deposit import ORDER_EXPIRY_DAYS
from .models import (AccessoryCompatibility, CarModel, CarModelColor, CarModelEngine, Engine, CarModelFeature, Feature, FeatureCategory, CarModelWheelPackage, CarModelTransmission, CarModelBrake, Transmission, Brake, CarModelExhaust, Exhaust,
                     CartItemFeature, CartItemConfiguration, CartItem, CarModelSpecification, CarModelImage, UsedCar, UsedCarImage, Color, AccessoryImage, Accessory, Order, OrderItem, Payment, CartAccessory, OrderAccessory, Delivery,
                     CartUsedCar, OrderUsedCar)


class CarListSerializer(serializers.ModelSerializer):
    brand = serializers.CharField(source='car.brand.name')
    model = serializers.CharField(source='car.name')
    display_price = serializers.SerializerMethodField()
    vip_price = serializers.SerializerMethodField()
    is_vip_visible = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    # filled by car_list (annotate); 0 = made to order only
    in_stock_count = serializers.IntegerField(read_only=True, default=0)
    # weakest and strongest engine offered for this model (also from annotate); None = no engine yet
    horsepower_min = serializers.IntegerField(read_only=True, default=None)
    horsepower_max = serializers.IntegerField(read_only=True, default=None)

    class Meta:
        model = CarModel
        fields = [
            'id',
            'brand',
            'model',
            'year',
            'display_price',
            'vip_price',
            'is_vip_visible',
            'image',
            'description',
            'drive',
            'seating_capacity',
            'fuel_tank',
            'in_stock_count',
            'horsepower_min',
            'horsepower_max',
        ]

    def get_image(self, obj):
        # uses the prefetched images (no extra query per car)
        images = list(obj.images.all())
        if not images:
            return None
        chosen = next((i for i in images if i.is_primary), images[0])
        request = self.context.get('request')
        url = chosen.image.url
        return request.build_absolute_uri(url) if request else url

    def get_display_price(self, obj):
        request = self.context.get('request')

        if not request or not request.user.is_authenticated:
            return obj.price

        user = request.user

        if user.is_staff:
            return {
                'price': obj.price,
                'vip_price': obj.vip_price
            }

        if user.groups.filter(name='VIP').exists():
            return obj.vip_price

        return obj.price
    
    def get_vip_price(self, obj):
        request = self.context.get('request')

        if not request or not request.user.is_authenticated:
            return None

        user = request.user

        if user.is_staff or user.groups.filter(name='VIP').exists():
            return obj.vip_price

        return None
    
    def get_is_vip_visible(self, obj):
        request = self.context.get('request')

        if not request or not request.user.is_authenticated:
            return False

        user = request.user
        return user.is_staff or user.groups.filter(name='VIP').exists()

class ColorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Color
        fields = ['name', 'hex_code']

class ColorOptionSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source='color.name')
    hex_code = serializers.CharField(source='color.hex_code')

    class Meta:
        model = CarModelColor
        fields = ['id', 'name', 'hex_code', 'price']
    
class EngineOptionSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source='engine.engine_type')
    horsepower = serializers.IntegerField(source='engine.horsepower', read_only=True)
    fuel_type = serializers.CharField(source='engine.fuel_type', read_only=True)

    class Meta:
        model = CarModelEngine
        fields = ['id', 'name', 'horsepower', 'fuel_type', 'price']

class TransmissionOptionSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source='transmission.name')

    class Meta:
        model = CarModelTransmission
        fields = ['id', 'name', 'price']

class BrakeOptionSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source='brake.name')

    class Meta:
        model = CarModelBrake
        fields = ['id', 'name', 'price']

class ExhaustOptionSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source='exhaust.name')

    class Meta:
        model = CarModelExhaust
        fields = ['id', 'name', 'price']

class FeatureOptionSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField()
    category = serializers.CharField(source='feature.category.name')
    name = serializers.CharField(source='feature.name')

    class Meta:
        model = CarModelFeature
        fields = ['id', 'category', 'name', 'price']

class FeatureGroupSerializer(serializers.Serializer):
    category = serializers.CharField()
    is_configurable = serializers.BooleanField()
    options = FeatureOptionSerializer(many=True)

class WheelPackageOptionSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField()

    wheel_design = serializers.CharField(source='package.wheel_design.name')
    wheel_size = serializers.CharField(source='package.wheel_size.size_inch')
    tyre = serializers.CharField(source='package.tyre.name')
    tyre_size = serializers.CharField(source='package.tyre_size.size')
    color = serializers.CharField(source='package.color.name')

    class Meta:
        model = CarModelWheelPackage
        fields = [
            'id',
            'wheel_design',
            'wheel_size',
            'tyre',
            'tyre_size',
            'color',
            'price'
        ]

class CarModelSpecificationSerializer(serializers.ModelSerializer):
    
    class Meta:
        model = CarModelSpecification
        fields = ['interior_length', 'interior_width', 'interior_height',
         'exterior_length', 'exterior_width', 'exterior_height']

class CarModelImageSerializer(serializers.ModelSerializer):

    class Meta:
        model = CarModelImage
        fields = ['id', 'image', 'is_primary', 'order']
    
class CarDetailSerializer(serializers.ModelSerializer):
    vip_price = serializers.SerializerMethodField()
    is_vip_visible = serializers.SerializerMethodField()
    brand = serializers.CharField(source='car.brand.name')
    model = serializers.CharField(source='car.name')

    images = CarModelImageSerializer(many=True)

    engines = EngineOptionSerializer(
        source='car_model_engine',
        many=True
    )

    transmissions = TransmissionOptionSerializer(
        source='car_model_transmissions',
        many=True
    )

    brakes = BrakeOptionSerializer(
        source='car_model_brakes',
        many=True
    )

    exhausts = ExhaustOptionSerializer(
        source='car_model_exhausts',
        many=True
    )

    wheels = WheelPackageOptionSerializer(
    source='wheel_packages',
    many=True
    )

    colors = ColorOptionSerializer(source='car_model_colors', many=True)

    features = serializers.SerializerMethodField()

    specs = serializers.SerializerMethodField()

    class Meta:
        model = CarModel
        fields = [
            'id',
            'brand',
            'model',
            'year',
            'price',
            'vip_price',
            'is_vip_visible',
            'drive',
            'fuel_tank',
            'seating_capacity',
            'description',
            'colors',
            'images',
            'specs',
            'engines',
            'transmissions',
            'brakes',
            'exhausts',
            'features',
            'wheels'
        ]

    def get_features(self, obj):
        qs = obj.car_model_features.select_related(
            'feature__category'
        ).order_by(
            'feature__category__display_order',
            'feature__category__name'
        )

        grouped = {}

        for item in qs:
            category = item.feature.category

            if category.id not in grouped:
                grouped[category.id] = {
                    "category": category.name,
                    "is_configurable": category.is_configurable,
                    "options": []
                }

            grouped[category.id]["options"].append(item)

        groups = list(grouped.values())

        return FeatureGroupSerializer(groups, many=True).data

    def get_specs(self, obj):
        if not hasattr(obj, 'specs'):
            return None
        return CarModelSpecificationSerializer(obj.specs).data

    def get_vip_price(self, obj):
        request = self.context.get('request')

        if not request or not request.user.is_authenticated:
            return None

        user = request.user

        if user.is_staff or user.groups.filter(name='VIP').exists():
            return obj.vip_price

        return None
    
    def get_is_vip_visible(self, obj):
        request = self.context.get('request')

        if not request or not request.user.is_authenticated:
            return False

        user = request.user
        return user.is_staff or user.groups.filter(name='VIP').exists()
    

class CarConfigurationSerializer(serializers.Serializer):
    car_model_id = serializers.IntegerField()

    engine_id = serializers.IntegerField(required=False)
    transmission_id = serializers.IntegerField(required=False)
    brake_id = serializers.IntegerField(required=False)
    exhaust_id = serializers.IntegerField(required=False)
    wheel_package_id = serializers.IntegerField(required=False)
    color_id = serializers.IntegerField(required=False)

    feature_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False
    )

class AddToCartSerializer(serializers.Serializer):
    car_model_id = serializers.IntegerField()

    engine_id = serializers.IntegerField(required=False)
    transmission_id = serializers.IntegerField(required=False)
    brake_id = serializers.IntegerField(required=False)
    exhaust_id = serializers.IntegerField(required=False)
    wheel_package_id = serializers.IntegerField(required=False)
    color_id = serializers.IntegerField(required=False)

    feature_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False
    )

    quantity = serializers.IntegerField(default=1, min_value=1)

class CartFeatureSerializer(serializers.ModelSerializer):
    # removed = staff deleted this feature after it was added; place order will ask to re-add the car
    name = serializers.SerializerMethodField()
    category = serializers.SerializerMethodField()
    removed = serializers.SerializerMethodField()

    class Meta:
        model = CartItemFeature
        fields = ['id', 'category', 'name', 'removed']

    def get_name(self, obj):
        return obj.feature.feature.name if obj.feature else 'No longer offered'

    def get_category(self, obj):
        return obj.feature.feature.category.name if obj.feature else None

    def get_removed(self, obj):
        return obj.feature is None

class CartConfigurationSerializer(serializers.ModelSerializer):

    engine = serializers.CharField(
        source='engine.engine.engine_type',
        read_only=True
    )

    transmission = serializers.CharField(
        source='transmission.transmission.name',
        read_only=True
    )

    brake = serializers.CharField(
        source='brake.brake.name',
        read_only=True
    )

    exhaust = serializers.CharField(
        source='exhaust.exhaust.name',
        read_only=True
    )

    color = serializers.CharField(
        source='color.color.name',
        read_only=True
    )

    wheel = serializers.SerializerMethodField()

    features = CartFeatureSerializer(
        many=True,
        read_only=True
    )

    class Meta:
        model = CartItemConfiguration
        fields = [
            'engine',
            'transmission',
            'brake',
            'exhaust',
            'wheel',
            'color',
            'features',
        ]

    def get_wheel(self, obj):
        if not obj.wheel_package:
            return None

        package = obj.wheel_package.package

        return (
            f"{package.wheel_size.size_inch}\" "
            f"{package.wheel_design.name}"
        )

class CartItemSerializer(serializers.ModelSerializer):

    car = serializers.SerializerMethodField()
    car_model_id = serializers.IntegerField(read_only=True)
    image = serializers.SerializerMethodField()
    subtotal = serializers.SerializerMethodField()
    stock_left = serializers.SerializerMethodField()

    configuration = CartConfigurationSerializer(
        read_only=True
    )

    class Meta:
        model = CartItem
        fields = [
            'id',
            'car',
            'car_model_id',
            'image',
            'quantity',
            'base_price',
            'unit_price',
            'subtotal',
            'configuration',
            'from_stock',
            'stock_left',
        ]

    def get_stock_left(self, obj):
        # in-stock line: identical cars still on sale (None for a factory-built line)
        if not obj.from_stock:
            return None
        from .stock import OPTION_FIELDS, count_identical
        config = obj.configuration
        return count_identical(obj.car_model_id, [getattr(config, f'{f}_id') for f in OPTION_FIELDS],
                               [f.feature_id for f in config.features.all() if f.feature_id])

    def get_car(self, obj):
        return (
            f"{obj.car_model.car.brand.name} "
            f"{obj.car_model.car.name} "
            f"{obj.car_model.year}"
        )
    def get_subtotal(self, obj):
        return obj.unit_price * obj.quantity

    def get_image(self, obj):
        images = list(obj.car_model.images.all())
        if not images:
            return None
        chosen = next((i for i in images if i.is_primary), images[0])
        request = self.context.get('request')
        url = chosen.image.url
        return request.build_absolute_uri(url) if request else url
    
class UpdateCartQuantitySerializer(serializers.Serializer):
    quantity = serializers.IntegerField(min_value=1)

class CarBasicSerializer(serializers.ModelSerializer):
    brand = serializers.CharField(source='car.brand.name')
    model = serializers.CharField(source='car.name')

    class Meta:
        model = CarModel
        fields = ['id', 'brand', 'model', 'year']
 
class UsedCarImageSerializer(serializers.ModelSerializer):

    class Meta:
        model = UsedCarImage
        fields = ['id', 'image', 'is_primary', 'order']

class UsedCarSerializer(serializers.ModelSerializer):
    vip_price = serializers.SerializerMethodField()
    is_vip_visible = serializers.SerializerMethodField()
    brand = serializers.CharField(source='car.brand.name')
    model = serializers.CharField(source='car.name')
    transmission = serializers.CharField(source='transmission.name')
    exterior_color = ColorSerializer(read_only=True)

    images = UsedCarImageSerializer(many=True)

    class Meta:
        model = UsedCar
        fields = [
            'id',
            'code',
            'brand',
            'model',
            'year',
            'transmission',
            'exterior_color',
            'condition',
            'vin',
            'fuel_type',
            'price',
            'vip_price',
            'is_vip_visible',
            'mileage',
            'description',
            'status',
            'images'
        ]

    
    def get_vip_price(self, obj):
        request = self.context.get('request')

        if not request or not request.user.is_authenticated:
            return None

        user = request.user

        if user.is_staff or user.groups.filter(name='VIP').exists():
            return obj.vip_price

        return None
    
    def get_is_vip_visible(self, obj):
        request = self.context.get('request')

        if not request or not request.user.is_authenticated:
            return False

        user = request.user
        return user.is_staff or user.groups.filter(name='VIP').exists()

class AccessoryImageSerializer(serializers.ModelSerializer):

    class Meta:
        model = AccessoryImage
        fields = ['id', 'image', 'is_primary', 'order']

class AccessoryCompatibilitySerializer(serializers.ModelSerializer):
    brand = serializers.CharField(source='car.brand.name')
    model = serializers.CharField(source='car.name')
    year = serializers.IntegerField()

    class Meta:
        model = AccessoryCompatibility
        fields = ['id', 'brand', 'model', 'year']

class AccessorySerializer(serializers.ModelSerializer):
    vip_price = serializers.SerializerMethodField()
    is_vip_visible = serializers.SerializerMethodField()
    in_stock = serializers.SerializerMethodField()
    brand = serializers.CharField(source='brand.name', default=None, read_only=True)
    compatibilities = AccessoryCompatibilitySerializer(many=True, read_only=True)
    images = AccessoryImageSerializer(many=True)

    class Meta:
        model = Accessory
        fields = [
            'id',
            'name',
            'description',
            'code',
            'brand',
            'price',
            'vip_price',
            'is_vip_visible',
            'requires_installation',
            'installation_fee',
            'warranty_months',
            'stock_quantity',
            'in_stock',
            'compatibilities',
            'images'
        ]

    def get_in_stock(self, obj):
        return obj.stock_quantity > 0


    
    def get_vip_price(self, obj):
        request = self.context.get('request')

        if not request or not request.user.is_authenticated:
            return None

        user = request.user

        if user.is_staff or user.groups.filter(name='VIP').exists():
            return obj.vip_price

        return None
    
    def get_is_vip_visible(self, obj):
        request = self.context.get('request')

        if not request or not request.user.is_authenticated:
            return False

        user = request.user
        return user.is_staff or user.groups.filter(name='VIP').exists()

class OrderItemSerializer(serializers.ModelSerializer):
    car = serializers.SerializerMethodField()
    thumbnail = serializers.SerializerMethodField()
    unit_status = serializers.CharField(source='unit.status', default=None)
    engine = serializers.CharField(source='engine.engine.engine_type', default=None)
    transmission = serializers.CharField(source='transmission.transmission.name', default=None)
    brake = serializers.CharField(source='brake.brake.name', default=None)     
    exhaust = serializers.CharField(source='exhaust.exhaust.name', default=None)          
    color = serializers.CharField(source='color.color.name', default=None)        
    wheel = serializers.SerializerMethodField()
    features = serializers.SerializerMethodField()
    feature_details = serializers.SerializerMethodField()

    def get_features(self, obj):
        return [f.feature.name for f in obj.features.all()]

    def get_feature_details(self, obj):
        # same list with the category, so two features named "Yes" can be told apart
        return [{'category': f.feature.category.name, 'name': f.feature.name} for f in obj.features.all()]

    class Meta:
        model = OrderItem
        fields = ['id', 'car', 'thumbnail', 'price', 'from_stock', 'unit_status', 'engine', 'transmission', 'brake', 'exhaust',
                  'color', 'wheel', 'features', 'feature_details']

    def get_car(self, obj):
        return (
            f"{obj.car_model.car.brand.name} "
            f"{obj.car_model.car.name} "
            f"{obj.car_model.year}"
        )

    def get_thumbnail(self, obj):
        image = obj.car_model.images.filter(is_primary=True).first()
        if image is None:
            return None
        request = self.context.get('request')
        return request.build_absolute_uri(image.image.url)
    
    def get_wheel(self, obj):
        if not obj.wheel_package:
            return None

        package = obj.wheel_package.package

        return (
            f"{package.wheel_size.size_inch}\" "
            f"{package.wheel_design.name}"
        )

class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ['id', 'kind', 'method', 'amount', 'created_at']

def _used_car_label(used_car):
    return f"{used_car.car.brand.name} {used_car.car.name} {used_car.year}"


def _used_car_thumbnail(used_car, request):
    images = list(used_car.images.all())
    image = next((i for i in images if i.is_primary), images[0] if images else None)
    if image is None or request is None:
        return None
    return request.build_absolute_uri(image.image.url)


class OrderUsedCarSerializer(serializers.ModelSerializer):
    used_car_id = serializers.IntegerField(source='used_car.id', read_only=True)
    car = serializers.SerializerMethodField()
    mileage = serializers.IntegerField(source='used_car.mileage', read_only=True)
    status = serializers.CharField(source='used_car.status', read_only=True)
    thumbnail = serializers.SerializerMethodField()

    class Meta:
        model = OrderUsedCar
        fields = ['id', 'used_car_id', 'car', 'mileage', 'status', 'price', 'thumbnail']

    def get_car(self, obj):
        return _used_car_label(obj.used_car)

    def get_thumbnail(self, obj):
        return _used_car_thumbnail(obj.used_car, self.context.get('request'))


class OrderListSerializer(serializers.ModelSerializer):
    car_count = serializers.SerializerMethodField()
    used_car_count = serializers.SerializerMethodField()
    accessory_count = serializers.SerializerMethodField()
    delivery_status = serializers.SerializerMethodField()
    first_car = serializers.SerializerMethodField()
    cars = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = ['id', 'created_at', 'status', 'total_price', 'deposit_amount', 'car_count', 'used_car_count',
                  'accessory_count', 'delivery_status', 'first_car', 'cars']

    def get_used_car_count(self, obj):
        return len(obj.used_cars.all())

    def get_car_count(self, obj):
        return len(obj.items.all())

    def get_delivery_status(self, obj):
        # None = the customer picks the car up in store
        delivery = getattr(obj, 'delivery', None)
        return delivery.status if delivery else None

    def get_accessory_count(self, obj):
        return sum(line.quantity for line in obj.accessories.all())

    def get_cars(self, obj):
        # every car in the order (new first, then used), so the list can show them all
        request = self.context.get('request')
        cars = []
        for item in obj.items.all():
            images = list(item.car_model.images.all())
            image = next((i for i in images if i.is_primary), images[0] if images else None)
            cars.append({
                'kind': 'new',
                'car': f"{item.car_model.car.brand.name} {item.car_model.car.name} {item.car_model.year}",
                'price': str(item.price),
                'thumbnail': request.build_absolute_uri(image.image.url) if image and request else None,
            })
        for line in obj.used_cars.all():
            cars.append({
                'kind': 'used',
                'car': _used_car_label(line.used_car),
                'price': str(line.price),
                'thumbnail': _used_car_thumbnail(line.used_car, request),
            })
        return cars

    def get_first_car(self, obj):
        items = obj.items.all()
        if not items:
            return None
        return OrderItemSerializer(items[0], context=self.context).data

class OrderAccessorySerializer(serializers.ModelSerializer):
    accessory_id = serializers.IntegerField(source='accessory.id', read_only=True)
    name = serializers.CharField(source='accessory.name', read_only=True)
    line_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = OrderAccessory
        fields = ['id', 'accessory_id', 'name', 'quantity', 'unit_price', 'line_total']


DELIVERY_FEE_NOTE = ("The delivery fee will be confirmed by our staff and is payable "
                     "together with the final payment.")


class DeliverySerializer(serializers.ModelSerializer):
    fee_note = serializers.SerializerMethodField()

    class Meta:
        model = Delivery
        fields = ['status', 'address', 'phone', 'fee', 'fee_note', 'scheduled_date', 'delivered_at']

    def get_fee_note(self, obj):
        return DELIVERY_FEE_NOTE if obj.fee is None else None


class OrderDetailSerializer(serializers.ModelSerializer):
    delivery = serializers.SerializerMethodField()
    balance_due = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)
    accessories = OrderAccessorySerializer(many=True, read_only=True)
    used_cars = OrderUsedCarSerializer(many=True, read_only=True)
    payments = PaymentSerializer(many=True, read_only=True)
    pay_by = serializers.SerializerMethodField()
    refund_due = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = Order
        fields = ['id', 'created_at', 'status', 'total_price', 'deposit_percent', 'deposit_amount', 'pay_by',
                  'referral_code', 'discount_percent', 'discount_amount',
                  'delivery', 'balance_due', 'items', 'used_cars', 'accessories', 'payments',
                  'cancel_reason', 'cancelled_at', 'kept_amount', 'refund_due']

    def get_delivery(self, obj):
        delivery = getattr(obj, 'delivery', None)
        return DeliverySerializer(delivery).data if delivery else None

    def get_pay_by(self, obj):
        if obj.status != Order.Status.PENDING_DEPOSIT:
            return None
        return obj.created_at + timedelta(days=ORDER_EXPIRY_DAYS)


class CartAccessorySerializer(serializers.ModelSerializer):
    accessory_id = serializers.IntegerField(source='accessory.id', read_only=True)
    name = serializers.CharField(source='accessory.name', read_only=True)
    stock_quantity = serializers.IntegerField(source='accessory.stock_quantity', read_only=True)
    unit_price = serializers.SerializerMethodField()
    subtotal = serializers.SerializerMethodField()
    thumbnail = serializers.SerializerMethodField()

    class Meta:
        model = CartAccessory
        fields = ['id', 'accessory_id', 'name', 'quantity', 'stock_quantity', 'unit_price', 'subtotal', 'thumbnail']

    def _price(self, obj):
        from .pricing import accessory_price_for
        return accessory_price_for(self.context['request'].user, obj.accessory)

    def get_unit_price(self, obj):
        return str(self._price(obj))

    def get_subtotal(self, obj):
        return str(self._price(obj) * obj.quantity)

    def get_thumbnail(self, obj):
        images = list(obj.accessory.images.all())
        image = next((i for i in images if i.is_primary), images[0] if images else None)
        if image is None:
            return None
        return self.context['request'].build_absolute_uri(image.image.url)


class AddAccessoryToCartSerializer(serializers.Serializer):
    accessory_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1, default=1)



class CartUsedCarSerializer(serializers.ModelSerializer):
    used_car_id = serializers.IntegerField(source='used_car.id', read_only=True)
    car = serializers.SerializerMethodField()
    mileage = serializers.IntegerField(source='used_car.mileage', read_only=True)
    available = serializers.SerializerMethodField()
    price = serializers.SerializerMethodField()
    thumbnail = serializers.SerializerMethodField()

    class Meta:
        model = CartUsedCar
        fields = ['id', 'used_car_id', 'car', 'mileage', 'available', 'price', 'thumbnail']

    def get_car(self, obj):
        return _used_car_label(obj.used_car)

    def get_available(self, obj):
        # False = someone else paid a deposit on it; place order will refuse it
        return obj.used_car.status == UsedCar.Status.AVAILABLE

    def get_price(self, obj):
        from .pricing import used_car_price_for
        return str(used_car_price_for(self.context['request'].user, obj.used_car))

    def get_thumbnail(self, obj):
        return _used_car_thumbnail(obj.used_car, self.context.get('request'))


class AddStockCarToCartSerializer(serializers.Serializer):
    unit_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1, default=1)


class AddUsedCarToCartSerializer(serializers.Serializer):
    used_car_id = serializers.IntegerField()

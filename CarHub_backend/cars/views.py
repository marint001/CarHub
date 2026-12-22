from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Sum
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from django_filters.rest_framework import DjangoFilterBackend
from django.shortcuts import get_object_or_404

from .models import (Accessory, CarModel, CarModelEngine, CarModelFeature, FeatureCategory, CarModelWheelPackage, CarModelTransmission, CarModelBrake, CarModelExhaust, CarModelColor,
                    Cart, CartItem, CartItemConfiguration, CartItemFeature, Order, OrderItem, SiteSettings, UsedCar)
from .serializers import    (AccessorySerializer, CarDetailSerializer, CarListSerializer, CarConfigurationSerializer, AddToCartSerializer, CartItemSerializer, UpdateCartQuantitySerializer,
                            UsedCarSerializer)
from .filters import AccessoryFilter, CarModelFilter, UsedCarFilter
from .pricing import base_price_for, calculate_unit_price
from .auto_select import standard_features, only_choice_features
from .deposit import pay_deposit

ALLOWED_SORT_FIELDS = {
    'price': 'price',
    'year': 'year',
    'brand': 'car__brand__name',
    'model': 'car__name',
}

ACCESSORY_SORT_FIELDS = {'price': 'price', 'name': 'name'}

def find_matching_cart_item(
    cart,
    car,
    engine,
    transmission,
    brake,
    exhaust,
    wheel,
    color,
    features
):

    existing_items = (
        CartItem.objects
        .filter(
            cart=cart,
            car_model=car
        )
        .select_related(
            'configuration'
        )
        .prefetch_related(
            'configuration__features'
        )
    )

    new_feature_ids = sorted(
        [f.id for f in features]
    )

    for item in existing_items:

        config = item.configuration

        same_engine = (
            config.engine_id ==
            (engine.id if engine else None)
        )

        same_transmission = (
            config.transmission_id ==
            (transmission.id if transmission else None)
        )

        same_brake = (
            config.brake_id ==
            (brake.id if brake else None)
        )

        same_exhaust = (
            config.exhaust_id ==
            (exhaust.id if exhaust else None)
        )

        same_color = (
            config.color_id ==
            (color.id if color else None)
        )

        same_wheel = (
            config.wheel_package_id ==
            (wheel.id if wheel else None)
        )

        existing_feature_ids = sorted([f.feature_id for f in config.features.all()])

        same_features = (
            existing_feature_ids ==
            new_feature_ids
        )

        if (
            same_engine and
            same_transmission and
            same_brake and
            same_exhaust and
            same_wheel and
            same_color and
            same_features
        ):

            return item

    return None

@api_view(['GET'])
def car_list(request):
    queryset = CarModel.objects.select_related(
        'car',
        'car__brand'
    ).prefetch_related('images').all()

    filterset = CarModelFilter(request.GET, queryset=queryset)
    queryset = filterset.qs

    sort_param = request.GET.get('sort')

    if sort_param:
        descending = sort_param.startswith('-')
        field = sort_param.lstrip('-')

        if field in ALLOWED_SORT_FIELDS:
            order_field = ALLOWED_SORT_FIELDS[field]
            if descending:
                order_field = f"-{order_field}"
            queryset = queryset.order_by(order_field)
    else:
        queryset = queryset.order_by(
            'car__brand__name',
            'car__name',
            '-year'
        )

    paginator = PageNumberPagination()
    page = paginator.paginate_queryset(queryset, request)

    serializer = CarListSerializer(page, many=True, context={'request': request})
    return paginator.get_paginated_response(serializer.data)

@api_view(['GET'])
def car_detail(request, pk):
    car = get_object_or_404(
        CarModel.objects.select_related(
            'car',
            'car__brand'
        ).prefetch_related(
            'car_model_engine',
            'car_model_transmissions__transmission',
            'car_model_brakes__brake',
            'car_model_exhausts__exhaust',
            'car_model_features__feature__category',
            'wheel_packages__package__wheel_design',
            'wheel_packages__package__wheel_size',
            'wheel_packages__package__tyre',
            'wheel_packages__package__tyre_size',
            'wheel_packages__package__color',
            'car_model_colors__color',
        ),
        pk=pk
    )

    serializer = CarDetailSerializer(
        car,
        context={'request': request}
    )
    return Response(serializer.data)

@api_view(['POST'])
def calculate_configuration(request):
    serializer = CarConfigurationSerializer(data=request.data)

    if not serializer.is_valid():
        return Response(serializer.errors, status=400)

    data = serializer.validated_data

    try:
        car = CarModel.objects.get(id=data['car_model_id'])
    except CarModel.DoesNotExist:
        return Response({"error": "Invalid car model"}, status=404)

    total_price = base_price_for(request.user, car)
    breakdown = []

    # Engine
    if 'engine_id' in data:
        engine = get_object_or_404(CarModelEngine, id=data['engine_id'], car_model=car)
        total_price += engine.price
        breakdown.append({
            "type": "engine",
            "name": engine.engine.engine_type,
            "price": engine.price
        })

    # Transmission
    if 'transmission_id' in data:
        transmission = get_object_or_404(CarModelTransmission, id=data['transmission_id'], car_model=car)
        total_price += transmission.price
        breakdown.append({
            "type": "transmission",
            "name": transmission.transmission.name,
            "price": transmission.price
        })

    # Brake
    if 'brake_id' in data:
        brake = get_object_or_404(CarModelBrake, id=data['brake_id'], car_model=car)
        total_price += brake.price
        breakdown.append({
            "type": "brake",
            "name": brake.brake.name,
            "price": brake.price
        })

    # Exhaust
    if 'exhaust_id' in data:
        exhaust = get_object_or_404(CarModelExhaust, id=data['exhaust_id'], car_model=car)
        total_price += exhaust.price
        breakdown.append({
            "type": "exhaust",
            "name": exhaust.exhaust.name,
            "price": exhaust.price
        })

    # Color
    if 'color_id' in data:
        color = get_object_or_404(CarModelColor, id=data['color_id'], car_model=car)
        total_price += color.price
        breakdown.append({
            "type": "color",
            "name": color.color.name,
            "price": color.price
        })

    # Wheels
    if 'wheel_package_id' in data:
        wheel = get_object_or_404(CarModelWheelPackage, id=data['wheel_package_id'], car_model=car)
        total_price += wheel.price
        breakdown.append({
            "type": "wheel",
            "name": str(wheel.package),
            "price": wheel.price
        })

    # Features
    if 'feature_ids' in data:
        features = CarModelFeature.objects.filter(
            id__in=data['feature_ids'],
            car_model=car
        )
    else:
        features = only_choice_features(car)

    features = list(features)  # Convert to list for easier processing

    for f in standard_features(car):
        if f not in features:
            features.append(f)

    for f in features:
        total_price += f.price
        breakdown.append({
            "type": "feature",
            "name": f.feature.name,
            "price": f.price
        })

    return Response({
        "car_model": str(car),
        "base_price": base_price_for(request.user, car),
        "total_price": total_price,
        "breakdown": breakdown
    })

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def add_to_cart(request):
    serializer = AddToCartSerializer(data=request.data)

    if not serializer.is_valid():
        return Response(serializer.errors, status=400)

    data = serializer.validated_data

    customer = request.user.customer_profile

    cart, created = Cart.objects.get_or_create(
        customer=customer
    )

    car = get_object_or_404(CarModel, id=data['car_model_id'])

    engine = None
    transmission = None
    brake = None
    exhaust = None
    wheel = None
    color = None

    # Engine
    if 'engine_id' in data:
        engine = get_object_or_404(CarModelEngine, id=data['engine_id'], car_model=car)
    else: 
        engine = CarModelEngine.objects.filter(car_model=car).order_by('price', 'id').first()
    # Transmission
    if 'transmission_id' in data:
        transmission = get_object_or_404(CarModelTransmission, id=data['transmission_id'], car_model=car)
    else:
        transmission = CarModelTransmission.objects.filter(car_model=car).order_by('price', 'id').first()

    # Brake
    if 'brake_id' in data:
        brake = get_object_or_404(CarModelBrake, id=data['brake_id'], car_model=car)
    else:
        brake = CarModelBrake.objects.filter(car_model=car).order_by('price', 'id').first()

    # Exhaust
    if 'exhaust_id' in data:
        exhaust = get_object_or_404(CarModelExhaust, id=data['exhaust_id'], car_model=car)
    else:
        exhaust = CarModelExhaust.objects.filter(car_model=car).order_by('price', 'id').first()

    # Wheels
    if 'wheel_package_id' in data:
        wheel = get_object_or_404(CarModelWheelPackage, id=data['wheel_package_id'], car_model=car)
    else:
        wheel = CarModelWheelPackage.objects.filter(car_model=car).order_by('price', 'id').first()

    # Colors
    if 'color_id' in data:
        color = get_object_or_404(CarModelColor, id=data['color_id'], car_model=car)
    else:
        color = CarModelColor.objects.filter(car_model=car).order_by('price', 'id').first()

    # Features
    features = []

    if 'feature_ids' in data:
        features = CarModelFeature.objects.filter(
            id__in=data['feature_ids'],
            car_model=car
        )
        
        if len(features) != len(data['feature_ids']):
            return Response(
                {"error": "One or more selected features are invalid for this car model"},
                status=400
            )

    else:
        features = only_choice_features(car)

    features = list(features)  # Convert to list for easier processing

    for f in standard_features(car):
        if f not in features:
            features.append(f)

    categories_seen = set()

    for feature in features:

        category_id = (
            feature.feature.category_id
        )
        category_name = (
            feature.feature.category.name
        )

        if not feature.feature.category.is_configurable:
            continue  # Skip non-configurable categories
        
        if category_id in categories_seen:
            return Response(
                {
                    "error":
                    f"Only one feature can be selected from {category_name}"
                },
                status=400
            )
        categories_seen.add(category_id)

    unit_price = calculate_unit_price(
        request.user,
        car,
        [engine, transmission, brake, exhaust, wheel, color],
        features,
    )

    base_price = base_price_for(request.user, car)

    matching_item = find_matching_cart_item(
        cart=cart,
        car=car,
        engine=engine,
        transmission=transmission,
        brake=brake,
        exhaust=exhaust,
        wheel=wheel,
        color=color,
        features=features
    )

    if matching_item:

        matching_item.quantity += data['quantity']

        matching_item.save()

        return Response({
            "message": "Existing configuration updated",
            "cart_item_id": matching_item.id,
            "quantity": matching_item.quantity
        })

    cart_item = CartItem.objects.create(
        cart=cart,
        car_model=car,
        quantity=data['quantity'],
        base_price=base_price,
        unit_price=unit_price
    )

    config = CartItemConfiguration.objects.create(
        cart_item=cart_item,
        engine=engine,
        transmission=transmission,
        brake=brake,
        exhaust=exhaust,
        color=color,
        wheel_package=wheel
    )

    for feature in features:
        CartItemFeature.objects.create(
            configuration=config,
            feature=feature
        )

    return Response({
        "message": "Added to cart successfully"
    })

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def view_cart(request):

    customer = request.user.customer_profile

    try:
        cart = Cart.objects.prefetch_related(
            'items__configuration__features__feature__feature',
            'items__configuration__engine__engine',
            'items__configuration__transmission__transmission',
            'items__configuration__brake__brake',
            'items__configuration__exhaust__exhaust',
            'items__configuration__wheel_package__package__wheel_design',
            'items__configuration__wheel_package__package__wheel_size',
            'items__configuration__wheel_package__package__tyre',
            'items__configuration__wheel_package__package__tyre_size',
            'items__configuration__wheel_package__package__color',
            'items__configuration__color__color',
            'items__car_model__car__brand',
            'items__car_model__images',
        ).get(customer=customer)

    except Cart.DoesNotExist:
        return Response({
            "items": [],
            "cart_total": 0
        })

    items = cart.items.all()

    for item in items:
        config = item.configuration
        features = [f.feature for f in config.features.all()]
        options = [config.engine, config.transmission, config.brake,
                config.exhaust, config.wheel_package, config.color]
        item.unit_price = calculate_unit_price(request.user, item.car_model, options, features)
        item.base_price = base_price_for(request.user, item.car_model)
        item.save()

    serializer = CartItemSerializer(items, many=True, context={'request': request})

    cart_total = sum(
        item.unit_price * item.quantity 
        for item in items
    )

    return Response({
        "items": serializer.data,
        "cart_total": cart_total
    })

@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def remove_cart_item(request, item_id):

    customer = request.user.customer_profile

    try:
        cart_item = CartItem.objects.get(
            id=item_id,
            cart__customer=customer
        )

    except CartItem.DoesNotExist:
        return Response(
            {"error": "Cart item not found"},
            status=404
        )

    cart_item.delete()

    return Response({
        "message": "Item removed from cart"
    })

@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def clear_cart(request):

    customer = request.user.customer_profile

    try:
        cart = Cart.objects.get(customer=customer)
        cart.items.all().delete()
    except Cart.DoesNotExist:
        return Response(
            {"error": "Cart not found"},
            status=404
        )

    return Response({
        "message": "Cart cleared"
    })

@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def update_cart_quantity(request, item_id):

    serializer = UpdateCartQuantitySerializer(
        data=request.data
    )

    if not serializer.is_valid():
        return Response(serializer.errors, status=400)

    quantity = serializer.validated_data['quantity']

    customer = request.user.customer_profile

    try:
        cart_item = CartItem.objects.get(
            id=item_id,
            cart__customer=customer
        )

    except CartItem.DoesNotExist:
        return Response(
            {"error": "Cart item not found"},
            status=404
        )

    cart_item.quantity = quantity

    total_price = cart_item.unit_price * quantity

    cart_item.save()

    return Response({
        "message": "Quantity updated",
        "quantity": cart_item.quantity,
        "total_price": total_price
    })

@api_view(['GET'])
def used_car_list(request):
    queryset = UsedCar.objects.filter(status='available').select_related(
        'car',
        'car__brand',
        'transmission',
        'exterior_color',
    ).prefetch_related('images')

    filterset = UsedCarFilter(request.GET, queryset=queryset)
    queryset = filterset.qs

    sort_param = request.GET.get('sort')

    if sort_param:
        descending = sort_param.startswith('-')
        field = sort_param.lstrip('-')

        if field in ALLOWED_SORT_FIELDS:
            order_field = ALLOWED_SORT_FIELDS[field]
            if descending:
                order_field = f"-{order_field}"
            queryset = queryset.order_by(order_field)
    else:
        queryset = queryset.order_by(
            'car__brand__name',
            'car__name',
            '-year'
        )

    paginator = PageNumberPagination()
    page = paginator.paginate_queryset(queryset, request)

    serializer = UsedCarSerializer(page, many=True, context={'request': request})
    return paginator.get_paginated_response(serializer.data)

@api_view(['GET'])
def used_car_detail(request, pk):
    used_car = get_object_or_404(
        UsedCar.objects.filter(status='available').select_related(
            'car',
            'car__brand',
            'transmission',
            'exterior_color',
        ).prefetch_related('images'),
        pk=pk
    )

    serializer = UsedCarSerializer(used_car, context={'request': request})
    return Response(serializer.data)

@api_view(['GET'])
def accessory_list(request):
    queryset = Accessory.objects.prefetch_related('images', 'compatibilities__car__brand')

    filterset = AccessoryFilter(request.GET, queryset=queryset)
    queryset = filterset.qs

    sort_param = request.GET.get('sort')

    if sort_param:
        descending = sort_param.startswith('-')
        field = sort_param.lstrip('-')

        if field in ACCESSORY_SORT_FIELDS:
            order_field = ACCESSORY_SORT_FIELDS[field]
            if descending:
                order_field = f"-{order_field}"
            queryset = queryset.order_by(order_field)
    else:
        queryset = queryset.order_by('name')

    paginator = PageNumberPagination()
    page = paginator.paginate_queryset(queryset, request)

    serializer = AccessorySerializer(page, many=True, context={'request': request})
    return paginator.get_paginated_response(serializer.data)

@api_view(['GET'])
def accessory_detail(request, pk):
    accessory = get_object_or_404(
        Accessory.objects.prefetch_related('images', 'compatibilities__car__brand'),
        pk=pk
    )

    serializer = AccessorySerializer(accessory, context={'request': request})
    return Response(serializer.data)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def place_order(request):
    customer = request.user.customer_profile

    try:
        cart = Cart.objects.prefetch_related(
            'items__configuration__features__feature__feature',
            'items__configuration__engine__engine',
            'items__configuration__transmission__transmission',
            'items__configuration__brake__brake',
            'items__configuration__exhaust__exhaust',
            'items__configuration__wheel_package__package__wheel_design',
            'items__configuration__wheel_package__package__wheel_size',
            'items__configuration__wheel_package__package__tyre',
            'items__configuration__wheel_package__package__tyre_size',
            'items__configuration__wheel_package__package__color',
            'items__configuration__color__color',
            'items__car_model__car__brand',
        ).get(customer=customer)

    except Cart.DoesNotExist:
        return Response({"error": "Cart is empty"}, status=400)

    if not cart.items.exists():
        return Response({"error": "Cart is empty"}, status=400)


    for item in cart.items.all():
        config = item.configuration

        required_selections = [
            (config.engine, item.car_model.car_model_engine, "engine"),
            (config.color, item.car_model.car_model_colors, "color"),
            (config.transmission, item.car_model.car_model_transmissions, "transmission"),
            (config.brake, item.car_model.car_model_brakes, "brake"),
            (config.exhaust, item.car_model.car_model_exhausts, "exhaust"),
            (config.wheel_package, item.car_model.wheel_packages, "wheel package"),
        ]

        for selection, available_options, name in required_selections:
            if selection is None and available_options.exists():
                return Response({
                    "error": f"Cart item {item.id} is missing a {name} selection."
                }, status=400)

    total = Decimal('0.00')

    for item in cart.items.all():
        config = item.configuration
        features = [f.feature for f in config.features.all()]
        options = [config.engine, config.transmission, config.brake,
                config.exhaust, config.wheel_package, config.color]
        item.unit_price = calculate_unit_price(request.user, item.car_model, options, features)
        total += item.unit_price * item.quantity

    settings_row = SiteSettings.objects.first()
    percent = settings_row.deposit_percent if settings_row else Decimal('10.00')
    deposit = (total * percent / 100).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    with transaction.atomic():
        order = Order.objects.create(
            customer=customer,
            total_price=total,
            deposit_percent=percent,
            deposit_amount=deposit
        )

        for item in cart.items.all():
            config = item.configuration
            features = [f.feature for f in config.features.all()]
            options = [config.engine, config.transmission, config.brake,
                    config.exhaust, config.wheel_package, config.color]
            unit_price = calculate_unit_price(request.user, item.car_model, options, features)
            
            for _ in range(item.quantity):
                order_item = OrderItem.objects.create(
                    order=order,
                    car_model=item.car_model,
                    engine=config.engine,
                    transmission=config.transmission,
                    brake=config.brake,
                    exhaust=config.exhaust,
                    wheel_package=config.wheel_package,
                    color=config.color,
                    price=unit_price
                )

                order_item.features.set([f.feature for f in config.features.all()])

        cart.items.all().delete()
    return Response({"message": "Order placed successfully",
                     "order_id": order.id,
                     "status": order.status,
                     "total_price": str(order.total_price),
                     "deposit_percent": str(order.deposit_percent),
                     "deposit_amount": str(order.deposit_amount)
                     }, status=201)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def pay_order_deposit(request, order_id):
    customer = request.user.customer_profile

    order = get_object_or_404(Order, id=order_id, customer=customer)

    method = request.data.get('method')
    if method not in ['qr_code', 'card']:
        return Response({"error": "method must be qr_code or card"}, status=400)

    try:
        order = pay_deposit(order.id, method)
    except ValueError as e:
        return Response({"error": str(e)}, status=400)

    return Response({
        "message": "Deposit paid",
        "order_id": order.id,
        "status": order.status,
    })
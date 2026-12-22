from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Count, Max, Min, Q, Sum
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from django_filters.rest_framework import DjangoFilterBackend
from django.shortcuts import get_object_or_404

from .models import (Accessory, CarModel, CarModelEngine, CarModelFeature, FeatureCategory, CarModelWheelPackage, CarModelTransmission, CarModelBrake, CarModelExhaust, CarModelColor,
                    Cart, CartItem, CartItemConfiguration, CartItemFeature, Order, OrderItem, SiteSettings, UsedCar, CartAccessory, OrderAccessory, Delivery,
                    CartUsedCar, OrderUsedCar, CarUnit)
from . import stock
from .serializers import    (AddStockCarToCartSerializer, AccessorySerializer, CarDetailSerializer, CarListSerializer, CarConfigurationSerializer, AddToCartSerializer, CartItemSerializer, UpdateCartQuantitySerializer,
                            UsedCarSerializer, OrderListSerializer, OrderDetailSerializer, CartAccessorySerializer, AddAccessoryToCartSerializer,
                            CartUsedCarSerializer, AddUsedCarToCartSerializer)
from .filters import AccessoryFilter, CarModelFilter, UsedCarFilter
from .pricing import accessory_price_for, base_price_for, calculate_unit_price, used_car_price_for
from .auto_select import standard_features, only_choice_features
from .deposit import pay_deposit, expire_if_overdue
from .referral import percent_of, resolve_referral, site_settings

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
    features,
    from_stock=False,
):

    # a locked in-stock line and a configured (factory) line are never merged
    existing_items = (
        CartItem.objects
        .filter(
            cart=cart,
            car_model=car,
            from_stock=from_stock,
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

        existing_feature_ids = sorted([f.feature_id or 0 for f in config.features.all()])  # 0 = a removed feature: never matches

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
    ).prefetch_related('images').annotate(
        # physical cars of this model on sale right now (reserved/sold/on order do not count)
        in_stock_count=Count('units', filter=Q(units__status=CarUnit.Status.AVAILABLE), distinct=True),
        horsepower_min=Min('car_model_engine__engine__horsepower'),
        horsepower_max=Max('car_model_engine__engine__horsepower'),
    )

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

    # Features: same checks as add_to_cart (wrong ids -> 400, one per configurable category)
    if 'feature_ids' in data:
        features = CarModelFeature.objects.filter(
            id__in=data['feature_ids'],
            car_model=car
        ).select_related('feature__category')
        if len(features) != len(set(data['feature_ids'])):
            return Response({"error": "One or more selected features are invalid for this car model"}, status=400)
    else:
        features = only_choice_features(car)

    features = list(features)  # Convert to list for easier processing

    for f in standard_features(car):
        if f not in features:
            features.append(f)

    categories_seen = set()
    for f in features:
        category = f.feature.category
        if not category.is_configurable:
            continue
        if category.id in categories_seen:
            return Response({"error": f"Only one feature can be selected from {category.name}"}, status=400)
        categories_seen.add(category.id)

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
            'accessories__accessory__images',
            'used_cars__used_car__car__brand',
            'used_cars__used_car__images',
        ).get(customer=customer)

    except Cart.DoesNotExist:
        return Response({
            "items": [],
            "accessories": [],
            "used_cars": [],
            "cart_total": 0
        })

    items = cart.items.all()

    for item in items:
        config = item.configuration
        features = [f.feature for f in config.features.all() if f.feature]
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

    accessory_lines = cart.accessories.all()
    cart_total += sum(
        accessory_price_for(request.user, line.accessory) * line.quantity
        for line in accessory_lines
    )

    used_lines = cart.used_cars.all()
    cart_total += sum(used_car_price_for(request.user, line.used_car) for line in used_lines)

    return Response({
        "items": serializer.data,
        "accessories": CartAccessorySerializer(accessory_lines, many=True, context={'request': request}).data,
        "used_cars": CartUsedCarSerializer(used_lines, many=True, context={'request': request}).data,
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
        cart.accessories.all().delete()
        cart.used_cars.all().delete()
    except Cart.DoesNotExist:
        return Response(
            {"error": "Cart not found"},
            status=404
        )

    return Response({
        "message": "Cart cleared"
    })

def _stock_left_for(item):
    """In-stock cart line: how many identical cars are still on sale (it may have changed since it was added)."""
    config = item.configuration
    option_ids = [getattr(config, f'{f}_id') for f in stock.OPTION_FIELDS]
    feature_ids = [f.feature_id for f in config.features.all() if f.feature_id]
    return stock.count_identical(item.car_model_id, option_ids, feature_ids)


@api_view(['GET'])
def stock_list(request):
    """In-stock new cars, identical ones grouped: [{unit_id, count, price, engine, ..., features}]. ?car_model=<id>"""
    car_model = request.query_params.get('car_model')
    if car_model and not car_model.isdigit():
        return Response({"error": "car_model must be a number"}, status=400)
    return Response(stock.stock_groups(request, int(car_model) if car_model else None))


@api_view(['GET'])
def stock_detail(request, unit_id):
    group = stock.stock_group(request, unit_id)
    if group is None:
        return Response({"error": "This car is no longer in stock."}, status=404)
    return Response(group)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def add_stock_car_to_cart(request):
    """{unit_id, quantity?}: put one (or more) of these exact in-stock cars in the cart, options locked.
    The cart does not hold the car; the deposit does (first to pay gets it)."""
    serializer = AddStockCarToCartSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    quantity = serializer.validated_data['quantity']

    unit = CarUnit.objects.filter(pk=serializer.validated_data['unit_id'],
                                  status=CarUnit.Status.AVAILABLE).prefetch_related('features').first()
    if unit is None:
        return Response({"error": "This car is no longer in stock."}, status=404)

    options = [getattr(unit, f) for f in stock.OPTION_FIELDS]
    features = list(unit.features.all())
    left = stock.count_identical(unit.car_model_id, [getattr(unit, f'{f}_id') for f in stock.OPTION_FIELDS],
                                 [f.id for f in features])

    cart = _get_cart(request.user.customer_profile)
    with transaction.atomic():
        line = find_matching_cart_item(cart=cart, car=unit.car_model, engine=unit.engine,
                                       transmission=unit.transmission, brake=unit.brake, exhaust=unit.exhaust,
                                       wheel=unit.wheel_package, color=unit.color, features=features,
                                       from_stock=True)
        wanted = quantity + (line.quantity if line else 0)
        if wanted > left:
            return Response({"error": f"Only {left} of this car in stock."}, status=400)

        if line:
            line.quantity = wanted
            line.save()
        else:
            line = CartItem.objects.create(
                cart=cart, car_model=unit.car_model, quantity=quantity, from_stock=True,
                base_price=base_price_for(request.user, unit.car_model),
                unit_price=calculate_unit_price(request.user, unit.car_model, options, features),
            )
            config = CartItemConfiguration.objects.create(
                cart_item=line, engine=unit.engine, transmission=unit.transmission, brake=unit.brake,
                exhaust=unit.exhaust, color=unit.color, wheel_package=unit.wheel_package)
            for feature in features:
                CartItemFeature.objects.create(configuration=config, feature=feature)

    return Response({"message": "Added to cart", "cart_item_id": line.id, "quantity": line.quantity}, status=201)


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

    if cart_item.from_stock:
        left = _stock_left_for(cart_item)
        if quantity > left:
            return Response({"error": f"Only {left} of this car in stock."}, status=400)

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
    queryset = Accessory.objects.select_related('brand').prefetch_related('images', 'compatibilities__car__brand')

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
        Accessory.objects.select_related('brand').prefetch_related('images', 'compatibilities__car__brand'),
        pk=pk
    )

    serializer = AccessorySerializer(accessory, context={'request': request})
    return Response(serializer.data)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def place_order(request):
    customer = request.user.customer_profile
    # lock this customer's cart row: a second request (double click) waits here, then finds the cart empty
    with transaction.atomic():
        Cart.objects.select_for_update().filter(customer=customer).first()
        return _place_order(request, customer)


def _place_order(request, customer):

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
            'accessories__accessory',
            'used_cars__used_car__car__brand',
        ).get(customer=customer)

    except Cart.DoesNotExist:
        return Response({"error": "Cart is empty"}, status=400)

    if not cart.items.exists() and not cart.accessories.exists() and not cart.used_cars.exists():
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

        if any(f.feature is None for f in config.features.all()):
            return Response({
                "error": f"Cart item {item.id}: a feature you chose is no longer offered. Remove the car and add it again."
            }, status=400)

        if item.from_stock:
            left = _stock_left_for(item)
            if item.quantity > left:
                return Response({
                    "error": (f"{item.car_model}: only {left} of this car left in stock. Lower the quantity or remove it."
                              if left else f"{item.car_model}: this car was just sold. Remove it from your cart.")
                }, status=400)

    total = Decimal('0.00')

    for item in cart.items.all():
        config = item.configuration
        features = [f.feature for f in config.features.all()]
        options = [config.engine, config.transmission, config.brake,
                config.exhaust, config.wheel_package, config.color]
        item.unit_price = calculate_unit_price(request.user, item.car_model, options, features)
        total += item.unit_price * item.quantity

    # accessories: price frozen now, OrderAccessory.save() adds each line to the order total.
    # Stock is only checked here; it goes down when the deposit is paid.
    accessory_lines = [(line, accessory_price_for(request.user, line.accessory)) for line in cart.accessories.all()]
    for line, price in accessory_lines:
        if line.quantity > line.accessory.stock_quantity:
            return Response({"error": f"{line.accessory.name}: only {line.accessory.stock_quantity} left in stock."}, status=400)

    # used cars: one of each exists. Checked here, held only when the deposit is paid (first to pay gets it).
    used_lines = [(line, used_car_price_for(request.user, line.used_car)) for line in cart.used_cars.all()]
    for line, price in used_lines:
        if line.used_car.status != UsedCar.Status.AVAILABLE:
            return Response({"error": f"{line.used_car.car} {line.used_car.year} ({line.used_car.code}) is no longer available. Remove it from your cart."}, status=400)
    total += sum((price for line, price in used_lines), Decimal('0.00'))

    # referral code: a discount on the cars only (not accessories or delivery)
    try:
        referral = resolve_referral(request.user, request.data.get('referral_code'))
    except ValueError as e:
        return Response({"error": str(e)}, status=400)
    discount = percent_of(total, referral.discount_percent) if referral else Decimal('0.00')
    total -= discount

    # delivery to the customer's address (optional); the fee is set by staff later
    wants_delivery = bool(request.data.get('delivery'))
    delivery_address = (request.data.get('delivery_address') or '').strip()
    if wants_delivery and not delivery_address:
        return Response({"error": "delivery_address is required when delivery is true"}, status=400)
    accessory_total = sum((price * line.quantity for line, price in accessory_lines), Decimal('0.00'))

    settings_row = SiteSettings.objects.first()
    percent = settings_row.deposit_percent if settings_row else Decimal('10.00')
    deposit = ((total + accessory_total) * percent / 100).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    with transaction.atomic():
        order = Order.objects.create(
            customer=customer,
            total_price=total,
            deposit_percent=percent,
            deposit_amount=deposit,
            referral_code=referral.code if referral else '',
            referrer=referral.referrer if referral else None,
            discount_percent=referral.discount_percent if referral else 0,
            discount_amount=discount,
            commission_percent=referral.commission_percent if referral else 0,
        )

        for line, price in accessory_lines:
            OrderAccessory.objects.create(order=order, accessory=line.accessory,
                                          quantity=line.quantity, unit_price=price)

        for line, price in used_lines:
            OrderUsedCar.objects.create(order=order, used_car=line.used_car, price=price)

        if wants_delivery:
            Delivery.objects.create(order=order, address=delivery_address,
                                    phone=(request.data.get('delivery_phone') or '').strip())

        for item in cart.items.all():
            config = item.configuration
            features = [f.feature for f in config.features.all()]
            options = [config.engine, config.transmission, config.brake,
                    config.exhaust, config.wheel_package, config.color]
            unit_price = calculate_unit_price(request.user, item.car_model, options, features)
            # frozen breakdown for the sales report: base + each option + features = unit_price
            breakdown = {
                'base_price': base_price_for(request.user, item.car_model),
                'engine_price': config.engine.price if config.engine else Decimal('0.00'),
                'transmission_price': config.transmission.price if config.transmission else Decimal('0.00'),
                'brake_price': config.brake.price if config.brake else Decimal('0.00'),
                'exhaust_price': config.exhaust.price if config.exhaust else Decimal('0.00'),
                'wheel_package_price': config.wheel_package.price if config.wheel_package else Decimal('0.00'),
                'color_price': config.color.price if config.color else Decimal('0.00'),
                'features_price': sum((f.price for f in features), Decimal('0.00')),
            }

            for _ in range(item.quantity):
                order_item = OrderItem.objects.create(
                    order=order,
                    from_stock=item.from_stock,
                    car_model=item.car_model,
                    engine=config.engine,
                    transmission=config.transmission,
                    brake=config.brake,
                    exhaust=config.exhaust,
                    wheel_package=config.wheel_package,
                    color=config.color,
                    price=unit_price,
                    **breakdown
                )

                order_item.features.set([f.feature for f in config.features.all()])

        cart.items.all().delete()
        cart.accessories.all().delete()
        cart.used_cars.all().delete()

    order.refresh_from_db()
    return Response({"message": "Order placed successfully",
                     "order_id": order.id,
                     "status": order.status,
                     "total_price": str(order.total_price),
                     "deposit_percent": str(order.deposit_percent),
                     "deposit_amount": str(order.deposit_amount),
                     "discount_amount": str(order.discount_amount),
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


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def my_orders(request):
    customer = request.user.customer_profile

    # overdue unpaid orders must show as expired
    for order in Order.objects.filter(customer=customer, status=Order.Status.PENDING_DEPOSIT):
        expire_if_overdue(order)

    orders = Order.objects.filter(customer=customer).prefetch_related(
        'items__car_model__car__brand', 'items__car_model__images', 'items__unit', 'accessories',
        'used_cars__used_car__car__brand', 'used_cars__used_car__images'
    ).select_related('delivery').order_by('-created_at')

    status_filter = request.query_params.get('status')
    if status_filter:
        orders = orders.filter(status=status_filter)

    paginator = PageNumberPagination()
    page = paginator.paginate_queryset(orders, request)
    serializer = OrderListSerializer(page, many=True, context={'request': request})
    return paginator.get_paginated_response(serializer.data)


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def cancel_my_order(request, order_id):
    """GET: what happens if I cancel (deposit kept, amount refunded). POST {"reason"?}: cancel.
    The shop keeps the deposit once it is paid; anything paid above it is refunded by the shop."""
    from .cancel import cancel_order, preview
    order = get_object_or_404(Order, id=order_id, customer=request.user.customer_profile)
    if request.method == 'GET':
        expire_if_overdue(order)
        return Response(preview(order, 'customer'))
    try:
        order = cancel_order(order.id, 'customer', request.data.get('reason', ''), request.user)
    except ValueError as e:
        return Response({"error": str(e)}, status=400)
    return Response({"message": "Order cancelled", "order_id": order.id, "status": order.status,
                     "kept": str(order.kept_amount), "refund_due": str(order.refund_due)})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def my_order_detail(request, order_id):
    customer = request.user.customer_profile

    # another customer's order id gives 404, so its existence is not revealed
    order = get_object_or_404(Order, id=order_id, customer=customer)
    expire_if_overdue(order)

    serializer = OrderDetailSerializer(order, context={'request': request})
    return Response(serializer.data)


def _get_cart(customer):
    cart, _ = Cart.objects.get_or_create(customer=customer)
    return cart


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def add_accessory_to_cart(request):
    serializer = AddAccessoryToCartSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    accessory = get_object_or_404(Accessory, pk=serializer.validated_data['accessory_id'])
    quantity = serializer.validated_data['quantity']
    cart = _get_cart(request.user.customer_profile)

    line = CartAccessory.objects.filter(cart=cart, accessory=accessory).first()
    wanted = quantity + (line.quantity if line else 0)

    # the cart does not hold stock; this only stops the customer asking for more than exists right now
    if wanted > accessory.stock_quantity:
        return Response({"error": f"{accessory.name}: only {accessory.stock_quantity} left in stock."}, status=400)

    if line:
        line.quantity = wanted
        line.save()
    else:
        line = CartAccessory.objects.create(cart=cart, accessory=accessory, quantity=quantity)

    return Response(CartAccessorySerializer(line, context={'request': request}).data, status=201)


@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def update_cart_accessory(request, line_id):
    line = get_object_or_404(CartAccessory, pk=line_id, cart__customer=request.user.customer_profile)

    serializer = UpdateCartQuantitySerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    quantity = serializer.validated_data['quantity']

    if quantity > line.accessory.stock_quantity:
        return Response({"error": f"{line.accessory.name}: only {line.accessory.stock_quantity} left in stock."}, status=400)

    line.quantity = quantity
    line.save()
    return Response(CartAccessorySerializer(line, context={'request': request}).data)


@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def remove_cart_accessory(request, line_id):
    line = get_object_or_404(CartAccessory, pk=line_id, cart__customer=request.user.customer_profile)
    line.delete()
    return Response({"message": "Accessory removed from cart"})



@api_view(['POST'])
@permission_classes([IsAuthenticated])
def add_used_car_to_cart(request):
    serializer = AddUsedCarToCartSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    # only cars on sale can be added; the cart does not hold the car (the deposit does)
    used_car = get_object_or_404(UsedCar, pk=serializer.validated_data['used_car_id'], status=UsedCar.Status.AVAILABLE)
    cart = _get_cart(request.user.customer_profile)

    line, created = CartUsedCar.objects.get_or_create(cart=cart, used_car=used_car)
    if not created:
        return Response({"error": "This car is already in your cart."}, status=400)

    return Response(CartUsedCarSerializer(line, context={'request': request}).data, status=201)


@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def remove_cart_used_car(request, line_id):
    line = get_object_or_404(CartUsedCar, pk=line_id, cart__customer=request.user.customer_profile)
    line.delete()
    return Response({"message": "Used car removed from cart"})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def my_referral(request):
    """The customer's own code, the current percentages, and what they earned from other people's orders."""
    from .models import ReferralCode
    code = ReferralCode.for_user(request.user)
    s = site_settings()
    commissions = request.user.commissions.select_related('order').order_by('-created_at')
    unpaid = sum((c.amount for c in commissions if c.status == 'unpaid'), Decimal('0.00'))
    paid = sum((c.amount for c in commissions if c.status == 'paid'), Decimal('0.00'))
    return Response({
        "code": code.code,
        "friend_discount_percent": s.referral_discount_percent,
        "own_code_discount_percent": s.own_code_discount_percent,
        "commission_percent": s.referral_commission_percent,
        "earned_unpaid": unpaid,
        "earned_paid": paid,
        "commissions": [{"order_id": c.order_id, "amount": c.amount, "status": c.status,
                         "created_at": c.created_at, "paid_at": c.paid_at} for c in commissions],
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def check_referral(request):
    """?code=XXXX -> the discount it would give this customer, so checkout can show it before placing."""
    try:
        referral = resolve_referral(request.user, request.query_params.get('code'))
    except ValueError as e:
        return Response({"valid": False, "error": str(e)}, status=400)
    if referral is None:
        return Response({"valid": False, "error": "Enter a code."}, status=400)
    return Response({"valid": True, "code": referral.code, "own_code": referral.own_code,
                     "discount_percent": referral.discount_percent})

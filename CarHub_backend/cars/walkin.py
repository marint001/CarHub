"""Walk-in sale: staff create an order in store for a customer who did not use the website.

Rules decided by the user (2026-12-22):
- The customer is an existing account, or one staff create with name + phone and no password.
- Lines: a car picked from stock (a CarUnit), a car configured with options (becomes a factory order at deposit if
  there is no matching stock), used cars, accessories. Same price rules as the website (VIP-aware).
- Staff may type a different price on any line (manual discount, no limit, no reason). The normal price is kept
  in `list_price` so reports can show the difference.
- Referral codes and delivery work like on the website. The order then follows the normal flow (deposit, stage,
  final), or one "full payment" completes it at once.
"""
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from django.db import transaction

from accounts.models import CustomerProfile
from .auto_select import only_choice_features, standard_features
from .models import (Accessory, CarModel, CarModelBrake, CarModelColor, CarModelEngine, CarModelExhaust,
                     CarModelFeature, CarModelTransmission, CarModelWheelPackage, CarUnit, Delivery, Order,
                     OrderAccessory, OrderItem, OrderUsedCar, UsedCar)
from .pricing import accessory_price_for, base_price_for, used_car_price_for
from .referral import percent_of, resolve_referral, site_settings

ZERO = Decimal('0.00')
OPTION_MODELS = {
    'engine': CarModelEngine, 'transmission': CarModelTransmission, 'brake': CarModelBrake,
    'exhaust': CarModelExhaust, 'wheel_package': CarModelWheelPackage, 'color': CarModelColor,
}


def _money(raw, what):
    """Staff-typed price: None if left empty, else a Decimal >= 0."""
    if raw in (None, ''):
        return None
    try:
        value = Decimal(str(raw)).quantize(Decimal('0.01'))
    except InvalidOperation:
        raise ValueError(f"{what}: the price must be a number.")
    if value < 0:
        raise ValueError(f"{what}: the price cannot be negative.")
    return value


def _get(model_or_queryset, pk, what):
    qs = model_or_queryset.objects.all() if hasattr(model_or_queryset, 'objects') else model_or_queryset
    try:
        obj = qs.filter(pk=pk).first() if pk not in (None, '') else None
    except (TypeError, ValueError):
        obj = None  # e.g. "abc" instead of an id
    if obj is None:
        raise ValueError(f"{what}: not found.")
    return obj


def _check_features(car_model, features, what):
    seen = set()
    for f in features:
        category = f.feature.category
        if not category.is_configurable:
            continue
        if category.id in seen:
            raise ValueError(f"{what}: only one feature can be chosen from {category.name}.")
        seen.add(category.id)


def _car_line(user, line, n):
    """A new car: {"unit": id} for a car in stock, or {"car_model": id, "engine": id, ..., "feature_ids": [...]}."""
    what = f"Car {n}"
    if line.get('unit'):
        unit = _get(CarUnit.objects.select_related('car_model__car__brand'), line['unit'], what)
        if unit.status != CarUnit.Status.AVAILABLE:
            raise ValueError(f"{what}: car {unit.code} is not available (it is {unit.get_status_display().lower()}).")
        car_model = unit.car_model
        options = {f: getattr(unit, f) for f in OPTION_MODELS}
        features = list(unit.features.select_related('feature__category'))
    else:
        car_model = _get(CarModel.objects.select_related('car__brand'), line.get('car_model'), what)
        unit = None
        options = {}
        for field, model in OPTION_MODELS.items():
            if line.get(field):
                option = model.objects.filter(pk=line[field], car_model=car_model).first()
                if option is None:
                    raise ValueError(f"{what}: this {field.replace('_', ' ')} is not offered for {car_model}.")
            else:
                # same as the website: an option left empty gets the cheapest one
                option = model.objects.filter(car_model=car_model).order_by('price', 'id').first()
            options[field] = option
        if 'feature_ids' in line:
            ids = set(line.get('feature_ids') or [])
            features = list(CarModelFeature.objects.filter(pk__in=ids, car_model=car_model).select_related('feature__category'))
            if len(features) != len(ids):
                raise ValueError(f"{what}: one or more features are not offered for {car_model}.")
        else:
            features = list(only_choice_features(car_model))
        for f in standard_features(car_model):
            if f not in features:
                features.append(f)
        _check_features(car_model, features, what)

    breakdown = {
        'base_price': base_price_for(user, car_model),
        **{f'{field}_price': (option.price if option else ZERO) for field, option in options.items()},
        'features_price': sum((f.price for f in features), ZERO),
    }
    list_price = sum(breakdown.values(), ZERO)
    price = _money(line.get('price'), what)
    return {
        'kind': 'car', 'car_model': car_model, 'unit': unit, 'options': options, 'features': features,
        'breakdown': breakdown, 'list_price': list_price, 'price': list_price if price is None else price,
        'label': f"{car_model.car.brand.name} {car_model.car.name} {car_model.year}"
                 + (f" (stock {unit.code})" if unit else " (configured)"),
    }


def build(data):
    """Check everything staff entered and work out the prices. Raises ValueError with a message for staff."""
    customer = _get(CustomerProfile.objects.select_related('user'), data.get('customer'), 'Customer')
    user = customer.user

    cars = [_car_line(user, line, n) for n, line in enumerate(data.get('cars') or [], start=1)]
    unit_ids = [c['unit'].id for c in cars if c['unit']]
    if len(unit_ids) != len(set(unit_ids)):
        raise ValueError("The same car from stock is chosen twice.")

    used = []
    for n, line in enumerate(data.get('used_cars') or [], start=1):
        car = _get(UsedCar.objects.select_related('car__brand'), line.get('used_car'), f"Used car {n}")
        if car.status != UsedCar.Status.AVAILABLE:
            raise ValueError(f"Used car {car.code} is not available.")
        list_price = used_car_price_for(user, car)
        price = _money(line.get('price'), f"Used car {car.code}")
        used.append({'used_car': car, 'list_price': list_price, 'price': list_price if price is None else price,
                     'label': f"{car.car.brand.name} {car.car.name} {car.year} (used, {car.code})"})
    if len({u['used_car'].id for u in used}) != len(used):
        raise ValueError("The same used car is chosen twice.")

    accessories = []
    for n, line in enumerate(data.get('accessories') or [], start=1):
        acc = _get(Accessory, line.get('accessory'), f"Accessory {n}")
        try:
            quantity = int(line.get('quantity') or 1)
        except (TypeError, ValueError):
            raise ValueError(f"{acc.name}: quantity must be a whole number.")
        if quantity < 1:
            raise ValueError(f"{acc.name}: quantity must be at least 1.")
        if quantity > acc.stock_quantity:
            raise ValueError(f"{acc.name}: only {acc.stock_quantity} left in stock.")
        list_price = accessory_price_for(user, acc)
        price = _money(line.get('unit_price'), acc.name)
        accessories.append({'accessory': acc, 'quantity': quantity, 'list_price': list_price,
                            'unit_price': list_price if price is None else price, 'label': acc.name})

    if not (cars or used or accessories):
        raise ValueError("Add at least one car, used car or accessory.")

    wants_delivery = bool(data.get('delivery'))
    address = (data.get('delivery_address') or '').strip()
    if wants_delivery and not address:
        raise ValueError("Enter the delivery address, or untick delivery.")

    referral = resolve_referral(user, data.get('referral_code'))
    cars_total = sum((c['price'] for c in cars), ZERO) + sum((u['price'] for u in used), ZERO)
    discount = percent_of(cars_total, referral.discount_percent) if referral else ZERO
    accessory_total = sum((a['unit_price'] * a['quantity'] for a in accessories), ZERO)
    total = cars_total - discount + accessory_total
    deposit_percent = site_settings().deposit_percent
    deposit = (total * deposit_percent / 100).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    list_total = (sum((c['list_price'] for c in cars), ZERO) + sum((u['list_price'] for u in used), ZERO)
                  + sum((a['list_price'] * a['quantity'] for a in accessories), ZERO))

    return {
        'customer': customer, 'cars': cars, 'used_cars': used, 'accessories': accessories,
        'referral': referral, 'discount': discount, 'cars_total': cars_total, 'accessory_total': accessory_total,
        'total': total, 'deposit_percent': deposit_percent, 'deposit': deposit,
        'manual_discount': list_total - (cars_total + accessory_total),
        'delivery': {'address': address, 'phone': (data.get('delivery_phone') or '').strip()} if wants_delivery else None,
    }


def preview(plan):
    """The plan as JSON for the 'Calculate' button: each line with its normal and chosen price, and the totals."""
    s = str
    return {
        'customer': {'id': plan['customer'].id, 'name': plan['customer'].user.get_full_name() or plan['customer'].user.username},
        'lines': ([{'type': 'new_car', 'item': c['label'], 'quantity': 1, 'list_price': s(c['list_price']),
                    'price': s(c['price'])} for c in plan['cars']]
                  + [{'type': 'used_car', 'item': u['label'], 'quantity': 1, 'list_price': s(u['list_price']),
                      'price': s(u['price'])} for u in plan['used_cars']]
                  + [{'type': 'accessory', 'item': a['label'], 'quantity': a['quantity'], 'list_price': s(a['list_price']),
                      'price': s(a['unit_price'])} for a in plan['accessories']]),
        'manual_discount': s(plan['manual_discount']),
        'referral_code': plan['referral'].code if plan['referral'] else None,
        'referral_discount_percent': s(plan['referral'].discount_percent) if plan['referral'] else None,
        'referral_discount': s(plan['discount']),
        'total': s(plan['total']),
        'deposit_percent': s(plan['deposit_percent']),
        'deposit': s(plan['deposit']),
        'delivery': plan['delivery'],
    }


def create(plan, staff_user):
    """Save the checked plan as a normal order (pending deposit). Nothing is reserved yet: the deposit or the
    full payment does that, with the same rules as the website."""
    referral = plan['referral']
    with transaction.atomic():
        order = Order.objects.create(
            customer=plan['customer'],
            total_price=plan['cars_total'] - plan['discount'],  # accessories are added by OrderAccessory.save()
            deposit_percent=plan['deposit_percent'],
            deposit_amount=plan['deposit'],
            referral_code=referral.code if referral else '',
            referrer=referral.referrer if referral else None,
            discount_percent=referral.discount_percent if referral else 0,
            discount_amount=plan['discount'],
            commission_percent=referral.commission_percent if referral else 0,
            created_by=staff_user,
        )
        for c in plan['cars']:
            item = OrderItem.objects.create(
                order=order, car_model=c['car_model'], unit=c['unit'], price=c['price'],
                list_price=c['list_price'] if c['price'] != c['list_price'] else None,
                **c['options'], **c['breakdown'])
            item.features.set(c['features'])
        for u in plan['used_cars']:
            OrderUsedCar.objects.create(order=order, used_car=u['used_car'], price=u['price'],
                                        list_price=u['list_price'] if u['price'] != u['list_price'] else None)
        for a in plan['accessories']:
            line = OrderAccessory(order=order, accessory=a['accessory'], quantity=a['quantity'], unit_price=a['unit_price'])
            if a['unit_price'] != a['list_price']:
                line.list_price = a['list_price']
            line.save()
        if plan['delivery']:
            Delivery.objects.create(order=order, **plan['delivery'])
    order.refresh_from_db()
    return order

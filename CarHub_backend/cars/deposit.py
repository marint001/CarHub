from .models import CarUnit, Order, Payment
from django.db import transaction
from datetime import timedelta
from django.utils import timezone

ORDER_EXPIRY_DAYS = 7

def find_matching_unit(item):
    candidates = CarUnit.objects.select_for_update().filter(
        status=CarUnit.Status.AVAILABLE,
        car_model=item.car_model,
        engine=item.engine,
        transmission=item.transmission,
        brake=item.brake,
        exhaust=item.exhaust,
        wheel_package=item.wheel_package,
        color=item.color,
    ).order_by('created_at')

    wanted = set(item.features.values_list('id', flat=True))

    for unit in candidates:
        have = set(unit.features.values_list('id', flat=True))
        if have == wanted:
            return unit
        
    return None

def create_on_order_unit(item):
    unit = CarUnit.objects.create(
        car_model=item.car_model,
        engine=item.engine,
        transmission=item.transmission,
        brake=item.brake,
        exhaust=item.exhaust,
        wheel_package=item.wheel_package,
        color=item.color,
        source='factory',
        status=CarUnit.Status.ON_ORDER
    )
    unit.features.set(item.features.all())
    return unit

def hold_chosen_unit(item):
    """Staff picked this exact car from stock (walk-in sale): reserve it now, or explain why it is gone."""
    unit = CarUnit.objects.select_for_update().get(pk=item.unit_id)
    if unit.status == CarUnit.Status.SOLD:
        raise ValueError(f"Car {unit.code} has already been sold. Choose another car.")
    other = (unit.order_items.exclude(pk=item.pk)
             .exclude(order__status__in=Order.CLOSED_STATUSES).select_related('order').first())
    if other and unit.status != CarUnit.Status.AVAILABLE:
        raise ValueError(f"Car {unit.code} is already held for order #{other.order_id}. Choose another car.")
    if unit.status == CarUnit.Status.AVAILABLE:
        unit.status = CarUnit.Status.RESERVED
        unit.save()


def assign_units(order):
    for item in order.items.all():
        if item.unit_id:
            # already linked: a car staff chose, or one assigned by staff earlier
            hold_chosen_unit(item)
            continue

        unit = find_matching_unit(item)

        if unit is None and item.from_stock:
            # the customer bought a car on the lot; never turn it into a factory order silently.
            # ValueError undoes the whole deposit (same as a used car taken by someone else).
            raise ValueError(f"The {item.car_model} you chose from stock was just sold to another customer. "
                             "Cancel this order; you can then order the same car from the factory or choose another one in stock.")

        if unit is None:
            unit = create_on_order_unit(item)
        else:
            unit.status = CarUnit.Status.RESERVED
            unit.save()

        item.unit = unit
        item.save()

def expire_if_overdue(order):
    # returns True if the order is (now) expired
    if order.status == Order.Status.EXPIRED:
        return True

    if order.status != Order.Status.PENDING_DEPOSIT:
        return False

    deadline = order.created_at + timedelta(days=ORDER_EXPIRY_DAYS)

    if timezone.now() > deadline:
        order.status = Order.Status.EXPIRED
        order.save()
        return True

    return False

def confirm_deposit(order):
    # call this only inside transaction.atomic(), with the order already locked
    if order.status != Order.Status.PENDING_DEPOSIT:
        raise ValueError("This order cannot be paid")

    assign_units(order)

    # accessories: stock goes down now; if one ran out, ValueError undoes the whole deposit
    for line in order.accessories.filter(stock_taken=False):
        line.take_stock()

    # used cars: only one of each exists; if someone else's deposit got it first, ValueError undoes this one
    for line in order.used_cars.filter(reserved=False):
        line.reserve()

    order.status = Order.Status.RESERVED
    order.save()

def pay_deposit(order_id, method):
    with transaction.atomic():
        order = Order.objects.select_for_update().get(id=order_id)

        expired = expire_if_overdue(order)

        if not expired:
            confirm_deposit(order)

            Payment.objects.create(
                order=order,
                kind='deposit',
                method=method,
                amount=order.deposit_amount,
            )

    if expired:
        raise ValueError("This order has expired")

    return order
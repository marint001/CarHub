from .models import CarUnit, Order, UsedCar

# a final payment can only be taken once the deposit is paid
PAYABLE_STATUSES = (Order.Status.RESERVED, Order.Status.READY_FOR_PICKUP)


def check_final_payment_allowed(order):
    """Raise ValueError with a message staff can read if the final payment cannot be taken yet."""
    if order.status not in PAYABLE_STATUSES:
        raise ValueError("A final payment needs an order whose deposit is paid (reserved or ready for pickup).")

    delivery = getattr(order, 'delivery', None)
    if delivery and delivery.status != delivery.Status.CANCELLED and delivery.fee is None:
        raise ValueError("Set the delivery fee first (enter 0 if it is free), so the customer pays the right amount.")

    for item in order.items.select_related('unit', 'car_model__car'):
        if item.unit is None or item.unit.status == CarUnit.Status.ON_ORDER:
            raise ValueError(f"{item.car_model} has not arrived yet (its unit is still on order), so it cannot be handed over.")


def complete_if_paid(order):
    """After a final payment: if nothing is left to pay, the order is completed and its cars are sold.
    Call inside transaction.atomic() with the order locked. Returns True if the order was completed."""
    if order.status not in PAYABLE_STATUSES or order.balance_due > 0:
        return False

    for item in order.items.select_related('unit'):
        item.unit.status = CarUnit.Status.SOLD
        item.unit.save()

    for line in order.used_cars.select_related('used_car'):
        line.used_car.status = UsedCar.Status.SOLD
        line.used_car.save(update_fields=['status', 'updated_at'])

    order.status = Order.Status.COMPLETED
    order.save()

    # the referrer earns their commission only now, when everything is paid
    from .referral import create_commission
    create_commission(order)

    # the customer's cars start their warranty and free services today
    from .service import create_customer_cars
    create_customer_cars(order)
    return True


def check_stage_payment_allowed(order, amount):
    """A stage payment (e.g. when a factory car ships) is taken after the deposit, even while the car is still
    on order. It must leave something to pay, so the order is always finished by a final payment at handover."""
    if order.status not in PAYABLE_STATUSES:
        raise ValueError("A stage payment needs an order whose deposit is paid (reserved or ready for pickup).")
    if amount >= order.balance_due:
        raise ValueError(f"A stage payment must be less than the {order.balance_due} still to pay. "
                         "Take the rest as the final payment when the customer receives the car.")

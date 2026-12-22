from datetime import date

from django.db import transaction
from django.db.models import F

from .auto_select import only_choice_features, standard_features
from .models import PURCHASE_OPTION_FIELDS, Accessory, CarUnit, OrderItem, Purchase, UsedCar


def receive_purchase(purchase_id):
    """Mark a purchase as received and add its goods to stock. Safe to call only once per purchase."""
    with transaction.atomic():
        purchase = Purchase.objects.select_for_update().get(pk=purchase_id)

        if purchase.status != Purchase.Status.ORDERED:
            raise ValueError("Only an ordered purchase can be received.")

        items = list(purchase.items.select_related('car_model', 'used_car', 'accessory', *PURCHASE_OPTION_FIELDS))
        if not items:
            raise ValueError("This purchase has no items.")

        for item in items:
            if item.car_model:
                # one CarUnit per physical car, with the options chosen on the purchase line; staff add the VIN later
                options = {field: getattr(item, field) for field in PURCHASE_OPTION_FIELDS}
                # first, the cars customers are waiting for: 'on order' units with the same model and options
                # (oldest order first) become reserved for them; only what is left goes into stock
                # (features are not compared: the purchase line has none; the unit keeps the customer's features)
                waiting = list(CarUnit.objects.select_for_update().filter(
                    status=CarUnit.Status.ON_ORDER, car_model=item.car_model,
                    pk__in=OrderItem.objects.filter(unit__isnull=False).values('unit_id'), **options,
                ).order_by('created_at')[:item.quantity])
                for unit in waiting:
                    unit.status = CarUnit.Status.RESERVED
                    unit.cost = item.unit_cost
                    unit.save()
                # then 'on order' cars whose order was cancelled (no customer any more): they become normal
                # stock instead of a duplicate unit being created
                orphans = list(CarUnit.objects.select_for_update().filter(
                    status=CarUnit.Status.ON_ORDER, car_model=item.car_model, order_items__isnull=True, **options,
                ).order_by('created_at')[:item.quantity - len(waiting)])
                for unit in orphans:
                    unit.status = CarUnit.Status.AVAILABLE
                    unit.cost = item.unit_cost
                    unit.save()
                for _ in range(item.quantity - len(waiting) - len(orphans)):
                    unit = CarUnit.objects.create(
                        car_model=item.car_model,
                        source='lot',
                        status=CarUnit.Status.AVAILABLE,
                        cost=item.unit_cost,
                        **options,
                    )
                    unit.features.set(list(standard_features(item.car_model)) + only_choice_features(item.car_model))
            elif item.used_car:
                item.used_car.cost = item.unit_cost
                if item.used_car.status == UsedCar.Status.INCOMING:
                    item.used_car.status = UsedCar.Status.AVAILABLE
                item.used_car.save()
            elif item.accessory:
                # cost = the last purchase cost (user's rule: no average)
                Accessory.objects.filter(pk=item.accessory_id).update(
                    stock_quantity=F('stock_quantity') + item.quantity, cost=item.unit_cost)

        purchase.status = Purchase.Status.RECEIVED
        purchase.received_date = date.today()
        purchase.save()
        return purchase


def cancel_purchase(purchase_id):
    with transaction.atomic():
        purchase = Purchase.objects.select_for_update().get(pk=purchase_id)

        if purchase.status != Purchase.Status.ORDERED:
            raise ValueError("Only an ordered purchase can be cancelled.")

        purchase.status = Purchase.Status.CANCELLED
        purchase.save()
        return purchase

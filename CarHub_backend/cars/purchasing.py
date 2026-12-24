from datetime import date
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import F

from .auto_select import only_choice_features, standard_features
import re

from .models import (PURCHASE_OPTION_FIELDS, Accessory, CarModel, CarModelBrake, CarModelColor, CarModelEngine,
                     CarModelExhaust, CarModelFeature, CarModelTransmission, CarModelWheelPackage, CarUnit, OrderItem,
                     Purchase, PurchaseItem, Supplier, SupplierPayment, UsedCar)

VIN_RE = re.compile(r'^[A-HJ-NPR-Z0-9]{17}$')


def receive_purchase(purchase_id, vins=None):
    """Mark a purchase as received and add its goods to stock. Safe to call only once per purchase.
    vins = optional {purchase_item_id: ['VIN1', 'VIN2', ...]}: given to that line's cars in order."""
    vins = vins or {}
    with transaction.atomic():
        purchase = Purchase.objects.select_for_update().get(pk=purchase_id)

        if purchase.status != Purchase.Status.ORDERED:
            raise ValueError("Only an ordered purchase can be received.")

        items = list(purchase.items.select_related('car_model', 'used_car', 'accessory', *PURCHASE_OPTION_FIELDS)
                     .prefetch_related('features'))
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
                line_features = list(item.features.all())
                created = []
                for _ in range(item.quantity - len(waiting) - len(orphans)):
                    unit = CarUnit.objects.create(
                        car_model=item.car_model,
                        source='lot',
                        status=CarUnit.Status.AVAILABLE,
                        cost=item.unit_cost,
                        **options,
                    )
                    # the features chosen on the purchase line, else the model's standard + only-choice ones
                    unit.features.set(line_features or
                                      list(standard_features(item.car_model)) + only_choice_features(item.car_model))
                    created.append(unit)
                # VINs typed on the purchase screen go to this line's cars that have none yet
                free = [u for u in waiting + orphans + created if not u.vin]
                for unit, vin in zip(free, vins.get(item.id, [])):
                    unit.vin = vin
                    unit.save(update_fields=['vin'])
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


# ---------- one-screen purchase (POS style) ----------

OPTION_MODELS = {
    'engine': CarModelEngine, 'transmission': CarModelTransmission, 'brake': CarModelBrake,
    'exhaust': CarModelExhaust, 'wheel_package': CarModelWheelPackage, 'color': CarModelColor,
}
OPTION_LABELS = {'engine': 'engine', 'transmission': 'transmission', 'brake': 'brake', 'exhaust': 'exhaust',
                 'wheel_package': 'wheel package', 'color': 'color'}


class PurchaseError(ValueError):
    """A readable problem with the purchase. line = index of the line it is about (or None)."""

    def __init__(self, message, line=None):
        super().__init__(message)
        self.line = line


def _money(value, what, line=None, allow_zero=True):
    try:
        amount = Decimal(str(value)).quantize(Decimal('0.01'))
    except (InvalidOperation, TypeError, ValueError):
        raise PurchaseError(f"{what}: enter a number.", line)
    if amount < 0 or (amount == 0 and not allow_zero):
        raise PurchaseError(f"{what}: must be more than 0." if not allow_zero else f"{what}: cannot be negative.", line)
    return amount


def _quantity(value, line):
    try:
        q = int(value)
    except (TypeError, ValueError):
        raise PurchaseError("Quantity: enter a whole number.", line)
    if q < 1:
        raise PurchaseError("Quantity must be at least 1.", line)
    return q


def _get(model, pk, message, line, **filters):
    try:
        return model.objects.get(pk=pk, **filters)
    except (model.DoesNotExist, ValueError, TypeError):
        raise PurchaseError(message, line)


def _build_new_car_line(data, i):
    car_model = _get(CarModel, data.get('car_model'), "Choose the new car model.", i)
    item = PurchaseItem(car_model=car_model, quantity=_quantity(data.get('quantity', 1), i),
                        unit_cost=_money(data.get('unit_cost'), 'Cost each', i))
    for field, model in OPTION_MODELS.items():
        value = data.get(field)
        if value in (None, ''):
            # an option the car model offers must be chosen, so the cars in stock know their exact build
            if model.objects.filter(car_model=car_model).exists():
                raise PurchaseError(f"Choose the {OPTION_LABELS[field]}.", i)
            continue
        setattr(item, field, _get(model, value, f"This {OPTION_LABELS[field]} is not offered for {car_model}.", i,
                                  car_model=car_model))

    # features (optional): must belong to this car model, one per category the customer chooses from
    ids = data.get('feature_ids') or []
    features = list(CarModelFeature.objects.filter(pk__in=ids, car_model=car_model).select_related('feature__category'))
    if len(features) != len(set(ids)):
        raise PurchaseError("A feature does not belong to this car model.", i)
    seen = {}
    for f in features:
        cat = f.feature.category
        if cat.is_configurable:
            if cat.id in seen:
                raise PurchaseError(f"Only one feature can be chosen from {cat.name}.", i)
            seen[cat.id] = f
    item._features = features

    # VINs (optional, only when the cars are received now)
    vins = [str(v).strip().upper() for v in (data.get('vins') or []) if str(v).strip()]
    if len(vins) > item.quantity:
        raise PurchaseError("More VINs than cars.", i)
    for v in vins:
        if not VIN_RE.match(v):
            raise PurchaseError(f"VIN {v}: 17 characters, capital letters and numbers, no I, O or Q.", i)
    item._vins = vins
    return item


def _build_used_car_line(data, i, user):
    from .staff_views import StaffUsedCarSerializer  # same checks as the used car form (VIN, year...)
    car_data = dict(data.get('used_car') or {})
    unit_cost = _money(data.get('unit_cost'), 'Cost', i)
    car_data.update(status=UsedCar.Status.INCOMING, cost=str(unit_cost))
    car_data.pop('uploaded_images', None)
    serializer = StaffUsedCarSerializer(data=car_data)
    if not serializer.is_valid():
        names = {'car': 'Car name', 'vin': 'VIN', 'year': 'Year', 'mileage': 'Mileage', 'price': 'Selling price',
                 'transmission': 'Transmission', 'exterior_color': 'Color', 'condition': 'Condition',
                 'fuel_type': 'Fuel type', 'vip_price': 'VIP price'}
        msg = '; '.join(f"{names.get(k, k)}: {' '.join(str(x) for x in v)}" for k, v in serializer.errors.items())
        raise PurchaseError(msg, i)
    used_car = serializer.save()
    return PurchaseItem(used_car=used_car, quantity=1, unit_cost=unit_cost)


def _build_accessory_line(data, i):
    accessory = _get(Accessory, data.get('accessory'), "Choose the accessory.", i)
    return PurchaseItem(accessory=accessory, quantity=_quantity(data.get('quantity', 1), i),
                        unit_cost=_money(data.get('unit_cost'), 'Cost each', i))


def _build_other_line(data, i):
    description = (data.get('description') or '').strip()
    if not description:
        raise PurchaseError("Write what was bought.", i)
    return PurchaseItem(description=description[:200], quantity=_quantity(data.get('quantity', 1), i),
                        unit_cost=_money(data.get('unit_cost'), 'Cost each', i))


def create_purchase(data, user=None):
    """Create a purchase with all its lines in one go (the POS-style screen).

    data = {supplier, expected_date?, note?, receive_now: bool,
            lines: [{kind: new_car|used_car|accessory|other, ...}],
            payment: {amount, method, note?} or null}
    Used cars are created here (status 'incoming'). receive_now = add everything to stock at once.
    The first payment is optional (no payment = bought on credit, pay later).
    Everything is saved, or nothing (any error undoes the whole purchase)."""
    lines = data.get('lines') or []
    if not lines:
        raise PurchaseError("Add at least one line.")
    supplier = _get(Supplier, data.get('supplier'), "Choose the supplier.", None)
    receive_now = bool(data.get('receive_now'))

    with transaction.atomic():
        items = []
        for i, line in enumerate(lines):
            kind = line.get('kind')
            if kind == 'new_car':
                item = _build_new_car_line(line, i)
            elif kind == 'used_car':
                item = _build_used_car_line(line, i, user)
            elif kind == 'accessory':
                item = _build_accessory_line(line, i)
            elif kind == 'other':
                item = _build_other_line(line, i)
            else:
                raise PurchaseError("Unknown line type.", i)
            try:
                item.clean()
            except ValidationError as e:
                raise PurchaseError(' '.join(e.messages), i)
            items.append(item)

        # VINs must be new: not on another car, and not typed twice
        all_vins = [(i, v) for i, item in enumerate(items) for v in getattr(item, '_vins', [])]
        if all_vins and not receive_now:
            raise PurchaseError("VINs can only be typed when the cars are received now. Add them under Cars in stock when they arrive.")
        seen_vins = set()
        for i, v in all_vins:
            if v in seen_vins:
                raise PurchaseError(f"VIN {v} is typed twice.", i)
            seen_vins.add(v)
            if CarUnit.objects.filter(vin=v).exists() or UsedCar.objects.filter(vin=v).exists():
                raise PurchaseError(f"VIN {v} is already used by another car.", i)

        purchase = Purchase.objects.create(
            supplier=supplier, note=(data.get('note') or '')[:2000],
            expected_date=data.get('expected_date') or None,
        )
        created_used_cars = {}
        vins = {}
        for i, item in enumerate(items):
            item.purchase = purchase
            item.save()
            if getattr(item, '_features', None):
                item.features.set(item._features)
            if getattr(item, '_vins', None):
                vins[item.id] = item._vins
            if item.used_car_id:
                created_used_cars[i] = item.used_car_id

        if receive_now:
            receive_purchase(purchase.id, vins=vins)

        payment = data.get('payment') or {}
        if payment.get('amount') not in (None, '', 0, '0'):
            add_supplier_payment(purchase.id, payment.get('amount'), payment.get('method') or 'cash',
                                 note=payment.get('note', ''), user=user)
        purchase = Purchase.objects.get(pk=purchase.id)
        purchase.created_used_cars = created_used_cars  # line index -> used car id (for photo uploads)
        return purchase


def add_supplier_payment(purchase_id, amount, method, kind='payment', note='', paid_on=None, user=None):
    """Record money paid to (or given back by) the supplier.
    payment: not on a cancelled purchase, and not more than what is still owed.
    refund: not more than the supplier should give back (everything paid if cancelled, else any overpayment)."""
    if kind not in SupplierPayment.Kind.values:
        raise PurchaseError("Unknown payment kind.")
    if method not in SupplierPayment.Method.values:
        raise PurchaseError("Choose cash, bank transfer or card.")
    amount = _money(amount, 'Amount', allow_zero=False)
    with transaction.atomic():
        purchase = Purchase.objects.select_for_update().get(pk=purchase_id)
        if kind == SupplierPayment.Kind.PAYMENT:
            if purchase.status == Purchase.Status.CANCELLED:
                raise PurchaseError("This purchase is cancelled: nothing more to pay.")
            if amount > purchase.balance_due:
                raise PurchaseError(f"Only {purchase.balance_due} is still owed to the supplier.")
        elif amount > purchase.refund_due:
            raise PurchaseError(f"The supplier owes back only {purchase.refund_due}.")
        return SupplierPayment.objects.create(
            purchase=purchase, kind=kind, method=method, amount=amount, note=(note or '')[:200],
            paid_on=paid_on or date.today(), created_by=user if getattr(user, 'is_authenticated', False) else None,
        )


def pay_supplier(supplier_id, amount, method, note='', paid_on=None, user=None):
    """One payment to a supplier, like paying a supplier account in a POS: the money goes to their unpaid
    purchases, oldest first (one SupplierPayment row per purchase). Refused if more than they are owed."""
    amount = _money(amount, 'Amount', allow_zero=False)
    if method not in SupplierPayment.Method.values:
        raise PurchaseError("Choose cash, bank transfer or card.")
    with transaction.atomic():
        purchases = list(Purchase.objects.select_for_update().filter(supplier_id=supplier_id)
                         .exclude(status=Purchase.Status.CANCELLED).order_by('created_at', 'id'))
        owed = sum((p.balance_due for p in purchases), Decimal('0'))
        if owed <= 0:
            raise PurchaseError("Nothing is owed to this supplier.")
        if amount > owed:
            raise PurchaseError(f"Only {owed} is owed to this supplier.")
        left, rows = amount, []
        for p in purchases:
            if left <= 0:
                break
            part = min(left, p.balance_due)
            if part <= 0:
                continue
            rows.append(add_supplier_payment(p.id, part, method, note=note, paid_on=paid_on, user=user))
            left -= part
        return rows

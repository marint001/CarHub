"""Staff reports. Everything is calculated from existing rows (orders, payments, purchases, stock); nothing is saved.

Rules decided by the user (2026-12-22):
- A sale counts only when its order is completed (paid in full). The sale date is the date of the last payment.
- Car cost = CarUnit.cost, or CarModel.cost if the unit has none. Used car cost = UsedCar.cost.
  Accessory cost = the cost frozen on the order line when its stock was taken, else the accessory's last purchase cost.
- The delivery fee counts as revenue with no cost.
- A referral discount is a negative revenue line; the referrer's commission is a cost line (both have no brand).
- A line whose cost is unknown is shown, but left out of cost and profit totals.
"""
from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Max, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.roles import staff_can

from .deposit import ORDER_EXPIRY_DAYS
from .report_excel import MIME, build_excel
from .models import (Accessory, Brand, CarUnit, Order, Payment, PurchaseItem, Purchase, Supplier, SupplierPayment,
                     UsedCar, PURCHASE_OPTION_FIELDS)

ZERO = Decimal('0.00')
OPEN_STATUSES = (Order.Status.RESERVED, Order.Status.READY_FOR_PICKUP)


# ---------- small helpers ----------

def money(value):
    """Decimal -> '1234.50' (or None), the same format as prices elsewhere in the API."""
    if value is None:
        return None
    return str(Decimal(value).quantize(Decimal('0.01')))


def margin(price, profit):
    if profit is None or not price:
        return None
    return round(float(profit) / float(price) * 100, 1)


def option_name(obj):
    # CarModelX.__str__ is "<car model> - <option>"; keep only the option part
    return str(obj).split(' - ', 1)[-1] if obj else None


def read_dates(params):
    """?from=YYYY-MM-DD&to=YYYY-MM-DD, both optional and inclusive. Raises ValueError on a bad date."""
    def one(key):
        raw = params.get(key)
        if not raw:
            return None
        try:
            return date.fromisoformat(raw)
        except ValueError:
            raise ValueError(f"'{key}' must be a date like 2026-12-31.")
    start, end = one('from'), one('to')
    if start and end and start > end:
        raise ValueError("'from' must be before 'to'.")
    return start, end


def in_range(qs, field, start, end):
    if start:
        qs = qs.filter(**{f'{field}__date__gte': start})
    if end:
        qs = qs.filter(**{f'{field}__date__lte': end})
    return qs


def read_int(params, key):
    raw = params.get(key)
    if raw in (None, ''):
        return None
    try:
        return int(raw)
    except ValueError:
        raise ValueError(f"'{key}' must be a number.")


def customer_name(customer):
    user = customer.user
    full = f"{user.first_name} {user.last_name}".strip()
    return full or user.username


def report_view(build, excel=None):
    """Wrap a report function as a GET endpoint for roles with the Reports area; a bad filter value gives 400 with a message.
    excel = the report's name in report_excel.py: ?export=xlsx then downloads the same data as an Excel file."""
    @api_view(['GET'])
    @permission_classes([staff_can('reports')])  # shows costs and profit
    def view(request):
        try:
            data = build(request.query_params)
            if excel and request.query_params.get('export') == 'xlsx':
                return HttpResponse(build_excel(excel, data, request.query_params), content_type=MIME, headers={
                    'Content-Disposition': f'attachment; filename="carhub-{excel}.xlsx"'})
            return Response(data)
        except ValueError as e:
            return Response({'error': str(e)}, status=400)
    view.__name__ = build.__name__
    return view


# ---------- sales (with profit) ----------

def completed_orders(params):
    """Completed orders with sold_at = time of the last (non-refund) payment, filtered by date and customer."""
    start, end = read_dates(params)
    qs = (Order.objects.filter(status=Order.Status.COMPLETED)
          .annotate(sold_at=Max('payments__created_at', filter=~Q(payments__kind='refund')))
          .select_related('customer__user', 'delivery', 'commission__referrer'))
    qs = in_range(qs, 'sold_at', start, end)

    customer = (params.get('customer') or '').strip()
    if customer:
        qs = qs.filter(Q(customer__user__username__icontains=customer)
                       | Q(customer__user__first_name__icontains=customer)
                       | Q(customer__user__last_name__icontains=customer)
                       | Q(customer__user__email__icontains=customer))
    return qs.prefetch_related(
        'items__car_model__car__brand', 'items__unit', 'items__features__feature',
        *[f'items__{f}' for f in PURCHASE_OPTION_FIELDS],
        'used_cars__used_car__car__brand',
        'accessories__accessory__brand',
    ).order_by('-sold_at', '-id')


def car_breakdown(item):
    if item.base_price is None:
        return None  # order placed before the breakdown was recorded
    parts = [{'part': 'Base price', 'name': None, 'price': money(item.base_price)}]
    for field, label in (('engine', 'Engine'), ('transmission', 'Transmission'), ('brake', 'Brake'),
                         ('exhaust', 'Exhaust'), ('wheel_package', 'Wheels'), ('color', 'Color')):
        option = getattr(item, field)
        if option:
            parts.append({'part': label, 'name': option_name(option), 'price': money(getattr(item, f'{field}_price'))})
    features = [f.feature.name for f in item.features.all()]
    if features or item.features_price:
        parts.append({'part': 'Features', 'name': ', '.join(features), 'price': money(item.features_price)})
    return parts


def sale_rows(order):
    """One row per car, used car, accessory line and delivery fee in a completed order."""
    common = {'order_id': order.id, 'date': order.sold_at, 'customer': customer_name(order.customer)}

    for item in order.items.all():
        m = item.car_model
        if item.unit and item.unit.cost is not None:
            cost, cost_source = item.unit.cost, 'unit'
        elif m.cost is not None:
            cost, cost_source = m.cost, 'car_model'
        else:
            cost, cost_source = None, None
        yield dict(common, type='new_car', brand_id=m.car.brand_id, brand=m.car.brand.name,
                   item=f"{m.car.brand.name} {m.car.name} {m.year}",
                   reference=(item.unit.vin or item.unit.code) if item.unit else None,
                   quantity=1, unit_price=item.price, revenue=item.price, cost=cost, cost_source=cost_source,
                   breakdown=car_breakdown(item), list_total=item.list_price)

    for line in order.used_cars.all():
        u = line.used_car
        yield dict(common, type='used_car', brand_id=u.car.brand_id, brand=u.car.brand.name,
                   item=f"{u.car.brand.name} {u.car.name} {u.year} (used, {u.mileage} km)",
                   group=f"{u.car.brand.name} {u.car.name}",
                   reference=u.vin or u.code, quantity=1, unit_price=line.price, revenue=line.price,
                   cost=u.cost, cost_source='used_car', breakdown=None, list_total=line.list_price)

    for line in order.accessories.all():
        a = line.accessory
        unit_cost, cost_source = (line.unit_cost, 'at_sale') if line.unit_cost is not None else (a.cost, 'current')
        if unit_cost is None:
            cost_source = None
        yield dict(common, type='accessory', brand_id=a.brand_id, brand=a.brand.name if a.brand else None,
                   item=a.name, reference=a.code, quantity=line.quantity, unit_price=line.unit_price,
                   revenue=line.line_total, cost=None if unit_cost is None else unit_cost * line.quantity,
                   cost_source=cost_source, breakdown=None,
                   list_total=line.list_price * line.quantity if line.list_price is not None else None)

    delivery = getattr(order, 'delivery', None)
    if delivery and delivery.fee and delivery.status != delivery.Status.CANCELLED:
        yield dict(common, type='delivery', brand_id=None, brand=None, item='Delivery fee', reference=None,
                   quantity=1, unit_price=delivery.fee, revenue=delivery.fee, cost=ZERO, cost_source='none',
                   breakdown=None)

    if order.discount_amount:
        yield dict(common, type='discount', brand_id=None, brand=None,
                   item=f"Referral discount {order.discount_percent}% (code {order.referral_code})", reference=None,
                   quantity=1, unit_price=-order.discount_amount, revenue=-order.discount_amount, cost=ZERO,
                   cost_source='none', breakdown=None)

    commission = getattr(order, 'commission', None)
    if commission:
        yield dict(common, type='commission', brand_id=None, brand=None,
                   item=f"Commission {commission.percent}% to {commission.referrer.username} ({commission.status})",
                   reference=None, quantity=1, unit_price=ZERO, revenue=ZERO, cost=commission.amount,
                   cost_source='none', breakdown=None)


def sales_report(params):
    brand_id = read_int(params, 'brand')
    kind = params.get('type') or None  # new_car | used_car | accessory | delivery

    rows, orders = [], set()
    totals = {'revenue': ZERO, 'cost': ZERO, 'profit': ZERO, 'revenue_missing_cost': ZERO, 'manual_discount': ZERO}
    for order in completed_orders(params):
        for row in sale_rows(order):
            if brand_id and row['brand_id'] != brand_id:
                continue  # a brand filter hides lines without that brand (the delivery fee included)
            if kind and row['type'] != kind:
                continue
            orders.add(row['order_id'])
            profit = None if row['cost'] is None else row['revenue'] - row['cost']
            totals['revenue'] += row['revenue']
            if profit is None:
                totals['revenue_missing_cost'] += row['revenue']
            else:
                totals['cost'] += row['cost']
                totals['profit'] += profit
            row.pop('group', None)
            # staff changed the price in store: normal price and the difference
            list_total = row.pop('list_total', None)
            manual = list_total - row['revenue'] if list_total is not None else None
            if manual:
                totals['manual_discount'] += manual
            rows.append(dict(row, list_price=money(list_total), manual_discount=money(manual), unit_price=money(row['unit_price']), revenue=money(row['revenue']),
                             cost=money(row['cost']), profit=money(profit), margin=margin(row['revenue'], profit)))

    known = totals['revenue'] - totals['revenue_missing_cost']
    return {
        'summary': {
            'orders': len(orders),
            'lines': len(rows),
            'lines_missing_cost': sum(1 for r in rows if r['cost'] is None),
            'revenue': money(totals['revenue']),
            'cost': money(totals['cost']),
            'profit': money(totals['profit']),
            'margin': margin(known, totals['profit']),
            'revenue_missing_cost': money(totals['revenue_missing_cost']),
            'manual_discount': money(totals['manual_discount']),
        },
        'rows': rows,
    }


# ---------- best sellers ----------

def best_sellers_report(params):
    limit = read_int(params, 'limit') or 10
    groups = {'new_car': {}, 'used_car': {}, 'accessory': {}}

    for order in completed_orders(params):
        for row in sale_rows(order):
            if row['type'] not in groups:
                continue  # delivery fee, discount, commission
            # each used car is unique, so used cars are grouped by brand + model name
            key = row.get('group') or row['item']
            entry = groups[row['type']].setdefault(key, {'item': key, 'brand': row['brand'], 'quantity': 0,
                                                         'revenue': ZERO, 'orders': set()})
            entry['quantity'] += row['quantity']
            entry['revenue'] += row['revenue']
            entry['orders'].add(row['order_id'])

    def top(entries):
        ranked = sorted(entries.values(), key=lambda e: (-e['quantity'], -e['revenue'], e['item']))[:limit]
        return [dict(e, revenue=money(e['revenue']), orders=len(e['orders'])) for e in ranked]

    return {'new_cars': top(groups['new_car']), 'used_cars': top(groups['used_car']),
            'accessories': top(groups['accessory'])}


# ---------- stock ----------

def stock_report(params):
    low_level = read_int(params, 'low_stock')
    if low_level is None:
        low_level = 5
    brand_id = read_int(params, 'brand')

    units = CarUnit.objects.exclude(status=CarUnit.Status.SOLD).select_related('car_model__car__brand')
    if brand_id:
        units = units.filter(car_model__car__brand_id=brand_id)
    models = {}
    for unit in units:
        m = unit.car_model
        entry = models.setdefault(m.id, {'car_model_id': m.id, 'item': f"{m.car.brand.name} {m.car.name} {m.year}",
                                         'brand': m.car.brand.name, 'available': 0, 'reserved': 0, 'on_order': 0,
                                         'stock_value': ZERO, 'units_missing_cost': 0, 'price': money(m.price)})
        entry[unit.status] += 1
        if unit.status == CarUnit.Status.AVAILABLE:
            cost = unit.cost if unit.cost is not None else m.cost
            if cost is None:
                entry['units_missing_cost'] += 1
            else:
                entry['stock_value'] += cost
    new_cars = sorted(models.values(), key=lambda e: e['item'])

    used = (UsedCar.objects.filter(status__in=[UsedCar.Status.AVAILABLE, UsedCar.Status.RESERVED,
                                               UsedCar.Status.INCOMING])
            .select_related('car__brand').order_by('status', 'car__brand__name', 'car__name'))
    if brand_id:
        used = used.filter(car__brand_id=brand_id)
    today = timezone.now().date()
    used_cars = [{'id': u.id, 'code': u.code, 'vin': u.vin, 'item': f"{u.car.brand.name} {u.car.name} {u.year}",
                  'mileage': u.mileage, 'condition': u.condition, 'status': u.status, 'cost': money(u.cost),
                  'price': money(u.price), 'days_in_stock': (today - u.created_at.date()).days} for u in used]

    accessories_qs = Accessory.objects.select_related('brand').order_by('name')
    if brand_id:
        accessories_qs = accessories_qs.filter(brand_id=brand_id)
    accessories = []
    for a in accessories_qs:
        accessories.append({'id': a.id, 'code': a.code, 'name': a.name, 'brand': a.brand.name if a.brand else None,
                            'quantity': a.stock_quantity, 'cost': money(a.cost), 'price': money(a.price),
                            'stock_value': money(a.cost * a.stock_quantity) if a.cost is not None else None,
                            'low': a.stock_quantity <= low_level})

    return {
        'low_stock_level': low_level,
        'summary': {
            'new_available': sum(e['available'] for e in new_cars),
            'new_reserved': sum(e['reserved'] for e in new_cars),
            'new_on_order': sum(e['on_order'] for e in new_cars),
            'new_stock_value': money(sum((e['stock_value'] for e in new_cars), ZERO)),
            'used_available': sum(1 for u in used_cars if u['status'] == 'available'),
            'used_stock_value': money(sum((Decimal(u['cost']) for u in used_cars if u['status'] == 'available'), ZERO)),
            'accessory_units': sum(a['quantity'] for a in accessories),
            'accessory_stock_value': money(sum((Decimal(a['stock_value']) for a in accessories if a['stock_value']), ZERO)),
            'accessories_low': sum(1 for a in accessories if a['low']),
        },
        'new_cars': [dict(e, stock_value=money(e['stock_value'])) for e in new_cars],
        'used_cars': used_cars,
        'accessories': accessories,
    }


# ---------- money: deposits, refunds, still to collect ----------

def order_money_row(order):
    return {'order_id': order.id, 'customer': customer_name(order.customer), 'status': order.status,
            'created_at': order.created_at, 'total': money(order.total_price),
            'delivery_fee': money(order.delivery_fee), 'paid': money(order.paid_amount),
            'balance_due': money(order.balance_due)}


def money_report(params):
    start, end = read_dates(params)

    # money that moved in the date range, by kind and by method
    payments = in_range(Payment.objects.all(), 'created_at', start, end)
    by_kind = {k: {'total': ZERO, 'count': 0, 'cash': ZERO, 'qr_code': ZERO, 'card': ZERO}
               for k in ('deposit', 'stage', 'final', 'refund')}
    for p in payments:
        entry = by_kind[p.kind]
        entry['total'] += p.amount
        entry['count'] += 1
        entry[p.method] += p.amount
    received = by_kind['deposit']['total'] + by_kind['stage']['total'] + by_kind['final']['total']
    net = received - by_kind['refund']['total']

    orders = Order.objects.select_related('customer__user', 'delivery').prefetch_related('payments')

    cancelled = orders.filter(status__in=(Order.Status.CANCELLED_BY_CUSTOMER, Order.Status.CANCELLED_BY_SHOP))

    def kept_refund(o):
        # orders cancelled through cars/cancel.py store what is kept; older ones (cancelled by hand before
        # 2026-12-22) follow the old rule: customer cancel = all kept, shop cancel = all refunded
        if o.cancelled_at:
            return o.kept_amount, o.refund_due
        paid = Decimal(o.paid_amount)
        if o.status == Order.Status.CANCELLED_BY_CUSTOMER:
            return max(paid, ZERO), ZERO
        return ZERO, max(paid, ZERO)

    # money kept from cancelled orders, dated by the cancel (older orders: when the order was last changed)
    kept = []
    for o in cancelled.order_by('-updated_at'):
        k, _ = kept_refund(o)
        day = timezone.localtime(o.cancelled_at or o.updated_at)
        if k > 0 and (not start or day.date() >= start) and (not end or day.date() <= end):
            kept.append(dict(order_money_row(o), kept=money(k), cancelled_at=day,
                             cancel_reason=o.cancel_reason))
    # still to give back to customers (today, whatever the date range)
    refunds_owed = []
    for o in cancelled.order_by('cancelled_at', 'updated_at'):
        _, r = kept_refund(o)
        if r > 0:
            refunds_owed.append(dict(order_money_row(o), refund_due=money(r), cancelled_at=o.cancelled_at or o.updated_at,
                                     cancel_reason=o.cancel_reason))
    # deposit paid, not finished: what the customer still owes in store (today)
    to_collect = [order_money_row(o) for o in orders.filter(status__in=OPEN_STATUSES).order_by('created_at')
                  if o.balance_due > 0]
    # placed but deposit not paid yet and not overdue
    cutoff = timezone.now() - timedelta(days=ORDER_EXPIRY_DAYS)
    awaiting = [dict(order_money_row(o), deposit_amount=money(o.deposit_amount),
                     pay_by=o.created_at + timedelta(days=ORDER_EXPIRY_DAYS))
                for o in orders.filter(status=Order.Status.PENDING_DEPOSIT, created_at__gte=cutoff).order_by('created_at')]

    def total(rows, key):
        return money(sum((Decimal(r[key]) for r in rows), ZERO))

    # ---- suppliers (money going out) ----
    # paid in the date range (by the payment date), refunds from suppliers subtract
    sp = SupplierPayment.objects.all()
    if start:
        sp = sp.filter(paid_on__gte=start)
    if end:
        sp = sp.filter(paid_on__lte=end)
    supplier_out = {'total': ZERO, 'count': 0, 'cash': ZERO, 'bank_transfer': ZERO, 'card': ZERO, 'refunds': ZERO}
    for p in sp:
        if p.kind == SupplierPayment.Kind.REFUND:
            supplier_out['refunds'] += p.amount
            continue
        supplier_out['total'] += p.amount
        supplier_out['count'] += 1
        supplier_out[p.method] += p.amount
    # still owed to suppliers (today, whatever the date range); cancelled purchases owe nothing
    purchases = Purchase.objects.exclude(status=Purchase.Status.CANCELLED).select_related('supplier').prefetch_related(
        'items', 'supplier_payments').order_by('created_at')
    owed = [{'purchase_id': pu.id, 'supplier': pu.supplier.name, 'status': pu.status, 'created_at': pu.created_at,
             'total': money(pu.total_cost), 'paid': money(pu.amount_paid), 'balance_due': money(pu.balance_due)}
            for pu in purchases if pu.balance_due > 0]

    return {
        'payments': {k: {kk: (vv if kk == 'count' else money(vv)) for kk, vv in v.items()} for k, v in by_kind.items()},
        'summary': {
            'received': money(received),
            'refunded': money(by_kind['refund']['total']),
            'net': money(net),
            'deposits_kept': total(kept, 'kept'),
            'refunds_owed': total(refunds_owed, 'refund_due'),
            'to_collect': total(to_collect, 'balance_due'),
            'awaiting_deposits': total(awaiting, 'deposit_amount'),
            'paid_to_suppliers': money(supplier_out['total'] - supplier_out['refunds']),
            'owed_to_suppliers': total(owed, 'balance_due'),
            'net_after_suppliers': money(net - supplier_out['total'] + supplier_out['refunds']),
        },
        'supplier_payments': {k: (v if k == 'count' else money(v)) for k, v in supplier_out.items()},
        'owed_to_suppliers': owed,
        'deposits_kept': kept,
        'refunds_owed': refunds_owed,
        'to_collect': to_collect,
        'awaiting_deposit': awaiting,
    }


# ---------- purchases (detail) ----------

def purchase_item_label(item):
    if item.car_model:
        m = item.car_model
        options = [option_name(getattr(item, f)) for f in PURCHASE_OPTION_FIELDS if getattr(item, f)]
        return f"{m.car.brand.name} {m.car.name} {m.year}", 'new_car', options
    if item.used_car:
        u = item.used_car
        return f"{u.car.brand.name} {u.car.name} {u.year} (used, {u.vin or u.code})", 'used_car', []
    if item.accessory:
        return item.accessory.name, 'accessory', []
    return item.description, 'other', []


def purchases_report(params):
    start, end = read_dates(params)
    items = PurchaseItem.objects.select_related(
        'purchase__supplier', 'car_model__car__brand', 'used_car__car__brand', 'accessory',
        *PURCHASE_OPTION_FIELDS)
    items = in_range(items, 'purchase__created_at', start, end)

    supplier_id = read_int(params, 'supplier')
    if supplier_id:
        items = items.filter(purchase__supplier_id=supplier_id)
    status = params.get('status')
    if status:
        items = items.filter(purchase__status=status)
    else:
        items = items.exclude(purchase__status=Purchase.Status.CANCELLED)

    rows = []
    totals = {'ordered': ZERO, 'received': ZERO, 'cancelled': ZERO}
    for item in items.order_by('-purchase__created_at', 'purchase_id', 'id'):
        label, kind, options = purchase_item_label(item)
        p = item.purchase
        totals[p.status] += item.line_total
        rows.append({'purchase_id': p.id, 'ordered_at': p.created_at, 'supplier': p.supplier.name,
                     'type': kind, 'item': label, 'options': options, 'quantity': item.quantity,
                     'unit_cost': money(item.unit_cost), 'line_total': money(item.line_total),
                     'status': p.status, 'expected_date': p.expected_date, 'received_date': p.received_date})

    return {
        'summary': {
            'purchases': len({r['purchase_id'] for r in rows}),
            'lines': len(rows),
            'ordered_total': money(totals['ordered']),
            'received_total': money(totals['received']),
            'total': money(sum(totals.values(), ZERO)),
        },
        'rows': rows,
    }


# ---------- service (maintenance) ----------

def service_report(params):
    """Jobs collected in the date range (paid and handed back). Warranty repairs are in the warranty report.
    Profit = what the customer paid - parts at cost (labour has no cost recorded)."""
    from .models import ServiceJob
    from .service import job_cost
    start, end = read_dates(params)
    jobs = in_range(ServiceJob.objects.filter(status=ServiceJob.Status.COLLECTED, is_warranty=False),
                    'collected_at', start, end)
    jobs = jobs.select_related('car__customer__user', 'car__unit__car_model__car__brand',
                               'car__used_car__car__brand').prefetch_related('lines__service_type').order_by('-collected_at')
    rows = []
    t = {'revenue': ZERO, 'parts_cost': ZERO, 'free_value': ZERO, 'free_count': 0}
    for job in jobs:
        lines = list(job.lines.all())
        free = [line for line in lines if line.free]
        parts_cost = job_cost(job)
        revenue = job.total
        free_value = sum((line.line_total for line in free), ZERO)
        t['revenue'] += revenue
        t['parts_cost'] += parts_cost
        t['free_value'] += free_value
        t['free_count'] += len(free)
        rows.append({'job_id': job.id, 'date': job.collected_at, 'customer': customer_name(job.car.customer),
                     'car': job.car.label, 'plate': job.car.plate, 'mileage': job.mileage,
                     'mechanic': job.mechanic_name,
                     'services': ', '.join(line.description for line in lines if line.kind == 'service'),
                     'free_services': len(free), 'free_value': money(free_value), 'revenue': money(revenue),
                     'parts_cost': money(parts_cost), 'profit': money(revenue - parts_cost)})
    open_jobs = ServiceJob.objects.filter(status__in=['requested', 'confirmed', 'in_progress', 'done']).count()
    return {
        'summary': {'jobs': len(rows), 'revenue': money(t['revenue']), 'parts_cost': money(t['parts_cost']),
                    'profit': money(t['revenue'] - t['parts_cost']), 'free_services': t['free_count'],
                    'free_value': money(t['free_value']), 'open_jobs': open_jobs},
        'rows': rows,
    }


# ---------- warranty ----------

def warranty_report(params):
    """Claims opened in the date range, what approved repairs cost and who pays; warranties ending soon."""
    from .models import CustomerCar, WarrantyClaim
    from .service import job_cost, today
    start, end = read_dates(params)
    claims = in_range(WarrantyClaim.objects.all(), 'created_at', start, end).select_related(
        'car__customer__user', 'car__unit__car_model__car__brand', 'supplier', 'job').prefetch_related(
        'job__lines').order_by('-created_at')
    rows = []
    t = {'open': 0, 'approved': 0, 'rejected': 0, 'shop': ZERO, 'supplier': ZERO}
    for c in claims:
        cost = job_cost(c.job) if c.job_id else None
        t[c.status] += 1
        if cost is not None and c.status == 'approved':
            t[c.covered_by] += cost
        rows.append({'claim_id': c.id, 'date': c.created_at, 'customer': customer_name(c.car.customer),
                     'car': c.car.label, 'vin': c.car.vin, 'problem': c.problem, 'status': c.status,
                     'covered_by': c.covered_by if c.status == 'approved' else None,
                     'supplier': c.supplier.name if c.supplier else None,
                     'job_id': c.job_id, 'job_status': c.job.status if c.job_id else None, 'repair_cost': money(cost)})

    now = today()
    active = CustomerCar.objects.filter(warranty_until__gte=now, warranty_void=False)
    soon = active.filter(warranty_until__lte=now + timedelta(days=60)).select_related(
        'customer__user', 'unit__car_model__car__brand').order_by('warranty_until')
    return {
        'summary': {'claims': len(rows), 'open': t['open'], 'approved': t['approved'], 'rejected': t['rejected'],
                    'cost_shop': money(t['shop']), 'cost_supplier': money(t['supplier']),
                    'active_warranties': active.count()},
        'rows': rows,
        'ending_soon': [{'car_id': c.id, 'car': c.label, 'customer': customer_name(c.customer), 'vin': c.vin,
                         'warranty_until': c.warranty_until} for c in soon],
    }


# ---------- dropdown choices for the report filters ----------

def report_options(params):
    return {
        'brands': [{'id': b.id, 'name': b.name} for b in Brand.objects.order_by('name')],
        'suppliers': [{'id': s.id, 'name': s.name} for s in Supplier.objects.order_by('name')],
        'purchase_statuses': [{'value': v, 'label': l} for v, l in Purchase.Status.choices],
    }


sales = report_view(sales_report, 'sales')
best_sellers = report_view(best_sellers_report, 'best-sellers')
stock = report_view(stock_report, 'stock')
money_flow = report_view(money_report, 'money')
purchases = report_view(purchases_report, 'purchases')
options = report_view(report_options)
service_jobs = report_view(service_report, 'service')
warranty = report_view(warranty_report, 'warranty')

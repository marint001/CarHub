"""Staff API for the POS-style purchase screen (admin React app: Buying stock -> Purchases).

  GET    staff/purchases/                  list (?status=ordered|received|cancelled, ?payment=unpaid|partly_paid|paid|refund_due,
                                           ?supplier=<id>, ?search=, ?page=)  newest first, 20 per page
  POST   staff/purchases/new/              create a whole purchase in one call (see purchasing.create_purchase)
  GET    staff/purchases/<id>/             detail: lines, totals, payments
  POST   staff/purchases/<id>/payments/    {amount, method, kind?: payment|refund, note?, paid_on?}
  DELETE staff/supplier-payments/<id>/     remove a payment typed by mistake
  GET    staff/purchase-options/           dropdown data for the screen
  GET    staff/suppliers/                  suppliers with totals (?search=, ?owing=1)
  GET    staff/suppliers/<id>/             one supplier: totals, purchases, every payment
  POST   staff/suppliers/<id>/pay/         {amount, method, note?, paid_on?}: paid to the oldest unpaid purchases first
Receive / cancel stay at staff/purchases/<id>/receive/ and /cancel/ (staff_views.py).
"""
from datetime import date
from decimal import Decimal

from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from accounts.roles import staff_can

from .models import (PURCHASE_OPTION_FIELDS, Accessory, Car, CarModel, Color, FuelType, Purchase, Supplier,
                     SupplierPayment, Transmission, UsedCar)
from .purchasing import PurchaseError, add_supplier_payment, create_purchase, pay_supplier

PAGE_SIZE = 20


def _m(value):
    return f"{value:.2f}"


def _line(item):
    if item.car_model:
        m = item.car_model
        options = [{'label': f.replace('_', ' ').capitalize(), 'value': _option_name(getattr(item, f))}
                   for f in PURCHASE_OPTION_FIELDS if getattr(item, f)]
        feats = [cf.feature.name for cf in item.features.all()]
        if feats:
            options.append({'label': 'Features', 'value': ', '.join(feats)})
        return {'kind': 'new_car', 'item': f"{m.car.brand.name} {m.car.name} {m.year}", 'options': options,
                'link': None}
    if item.used_car:
        u = item.used_car
        return {'kind': 'used_car', 'item': f"{u.car.brand.name} {u.car.name} {u.year}",
                'options': [{'label': 'VIN', 'value': u.vin}, {'label': 'Mileage', 'value': f"{u.mileage:,}"},
                            {'label': 'Selling price', 'value': _m(u.price)}, {'label': 'Status', 'value': u.get_status_display()}],
                'link': f"/admin/cars/edit/{u.id}"}
    if item.accessory:
        return {'kind': 'accessory', 'item': item.accessory.name, 'options': [], 'link': None}
    return {'kind': 'other', 'item': item.description, 'options': [], 'link': None}


def _option_name(obj):
    # CarModelEngine -> its engine, CarModelWheelPackage -> its package, ...
    for attr in ('engine', 'transmission', 'brake', 'exhaust', 'package', 'color'):
        target = getattr(obj, attr, None)
        if target is not None and not isinstance(target, CarModel):
            return str(target)
    return str(obj)


def _summary(p):
    """Short text for the list, e.g. '2 x Toyota Camry 2024, 1 used car, 5 accessories'."""
    parts, used, acc, other = [], 0, 0, 0
    for item in p.items.all():
        if item.car_model:
            parts.append(f"{item.quantity} x {item.car_model.car.name} {item.car_model.year}")
        elif item.used_car:
            used += 1
        elif item.accessory:
            acc += item.quantity
        else:
            other += 1
    if used:
        parts.append(f"{used} used car{'s' if used > 1 else ''}")
    if acc:
        parts.append(f"{acc} accessor{'ies' if acc > 1 else 'y'}")
    if other:
        parts.append(f"{other} other")
    return ', '.join(parts) or '—'


def _purchase_dict(p, detail=False):
    data = {
        'id': p.id, 'supplier': p.supplier_id, 'supplier_name': p.supplier.name, 'status': p.status,
        'status_label': p.get_status_display(), 'created_at': p.created_at, 'expected_date': p.expected_date,
        'received_date': p.received_date, 'note': p.note,
        'total': _m(p.total_cost), 'paid': _m(p.amount_paid), 'balance_due': _m(p.balance_due),
        'refund_due': _m(p.refund_due), 'payment_status': p.payment_status, 'summary': _summary(p),
    }
    if detail:
        data['lines'] = [dict(_line(i), id=i.id, quantity=i.quantity, unit_cost=_m(i.unit_cost),
                              line_total=_m(i.line_total)) for i in p.items.all()]
        data['payments'] = [{
            'id': sp.id, 'kind': sp.kind, 'kind_label': sp.get_kind_display(), 'method': sp.method,
            'method_label': sp.get_method_display(), 'amount': _m(sp.amount), 'paid_on': sp.paid_on,
            'note': sp.note, 'created_by': sp.created_by.username if sp.created_by else None,
        } for sp in p.supplier_payments.all()]
    return data


def _queryset():
    return Purchase.objects.select_related('supplier').prefetch_related(
        'supplier_payments__created_by', 'items__car_model__car__brand', 'items__used_car__car__brand',
        'items__accessory', 'items__features__feature', *[f'items__{f}' for f in PURCHASE_OPTION_FIELDS])


@api_view(['GET'])
@permission_classes([staff_can('purchases')])
def purchase_list(request):
    qs = _queryset().order_by('-created_at', '-id')
    status = request.query_params.get('status')
    if status:
        qs = qs.filter(status=status)
    supplier = request.query_params.get('supplier')
    if supplier and supplier.isdigit():
        qs = qs.filter(supplier_id=supplier)
    search = (request.query_params.get('search') or '').strip()
    if search:
        q = Q(supplier__name__icontains=search) | Q(note__icontains=search) | Q(items__description__icontains=search) \
            | Q(items__car_model__car__name__icontains=search) | Q(items__accessory__name__icontains=search) \
            | Q(items__used_car__vin__icontains=search)
        if search.isdigit():
            q |= Q(pk=int(search))
        qs = qs.filter(q).distinct()

    rows = list(qs)
    # payment status is calculated, so it is filtered here (a shop has few purchases)
    payment = request.query_params.get('payment')
    if payment:
        rows = [p for p in rows if p.payment_status == payment]
    owed_total = sum((p.balance_due for p in rows), 0)

    try:
        page = max(int(request.query_params.get('page', 1)), 1)
    except ValueError:
        page = 1
    page_rows = rows[(page - 1) * PAGE_SIZE: page * PAGE_SIZE]
    return Response({
        'count': len(rows), 'page_size': PAGE_SIZE, 'owed_total': _m(owed_total),
        'results': [_purchase_dict(p) for p in page_rows],
    })


@api_view(['GET'])
@permission_classes([staff_can('purchases')])
def purchase_detail(request, pk):
    return Response(_purchase_dict(get_object_or_404(_queryset(), pk=pk), detail=True))


@api_view(['POST'])
@permission_classes([staff_can('purchases')])
def purchase_create(request):
    try:
        purchase = create_purchase(request.data, request.user)
    except PurchaseError as e:
        return Response({'error': str(e), 'line': e.line}, status=400)
    data = _purchase_dict(_queryset().get(pk=purchase.pk), detail=True)
    data['created_used_cars'] = purchase.created_used_cars  # {line index: used car id}, for photo uploads
    return Response(data, status=201)


@api_view(['POST'])
@permission_classes([staff_can('purchases')])
def purchase_add_payment(request, pk):
    get_object_or_404(Purchase, pk=pk)
    d = request.data
    paid_on = d.get('paid_on') or None
    if paid_on:
        try:
            paid_on = date.fromisoformat(str(paid_on))
        except ValueError:
            return Response({'error': 'Date: use the date picker.'}, status=400)
    try:
        add_supplier_payment(pk, d.get('amount'), d.get('method') or 'cash', kind=d.get('kind') or 'payment',
                             note=d.get('note', ''), paid_on=paid_on, user=request.user)
    except PurchaseError as e:
        return Response({'error': str(e)}, status=400)
    return Response(_purchase_dict(_queryset().get(pk=pk), detail=True), status=201)


@api_view(['DELETE'])
@permission_classes([staff_can('purchases')])
def supplier_payment_delete(request, pk):
    sp = get_object_or_404(SupplierPayment, pk=pk)
    purchase_id = sp.purchase_id
    sp.delete()
    return Response(_purchase_dict(_queryset().get(pk=purchase_id), detail=True))


@api_view(['GET'])
@permission_classes([staff_can('purchases')])
def purchase_options(request):
    return Response({
        'suppliers': [{'id': s.id, 'label': s.name} for s in Supplier.objects.filter(is_active=True).order_by('name')],
        'car_models': [{'id': c.id, 'label': str(c), 'cost': _m(c.cost) if c.cost is not None else '', 'price': _m(c.price)}
                       for c in CarModel.objects.select_related('car__brand').order_by('car__brand__name', 'car__name', '-year')],
        'accessories': [{'id': a.id, 'label': f"{a.name}" + (f" ({a.code})" if a.code else ''),
                         'cost': _m(a.cost) if a.cost is not None else '', 'stock': a.stock_quantity,
                         'price': _m(a.price)}
                        for a in Accessory.objects.order_by('name')],
        'cars': [{'id': c.id, 'label': str(c)} for c in Car.objects.select_related('brand').order_by('brand__name', 'name')],
        'transmissions': [{'id': t.id, 'label': t.name} for t in Transmission.objects.order_by('name')],
        'colors': [{'id': c.id, 'label': c.name} for c in Color.objects.order_by('name')],
        'fuel_types': [{'value': v, 'label': l} for v, l in FuelType.choices],
        'conditions': [{'value': v, 'label': l} for v, l in UsedCar.Condition.choices],
        'methods': [{'value': v, 'label': l} for v, l in SupplierPayment.Method.choices],
    })


# ---------- suppliers ----------

def _supplier_totals(purchases):
    active = [p for p in purchases if p.status != Purchase.Status.CANCELLED]
    return {
        'purchases': len(purchases),
        'bought': _m(sum((p.total_cost for p in active), 0)),
        'paid': _m(sum((p.amount_paid for p in purchases), 0)),
        'owed': _m(sum((p.balance_due for p in purchases), 0)),
        'refund_due': _m(sum((p.refund_due for p in purchases), 0)),
        'last_purchase': max((p.created_at for p in purchases), default=None),
    }


def _supplier_info(s):
    return {'id': s.id, 'name': s.name, 'contact_name': s.contact_name, 'phone': s.phone, 'email': s.email,
            'address': s.address, 'notes': s.notes, 'is_active': s.is_active}


@api_view(['GET'])
@permission_classes([staff_can('purchases')])
def supplier_list(request):
    suppliers = Supplier.objects.prefetch_related('purchases__items', 'purchases__supplier_payments').order_by('name')
    search = (request.query_params.get('search') or '').strip()
    if search:
        suppliers = suppliers.filter(Q(name__icontains=search) | Q(contact_name__icontains=search) |
                                     Q(phone__icontains=search) | Q(email__icontains=search))
    rows = [dict(_supplier_info(s), **_supplier_totals(list(s.purchases.all()))) for s in suppliers]
    if request.query_params.get('owing'):
        rows = [r for r in rows if Decimal(r['owed']) > 0 or Decimal(r['refund_due']) > 0]
    return Response({
        'count': len(rows),
        'owed_total': _m(sum((Decimal(r['owed']) for r in rows), Decimal('0'))),
        'results': rows,
    })


@api_view(['GET'])
@permission_classes([staff_can('purchases')])
def supplier_detail(request, pk):
    s = get_object_or_404(Supplier, pk=pk)
    purchases = list(_queryset().filter(supplier=s).order_by('-created_at', '-id'))
    payments = SupplierPayment.objects.filter(purchase__supplier=s).select_related('created_by').order_by('-paid_on', '-id')
    return Response(dict(
        _supplier_info(s),
        totals=_supplier_totals(purchases),
        purchases=[_purchase_dict(p) for p in purchases],
        payments=[{
            'id': sp.id, 'purchase_id': sp.purchase_id, 'kind': sp.kind, 'kind_label': sp.get_kind_display(),
            'method': sp.method, 'method_label': sp.get_method_display(), 'amount': _m(sp.amount),
            'paid_on': sp.paid_on, 'note': sp.note, 'created_by': sp.created_by.username if sp.created_by else None,
        } for sp in payments],
    ))


@api_view(['POST'])
@permission_classes([staff_can('purchases')])
def supplier_pay(request, pk):
    get_object_or_404(Supplier, pk=pk)
    d = request.data
    paid_on = d.get('paid_on') or None
    if paid_on:
        try:
            paid_on = date.fromisoformat(str(paid_on))
        except ValueError:
            return Response({'error': 'Date: use the date picker.'}, status=400)
    try:
        rows = pay_supplier(pk, d.get('amount'), d.get('method') or 'cash', note=d.get('note', ''),
                            paid_on=paid_on, user=request.user)
    except PurchaseError as e:
        return Response({'error': str(e)}, status=400)
    return Response({'payments': len(rows), 'purchases': [r.purchase_id for r in rows]}, status=201)

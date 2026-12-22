"""Maintenance (service jobs) and warranty. Rules decided by the user (2026-12-22):
- New cars: warranty of SiteSettings.warranty_years (3) from the sale, no km limit. Used cars: no warranty.
- New and used cars: free service credits, free_regular_services (3) regular + free_big_services (1) big,
  usable any time within free_service_years (2) of the sale. Used up or expired -> paid.
- A free credit covers the service line (labour and the standard parts on its checklist). Extra parts and
  repairs are paid. Next service due = +service_interval_months or +service_interval_km, whichever first.
- A car bought elsewhere can be serviced, always paid. Paid when the customer collects the car.
- Warranty claim: staff approve or reject; approved -> a repair job the customer pays nothing for.
"""
import calendar
from datetime import date
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import F
from django.utils import timezone

from .models import (Accessory, CustomerCar, ServiceJob, ServiceJobLine, ServicePayment, ServiceType,
                     WarrantyClaim, take_accessory_stock)
from .referral import site_settings

ZERO = Decimal('0.00')
OPEN_JOB = (ServiceJob.Status.REQUESTED, ServiceJob.Status.CONFIRMED, ServiceJob.Status.IN_PROGRESS)

# allowed status changes
NEXT_STATUS = {
    'requested': ('confirmed', 'cancelled'),
    'confirmed': ('in_progress', 'cancelled'),
    'in_progress': ('done', 'cancelled'),
    'done': ('collected', 'in_progress'),
    'collected': (),
    'cancelled': (),
}


def add_months(d, months):
    month = d.month - 1 + months
    year, month = d.year + month // 12, month % 12 + 1
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))


def today():
    return timezone.localdate()


# ---------- customer cars ----------

def create_customer_cars(order):
    """Call when an order is completed: one CustomerCar per new and used car, with warranty and free credits
    frozen from today's settings. Safe to call twice."""
    s = site_settings()
    sold = today()
    free_until = add_months(sold, 12 * s.free_service_years)
    common = dict(customer=order.customer, order=order, sold_at=sold, free_service_until=free_until,
                  free_regular_total=s.free_regular_services, free_big_total=s.free_big_services,
                  next_service_date=add_months(sold, s.service_interval_months))
    for item in order.items.select_related('unit'):
        if item.unit_id and not CustomerCar.objects.filter(unit=item.unit).exists():
            CustomerCar.objects.create(unit=item.unit, vin=item.unit.vin or '', start_mileage=0, current_mileage=0,
                                       warranty_until=add_months(sold, 12 * s.warranty_years),
                                       next_service_km=s.service_interval_km, **common)
    for line in order.used_cars.select_related('used_car'):
        u = line.used_car
        if not CustomerCar.objects.filter(used_car=u).exists():
            CustomerCar.objects.create(used_car=u, vin=u.vin or '', start_mileage=u.mileage,
                                       current_mileage=u.mileage, warranty_until=None,
                                       next_service_km=u.mileage + s.service_interval_km, **common)


def credits(car, on=None):
    """Free services left, by kind. None of them after free_service_until."""
    on = on or today()
    used = {'regular': 0, 'big': 0}
    for line in (ServiceJobLine.objects.filter(job__car=car, free=True)
                 .exclude(job__status=ServiceJob.Status.CANCELLED).select_related('service_type')):
        if line.service_type and line.service_type.kind in used:
            used[line.service_type.kind] += 1
    valid = car.free_service_until is not None and on <= car.free_service_until
    return {
        'regular_left': max(car.free_regular_total - used['regular'], 0) if valid else 0,
        'big_left': max(car.free_big_total - used['big'], 0) if valid else 0,
        'regular_used': used['regular'], 'big_used': used['big'],
        'until': car.free_service_until, 'expired': not valid,
    }


def warranty_status(car, on=None):
    on = on or today()
    if car.warranty_until is None:
        return 'none'
    if car.warranty_void:
        return 'void'
    return 'active' if on <= car.warranty_until else 'expired'


# ---------- jobs ----------

def _price(raw, default):
    if raw in (None, ''):
        return default
    try:
        value = Decimal(str(raw)).quantize(Decimal('0.01'))
    except InvalidOperation:
        raise ValueError('The price must be a number.')
    if value < 0:
        raise ValueError('The price cannot be negative.')
    return value


def check_editable(job):
    if job.status in (ServiceJob.Status.COLLECTED, ServiceJob.Status.CANCELLED):
        raise ValueError('This job is closed.')


def add_line(job_id, data):
    """data: kind service|part|labour|repair, service_type, accessory, description, quantity, unit_price, use_free."""
    with transaction.atomic():
        job = ServiceJob.objects.select_for_update().select_related('car').get(pk=job_id)
        check_editable(job)
        kind = data.get('kind')
        try:
            quantity = int(data.get('quantity') or 1)
        except (TypeError, ValueError):
            raise ValueError('Quantity must be a whole number.')
        if quantity < 1:
            raise ValueError('Quantity must be at least 1.')

        if kind == 'service':
            st = ServiceType.objects.filter(pk=data.get('service_type'), is_active=True).first()
            if st is None:
                raise ValueError('Choose a service from the list.')
            line = ServiceJobLine(job=job, kind=kind, service_type=st, quantity=1,
                                  description=data.get('description') or st.name,
                                  unit_price=_price(data.get('unit_price'), st.price))
            # a free credit is used automatically if one is left, unless staff choose to charge
            use_free = data.get('use_free', True) not in (False, 'false', '0', 0)
            if use_free and not job.is_warranty and st.kind in ('regular', 'big'):
                on = job.scheduled_date or today()
                if credits(job.car, on)[f'{st.kind}_left'] > 0:
                    line.free = True
            line.save()
            return line

        if kind == 'part':
            acc = Accessory.objects.filter(pk=data.get('accessory')).first()
            if acc is None:
                raise ValueError('Choose a part from stock.')
            taken = take_accessory_stock(acc.id, quantity)  # ValueError if not enough
            return ServiceJobLine.objects.create(
                job=job, kind=kind, accessory=acc, quantity=quantity, description=data.get('description') or acc.name,
                unit_price=_price(data.get('unit_price'), acc.price), stock_taken=True, unit_cost=taken.cost)

        if kind in ('labour', 'repair'):
            description = (data.get('description') or '').strip()
            if not description:
                raise ValueError('Describe the work.')
            if data.get('unit_price') in (None, ''):
                raise ValueError('Enter the price.')
            return ServiceJobLine.objects.create(job=job, kind=kind, description=description, quantity=quantity,
                                                 unit_price=_price(data.get('unit_price'), ZERO))

        raise ValueError('Choose service, part, labour or repair.')


def _return_stock(line):
    if line.stock_taken and line.accessory_id:
        Accessory.objects.filter(pk=line.accessory_id).update(stock_quantity=F('stock_quantity') + line.quantity)
        ServiceJobLine.objects.filter(pk=line.pk).update(stock_taken=False)


def remove_line(line_id):
    with transaction.atomic():
        line = ServiceJobLine.objects.select_related('job').get(pk=line_id)
        ServiceJob.objects.select_for_update().get(pk=line.job_id)
        check_editable(line.job)
        _return_stock(line)  # a part not used goes back on the shelf
        line.delete()


def set_status(job_id, status, mileage=None):
    with transaction.atomic():
        job = ServiceJob.objects.select_for_update().select_related('car').get(pk=job_id)
        if status not in NEXT_STATUS.get(job.status, ()):
            raise ValueError(f"A {job.get_status_display().lower()} job cannot become {status.replace('_', ' ')}.")

        if mileage not in (None, ''):
            try:
                mileage = int(mileage)
            except (TypeError, ValueError):
                raise ValueError('Mileage must be a whole number of km.')
            if mileage < job.car.current_mileage:
                raise ValueError(f'Mileage cannot be lower than the last one recorded ({job.car.current_mileage} km).')
            job.mileage = mileage

        if status == ServiceJob.Status.CANCELLED:
            if job.paid > 0:
                raise ValueError('This job has payments: refund them first.')
            for line in job.lines.all():
                _return_stock(line)

        if status == ServiceJob.Status.DONE:
            if job.mileage is None:
                raise ValueError('Enter the mileage before marking the job done.')
            s = site_settings()
            car = job.car
            car.current_mileage = job.mileage
            car.next_service_date = add_months(today(), s.service_interval_months)
            car.next_service_km = job.mileage + s.service_interval_km
            car.save()
            job.done_at = timezone.now()

        if status == ServiceJob.Status.COLLECTED:
            if job.balance_due > 0:
                raise ValueError(f'{job.balance_due} is still to pay before the customer collects the car.')
            job.collected_at = timezone.now()

        job.status = status
        job.save()
        return job


def add_payment(job_id, kind, method, amount):
    if method not in ('cash', 'qr_code', 'card'):
        raise ValueError('Choose cash, qr_code or card.')
    try:
        amount = Decimal(str(amount)).quantize(Decimal('0.01'))
    except InvalidOperation:
        raise ValueError('Enter an amount.')
    if amount <= 0:
        raise ValueError('Enter an amount greater than 0.')
    with transaction.atomic():
        job = ServiceJob.objects.select_for_update().get(pk=job_id)
        if job.status == ServiceJob.Status.CANCELLED:
            raise ValueError('This job is cancelled.')
        if kind == 'payment':
            if amount > job.balance_due:
                raise ValueError(f'Only {job.balance_due} is left to pay.')
        elif kind == 'refund':
            if amount > job.paid:
                raise ValueError(f'Only {job.paid} was paid.')
        else:
            raise ValueError('Choose payment or refund.')
        return ServicePayment.objects.create(job=job, kind=kind, method=method, amount=amount)


def book(customer, car_id, requested_date=None, note='', staff_user=None):
    """Customer (website) or staff: ask for a service. A customer can only book their own car."""
    car = CustomerCar.objects.filter(pk=car_id, customer=customer).first()
    if car is None:
        raise ValueError('Choose one of your cars.')
    if requested_date and requested_date < today():
        raise ValueError('The date cannot be in the past.')
    if car.jobs.filter(status__in=OPEN_JOB).exists():
        raise ValueError('This car already has a service booked.')
    status = ServiceJob.Status.CONFIRMED if staff_user else ServiceJob.Status.REQUESTED
    return ServiceJob.objects.create(car=car, requested_date=requested_date,
                                     scheduled_date=requested_date if staff_user else None,
                                     customer_note=note or '', created_by=staff_user, status=status)


# ---------- warranty ----------

def open_claim(car, problem, staff_user):
    state = warranty_status(car)
    if state != 'active':
        raise ValueError({'none': 'This car has no warranty.', 'void': 'This car\'s warranty is void.',
                          'expired': f'The warranty ended on {car.warranty_until}.'}[state])
    if not (problem or '').strip():
        raise ValueError('Describe the problem.')
    return WarrantyClaim.objects.create(car=car, problem=problem.strip(), created_by=staff_user)


def decide_claim(claim_id, approve, note='', covered_by='shop', supplier=None, staff_user=None):
    """Approve -> a repair job the customer does not pay for (lines = what it costs the shop). Reject -> closed."""
    with transaction.atomic():
        claim = WarrantyClaim.objects.select_for_update().select_related('car').get(pk=claim_id)
        if claim.status != WarrantyClaim.Status.OPEN:
            raise ValueError('This claim is already decided.')
        claim.decision_note = note or ''
        claim.decided_at = timezone.now()
        if approve:
            if covered_by not in ('shop', 'supplier'):
                raise ValueError('Covered by must be shop or supplier.')
            claim.status = WarrantyClaim.Status.APPROVED
            claim.covered_by = covered_by
            claim.supplier = supplier if covered_by == 'supplier' else None
            claim.job = ServiceJob.objects.create(car=claim.car, status=ServiceJob.Status.CONFIRMED, is_warranty=True,
                                                  customer_note=f'Warranty repair: {claim.problem}',
                                                  created_by=staff_user)
        else:
            claim.status = WarrantyClaim.Status.REJECTED
        claim.save()
        return claim


def job_cost(job):
    """What the job cost the shop: parts at cost; labour, repairs and services at their price
    (for a warranty job those prices are the value of the free repair)."""
    total = ZERO
    for line in job.lines.all():
        if line.kind == 'part':
            total += (line.unit_cost or ZERO) * line.quantity
        elif job.is_warranty:
            total += line.line_total
    return total

"""Cancel an order and work out the refund. One place for every rule, used by the customer API,
the admin React app (staff API) and Django admin.

Rules (decided by the user 2026-12-22):
- Only orders that are not finished can be cancelled: pending deposit, reserved, ready for pickup.
  Completed, expired and already cancelled orders cannot.
- Customer cancels: the shop keeps up to the deposit, everything above it is refunded.
  Nothing was paid yet (pending deposit) -> nothing is kept or refunded.
- Shop cancels: everything the customer paid is refunded. A reason is required and shown to the customer.
- Refunds are recorded later as normal 'refund' payments (partial allowed), never more than refund_due.
- Cars from stock go back to available; a factory 'on order' car stays on order with no customer
  (when the purchase arrives it becomes normal stock; staff can delete it on the Car Units page if the
  factory order was never placed). Used cars go back on sale, accessories back to stock (Order.save),
  the delivery is cancelled, an unpaid commission is deleted (Order.save).
"""
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from .models import CarUnit, Delivery, Order

CANCELLABLE = (Order.Status.PENDING_DEPOSIT, Order.Status.RESERVED, Order.Status.READY_FOR_PICKUP)
ZERO = Decimal('0.00')


def amounts(order, by):
    """What the shop keeps and refunds if `order` is cancelled now by 'customer' or 'shop'."""
    paid = Decimal(order.paid_amount)
    if by == 'customer' and order.status != Order.Status.PENDING_DEPOSIT:
        kept = min(paid, order.deposit_amount)
    else:
        kept = ZERO
    kept = max(kept, ZERO)
    return {'paid': paid, 'kept': kept, 'refund': max(paid - kept, ZERO)}


def preview(order, by):
    """For the cancel button: can it be cancelled, and what happens to the money."""
    if order.status not in CANCELLABLE:
        return {'can_cancel': False, 'message': f'This order is {order.get_status_display().lower()}, so it cannot be cancelled.'}
    a = amounts(order, by)
    if a['paid'] <= 0:
        message = 'Nothing has been paid, so there is nothing to refund.'
    elif by == 'customer':
        message = (f"The deposit of {a['kept']} is kept by the shop."
                   + (f" {a['refund']} will be refunded." if a['refund'] > 0 else ' Nothing is refunded.'))
    else:
        message = f"Everything paid ({a['paid']}) will be refunded."
    return {'can_cancel': True, 'by': by, 'paid': str(a['paid']), 'kept': str(a['kept']),
            'refund': str(a['refund']), 'message': message}


def _release_cars(order):
    """Units leave the order. A reserved stock car goes back on sale unless another order holds it;
    an 'on order' car stays on order with no customer (see receive_purchase)."""
    for item in order.items.select_related('unit'):
        unit = item.unit
        if not unit:
            continue
        item.unit = None
        item.save(update_fields=['unit'])
        if unit.status == CarUnit.Status.RESERVED and not unit.order_items.exists():
            unit.status = CarUnit.Status.AVAILABLE
            unit.save(update_fields=['status', 'updated_at'])


def cancel_order(order_id, by, reason='', user=None):
    """by = 'customer' or 'shop'. Raises ValueError with a message staff/customers can read."""
    if by not in ('customer', 'shop'):
        raise ValueError("Choose who cancels: 'customer' or 'shop'.")
    reason = (reason or '').strip()
    if by == 'shop' and not reason:
        raise ValueError('Give a reason: the customer will see it.')

    # an overdue unpaid order is expired, not cancelled (checked before the block so 'expired' is kept)
    from .deposit import expire_if_overdue
    if expire_if_overdue(Order.objects.get(pk=order_id)):
        raise ValueError('This order has already expired (deposit not paid in time).')

    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)
        if order.status not in CANCELLABLE:
            raise ValueError(f'This order is {order.get_status_display().lower()}, so it cannot be cancelled.')

        a = amounts(order, by)
        _release_cars(order)
        Delivery.objects.filter(order=order).exclude(status=Delivery.Status.DELIVERED) \
            .update(status=Delivery.Status.CANCELLED)

        order.status = Order.Status.CANCELLED_BY_CUSTOMER if by == 'customer' else Order.Status.CANCELLED_BY_SHOP
        order.kept_amount = a['kept']
        order.cancel_reason = reason[:300]
        order.cancelled_at = timezone.now()
        order.cancelled_by = user
        order.save()   # returns accessories and used cars, deletes the unpaid commission
    return order

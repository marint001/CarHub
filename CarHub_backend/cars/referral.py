"""Referral codes and commission. Rules decided by the user (2026-12-22):
- Every account (customer or staff) has one random code. A buyer types a code at place order.
- Someone else's code: the buyer gets SiteSettings.referral_discount_percent off the cars (new and used, not
  accessories or delivery); the code's owner earns referral_commission_percent of the cars' price after that
  discount, when the order is completed (paid in full). The same code can be used on any number of orders.
- The buyer's own code: own_code_discount_percent off, nobody earns a commission.
- Percentages are frozen on the order when it is placed. A cancelled order earns nothing.
"""
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from .models import Commission, ReferralCode, SiteSettings

ZERO = Decimal('0.00')
CENT = Decimal('0.01')


def site_settings():
    """The settings row, or the defaults if none was saved yet (a fresh install). Percentages are always Decimal:
    an unsaved row holds the model defaults as float/int, and Decimal * float fails."""
    row = SiteSettings.objects.first() or SiteSettings()
    for field in ('deposit_percent', 'referral_discount_percent', 'own_code_discount_percent',
                  'referral_commission_percent'):
        setattr(row, field, Decimal(str(getattr(row, field))))
    return row


@dataclass
class Referral:
    code: str
    referrer: object          # User, or None for the buyer's own code
    discount_percent: Decimal
    commission_percent: Decimal

    @property
    def own_code(self):
        return self.referrer is None


def resolve_referral(user, raw_code):
    """None if no code was given. Raises ValueError with a message for the customer if the code is unknown."""
    code = (raw_code or '').strip().upper()
    if not code:
        return None
    row = ReferralCode.objects.select_related('user').filter(code=code).first()
    if row is None:
        raise ValueError(f"Referral code '{code}' does not exist.")
    s = site_settings()
    if row.user_id == user.id:
        return Referral(code, None, s.own_code_discount_percent, ZERO)
    return Referral(code, row.user, s.referral_discount_percent, s.referral_commission_percent)


def percent_of(amount, percent):
    return (Decimal(amount) * Decimal(percent) / 100).quantize(CENT, rounding=ROUND_HALF_UP)


def cars_total(order):
    """Price of the order's new and used cars (what the discount and commission are calculated on)."""
    return (sum((i.price for i in order.items.all()), ZERO)
            + sum((u.price for u in order.used_cars.all()), ZERO))


def create_commission(order):
    """Call when the order is completed. Does nothing without a referrer, or if it already exists."""
    if order.referrer_id is None or not order.commission_percent:
        return None
    if Commission.objects.filter(order=order).exists():
        return None
    base = cars_total(order) - order.discount_amount
    return Commission.objects.create(order=order, referrer_id=order.referrer_id, base_amount=base,
                                     percent=order.commission_percent,
                                     amount=percent_of(base, order.commission_percent))

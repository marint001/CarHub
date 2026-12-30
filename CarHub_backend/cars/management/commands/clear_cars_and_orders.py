"""Empty the shop before real use: delete every new car, used car, car in stock and order.

  python manage.py clear_cars_and_orders            only shows what would be deleted
  python manage.py clear_cars_and_orders --confirm  really deletes (back up the database first!)

Kept: brands, car names, car parts (engines, colors, wheels...), features, accessories, suppliers, users, settings.
"""
from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Q

from accounts.models import CustomerProfile
from cars.models import (
    Accessory, Brake, Brand, Car, CarModel, CarUnit, CartItem, CartUsedCar, Color, Commission, CustomerCar, Engine,
    Exhaust, Feature, FeatureCategory, Order, Payment, Purchase, ServiceJob, ServicePayment, Supplier,
    SupplierPayment, Transmission, UsedCar, WarrantyClaim, WheelPackage,
)

KEPT = (Brand, Car, Engine, Transmission, Brake, Exhaust, Color, WheelPackage, FeatureCategory, Feature,
        Accessory, Supplier, CustomerProfile)


def rows_to_delete():
    """(label, queryset) in the order the database accepts: a row goes before the row it points to."""
    # cars customers bought here; a car bought elsewhere (service only) has none of the three and is kept
    sold = list(CustomerCar.objects.filter(
        Q(unit__isnull=False) | Q(used_car__isnull=False) | Q(order__isnull=False)).values_list('pk', flat=True))
    # purchases with at least one car on them; purchases of only accessories are kept
    bought = list(Purchase.objects.filter(
        Q(items__car_model__isnull=False) | Q(items__used_car__isnull=False)).values_list('pk', flat=True).distinct())
    return [
        ('Warranty claims (cars sold here)', WarrantyClaim.objects.filter(car__in=sold)),
        ('Service payments (cars sold here)', ServicePayment.objects.filter(job__car__in=sold)),
        ('Service jobs (cars sold here)', ServiceJob.objects.filter(car__in=sold)),
        ('Customer cars (sold here)', CustomerCar.objects.filter(pk__in=sold)),
        ('Commissions', Commission.objects.all()),
        ('Order payments', Payment.objects.all()),
        ('Orders', Order.objects.all()),
        ('Supplier payments (purchases with cars)', SupplierPayment.objects.filter(purchase__in=bought)),
        ('Purchases with cars', Purchase.objects.filter(pk__in=bought)),
        ('New cars in carts', CartItem.objects.all()),
        ('Used cars in carts', CartUsedCar.objects.all()),
        ('Cars in stock', CarUnit.objects.all()),
        ('Used cars', UsedCar.objects.all()),
        ('New cars', CarModel.objects.all()),
    ]


class Command(BaseCommand):
    help = 'Delete all new cars, used cars, stock and orders. Shows a preview unless --confirm is given.'

    def add_arguments(self, parser):
        parser.add_argument('--confirm', action='store_true', help='Really delete. Cannot be undone.')

    def handle(self, *args, confirm=False, **options):
        # atomic: if one step fails, nothing is deleted
        with transaction.atomic():
            self.stdout.write('DELETING:' if confirm else 'WOULD DELETE:')
            for label, rows in rows_to_delete():
                self.stdout.write(f'  {rows.count():>6}  {label}')
                if confirm:
                    rows.delete()
        self.stdout.write('KEPT:')
        for model in KEPT:
            self.stdout.write(f'  {model.objects.count():>6}  {model._meta.verbose_name_plural}')
        if confirm:
            self.stdout.write(self.style.SUCCESS('Done.'))
        else:
            self.stdout.write(self.style.WARNING(
                'Preview only, nothing was deleted. Back up the database, then add --confirm.'))

from decimal import Decimal
from io import StringIO

from django.contrib.auth.models import User
from django.core.management import call_command

from accounts.models import CustomerProfile
from .models import (Accessory, Brand, Car, CarModel, CarUnit, Commission, CustomerCar, Order, Payment, Purchase,
                     PurchaseItem, ServiceJob, ServicePayment, Supplier, SupplierPayment, Transmission, UsedCar,
                     WarrantyClaim)
from .tests_service import ServiceBase


class ClearCarsAndOrdersTests(ServiceBase):
    def setUp(self):
        super().setUp()   # a completed order with one new and one used car
        order = Order.objects.get()
        Commission.objects.create(order=order, referrer=self.staff, percent=1, base_amount=1000, amount=10)
        job = ServiceJob.objects.create(car=self.new_car)
        ServicePayment.objects.create(job=job, amount=5, method='cash')
        WarrantyClaim.objects.create(car=self.new_car, problem='Noise', job=job)
        supplier = Supplier.objects.create(name='Clear test supplier')
        self.car_purchase = Purchase.objects.create(supplier=supplier)
        PurchaseItem.objects.create(purchase=self.car_purchase, car_model=self.car_model, quantity=1, unit_cost=100)
        PurchaseItem.objects.create(purchase=self.car_purchase, used_car=self.used, quantity=1, unit_cost=100)
        SupplierPayment.objects.create(purchase=self.car_purchase, amount=50, method='cash')
        self.oil_purchase = Purchase.objects.create(supplier=supplier)
        PurchaseItem.objects.create(purchase=self.oil_purchase, accessory=self.oil, quantity=1, unit_cost=Decimal('12'))
        # a car bought elsewhere that only comes for service
        self.outside = CustomerCar.objects.create(customer=self.new_car.customer)

    def run_command(self, **options):
        out = StringIO()
        call_command('clear_cars_and_orders', stdout=out, **options)
        return out.getvalue()

    def test_preview_deletes_nothing(self):
        self.assertIn('nothing was deleted', self.run_command())
        self.assertTrue(Order.objects.exists() and CarModel.objects.exists() and UsedCar.objects.exists())

    def test_confirm_deletes_cars_and_orders_but_keeps_the_building_pieces(self):
        keep = (Brand, Car, Transmission, Accessory, Supplier, User, CustomerProfile)
        before = [m.objects.count() for m in keep]
        stock = Accessory.objects.get(pk=self.oil.pk).stock_quantity
        self.run_command(confirm=True)
        for model in (Order, Payment, Commission, CarUnit, UsedCar, CarModel, WarrantyClaim, ServiceJob, SupplierPayment):
            self.assertEqual(model.objects.count(), 0, model.__name__)
        self.assertEqual([m.objects.count() for m in keep], before)
        self.assertEqual(Accessory.objects.get(pk=self.oil.pk).stock_quantity, stock)
        self.assertEqual(list(Purchase.objects.all()), [self.oil_purchase])
        self.assertEqual(list(CustomerCar.objects.all()), [self.outside])

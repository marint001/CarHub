from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import CustomerProfile
from .models import (Accessory, AccessoryCompatibility, Brand, Car, CarModel, CarModelColor, CarUnit, Color,
                     Order, Purchase, PurchaseItem, Supplier, Transmission, UsedCar)
from .purchasing import receive_purchase


class Base(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user('buyer', password='x')
        self.customer = CustomerProfile.objects.create(user=self.user)
        self.staff = User.objects.create_user('staff', password='x', is_staff=True, is_superuser=True)
        brand = Brand.objects.create(name='Toyota')
        self.car = Car.objects.create(brand=brand, name='Corolla')
        self.car_model = CarModel.objects.create(car=self.car, year=2025, price=Decimal('20000'))
        self.mats = Accessory.objects.create(name='Floor mats', price=Decimal('50'), stock_quantity=3)
        AccessoryCompatibility.objects.create(accessory=self.mats, car=self.car, year=2025)
        self.spoiler = Accessory.objects.create(name='Spoiler', price=Decimal('300'), stock_quantity=1)

    def add(self, accessory, quantity=1):
        return self.client.post('/api/cars/cart/accessories/add/',
                                {'accessory_id': accessory.id, 'quantity': quantity}, format='json')


class PurchaseTests(Base):
    def test_receive_creates_units_with_options_and_adds_accessory_stock(self):
        red = CarModelColor.objects.create(car_model=self.car_model, color=Color.objects.create(name='Red'), price=0)
        purchase = Purchase.objects.create(supplier=Supplier.objects.create(name='Factory'))
        PurchaseItem.objects.create(purchase=purchase, car_model=self.car_model, color=red, quantity=2, unit_cost=15000)
        PurchaseItem.objects.create(purchase=purchase, accessory=self.mats, quantity=5, unit_cost=20)

        receive_purchase(purchase.id)

        units = CarUnit.objects.filter(car_model=self.car_model)
        self.assertEqual(units.count(), 2)
        self.assertTrue(all(u.status == 'available' and u.color_id == red.id for u in units))
        self.mats.refresh_from_db()
        self.assertEqual(self.mats.stock_quantity, 8)
        with self.assertRaises(ValueError):
            receive_purchase(purchase.id)  # twice is refused

    def test_receive_makes_incoming_used_car_available(self):
        used = UsedCar.objects.create(car=self.car, year=2018, mileage=1000, condition='good',
                                      price=9000, cost=7000, vin='1HGCM82633A004352', status='incoming',
                                      transmission=Transmission.objects.create(name='Auto'), fuel_type='petrol',
                                      exterior_color=Color.objects.create(name='Grey'))
        purchase = Purchase.objects.create(supplier=Supplier.objects.create(name='Auction'))
        PurchaseItem.objects.create(purchase=purchase, used_car=used, quantity=1, unit_cost=7000)
        receive_purchase(purchase.id)
        used.refresh_from_db()
        self.assertEqual(used.status, 'available')

    def test_staff_receive_endpoint(self):
        purchase = Purchase.objects.create(supplier=Supplier.objects.create(name='S'))
        PurchaseItem.objects.create(purchase=purchase, accessory=self.mats, quantity=1, unit_cost=1)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.post(f'/api/cars/staff/purchases/{purchase.id}/receive/').status_code, 403)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.post(f'/api/cars/staff/purchases/{purchase.id}/receive/').status_code, 200)


class AccessorySaleTests(Base):
    def test_compatible_filter(self):
        r = self.client.get(f'/api/cars/accessories/?car_model={self.car_model.id}')
        self.assertEqual([a['name'] for a in r.data['results']], ['Floor mats'])

    def test_cart_refuses_more_than_stock(self):
        self.client.force_authenticate(self.user)
        self.assertEqual(self.add(self.spoiler, 1).status_code, 201)
        self.assertEqual(self.add(self.spoiler, 1).status_code, 400)  # would make 2, only 1 exists

    def place(self, **body):
        r = self.client.post('/api/cars/orders/place/', body, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return Order.objects.get(pk=r.data['order_id'])

    def pay(self, order):
        return self.client.post(f'/api/cars/orders/{order.id}/pay-deposit/', {'method': 'card'}, format='json')

    def stock(self, accessory):
        accessory.refresh_from_db()
        return accessory.stock_quantity

    def test_stock_goes_down_only_when_deposit_is_paid(self):
        self.client.force_authenticate(self.user)
        self.add(self.mats, 2)
        order = self.place()
        self.assertEqual(order.total_price, Decimal('100'))
        self.assertEqual(order.deposit_amount, Decimal('10.00'))
        self.assertEqual(self.stock(self.mats), 3)  # placing does not take stock
        self.assertEqual(self.pay(order).status_code, 200)
        self.assertEqual(self.stock(self.mats), 1)
        detail = self.client.get(f'/api/cars/orders/{order.id}/')
        self.assertEqual(detail.data['accessories'][0]['quantity'], 2)

    def test_place_order_refused_when_out_of_stock(self):
        self.client.force_authenticate(self.user)
        self.add(self.spoiler, 1)
        Accessory.objects.filter(pk=self.spoiler.pk).update(stock_quantity=0)
        r = self.client.post('/api/cars/orders/place/')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Order.objects.count(), 0)

    def test_first_to_pay_gets_the_last_one(self):
        self.client.force_authenticate(self.user)
        self.add(self.spoiler, 1)
        first = self.place()
        self.add(self.spoiler, 1)
        second = self.place()  # allowed: placing does not hold stock
        self.assertEqual(self.pay(first).status_code, 200)
        r = self.pay(second)
        self.assertEqual(r.status_code, 400)
        second.refresh_from_db()
        self.assertEqual(second.status, 'pending_deposit')
        self.assertEqual(second.payments.count(), 0)  # nothing recorded

    def test_cancel_returns_stock_once_and_unpaid_expiry_changes_nothing(self):
        self.client.force_authenticate(self.user)
        self.add(self.mats, 2)
        order = self.place()
        self.pay(order)
        order.refresh_from_db()
        order.status = Order.Status.CANCELLED_BY_SHOP
        order.save()
        order.save()  # saving again must not add stock twice
        self.assertEqual(self.stock(self.mats), 3)

        self.add(self.mats, 1)
        unpaid = self.place()
        Order.objects.filter(pk=unpaid.pk).update(created_at=timezone.now() - timedelta(days=8))
        self.client.get(f'/api/cars/orders/{unpaid.id}/')  # viewing runs the expiry check
        unpaid.refresh_from_db()
        self.assertEqual(unpaid.status, 'expired')
        self.assertEqual(self.stock(self.mats), 3)  # never taken, so nothing to return

    def test_staff_cash_deposit_takes_stock(self):
        self.client.force_authenticate(self.user)
        self.add(self.mats, 1)
        order = self.place()
        self.client.force_authenticate(self.staff)
        r = self.client.post(f'/api/cars/staff/orders/{order.id}/payments/',
                             {'kind': 'deposit', 'method': 'cash', 'amount': '5'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        order.refresh_from_db()
        self.assertEqual(order.status, 'reserved')
        self.assertEqual(self.stock(self.mats), 2)


class DeliveryTests(Base):
    def test_delivery_requested_fee_later_and_balance(self):
        self.client.force_authenticate(self.user)
        self.add(self.mats, 1)
        self.assertEqual(self.client.post('/api/cars/orders/place/', {'delivery': True}, format='json').status_code, 400)
        r = self.client.post('/api/cars/orders/place/',
                             {'delivery': True, 'delivery_address': 'St 271, Phnom Penh', 'delivery_phone': '012345678'},
                             format='json')
        order_id = r.data['order_id']
        detail = self.client.get(f'/api/cars/orders/{order_id}/').data
        self.assertEqual(detail['delivery']['status'], 'requested')
        self.assertIsNone(detail['delivery']['fee'])
        self.assertIn('confirmed by our staff', detail['delivery']['fee_note'])
        self.assertEqual(Decimal(detail['balance_due']), Decimal('50'))

        order = Order.objects.get(pk=order_id)
        order.delivery.fee = Decimal('25')
        order.delivery.status = 'delivered'
        order.delivery.save()
        detail = self.client.get(f'/api/cars/orders/{order_id}/').data
        self.assertIsNone(detail['delivery']['fee_note'])
        self.assertIsNotNone(detail['delivery']['delivered_at'])
        self.assertEqual(Decimal(detail['balance_due']), Decimal('75'))


class FinalPaymentTests(Base):
    def order_with_car(self, in_stock=True, **place_body):
        if in_stock:
            CarUnit.objects.create(car_model=self.car_model, status='available', source='lot')
        self.client.force_authenticate(self.user)
        r = self.client.post('/api/cars/cart/add/', {'car_model_id': self.car_model.id, 'quantity': 1}, format='json')
        self.assertIn(r.status_code, (200, 201), r.data)
        r = self.client.post('/api/cars/orders/place/', place_body, format='json')
        order = Order.objects.get(pk=r.data['order_id'])
        self.assertEqual(self.client.post(f'/api/cars/orders/{order.id}/pay-deposit/', {'method': 'qr_code'},
                                          format='json').status_code, 200)
        self.client.force_authenticate(self.staff)
        return order

    def final(self, order, amount):
        return self.client.post(f'/api/cars/staff/orders/{order.id}/payments/',
                                {'kind': 'final', 'method': 'cash', 'amount': str(amount)}, format='json')

    def test_part_payment_then_full_payment_completes_and_sells(self):
        order = self.order_with_car()                       # 20000 total, 2000 deposit paid
        self.assertEqual(self.final(order, 30000).status_code, 400)   # more than is owed
        self.assertEqual(self.final(order, 8000).status_code, 201)
        order.refresh_from_db()
        self.assertEqual(order.status, 'reserved')          # 10000 still to pay
        self.assertEqual(self.final(order, 10000).status_code, 201)
        order.refresh_from_db()
        self.assertEqual(order.status, 'completed')
        self.assertEqual(order.items.first().unit.status, 'sold')

    def test_needs_delivery_fee_first(self):
        order = self.order_with_car(delivery=True, delivery_address='Phnom Penh')
        r = self.final(order, 18000)
        self.assertEqual(r.status_code, 400)
        self.assertIn('delivery fee', r.data['kind'])
        order.delivery.fee = Decimal('40')
        order.delivery.save()
        self.assertEqual(self.final(order, 18040).status_code, 201)
        order.refresh_from_db()
        self.assertEqual(order.status, 'completed')
        self.assertEqual(order.delivery.status, 'requested')  # delivery is tracked separately

    def test_car_still_on_order_cannot_be_paid_off(self):
        order = self.order_with_car(in_stock=False)
        r = self.final(order, 18000)
        self.assertEqual(r.status_code, 400)
        self.assertIn('not arrived', r.data['kind'])

    def test_staff_can_filter_orders_by_delivery(self):
        self.order_with_car(delivery=True, delivery_address='Phnom Penh')
        self.assertEqual(self.client.get('/api/cars/staff/orders/?delivery=requested').data['count'], 1)
        self.assertEqual(self.client.get('/api/cars/staff/orders/?delivery=pickup').data['count'], 0)

from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import User
from django.utils import timezone

from accounts.models import CustomerProfile
from .models import (Brand, CarModelEngine, CarUnit, Color, Engine, Order, Purchase, PurchaseItem, Supplier,
                     Transmission, UsedCar)
from .purchasing import receive_purchase
from .tests import Base


class UsedCarBase(Base):
    def setUp(self):
        super().setUp()
        self.used = UsedCar.objects.create(car=self.car, year=2018, mileage=50000, condition='good',
                                           price=Decimal('9000'), cost=Decimal('7000'), vin='1HGCM82633A004352',
                                           transmission=Transmission.objects.create(name='Auto'), fuel_type='petrol',
                                           exterior_color=Color.objects.create(name='Grey'))
        self.other = User.objects.create_user('other', password='x')
        CustomerProfile.objects.create(user=self.other)

    def add_used(self, user=None):
        self.client.force_authenticate(user or self.user)
        return self.client.post('/api/cars/cart/used-cars/add/', {'used_car_id': self.used.id}, format='json')

    def place(self, user=None, **body):
        self.client.force_authenticate(user or self.user)
        r = self.client.post('/api/cars/orders/place/', body, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return Order.objects.get(pk=r.data['order_id'])

    def pay(self, order, user=None):
        self.client.force_authenticate(user or self.user)
        return self.client.post(f'/api/cars/orders/{order.id}/pay-deposit/', {'method': 'card'}, format='json')

    def used_status(self):
        self.used.refresh_from_db()
        return self.used.status


class UsedCarOrderTests(UsedCarBase):
    def test_cart_place_and_deposit_reserves_the_car(self):
        self.assertEqual(self.add_used().status_code, 201)
        self.assertEqual(self.add_used().status_code, 400)  # already in the cart
        cart = self.client.get('/api/cars/cart/').data
        self.assertEqual(len(cart['used_cars']), 1)
        self.assertEqual(Decimal(cart['cart_total']), Decimal('9000'))

        order = self.place()
        self.assertEqual(order.total_price, Decimal('9000'))
        self.assertEqual(order.deposit_amount, Decimal('900.00'))
        self.assertEqual(self.used_status(), 'available')  # placing does not hold the car
        self.assertEqual(self.pay(order).status_code, 200)
        self.assertEqual(self.used_status(), 'reserved')
        detail = self.client.get(f'/api/cars/orders/{order.id}/').data
        self.assertEqual(detail['used_cars'][0]['car'], 'Toyota Corolla 2018')

    def test_first_to_pay_gets_the_car(self):
        self.add_used()
        mine = self.place()
        self.add_used(self.other)
        theirs = self.place(self.other)           # allowed: nobody holds it yet
        self.assertEqual(self.pay(mine).status_code, 200)
        r = self.pay(theirs, self.other)
        self.assertEqual(r.status_code, 400)
        self.assertIn('no longer available', r.data['error'])
        self.assertEqual(theirs.payments.count(), 0)
        # and it can no longer be added or ordered
        self.assertEqual(self.add_used(self.other).status_code, 404)

    def test_place_order_refused_when_someone_else_reserved_it(self):
        self.add_used(self.other)
        self.add_used()
        self.pay(self.place())
        self.client.force_authenticate(self.other)
        r = self.client.post('/api/cars/orders/place/')
        self.assertEqual(r.status_code, 400)
        self.assertIn('no longer available', r.data['error'])

    def test_cancel_gives_the_car_back_and_completion_sells_it(self):
        self.add_used()
        order = self.place()
        self.pay(order)
        order.refresh_from_db()
        order.status = Order.Status.CANCELLED_BY_SHOP
        order.save()
        self.assertEqual(self.used_status(), 'available')

        self.add_used()
        order = self.place()
        self.pay(order)
        self.client.force_authenticate(self.staff)
        r = self.client.post(f'/api/cars/staff/orders/{order.id}/payments/',
                             {'kind': 'final', 'method': 'cash', 'amount': '8100'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['used_cars'][0]['status'], 'sold')
        order.refresh_from_db()
        self.assertEqual(order.status, 'completed')
        self.assertEqual(self.used_status(), 'sold')


class ReportTests(UsedCarBase):
    """One completed order: new car 21500 (base 20000 + engine 1500, cost 16000), used car 9000 (cost 7000),
    2 floor mats at 50 (cost 20 each at the time of sale) and a delivery fee of 100."""

    def setUp(self):
        super().setUp()
        self.weathertech = Brand.objects.create(name='WeatherTech')
        self.mats.brand = self.weathertech
        self.mats.save()
        self.car_model.cost = Decimal('15000')  # fallback only; the unit's own cost wins
        self.car_model.save()
        engine = Engine.objects.create(fuel_type='petrol', engine_type='1.8L', horsepower=140)
        self.engine = CarModelEngine.objects.create(car_model=self.car_model, engine=engine, price=Decimal('1500'))

        self.supplier = Supplier.objects.create(name='Toyota Motor')
        purchase = Purchase.objects.create(supplier=self.supplier)
        PurchaseItem.objects.create(purchase=purchase, car_model=self.car_model, engine=self.engine,
                                    quantity=1, unit_cost=Decimal('16000'))
        PurchaseItem.objects.create(purchase=purchase, accessory=self.mats, quantity=5, unit_cost=Decimal('20'))
        receive_purchase(purchase.id)                      # mats: 3 + 5 = 8 in stock, cost 20

        self.client.force_authenticate(self.user)
        r = self.client.post('/api/cars/cart/add/', {'car_model_id': self.car_model.id, 'quantity': 1}, format='json')
        self.assertIn(r.status_code, (200, 201), r.data)
        self.add(self.mats, 2)
        self.add_used()
        self.order = self.place(delivery=True, delivery_address='Phnom Penh')
        self.assertEqual(self.order.total_price, Decimal('30600'))
        self.assertEqual(self.pay(self.order).status_code, 200)   # deposit 3060 by card

        # a later, dearer purchase must not change the profit of the sale above
        later = Purchase.objects.create(supplier=Supplier.objects.create(name='Parts Co'))
        PurchaseItem.objects.create(purchase=later, accessory=self.mats, quantity=1, unit_cost=Decimal('30'))
        receive_purchase(later.id)                         # mats: 8 - 2 + 1 = 7, cost now 30

        self.order.delivery.fee = Decimal('100')
        self.order.delivery.save()
        self.client.force_authenticate(self.staff)
        r = self.client.post(f'/api/cars/staff/orders/{self.order.id}/payments/',
                             {'kind': 'final', 'method': 'cash', 'amount': '27640'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, 'completed')

    def get(self, path, **params):
        r = self.client.get(f'/api/cars/staff/reports/{path}/', params)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        return r.data

    def test_staff_only(self):
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get('/api/cars/staff/reports/sales/').status_code, 403)

    def test_sales_rows_profit_and_breakdown(self):
        data = self.get('sales')
        rows = {r['type']: r for r in data['rows']}
        car = rows['new_car']
        self.assertEqual((car['revenue'], car['cost'], car['profit'], car['cost_source']),
                         ('21500.00', '16000.00', '5500.00', 'unit'))
        self.assertEqual([(p['part'], p['price']) for p in car['breakdown']],
                         [('Base price', '20000.00'), ('Engine', '1500.00')])
        self.assertEqual((rows['used_car']['profit'], rows['used_car']['cost']), ('2000.00', '7000.00'))
        mats = rows['accessory']
        self.assertEqual((mats['brand'], mats['quantity'], mats['cost'], mats['profit'], mats['cost_source']),
                         ('WeatherTech', 2, '40.00', '60.00', 'at_sale'))
        self.assertEqual(rows['delivery']['profit'], '100.00')
        s = data['summary']
        self.assertEqual((s['orders'], s['revenue'], s['cost'], s['profit']), (1, '30700.00', '23040.00', '7660.00'))

    def test_sales_filters(self):
        toyota = self.car.brand_id
        self.assertEqual({r['type'] for r in self.get('sales', brand=toyota)['rows']}, {'new_car', 'used_car'})
        self.assertEqual([r['item'] for r in self.get('sales', brand=self.weathertech.id)['rows']], ['Floor mats'])
        self.assertEqual(len(self.get('sales', customer='buy')['rows']), 4)
        self.assertEqual(len(self.get('sales', customer='nobody')['rows']), 0)
        yesterday = (timezone.now() - timedelta(days=1)).date().isoformat()
        self.assertEqual(len(self.get('sales', to=yesterday)['rows']), 0)
        self.assertEqual(self.client.get('/api/cars/staff/reports/sales/', {'from': 'not-a-date'}).status_code, 400)

    def test_missing_cost_is_shown_but_left_out_of_profit(self):
        unit = self.order.items.first().unit
        CarUnit.objects.filter(pk=unit.pk).update(cost=None)
        self.car_model.cost = None
        self.car_model.save()
        s = self.get('sales')['summary']
        self.assertEqual((s['lines_missing_cost'], s['revenue_missing_cost'], s['profit']),
                         (1, '21500.00', '2160.00'))

    def test_best_sellers(self):
        data = self.get('best-sellers')
        self.assertEqual(data['new_cars'][0]['item'], 'Toyota Corolla 2025')
        self.assertEqual(data['used_cars'][0]['item'], 'Toyota Corolla')
        self.assertEqual((data['accessories'][0]['item'], data['accessories'][0]['quantity']), ('Floor mats', 2))

    def test_stock(self):
        CarUnit.objects.create(car_model=self.car_model, status='available', source='lot', cost=Decimal('17000'))
        data = self.get('stock', low_stock=7)
        self.assertEqual(data['new_cars'][0]['available'], 1)
        self.assertEqual(data['new_cars'][0]['stock_value'], '17000.00')
        self.assertEqual(data['used_cars'], [])  # the only used car was sold
        mats = next(a for a in data['accessories'] if a['name'] == 'Floor mats')
        self.assertEqual((mats['quantity'], mats['cost'], mats['stock_value'], mats['low']), (7, '30.00', '210.00', True))
        self.assertFalse(next(a for a in self.get('stock')['accessories'] if a['name'] == 'Floor mats')['low'])

    def test_money(self):
        # a second order with its deposit paid still owes the rest in store
        self.client.force_authenticate(self.user)
        self.add(self.mats, 1)
        open_order = self.place()
        self.pay(open_order)
        self.client.force_authenticate(self.staff)
        data = self.get('money')
        self.assertEqual(data['payments']['deposit']['card'], '3065.00')
        self.assertEqual(data['payments']['final']['cash'], '27640.00')
        self.assertEqual(data['summary']['net'], '30705.00')
        self.assertEqual([(r['order_id'], r['balance_due']) for r in data['to_collect']], [(open_order.id, '45.00')])

        open_order.refresh_from_db()
        open_order.status = Order.Status.CANCELLED_BY_SHOP
        open_order.save()
        data = self.get('money')
        self.assertEqual(data['summary']['refunds_owed'], '5.00')
        self.assertEqual(data['to_collect'], [])

    def test_purchases_detail(self):
        data = self.get('purchases')
        self.assertEqual(data['summary']['lines'], 3)
        self.assertEqual(data['summary']['received_total'], '16130.00')
        car_line = next(r for r in data['rows'] if r['type'] == 'new_car')
        self.assertEqual((car_line['supplier'], car_line['unit_cost'], len(car_line['options'])),
                         ('Toyota Motor', '16000.00', 1))  # the engine chosen on the purchase line
        self.assertEqual(len(self.get('purchases', supplier=self.supplier.id)['rows']), 2)

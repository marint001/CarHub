from decimal import Decimal

from django.contrib.auth.models import User

from accounts.models import CustomerProfile
from .models import CarModelEngine, CarUnit, Commission, Engine, Order, ReferralCode
from .tests_reports import UsedCarBase

URL = '/api/cars/staff/orders/new/'


class WalkInTests(UsedCarBase):
    def setUp(self):
        super().setUp()
        engine = Engine.objects.create(fuel_type='petrol', engine_type='1.8L', horsepower=140)
        self.engine = CarModelEngine.objects.create(car_model=self.car_model, engine=engine, price=Decimal('1500'))
        self.unit = CarUnit.objects.create(car_model=self.car_model, engine=self.engine, status='available',
                                           source='lot', cost=Decimal('15000'))
        self.client.force_authenticate(self.staff)

    def new(self, **body):
        return self.client.post(URL, {'customer': self.customer.id, **body}, format='json')

    def full(self, order, amount):
        return self.client.post(f'/api/cars/staff/orders/{order.id}/payments/',
                                {'kind': 'full', 'method': 'cash', 'amount': str(amount)}, format='json')

    def test_staff_create_customer_without_password(self):
        r = self.client.post('/api/cars/staff/customers/', {'first_name': 'Sokha', 'last_name': 'Chan', 'phone': '012 345 678'},
                             format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['username'], r.data['has_password']), ('sokhachan', False))
        self.assertFalse(User.objects.get(username='sokhachan').has_usable_password())
        again = self.client.post('/api/cars/staff/customers/', {'first_name': 'Sokha', 'phone': '012 345 678'}, format='json')
        self.assertEqual(again.status_code, 400)                     # same phone
        self.assertEqual(self.client.get('/api/cars/staff/customers/', {'search': '345'}).data['count'], 1)

    def test_preview_saves_nothing(self):
        r = self.new(cars=[{'unit': self.unit.id}], accessories=[{'accessory': self.mats.id, 'quantity': 2}], preview=True)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['total'], r.data['deposit']), ('21600.00', '2160.00'))   # 21500 + 2 x 50
        self.assertEqual(Order.objects.count(), 0)

    def test_stock_car_with_manual_price_then_full_payment_completes(self):
        r = self.new(cars=[{'unit': self.unit.id, 'price': '20000'}], used_cars=[{'used_car': self.used.id}],
                     accessories=[{'accessory': self.mats.id, 'quantity': 1, 'unit_price': '40'}])
        self.assertEqual(r.status_code, 201, r.data)
        order = Order.objects.get(pk=r.data['id'])
        self.assertEqual(order.total_price, Decimal('29040'))               # 20000 + 9000 + 40
        self.assertEqual(order.created_by, self.staff)
        item = order.items.get()
        self.assertEqual((item.unit_id, item.price, item.list_price), (self.unit.id, Decimal('20000'), Decimal('21500')))
        self.unit.refresh_from_db()
        self.assertEqual(self.unit.status, 'available')                     # held only when paid

        self.assertEqual(self.full(order, '29000').status_code, 400)        # must be the exact amount
        self.assertEqual(self.full(order, '29040').status_code, 201)
        order.refresh_from_db()
        self.unit.refresh_from_db()
        self.mats.refresh_from_db()
        self.assertEqual((order.status, self.unit.status, self.used_status(), self.mats.stock_quantity),
                         ('completed', 'sold', 'sold', 2))

        sales = self.client.get('/api/cars/staff/reports/sales/').data
        self.assertEqual(sales['summary']['manual_discount'], '1510.00')    # 1500 on the car + 10 on the mats
        car = next(row for row in sales['rows'] if row['type'] == 'new_car')
        self.assertEqual((car['list_price'], car['manual_discount'], car['profit']), ('21500.00', '1500.00', '5000.00'))

    def test_configured_car_goes_on_order_and_full_payment_is_refused(self):
        r = self.new(cars=[{'car_model': self.car_model.id, 'engine': self.engine.id}])
        self.assertEqual(r.status_code, 201, r.data)
        order = Order.objects.get(pk=r.data['id'])
        self.unit.status = 'sold'                       # no stock left that matches
        self.unit.save()
        r = self.full(order, order.balance_due)
        self.assertEqual(r.status_code, 400)
        self.assertIn('Take a deposit instead', r.data['kind'])
        order.refresh_from_db()
        self.assertEqual((order.status, order.payments.count(), CarUnit.objects.filter(status='on_order').count()),
                         ('pending_deposit', 0, 0))     # everything undone

        deposit = self.client.post(f'/api/cars/staff/orders/{order.id}/payments/',
                                   {'kind': 'deposit', 'method': 'cash', 'amount': str(order.deposit_amount)}, format='json')
        self.assertEqual(deposit.status_code, 201, deposit.data)
        self.assertEqual(order.items.get().unit.status, 'on_order')

    def test_chosen_stock_car_taken_by_someone_else_first(self):
        r = self.new(cars=[{'unit': self.unit.id}])
        order = Order.objects.get(pk=r.data['id'])
        # a website customer pays a deposit on the same car configuration first
        self.client.force_authenticate(self.other)
        self.client.post('/api/cars/cart/add/', {'car_model_id': self.car_model.id, 'engine_id': self.engine.id}, format='json')
        web = Order.objects.get(pk=self.client.post('/api/cars/orders/place/').data['order_id'])
        self.assertEqual(self.pay(web, self.other).status_code, 200)
        self.assertEqual(web.items.get().unit_id, self.unit.id)

        self.client.force_authenticate(self.staff)
        r = self.client.post(f'/api/cars/staff/orders/{order.id}/payments/',
                             {'kind': 'deposit', 'method': 'cash', 'amount': str(order.deposit_amount)}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('already held', r.data['kind'])

    def test_referral_and_checks(self):
        code = ReferralCode.for_user(self.other).code
        r = self.new(cars=[{'unit': self.unit.id}], referral_code=code)
        order = Order.objects.get(pk=r.data['id'])
        self.assertEqual((order.discount_amount, order.referrer), (Decimal('430.00'), self.other))  # 2% of 21500
        self.full(order, order.balance_due)
        self.assertEqual(Commission.objects.get(order=order).amount, Decimal('210.70'))         # 1% of 21070

        self.assertEqual(self.new().status_code, 400)                                           # nothing added
        self.assertEqual(self.new(cars=[{'unit': self.unit.id}]).status_code, 400)              # sold now
        self.assertEqual(self.new(accessories=[{'accessory': self.mats.id, 'quantity': 99}]).status_code, 400)
        self.assertEqual(self.new(cars=[{'car_model': self.car_model.id, 'price': '-1'}]).status_code, 400)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.new(cars=[{'car_model': self.car_model.id}]).status_code, 403)    # staff only

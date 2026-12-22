from decimal import Decimal

from .models import (Accessory, AccessoryCompatibility, Brand, Car, CarModelFeature, CarUnit, Commission, Feature,
                     FeatureCategory, Order, Purchase, PurchaseItem, ReferralCode, SiteSettings, Supplier)
from .purchasing import receive_purchase
from .tests_reports import UsedCarBase


class Helpers(UsedCarBase):
    def add_car(self, user=None, **body):
        self.client.force_authenticate(user or self.user)
        r = self.client.post('/api/cars/cart/add/', {'car_model_id': self.car_model.id, 'quantity': 1, **body}, format='json')
        self.assertIn(r.status_code, (200, 201), r.data)

    def staff_pay(self, order, kind, amount):
        self.client.force_authenticate(self.staff)
        return self.client.post(f'/api/cars/staff/orders/{order.id}/payments/',
                                {'kind': kind, 'method': 'cash', 'amount': str(amount)}, format='json')


class ReferralTests(Helpers):
    def setUp(self):
        super().setUp()
        self.code = ReferralCode.for_user(self.other).code   # 'other' refers 'buyer'

    def test_code_gives_discount_on_cars_and_commission_when_completed(self):
        CarUnit.objects.create(car_model=self.car_model, status='available', source='lot')
        self.add_car()
        self.add(self.mats, 1)                                # accessories get no discount
        order = self.place(referral_code=self.code.lower())   # typed in lower case still works
        self.assertEqual(order.discount_amount, Decimal('400.00'))            # 2% of 20000
        self.assertEqual(order.total_price, Decimal('19650.00'))              # 19600 + 50
        self.assertEqual(order.deposit_amount, Decimal('1965.00'))
        self.assertEqual(order.referrer, self.other)
        self.pay(order)
        self.assertFalse(Commission.objects.exists())                         # not before the final payment

        self.assertEqual(self.staff_pay(order, 'final', '17685').status_code, 201)
        c = Commission.objects.get(order=order)
        self.assertEqual((c.referrer, c.base_amount, c.amount, c.status), (self.other, Decimal('19600.00'), Decimal('196.00'), 'unpaid'))

        # the referrer sees it; staff mark it paid
        self.client.force_authenticate(self.other)
        mine = self.client.get('/api/cars/referral/').data
        self.assertEqual((mine['code'], mine['earned_unpaid']), (self.code, Decimal('196.00')))
        self.client.force_authenticate(self.staff)
        r = self.client.patch(f'/api/cars/staff/commissions/{c.id}/', {'status': 'paid'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIsNotNone(r.data['paid_at'])

        # sales report: discount and commission lines, profit after both
        self.car_model.cost = Decimal('15000')
        self.car_model.save()
        rows = {row['type']: row for row in self.client.get('/api/cars/staff/reports/sales/').data['rows']}
        self.assertEqual(rows['discount']['revenue'], '-400.00')
        self.assertEqual(rows['commission']['cost'], '196.00')

    def test_own_code_gives_bigger_discount_and_no_commission(self):
        CarUnit.objects.create(car_model=self.car_model, status='available', source='lot')
        own = ReferralCode.for_user(self.user).code
        self.add_car()
        order = self.place(referral_code=own)
        self.assertEqual((order.discount_amount, order.referrer), (Decimal('600.00'), None))  # 3%
        self.pay(order)
        self.staff_pay(order, 'final', order.balance_due)
        self.assertFalse(Commission.objects.exists())

    def test_unknown_code_is_refused_and_code_can_be_reused(self):
        self.add_car()
        self.client.force_authenticate(self.user)
        r = self.client.post('/api/cars/orders/place/', {'referral_code': 'NOPE1234'}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Order.objects.count(), 0)
        self.assertEqual(self.client.get('/api/cars/referral/check/', {'code': self.code}).data['discount_percent'], Decimal('2.00'))
        self.place(referral_code=self.code)
        self.add_used()
        self.assertEqual(self.place(referral_code=self.code).discount_amount, Decimal('180.00'))  # 2% of the used car

    def test_cancelled_order_earns_nothing_and_percent_is_frozen(self):
        self.add_car()
        order = self.place(referral_code=self.code)
        SiteSettings.objects.update_or_create(pk=1, defaults={'referral_commission_percent': 5})
        order.refresh_from_db()
        self.assertEqual(order.commission_percent, Decimal('1.00'))          # kept from when it was placed
        Commission.objects.create(order=order, referrer=self.other, base_amount=1, percent=1, amount=1)
        order.status = Order.Status.CANCELLED_BY_CUSTOMER
        order.save()
        self.assertFalse(Commission.objects.exists())

    def test_staff_settings_and_code_in_staff_profile(self):
        self.client.force_authenticate(self.staff)
        r = self.client.patch('/api/cars/staff/settings/', {'referral_discount_percent': '2.5'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(len(self.client.get('/api/accounts/staff/me/').data['referral_code']), 8)


class StagePaymentAndArrivalTests(Helpers):
    def test_stage_payment_while_on_order_then_purchase_arrives_for_the_customer(self):
        self.add_car()
        order = self.place()
        self.assertEqual(self.staff_pay(order, 'stage', '1000').status_code, 400)   # deposit first
        self.pay(order)                                                             # no stock -> on order
        self.assertEqual(order.items.first().unit.status, 'on_order')
        self.assertEqual(self.staff_pay(order, 'stage', '5000').status_code, 201)   # allowed while at the factory
        self.assertEqual(self.staff_pay(order, 'stage', '13000').status_code, 400)  # would pay everything
        self.assertEqual(self.staff_pay(order, 'final', '13000').status_code, 400)  # car not here yet

        purchase = Purchase.objects.create(supplier=Supplier.objects.create(name='Factory'))
        PurchaseItem.objects.create(purchase=purchase, car_model=self.car_model, quantity=2, unit_cost=Decimal('15000'))
        receive_purchase(purchase.id)
        unit = order.items.first().unit
        unit.refresh_from_db()
        self.assertEqual((unit.status, unit.cost), ('reserved', Decimal('15000.00')))  # the customer's car arrived
        self.assertEqual(CarUnit.objects.filter(status='available').count(), 1)       # only the extra one is stock

        self.assertEqual(self.staff_pay(order, 'final', '13000').status_code, 201)
        order.refresh_from_db()
        self.assertEqual(order.status, 'completed')


class StaffUsedCarTests(Helpers):
    def test_staff_add_and_remove_used_car_on_paid_order(self):
        self.client.force_authenticate(self.user)
        self.add(self.mats, 1)
        order = self.place()
        self.pay(order)
        self.client.force_authenticate(self.staff)
        r = self.client.post(f'/api/cars/staff/orders/{order.id}/used-cars/', {'used_car': self.used.id}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(Decimal(r.data['total_price']), Decimal('9050'))
        self.assertEqual(self.used_status(), 'reserved')                  # deposit already paid -> held at once
        self.assertEqual(self.client.post(f'/api/cars/staff/orders/{order.id}/used-cars/',
                                          {'used_car': self.used.id}, format='json').status_code, 400)
        line_id = r.data['used_cars'][0]['id']
        self.assertEqual(self.client.delete(f'/api/cars/staff/order-used-cars/{line_id}/').status_code, 204)
        self.assertEqual(self.used_status(), 'available')
        order.refresh_from_db()
        self.assertEqual(order.total_price, Decimal('50'))


class OpenBugTests(Helpers):
    def setUp(self):
        super().setUp()
        category = FeatureCategory.objects.create(name='Roof', is_configurable=True)
        self.sunroof = CarModelFeature.objects.create(car_model=self.car_model, price=Decimal('800'),
                                                      feature=Feature.objects.create(category=category, name='Sunroof'))
        self.glass = CarModelFeature.objects.create(car_model=self.car_model, price=Decimal('1200'),
                                                    feature=Feature.objects.create(category=category, name='Glass roof'))

    def test_second_place_order_finds_empty_cart(self):
        self.add_car()
        self.place()
        self.assertEqual(self.client.post('/api/cars/orders/place/').status_code, 400)
        self.assertEqual(Order.objects.count(), 1)

    def test_deleted_feature_is_shown_and_blocks_place_order(self):
        self.add_car(feature_ids=[self.sunroof.id])
        self.sunroof.delete()
        cart = self.client.get('/api/cars/cart/').data
        feature = cart['items'][0]['configuration']['features'][0]
        self.assertTrue(feature['removed'])
        self.assertEqual(Decimal(cart['cart_total']), Decimal('20000'))
        r = self.client.post('/api/cars/orders/place/')
        self.assertEqual(r.status_code, 400)
        self.assertIn('no longer offered', r.data['error'])

    def test_cart_feature_shows_category(self):
        self.add_car(feature_ids=[self.glass.id])
        feature = self.client.get('/api/cars/cart/').data['items'][0]['configuration']['features'][0]
        self.assertEqual((feature['category'], feature['name']), ('Roof', 'Glass roof'))

    def test_configurator_checks_features(self):
        url = '/api/cars/configurator/'
        self.assertEqual(self.client.post(url, {'car_model_id': self.car_model.id, 'feature_ids': [999]}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'car_model_id': self.car_model.id,
                                                'feature_ids': [self.sunroof.id, self.glass.id]}, format='json').status_code, 400)
        r = self.client.post(url, {'car_model_id': self.car_model.id, 'feature_ids': [self.glass.id]}, format='json')
        self.assertEqual(Decimal(r.data['total_price']), Decimal('21200'))

    def test_accessory_brand_and_year_match_the_same_fitting(self):
        honda = Car.objects.create(brand=Brand.objects.create(name='Honda'), name='Civic')
        both = Accessory.objects.create(name='Mixed', price=1)
        AccessoryCompatibility.objects.create(accessory=both, car=self.car, year=2018)   # Toyota 2018
        AccessoryCompatibility.objects.create(accessory=both, car=honda, year=2020)      # Honda 2020
        names = [a['name'] for a in self.client.get('/api/cars/accessories/', {'brand': 'Toyota', 'year': 2020}).data['results']]
        self.assertNotIn('Mixed', names)
        names = [a['name'] for a in self.client.get('/api/cars/accessories/', {'brand': 'Toyota', 'year': 2025}).data['results']]
        self.assertEqual(names, ['Floor mats'])

    def test_used_car_and_accessory_public_endpoints(self):
        r = self.client.get('/api/cars/used-cars/')
        self.assertEqual([u['code'] for u in r.data['results']], [self.used.code])
        self.assertNotIn('cost', r.data['results'][0])                     # cost never shown to customers
        self.assertEqual(self.client.get(f'/api/cars/used-cars/{self.used.id}/').status_code, 200)
        self.used.status = 'sold'
        self.used.save()
        self.assertEqual(self.client.get(f'/api/cars/used-cars/{self.used.id}/').status_code, 404)
        detail = self.client.get(f'/api/cars/accessories/{self.mats.id}/').data
        self.assertEqual((detail['name'], detail['in_stock']), ('Floor mats', True))
        self.assertNotIn('cost', detail)


class OrderListCarsTests(Helpers):
    def test_list_shows_every_car(self):
        self.add_car()
        self.add_car()          # same configuration twice = quantity 2 = two cars in the order
        self.add_used()
        self.place()
        r = self.client.get('/api/cars/orders/')
        self.assertEqual(r.status_code, 200)
        row = r.data['results'][0]
        self.assertEqual([c['kind'] for c in row['cars']], ['new', 'new', 'used'])
        self.assertEqual(row['car_count'], 2)
        self.assertEqual(row['used_car_count'], 1)
        self.assertIsNotNone(row['first_car'])   # still sent for older screens


class InStockCountTests(Helpers):
    def test_car_list_counts_only_available_units(self):
        CarUnit.objects.create(car_model=self.car_model, status='available', source='lot')
        CarUnit.objects.create(car_model=self.car_model, status='available', source='lot')
        CarUnit.objects.create(car_model=self.car_model, status='reserved', source='lot')
        CarUnit.objects.create(car_model=self.car_model, status='on_order', source='factory')
        r = self.client.get('/api/cars/')
        self.assertEqual(r.status_code, 200)
        row = next(c for c in r.data['results'] if c['id'] == self.car_model.id)
        self.assertEqual(row['in_stock_count'], 2)
        self.assertIn('horsepower_max', row)
        detail = self.client.get(f'/api/cars/cars/{self.car_model.id}/').data
        for engine in detail['engines']:
            self.assertIn('horsepower', engine)

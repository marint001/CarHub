"""POS-style purchase screen: one call creates the purchase, its lines, the used cars, stock and the first payment."""
from decimal import Decimal

from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from .models import (Accessory, Brand, Car, CarModel, CarModelColor, CarModelEngine, CarUnit, Color, Engine, Purchase,
                     Supplier, SupplierPayment, Transmission, UsedCar)

URL = '/api/cars/staff/purchases/'


class PosBase(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user('staff', password='x', is_staff=True, is_superuser=True)
        self.client.force_authenticate(self.staff)
        self.supplier = Supplier.objects.create(name='Factory')
        brand = Brand.objects.create(name='Toyota')
        self.car = Car.objects.create(brand=brand, name='Corolla')
        self.model = CarModel.objects.create(car=self.car, year=2025, price=Decimal('20000'))
        self.engine = CarModelEngine.objects.create(car_model=self.model, price=0,
                                                    engine=Engine.objects.create(engine_type='1.8', horsepower=140))
        self.grey = Color.objects.create(name='Grey', hex_code='#888888')
        self.red = CarModelColor.objects.create(car_model=self.model, color=self.grey, price=0)
        self.auto = Transmission.objects.create(name='Auto')
        self.mats = Accessory.objects.create(name='Floor mats', price=Decimal('50'), stock_quantity=3)

    def used_line(self, vin='1HGCM82633A004352', cost='7000'):
        return {'kind': 'used_car', 'unit_cost': cost, 'used_car': {
            'car': self.car.id, 'year': 2018, 'vin': vin, 'mileage': 50000, 'condition': 'good',
            'fuel_type': 'petrol', 'transmission': self.auto.id, 'exterior_color': self.grey.id, 'price': '9000'}}

    def new_line(self, **extra):
        return dict({'kind': 'new_car', 'car_model': self.model.id, 'engine': self.engine.id, 'color': self.red.id,
                     'quantity': 2, 'unit_cost': '15000'}, **extra)

    def create(self, **body):
        data = dict({'supplier': self.supplier.id, 'receive_now': True, 'lines': []}, **body)
        return self.client.post(f'{URL}new/', data, format='json')


class PurchasePosTests(PosBase):

    def test_received_now_adds_stock_creates_used_car_and_records_payment(self):
        r = self.create(lines=[self.new_line(), self.used_line(),
                               {'kind': 'accessory', 'accessory': self.mats.id, 'quantity': 5, 'unit_cost': '20'},
                               {'kind': 'other', 'description': 'Car wash soap', 'quantity': 1, 'unit_cost': '10'}],
                        payment={'amount': '20000', 'method': 'cash'})
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['status'], 'received')
        self.assertEqual(r.data['total'], '37110.00')  # 2x15000 + 7000 + 5x20 + 10
        self.assertEqual(r.data['paid'], '20000.00')
        self.assertEqual(r.data['balance_due'], '17110.00')
        self.assertEqual(r.data['payment_status'], 'partly_paid')
        self.assertEqual(CarUnit.objects.filter(car_model=self.model, status='available').count(), 2)
        used = UsedCar.objects.get(vin='1HGCM82633A004352')
        self.assertEqual((used.status, used.cost), ('available', Decimal('7000')))
        self.mats.refresh_from_db()
        self.assertEqual(self.mats.stock_quantity, 8)

    def test_ordered_on_credit_keeps_used_car_incoming(self):
        r = self.create(receive_now=False, lines=[self.used_line()])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['status'], r.data['payment_status']), ('ordered', 'unpaid'))
        self.assertEqual(UsedCar.objects.get().status, 'incoming')  # hidden from the website until received

    def test_error_saves_nothing_and_points_at_the_line(self):
        # line 2 has a bad VIN: line 1's used car must not stay in the database
        r = self.create(lines=[self.used_line(), self.used_line(vin='BAD')])
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['line'], 1)
        self.assertIn('VIN', r.data['error'])
        self.assertEqual((Purchase.objects.count(), UsedCar.objects.count()), (0, 0))

    def test_new_car_needs_the_options_the_model_offers(self):
        r = self.create(lines=[self.new_line(engine=None)])
        self.assertEqual(r.status_code, 400)
        self.assertIn('engine', r.data['error'])
        other_model = CarModel.objects.create(car=self.car, year=2024, price=1)
        other_color = CarModelColor.objects.create(car_model=other_model, color=self.grey, price=0)
        r = self.create(lines=[self.new_line(color=other_color.id)])
        self.assertEqual(r.status_code, 400)  # color of another model

    def test_payments_cannot_exceed_balance_and_cancel_gives_refund_due(self):
        r = self.create(receive_now=False, lines=[{'kind': 'other', 'description': 'Tools', 'unit_cost': '100'}])
        pid = r.data['id']
        self.assertEqual(self.client.post(f'{URL}{pid}/payments/', {'amount': '150', 'method': 'cash'}, format='json').status_code, 400)
        r = self.client.post(f'{URL}{pid}/payments/', {'amount': '60', 'method': 'bank_transfer'}, format='json')
        self.assertEqual((r.status_code, r.data['balance_due']), (201, '40.00'))
        # refund only when the supplier owes money back
        self.assertEqual(self.client.post(f'{URL}{pid}/payments/', {'amount': '10', 'method': 'cash', 'kind': 'refund'}, format='json').status_code, 400)
        self.client.post(f'{URL}{pid}/cancel/')
        r = self.client.get(f'{URL}{pid}/')
        self.assertEqual((r.data['balance_due'], r.data['refund_due'], r.data['payment_status']), ('0.00', '60.00', 'refund_due'))
        self.assertEqual(self.client.post(f'{URL}{pid}/payments/', {'amount': '5', 'method': 'cash'}, format='json').status_code, 400)
        r = self.client.post(f'{URL}{pid}/payments/', {'amount': '60', 'method': 'cash', 'kind': 'refund'}, format='json')
        self.assertEqual((r.status_code, r.data['paid'], r.data['payment_status']), (201, '0.00', 'none'))

    def test_list_filters_by_payment_and_money_report(self):
        self.create(lines=[{'kind': 'other', 'description': 'A', 'unit_cost': '100'}], payment={'amount': '100', 'method': 'cash'})
        self.create(lines=[{'kind': 'other', 'description': 'B', 'unit_cost': '300'}])
        r = self.client.get(f'{URL}?payment=unpaid')
        self.assertEqual((r.data['count'], r.data['owed_total']), (1, '300.00'))
        self.assertEqual(self.client.get(f'{URL}?payment=paid').data['count'], 1)
        m = self.client.get('/api/cars/staff/reports/money/').data
        self.assertEqual(m['summary']['paid_to_suppliers'], '100.00')
        self.assertEqual(m['summary']['owed_to_suppliers'], '300.00')
        self.assertEqual(len(m['owed_to_suppliers']), 1)

    def test_delete_payment_and_staff_only(self):
        r = self.create(lines=[{'kind': 'other', 'description': 'A', 'unit_cost': '100'}], payment={'amount': '40', 'method': 'card'})
        sp = SupplierPayment.objects.get()
        r = self.client.delete(f'/api/cars/staff/supplier-payments/{sp.id}/')
        self.assertEqual(r.data['paid'], '0.00')
        self.client.force_authenticate(User.objects.create_user('cust', password='x'))
        self.assertEqual(self.client.get(URL).status_code, 403)
        self.assertEqual(self.client.get('/api/cars/staff/purchase-options/').status_code, 403)


class PurchaseFeaturesVinsSupplierTests(PosBase):
    """Features and VINs on new-car lines, and the supplier page."""

    def setUp(self):
        super().setUp()
        from .models import CarModelFeature, Feature, FeatureCategory
        seats = FeatureCategory.objects.create(name='Seats', is_configurable=True)
        self.leather = CarModelFeature.objects.create(car_model=self.model, price=1500,
                                                      feature=Feature.objects.create(category=seats, name='Leather'))
        self.cloth = CarModelFeature.objects.create(car_model=self.model, price=0,
                                                    feature=Feature.objects.create(category=seats, name='Cloth'))

    def test_features_and_vins_go_onto_the_cars(self):
        r = self.create(lines=[self.new_line(feature_ids=[self.leather.id],
                                             vins=['1HGCM82633A004353', '1HGCM82633A004354'])])
        self.assertEqual(r.status_code, 201, r.data)
        units = CarUnit.objects.filter(car_model=self.model).order_by('id')
        self.assertEqual([u.vin for u in units], ['1HGCM82633A004353', '1HGCM82633A004354'])
        self.assertTrue(all(list(u.features.all()) == [self.leather] for u in units))
        self.assertIn('Leather', str(r.data['lines'][0]['options']))

    def test_feature_rules_and_vin_rules(self):
        r = self.create(lines=[self.new_line(feature_ids=[self.leather.id, self.cloth.id])])
        self.assertEqual(r.status_code, 400)  # one per configurable group
        r = self.create(receive_now=False, lines=[self.new_line(vins=['1HGCM82633A004353'])])
        self.assertEqual(r.status_code, 400)  # VINs only when received now
        r = self.create(lines=[self.new_line(vins=['1HGCM82633A004352']), self.used_line()])
        self.assertEqual(r.status_code, 400)  # same VIN twice
        self.assertEqual(Purchase.objects.count(), 0)

    def test_supplier_page_and_pay_oldest_first(self):
        self.create(lines=[{'kind': 'other', 'description': 'A', 'unit_cost': '100'}])
        self.create(lines=[{'kind': 'other', 'description': 'B', 'unit_cost': '300'}], payment={'amount': '50', 'method': 'cash'})
        url = f'/api/cars/staff/suppliers/{self.supplier.id}/'
        d = self.client.get(url).data
        self.assertEqual((d['totals']['bought'], d['totals']['paid'], d['totals']['owed']), ('400.00', '50.00', '350.00'))
        self.assertEqual(len(d['payments']), 1)
        self.assertEqual(self.client.post(f'{url}pay/', {'amount': '400', 'method': 'cash'}, format='json').status_code, 400)
        r = self.client.post(f'{url}pay/', {'amount': '150', 'method': 'bank_transfer'}, format='json')
        self.assertEqual((r.status_code, r.data['payments']), (201, 2))  # 100 to the oldest, 50 to the next
        oldest, newest = Purchase.objects.order_by('id')
        self.assertEqual((oldest.balance_due, newest.balance_due), (Decimal('0'), Decimal('200')))
        lst = self.client.get('/api/cars/staff/suppliers/?owing=1').data
        self.assertEqual((lst['count'], lst['owed_total']), (1, '200.00'))

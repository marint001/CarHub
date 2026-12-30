from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from .models import Brand, Car, Color, UsedCar, Transmission


class StaffCrudTests(APITestCase):
    def setUp(self):
        self.staff = User.objects.create_user('staff1', password='x', is_staff=True, is_superuser=True)
        self.customer = User.objects.create_user('cust1', password='x')

    def test_requires_staff(self):
        self.client.force_authenticate(self.customer)
        self.assertEqual(self.client.get('/api/cars/staff/crud/brands/').status_code, 403)

    def test_brand_create_update_delete(self):
        self.client.force_authenticate(self.staff)
        r = self.client.post('/api/cars/staff/crud/brands/', {'name': 'Zed'}, format='json')
        self.assertEqual(r.status_code, 201)
        i = r.data['id']
        r = self.client.patch(f'/api/cars/staff/crud/brands/{i}/', {'name': 'Zed2'}, format='json')
        self.assertEqual(r.data['name'], 'Zed2')
        dup = self.client.post('/api/cars/staff/crud/brands/', {'name': 'Zed2'}, format='json')
        self.assertEqual(dup.status_code, 400)
        self.assertEqual(self.client.delete(f'/api/cars/staff/crud/brands/{i}/').status_code, 204)

    def test_protected_delete_returns_400(self):
        self.client.force_authenticate(self.staff)
        brand = Brand.objects.create(name='B')
        car = Car.objects.create(brand=brand, name='C')
        color = Color.objects.create(name='Red', hex_code='#ff0000')
        tr = Transmission.objects.create(name='Auto')
        UsedCar.objects.create(car=car, year=2020, mileage=1, condition='good', cost=1, price=2,
                               vin='1HGCM82633A123456', transmission=tr, fuel_type='petrol',
                               exterior_color=color)
        r = self.client.delete(f'/api/cars/staff/crud/colors/{color.id}/')
        self.assertEqual(r.status_code, 400)
        self.assertIn('Cannot delete', r.data['detail'])

    def test_fk_filter_and_label(self):
        self.client.force_authenticate(self.staff)
        b = Brand.objects.create(name='B')
        Car.objects.create(brand=b, name='One')
        r = self.client.get(f'/api/cars/staff/crud/cars/?brand={b.id}')
        self.assertEqual(r.data['count'], 1)
        self.assertEqual(r.data['results'][0]['brand_label'], 'B')

    def test_meta_works_for_every_resource(self):
        from .staff_crud import RESOURCES
        self.client.force_authenticate(self.staff)
        for slug in RESOURCES:
            with self.subTest(slug=slug):
                self.assertEqual(self.client.get(f'/api/cars/staff/crud/{slug}/meta/').status_code, 200)
        fields = self.client.get('/api/cars/staff/crud/referral-codes/meta/').data['fields']
        self.assertTrue(next(f for f in fields if f['name'] == 'user')['read_only'])


class InlineStyleTests(APITestCase):
    def test_child_rows_filtered_by_parent(self):
        from .models import CarModel, Engine, CarModelEngine
        staff = User.objects.create_user('s2', password='x', is_staff=True, is_superuser=True)
        self.client.force_authenticate(staff)
        b = Brand.objects.create(name='B')
        car = Car.objects.create(brand=b, name='C')
        cm1 = CarModel.objects.create(car=car, year=2024, price=10)
        cm2 = CarModel.objects.create(car=car, year=2025, price=20)
        eng = Engine.objects.create(engine_type='V6', horsepower=300)
        r = self.client.post('/api/cars/staff/crud/model-engines/',
                             {'car_model': cm1.id, 'engine': eng.id, 'price': '500'}, format='multipart')
        self.assertEqual(r.status_code, 201, r.data)
        CarModelEngine.objects.create(car_model=cm2, engine=eng, price=1)
        r = self.client.get(f'/api/cars/staff/crud/model-engines/?car_model={cm1.id}&page_size=1000&ordering=id')
        self.assertEqual(r.data['count'], 1)
        self.assertEqual(r.data['results'][0]['engine_label'], 'V6')


class UnitAndOrderTests(APITestCase):
    def setUp(self):
        from .models import (CarModel, CarModelEngine, Engine, FeatureCategory, Feature, CarModelFeature,
                             CarModelColor, CarUnit, Order, OrderItem)
        from accounts.models import CustomerProfile
        self.staff = User.objects.create_user('s3', password='x', is_staff=True, is_superuser=True)
        self.client.force_authenticate(self.staff)
        b = Brand.objects.create(name='B'); car = Car.objects.create(brand=b, name='C')
        self.cm = CarModel.objects.create(car=car, year=2024, price=100)
        self.cm2 = CarModel.objects.create(car=car, year=2025, price=100)
        eng = Engine.objects.create(engine_type='V6', horsepower=1)
        self.cme = CarModelEngine.objects.create(car_model=self.cm, engine=eng, price=0)
        self.cme_other = CarModelEngine.objects.create(car_model=self.cm2, engine=eng, price=0)
        std = FeatureCategory.objects.create(name='Std', is_configurable=False)
        cfg = FeatureCategory.objects.create(name='Cfg', is_configurable=True)
        self.f_std = CarModelFeature.objects.create(car_model=self.cm, feature=Feature.objects.create(category=std, name='ABS'), price=0)
        self.f_a = CarModelFeature.objects.create(car_model=self.cm, feature=Feature.objects.create(category=cfg, name='A'), price=0)
        self.f_b = CarModelFeature.objects.create(car_model=self.cm, feature=Feature.objects.create(category=cfg, name='B'), price=5)
        cust = User.objects.create_user('c', password='x')
        prof = CustomerProfile.objects.create(user=cust)
        self.order = Order.objects.create(customer=prof, total_price=100, deposit_amount=10)
        self.item = OrderItem.objects.create(order=self.order, car_model=self.cm, engine=self.cme, price=100)

    def test_unit_create_preselects_and_validates(self):
        r = self.client.post('/api/cars/staff/units/', {'car_model': self.cm.id, 'source': 'lot', 'status': 'available'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(sorted(r.data['features']), sorted([self.f_std.id]))  # A/B categories are 2-choice: not auto
        uid = r.data['id']
        bad = self.client.patch(f'/api/cars/staff/units/{uid}/', {'features': [self.f_a.id, self.f_b.id]}, format='json')
        self.assertEqual(bad.status_code, 400)
        bad = self.client.patch(f'/api/cars/staff/units/{uid}/', {'engine': self.cme_other.id}, format='json')
        self.assertEqual(bad.status_code, 400)
        ok = self.client.patch(f'/api/cars/staff/units/{uid}/', {'engine': self.cme.id, 'features': [self.f_std.id, self.f_a.id]}, format='json')
        self.assertEqual(ok.status_code, 200, ok.data)
        locked = self.client.patch(f'/api/cars/staff/units/{uid}/', {'car_model': self.cm2.id}, format='json')
        self.assertEqual(locked.status_code, 400)

    def test_assign_unit_reserves_and_releases(self):
        from .models import CarUnit
        u = CarUnit.objects.create(car_model=self.cm, status='available')
        r = self.client.patch(f'/api/cars/staff/order-items/{self.item.id}/unit/', {'unit': u.id}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        u.refresh_from_db(); self.assertEqual(u.status, 'reserved')
        # cannot delete an assigned unit
        self.assertEqual(self.client.delete(f'/api/cars/staff/units/{u.id}/').status_code, 400)
        r = self.client.patch(f'/api/cars/staff/order-items/{self.item.id}/unit/', {'unit': None}, format='json')
        self.assertEqual(r.status_code, 200)
        u.refresh_from_db(); self.assertEqual(u.status, 'available')
        other = CarUnit.objects.create(car_model=self.cm2, status='available')
        r = self.client.patch(f'/api/cars/staff/order-items/{self.item.id}/unit/', {'unit': other.id}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_payments(self):
        r = self.client.post(f'/api/cars/staff/orders/{self.order.id}/payments/', {'kind': 'deposit', 'method': 'cash', 'amount': '10'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(len(r.data['payments']), 1)
        bad = self.client.post(f'/api/cars/staff/orders/{self.order.id}/payments/', {'kind': 'x', 'method': 'cash', 'amount': '-1'}, format='json')
        self.assertEqual(bad.status_code, 400)
        pid = r.data['payments'][0]['id']
        self.assertEqual(self.client.delete(f'/api/cars/staff/payments/{pid}/').status_code, 204)

    def test_suggestions(self):
        from .models import CarUnit
        exact = CarUnit.objects.create(car_model=self.cm, engine=self.cme, status='available')
        CarUnit.objects.create(car_model=self.cm, status='available')
        r = self.client.get(f'/api/cars/staff/order-items/{self.item.id}/suggestions/')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data[0]['exact']); self.assertEqual(r.data[0]['id'], exact.id)
        self.assertEqual(len(r.data), 2)

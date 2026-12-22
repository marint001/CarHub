from datetime import timedelta
from decimal import Decimal

from .models import (Accessory, CarUnit, CustomerCar, ServiceJob, ServiceType, Supplier, WarrantyClaim)
from .service import add_months, today
from .tests_reports import UsedCarBase


class ServiceBase(UsedCarBase):
    def setUp(self):
        super().setUp()
        self.regular = ServiceType.objects.get(kind='regular')   # created by migration 0029
        self.big = ServiceType.objects.get(kind='big')
        self.oil = Accessory.objects.create(name='Oil 5W-30', price=Decimal('30'), cost=Decimal('12'), stock_quantity=10)

        # a completed order: one new car from stock and one used car
        CarUnit.objects.create(car_model=self.car_model, status='available', source='lot', vin='JTDBR32E720123456')
        self.client.force_authenticate(self.user)
        self.client.post('/api/cars/cart/add/', {'car_model_id': self.car_model.id}, format='json')
        self.add_used()
        order = self.place()
        self.pay(order)
        self.client.force_authenticate(self.staff)
        r = self.client.post(f'/api/cars/staff/orders/{order.id}/payments/',
                             {'kind': 'final', 'method': 'cash', 'amount': str(order.balance_due)}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.new_car = CustomerCar.objects.get(unit__isnull=False)
        self.used_car = CustomerCar.objects.get(used_car=self.used)

    def job(self, car):
        r = self.client.post('/api/cars/staff/service-jobs/', {'car': car.id, 'scheduled_date': str(today())}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data['id']

    def line(self, job_id, **body):
        return self.client.post(f'/api/cars/staff/service-jobs/{job_id}/lines/', body, format='json')

    def status(self, job_id, status, **body):
        return self.client.post(f'/api/cars/staff/service-jobs/{job_id}/status/', {'status': status, **body}, format='json')

    def finish(self, job_id, mileage):
        for st in ('in_progress', 'done'):
            r = self.status(job_id, st, mileage=mileage)
            self.assertEqual(r.status_code, 200, r.data)
        return r.data


class CustomerCarTests(ServiceBase):
    def test_completion_creates_cars_with_warranty_and_free_services(self):
        sold = today()
        self.assertEqual(self.new_car.warranty_until, add_months(sold, 36))
        self.assertEqual(self.new_car.free_service_until, add_months(sold, 24))
        self.assertEqual((self.new_car.free_regular_total, self.new_car.free_big_total), (3, 1))
        self.assertEqual(self.new_car.vin, 'JTDBR32E720123456')
        self.assertIsNone(self.used_car.warranty_until)                    # used cars: no warranty
        self.assertEqual((self.used_car.free_regular_total, self.used_car.start_mileage), (3, 50000))
        self.assertEqual(self.used_car.next_service_km, 60000)

    def test_customer_sees_cars_and_books(self):
        self.client.force_authenticate(self.user)
        cars = self.client.get('/api/cars/my-cars/').data
        self.assertEqual({c['warranty'] for c in cars}, {'active', 'none'})
        self.assertEqual(cars[0]['free_services']['regular_left'], 3)
        r = self.client.post('/api/cars/services/book/', {'car': self.new_car.id, 'requested_date': str(today() + timedelta(days=3)),
                                                          'note': 'Strange noise'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['status'], 'requested')
        self.assertNotIn('staff_note', r.data)
        self.assertEqual(self.client.post('/api/cars/services/book/', {'car': self.new_car.id}, format='json').status_code, 400)  # already booked
        self.client.force_authenticate(self.other)
        self.other.customer_profile  # has a profile
        self.assertEqual(self.client.post('/api/cars/services/book/', {'car': self.used_car.id}, format='json').status_code, 400)  # not theirs
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.post(f"/api/cars/services/{r.data['id']}/cancel/").status_code, 200)


class FreeServiceTests(ServiceBase):
    def test_three_regular_and_one_big_free_then_paid(self):
        car = self.new_car
        for n in range(3):                                   # any time, even early: it is a count
            job = self.job(car)
            r = self.line(job, kind='service', service_type=self.regular.id)
            self.assertEqual(r.status_code, 201, r.data)
            self.assertTrue(r.data['lines'][0]['free'])
            self.assertEqual(Decimal(r.data['total']), 0)
            self.finish(job, 1000 * (n + 1))
            self.assertEqual(self.status(job, 'collected').status_code, 200)   # nothing to pay
        job = self.job(car)
        r = self.line(job, kind='service', service_type=self.regular.id)
        self.assertFalse(r.data['lines'][0]['free'])                          # used up -> paid
        r = self.line(job, kind='service', service_type=self.big.id)
        self.assertTrue(r.data['lines'][1]['free'])
        self.assertEqual(Decimal(r.data['total']), Decimal('60'))
        self.assertEqual(r.data['credits']['big_left'], 0)

    def test_expired_and_charge_anyway(self):
        job = self.job(self.used_car)
        r = self.line(job, kind='service', service_type=self.regular.id, use_free=False)
        self.assertFalse(r.data['lines'][0]['free'])                          # staff chose to charge
        CustomerCar.objects.filter(pk=self.new_car.pk).update(free_service_until=today() - timedelta(days=1))
        job2 = self.job(self.new_car)
        self.assertFalse(self.line(job2, kind='service', service_type=self.big.id).data['lines'][0]['free'])

    def test_outside_car_always_pays(self):
        r = self.client.post('/api/cars/staff/customer-cars/', {'customer': self.customer.id, 'description': 'Honda Civic 2015',
                                                               'plate': '2A-1234', 'current_mileage': 80000}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        car = CustomerCar.objects.get(pk=r.data['id'])
        self.assertEqual((r.data['warranty'], r.data['free_services']['regular_left']), ('none', 0))
        job = self.job(car)
        self.assertFalse(self.line(job, kind='service', service_type=self.regular.id).data['lines'][0]['free'])


class JobFlowTests(ServiceBase):
    def test_parts_stock_status_flow_and_payment(self):
        job = self.job(self.new_car)
        self.line(job, kind='service', service_type=self.regular.id)
        r = self.line(job, kind='part', accessory=self.oil.id, quantity=4)
        self.assertEqual(r.status_code, 201, r.data)
        self.oil.refresh_from_db()
        self.assertEqual(self.oil.stock_quantity, 6)
        self.assertEqual(self.line(job, kind='part', accessory=self.oil.id, quantity=99).status_code, 400)
        r = self.line(job, kind='labour', description='Brake pads fitting', unit_price='25')
        self.assertEqual((Decimal(r.data['total']), Decimal(r.data['cost'])), (Decimal('145'), Decimal('48')))  # 4x30 + 25; oil 4x12

        part_line = next(x for x in r.data['lines'] if x['kind'] == 'part')
        self.assertEqual(self.client.delete(f"/api/cars/staff/service-lines/{part_line['id']}/").status_code, 204)
        self.oil.refresh_from_db()
        self.assertEqual(self.oil.stock_quantity, 10)                          # unused part goes back

        self.assertEqual(self.status(job, 'done').status_code, 400)            # must be in progress first
        self.status(job, 'in_progress')
        self.assertEqual(self.status(job, 'done').status_code, 400)            # mileage needed
        self.assertEqual(self.status(job, 'done', mileage=9000).status_code, 200)
        self.new_car.refresh_from_db()
        self.assertEqual((self.new_car.current_mileage, self.new_car.next_service_km), (9000, 19000))
        self.assertEqual(self.new_car.next_service_date, add_months(today(), 6))

        self.assertEqual(self.status(job, 'collected').status_code, 400)       # 25 still to pay
        pay = lambda amount: self.client.post(f'/api/cars/staff/service-jobs/{job}/payments/',
                                              {'method': 'cash', 'amount': amount}, format='json')
        self.assertEqual(pay('30').status_code, 400)                           # more than owed
        self.assertEqual(pay('25').status_code, 201)
        self.assertEqual(self.status(job, 'collected').status_code, 200)

        report = self.client.get('/api/cars/staff/reports/service/').data
        self.assertEqual((report['summary']['revenue'], report['summary']['free_services']), ('25.00', 1))

    def test_cancel_returns_parts(self):
        job = self.job(self.new_car)
        self.line(job, kind='part', accessory=self.oil.id, quantity=2)
        self.assertEqual(self.status(job, 'cancelled').status_code, 200)
        self.oil.refresh_from_db()
        self.assertEqual(self.oil.stock_quantity, 10)


class WarrantyTests(ServiceBase):
    def claim(self, car, problem='Gearbox noise'):
        return self.client.post('/api/cars/staff/warranty-claims/', {'car': car.id, 'problem': problem}, format='json')

    def test_used_car_and_void_warranty_are_refused(self):
        self.assertIn('no warranty', self.claim(self.used_car).data['error'])
        r = self.client.patch(f'/api/cars/staff/customer-cars/{self.new_car.id}/', {'warranty_void': True}, format='json')
        self.assertEqual(r.status_code, 400)                                   # a reason is needed
        self.client.patch(f'/api/cars/staff/customer-cars/{self.new_car.id}/',
                          {'warranty_void': True, 'warranty_void_reason': 'Accident damage'}, format='json')
        self.assertIn('void', self.claim(self.new_car).data['error'])

    def test_approved_claim_is_a_free_repair_job(self):
        claim = self.claim(self.new_car).data
        supplier = Supplier.objects.create(name='Toyota Motor')
        r = self.client.post(f"/api/cars/staff/warranty-claims/{claim['id']}/decide/",
                             {'approve': True, 'covered_by': 'supplier', 'supplier': supplier.id, 'note': 'Known fault'},
                             format='json')
        self.assertEqual(r.status_code, 200, r.data)
        job = ServiceJob.objects.get(pk=r.data['job'])
        self.assertTrue(job.is_warranty)
        self.line(job.id, kind='part', accessory=self.oil.id, quantity=1)
        r = self.line(job.id, kind='repair', description='Gearbox seal', unit_price='200')
        self.assertEqual((Decimal(r.data['total']), Decimal(r.data['cost'])), (Decimal('0'), Decimal('212')))
        self.finish(job.id, 5000)
        self.assertEqual(self.status(job.id, 'collected').status_code, 200)    # nothing to pay
        report = self.client.get('/api/cars/staff/reports/warranty/').data
        self.assertEqual((report['summary']['approved'], report['summary']['cost_supplier']), (1, '212.00'))
        self.assertEqual(self.client.post(f"/api/cars/staff/warranty-claims/{claim['id']}/decide/",
                                          {'approve': False}, format='json').status_code, 400)  # already decided

    def test_rejected_claim(self):
        claim = self.claim(self.new_car).data
        r = self.client.post(f"/api/cars/staff/warranty-claims/{claim['id']}/decide/",
                             {'approve': False, 'note': 'Wear and tear'}, format='json')
        self.assertEqual((r.data['status'], r.data['job']), ('rejected', None))
        self.assertEqual(WarrantyClaim.objects.get().decision_note, 'Wear and tear')

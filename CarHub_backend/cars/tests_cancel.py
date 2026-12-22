from decimal import Decimal

from .models import CarModelEngine, CarUnit, Delivery, Engine, Order, Purchase, PurchaseItem, Supplier
from .purchasing import receive_purchase
from .tests_reports import UsedCarBase


class CancelTests(UsedCarBase):
    """cars/cancel.py: customer cancel keeps the deposit, shop cancel refunds everything."""

    def setUp(self):
        super().setUp()
        engine = Engine.objects.create(fuel_type='petrol', engine_type='1.8L', horsepower=140)
        self.engine = CarModelEngine.objects.create(car_model=self.car_model, engine=engine, price=Decimal('1500'))
        self.unit = CarUnit.objects.create(car_model=self.car_model, engine=self.engine, status='available',
                                           source='lot', cost=Decimal('15000'))
        self.client.force_authenticate(self.staff)

    def order(self, **body):
        """Walk-in order: stock car 21500 + used car 9000 + 1 floor mat 50 = 30550, deposit 10% = 3055."""
        self.client.force_authenticate(self.staff)
        body = {'cars': [{'unit': self.unit.id}], 'used_cars': [{'used_car': self.used.id}],
                'accessories': [{'accessory': self.mats.id, 'quantity': 1}], **body}
        r = self.client.post('/api/cars/staff/orders/new/', {'customer': self.customer.id, **body}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return Order.objects.get(pk=r.data['id'])

    def payment(self, order, kind, amount):
        self.client.force_authenticate(self.staff)
        return self.client.post(f'/api/cars/staff/orders/{order.id}/payments/',
                                {'kind': kind, 'method': 'cash', 'amount': str(amount)}, format='json')

    def staff_cancel(self, order, by, reason=''):
        self.client.force_authenticate(self.staff)
        return self.client.post(f'/api/cars/staff/orders/{order.id}/cancel/', {'by': by, 'reason': reason}, format='json')

    def refresh(self, *objs):
        for o in objs:
            o.refresh_from_db()

    def test_customer_cancels_after_deposit_keeps_deposit_and_releases_everything(self):
        order = self.order(delivery=True, delivery_address='Street 1', delivery_phone='012')
        self.assertEqual(self.payment(order, 'deposit', order.deposit_amount).status_code, 201)
        self.refresh(self.unit, self.mats)
        self.assertEqual((self.unit.status, self.used_status(), self.mats.stock_quantity), ('reserved', 'reserved', 2))

        self.client.force_authenticate(self.user)
        preview = self.client.get(f'/api/cars/orders/{order.id}/cancel/').data
        self.assertEqual((preview['can_cancel'], preview['kept'], preview['refund']), (True, '3055.00', '0.00'))
        r = self.client.post(f'/api/cars/orders/{order.id}/cancel/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['status'], r.data['kept'], r.data['refund_due']), ('cancelled_by_customer', '3055.00', '0.00'))

        self.refresh(order, self.unit, self.mats)
        self.assertEqual((self.unit.status, self.used_status(), self.mats.stock_quantity), ('available', 'available', 3))
        self.assertIsNone(order.items.get().unit)
        self.assertEqual(order.delivery.status, Delivery.Status.CANCELLED)
        self.assertEqual(order.cancelled_by, self.user)
        # nothing to refund, so a refund payment is refused
        self.assertEqual(self.payment(order, 'refund', '1').status_code, 400)
        # the freed car can be sold to someone else
        self.assertEqual(self.order().items.get().unit_id, self.unit.id)

    def test_customer_cancel_after_stage_payment_refunds_the_part_above_the_deposit(self):
        order = self.order()
        self.payment(order, 'deposit', order.deposit_amount)
        self.assertEqual(self.payment(order, 'stage', '5000').status_code, 201)
        self.assertEqual(self.staff_cancel(order, 'customer').status_code, 200)
        self.refresh(order)
        self.assertEqual((order.kept_amount, order.refund_due), (Decimal('3055'), Decimal('5000')))

        r = self.payment(order, 'refund', '5000.01')
        self.assertEqual(r.status_code, 400)
        self.assertIn('5000', r.data['amount'])
        self.assertEqual(self.payment(order, 'refund', '2000').status_code, 201)     # part refund
        self.assertEqual(self.payment(order, 'refund', '3000').status_code, 201)
        self.refresh(order)
        self.assertEqual((order.refund_due, order.paid_amount), (Decimal('0'), Decimal('3055')))
        self.assertEqual(self.payment(order, 'refund', '1').status_code, 400)

        money = self.client.get('/api/cars/staff/reports/money/').data
        self.assertEqual((money['summary']['deposits_kept'], money['summary']['refunds_owed']), ('3055.00', '0.00'))

    def test_shop_cancel_needs_a_reason_and_refunds_everything(self):
        order = self.order()
        self.payment(order, 'deposit', order.deposit_amount)
        r = self.staff_cancel(order, 'shop')
        self.assertEqual(r.status_code, 400)
        self.refresh(order)
        self.assertEqual(order.status, 'reserved')

        r = self.staff_cancel(order, 'shop', 'The factory stopped making this model.')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['kept_amount'], r.data['refund_due']), ('0.00', '3055.00'))
        money = self.client.get('/api/cars/staff/reports/money/').data
        self.assertEqual(money['summary']['refunds_owed'], '3055.00')
        self.assertEqual(money['refunds_owed'][0]['refund_due'], '3055.00')

        self.client.force_authenticate(self.user)
        detail = self.client.get(f'/api/cars/orders/{order.id}/').data
        self.assertEqual((detail['status'], detail['cancel_reason'], detail['refund_due']),
                         ('cancelled_by_shop', 'The factory stopped making this model.', '3055.00'))

    def test_unpaid_order_cancel_keeps_nothing_and_completed_or_cancelled_cannot_be_cancelled(self):
        order = self.order()
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get(f'/api/cars/orders/{order.id}/cancel/').data['kept'], '0.00')
        self.assertEqual(self.client.post(f'/api/cars/orders/{order.id}/cancel/', {}, format='json').status_code, 200)
        self.assertEqual(self.client.post(f'/api/cars/orders/{order.id}/cancel/', {}, format='json').status_code, 400)

        done = self.order()
        self.assertEqual(self.payment(done, 'full', done.balance_due).status_code, 201)
        r = self.staff_cancel(done, 'shop', 'test')
        self.assertEqual(r.status_code, 400)
        self.assertIn('completed', r.data['error'])
        self.client.force_authenticate(self.other)   # someone else's order: 404
        self.assertEqual(self.client.post(f'/api/cars/orders/{done.id}/cancel/', {}, format='json').status_code, 404)

    def test_status_dropdown_only_switches_reserved_and_ready(self):
        order = self.order()
        url = f'/api/cars/staff/orders/{order.id}/'
        self.assertEqual(self.client.patch(url, {'status': 'reserved'}, format='json').status_code, 400)   # no deposit yet
        self.payment(order, 'deposit', order.deposit_amount)
        self.assertEqual(self.client.patch(url, {'status': 'ready_for_pickup'}, format='json').status_code, 200)
        self.assertEqual(self.client.patch(url, {'status': 'cancelled_by_shop'}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'status': 'completed'}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'status': 'reserved'}, format='json').status_code, 200)

    def test_factory_car_of_cancelled_order_becomes_stock_when_the_purchase_arrives(self):
        self.unit.status = 'sold'
        self.unit.save()
        order = self.order(cars=[{'car_model': self.car_model.id, 'engine': self.engine.id}], used_cars=[], accessories=[])
        self.payment(order, 'deposit', order.deposit_amount)
        waiting = order.items.get().unit
        self.assertEqual(waiting.status, 'on_order')
        self.staff_cancel(order, 'shop', 'Customer changed their mind on the phone')
        waiting.refresh_from_db()
        self.assertEqual((waiting.status, waiting.order_items.count()), ('on_order', 0))   # stays on order, no customer

        purchase = Purchase.objects.create(supplier=Supplier.objects.create(name='Toyota Factory'))
        PurchaseItem.objects.create(purchase=purchase, car_model=self.car_model, engine=self.engine,
                                    quantity=1, unit_cost=Decimal('16000'))
        before = CarUnit.objects.count()
        receive_purchase(purchase.id)
        waiting.refresh_from_db()
        self.assertEqual((waiting.status, waiting.cost, CarUnit.objects.count()), ('available', Decimal('16000'), before))

        # a factory order that was never placed: staff delete it on the Car Units page
        other = self.order(cars=[{'car_model': self.car_model.id, 'engine': self.engine.id}], used_cars=[], accessories=[])
        self.unit.refresh_from_db()
        waiting.status = 'sold'
        waiting.save()
        self.payment(other, 'deposit', other.deposit_amount)
        unit = other.items.get().unit
        self.staff_cancel(other, 'customer')
        self.assertEqual(self.client.delete(f'/api/cars/staff/units/{unit.id}/').status_code, 204)

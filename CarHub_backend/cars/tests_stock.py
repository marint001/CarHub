"""In-stock cars on the website: grouped list, locked "Buy this car", deposit refused when the last one is gone."""
from decimal import Decimal

from django.contrib.auth.models import User

from accounts.models import CustomerProfile
from .models import CarModelColor, CarUnit, Color, Order, Payment
from .tests import Base


class StockBase(Base):
    def setUp(self):
        super().setUp()
        self.red = CarModelColor.objects.create(car_model=self.car_model, price=Decimal('500'),
                                                color=Color.objects.create(name='Red', hex_code='#ff0000'))
        self.blue = CarModelColor.objects.create(car_model=self.car_model, price=Decimal('0'),
                                                 color=Color.objects.create(name='Blue', hex_code='#0000ff'))
        self.red1 = self.unit(self.red)
        self.red2 = self.unit(self.red)
        self.blue1 = self.unit(self.blue)
        self.other = User.objects.create_user('other', password='x')
        CustomerProfile.objects.create(user=self.other)

    def unit(self, color, status='available'):
        # VINs are unique; the website must never show them
        return CarUnit.objects.create(car_model=self.car_model, color=color, status=status, source='lot',
                                      vin=f'SECRETVIN{CarUnit.objects.count() + 1}')

    def add_stock(self, unit, quantity=1, user=None):
        self.client.force_authenticate(user or self.user)
        return self.client.post('/api/cars/cart/stock/add/', {'unit_id': unit.id, 'quantity': quantity}, format='json')

    def place(self, user=None):
        self.client.force_authenticate(user or self.user)
        return self.client.post('/api/cars/orders/place/', {}, format='json')

    def pay(self, order_id, user=None):
        self.client.force_authenticate(user or self.user)
        return self.client.post(f'/api/cars/orders/{order_id}/pay-deposit/', {'method': 'card'}, format='json')


class StockListTests(StockBase):
    def test_identical_cars_are_grouped_and_secrets_hidden(self):
        CarUnit.objects.create(car_model=self.car_model, color=self.red, status='reserved', source='lot')  # not on sale
        r = self.client.get('/api/cars/stock/')
        self.assertEqual(r.status_code, 200)
        by_color = {g['color']['name']: g for g in r.data}
        self.assertEqual(by_color['Red']['count'], 2)
        self.assertEqual(by_color['Blue']['count'], 1)
        self.assertEqual(by_color['Red']['unit_id'], self.red1.id)          # the group id = its oldest car
        self.assertEqual(Decimal(by_color['Red']['price']), Decimal('20500'))
        text = str(r.data)
        for secret in ('SECRETVIN', 'vin', 'cost', "'code'"):
            self.assertNotIn(secret, text)

    def test_detail_by_any_car_of_the_group(self):
        r = self.client.get(f'/api/cars/stock/{self.red2.id}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual((r.data['unit_id'], r.data['count']), (self.red1.id, 2))
        self.red1.status = 'sold'
        self.red1.save()
        self.assertEqual(self.client.get(f'/api/cars/stock/{self.red1.id}/').status_code, 404)


class StockCartTests(StockBase):
    def test_quantity_limited_to_cars_in_stock(self):
        self.assertEqual(self.add_stock(self.red1, 2).status_code, 201)
        self.assertEqual(self.add_stock(self.red1).status_code, 400)       # only 2 red ones
        cart = self.client.get('/api/cars/cart/').data
        line = cart['items'][0]
        self.assertEqual((line['from_stock'], line['stock_left'], line['quantity']), (True, 2, 2))
        r = self.client.patch(f"/api/cars/cart/item/{line['id']}/update/", {'quantity': 3}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_stock_line_and_configured_line_stay_separate(self):
        self.add_stock(self.red1)
        self.client.post('/api/cars/cart/add/', {'car_model_id': self.car_model.id, 'color_id': self.red.id}, format='json')
        items = self.client.get('/api/cars/cart/').data['items']
        self.assertEqual(sorted(i['from_stock'] for i in items), [False, True])

    def test_sold_car_cannot_be_added(self):
        self.blue1.status = 'reserved'
        self.blue1.save()
        self.assertEqual(self.add_stock(self.blue1).status_code, 404)


class StockDepositTests(StockBase):
    def test_deposit_reserves_one_of_the_exact_cars(self):
        self.add_stock(self.blue1)
        order_id = self.place().data['order_id']
        self.assertEqual(self.pay(order_id).status_code, 200)
        item = Order.objects.get(pk=order_id).items.get()
        self.assertTrue(item.from_stock)
        self.assertEqual(item.unit_id, self.blue1.id)
        self.blue1.refresh_from_db()
        self.assertEqual(self.blue1.status, 'reserved')

    def test_last_car_taken_by_someone_else_refuses_the_deposit(self):
        self.add_stock(self.blue1)
        mine = self.place().data['order_id']
        self.add_stock(self.blue1, user=self.other)
        theirs = self.place(user=self.other).data['order_id']
        self.assertEqual(self.pay(theirs, user=self.other).status_code, 200)   # they paid first

        units_before = CarUnit.objects.count()
        r = self.pay(mine)
        self.assertEqual(r.status_code, 400)
        self.assertIn('just sold', r.data['error'])
        order = Order.objects.get(pk=mine)
        self.assertEqual(order.status, 'pending_deposit')
        self.assertFalse(Payment.objects.filter(order=order).exists())
        self.assertEqual(CarUnit.objects.count(), units_before)                  # no factory order made

    def test_place_order_refuses_a_sold_out_stock_line(self):
        self.add_stock(self.blue1)
        self.blue1.status = 'sold'
        self.blue1.save()
        r = self.place()
        self.assertEqual(r.status_code, 400)
        self.assertIn('just sold', r.data['error'])

import errno
from importlib import import_module
from unittest import mock

from django.apps import apps
from django.contrib.auth.models import Group, User
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from cars.models import Accessory

from .models import CustomerProfile
from .roles import role_of, set_role

URL = '/api/accounts/staff/users/'
PASSWORD = 'Blue-Car-2026'


def make_staff(username, role):
    user = User.objects.create_user(username, password=PASSWORD)
    set_role(user, role)
    return User.objects.get(pk=user.pk)


class RoleAccessTests(APITestCase):
    """What each role can open. GET answers 200 when allowed, 403 when not."""
    S = '/api/cars/staff/'

    def setUp(self):
        self.users = {r: make_staff(r, r) for r in ('admin', 'sales', 'stock')}
        self.users['norole'] = User.objects.create_user('norole', password=PASSWORD, is_staff=True)
        self.users['customer'] = User.objects.create_user('buyer', password=PASSWORD)

    def status(self, who, url, method='get', data=None):
        self.client.force_authenticate(self.users[who])
        return getattr(self.client, method)(url, data or {}, format='json').status_code if method != 'get' \
            else self.client.get(url).status_code

    def check(self, url, allowed):
        for who in self.users:
            self.assertEqual(self.status(who, url), 200 if who in allowed else 403, f'{who} {url}')

    def test_who_can_open_what(self):
        S = self.S
        for path in ('orders/', 'customers/', 'service-jobs/', 'customer-cars/', 'warranty-claims/', 'commissions/',
                     'crud/deliveries/', 'crud/service-types/', 'crud/referral-codes/'):
            self.check(S + path, {'admin', 'sales'})
        for path in ('purchases/', 'suppliers/', 'purchase-options/', 'crud/purchases/', 'crud/purchase-items/'):
            self.check(S + path, {'admin', 'stock'})
        for path in ('used-cars/', 'units/', 'unit-choices/', 'crud/accessories/', 'crud/brands/', 'crud/brands/meta/',
                     'dashboard/', 'settings/', 'crud/'):
            self.check(S + path, {'admin', 'sales', 'stock'})
        for path in (S + 'reports/sales/', S + 'reports/money/', URL):
            self.check(path, {'admin'})
        self.check('/api/accounts/staff/me/', {'admin', 'sales', 'stock'})
        self.check('/api/accounts/users/', {'admin', 'sales', 'stock'})  # was open to every customer

    def test_sales_can_read_but_not_change_stock(self):
        brand = {'name': 'Kia'}
        self.assertEqual(self.status('sales', self.S + 'crud/brands/', 'post', brand), 403)
        self.assertEqual(self.status('stock', self.S + 'crud/brands/', 'post', brand), 201)
        self.assertEqual(self.status('sales', self.S + 'used-cars/', 'post'), 403)
        self.assertEqual(self.status('sales', self.S + 'units/', 'post'), 403)

    def test_stock_cannot_sell(self):
        self.assertEqual(self.status('stock', self.S + 'orders/new/', 'post'), 403)
        self.assertEqual(self.status('stock', self.S + 'orders/1/payments/', 'post'), 403)
        self.assertEqual(self.status('sales', self.S + 'orders/new/', 'post'), 400)  # allowed, but the body is empty

    def test_only_admin_changes_settings_and_commissions(self):
        for who in ('sales', 'stock'):
            self.assertEqual(self.status(who, self.S + 'settings/', 'patch', {'deposit_percent': '5'}), 403)
            self.assertEqual(self.status(who, self.S + 'commissions/1/', 'patch', {'status': 'paid'}), 403)
        self.assertEqual(self.status('admin', self.S + 'settings/', 'patch', {'deposit_percent': '5'}), 200)

    def test_every_staff_route_refuses_customers_and_staff_without_role(self):
        from cars.urls import urlpatterns
        checked = 0
        for p in urlpatterns:
            perms = getattr(getattr(p.callback, 'cls', None), 'permission_classes', [])
            if str(p.pattern).lstrip('^').startswith('staff/'):
                checked += 1
                self.assertTrue(any(c.__name__ == 'HasStaffRole' for c in perms), str(p.pattern))
        self.assertGreater(checked, 100)

    def test_me_returns_role(self):
        self.client.force_authenticate(self.users['stock'])
        self.assertEqual(self.client.get('/api/accounts/staff/me/').data['role'], 'stock')

    def test_staff_change_their_own_profile(self):
        me = '/api/accounts/staff/me/'
        for who in ('admin', 'sales', 'stock'):
            self.client.force_authenticate(self.users[who])
            r = self.client.patch(me, {'first_name': 'Dara', 'last_name': 'Sok', 'email': 'd@x.com'}, format='json')
            self.assertEqual((r.status_code, r.data['first_name'], r.data['role']), (200, 'Dara', who))
            user = User.objects.get(pk=self.users[who].pk)
            self.assertEqual((user.first_name, user.last_name, user.email), ('Dara', 'Sok', 'd@x.com'))
        self.assertEqual(self.client.patch(me, {'email': 'nope'}, format='json').status_code, 400)
        for bad in ({'is_superuser': True}, {'username': 'x'}, {'role': 'admin'}):
            self.assertEqual(self.client.patch(me, {**bad, 'first_name': 'No'}, format='json').status_code, 400)
        user = User.objects.get(pk=user.pk)
        self.assertEqual((user.first_name, user.email, user.is_superuser), ('Dara', 'd@x.com', False))
        for who in ('norole', 'customer'):
            self.assertEqual(self.status(who, me, 'patch', {'first_name': 'x'}), 403)


class StaffUserTests(APITestCase):
    def setUp(self):
        self.admin = make_staff('boss', 'admin')
        self.client.force_authenticate(self.admin)

    def create(self, **kw):
        return self.client.post(URL, {'username': 'sokha', 'password': PASSWORD, **kw}, format='json')

    def patch(self, user, **kw):
        return self.client.patch(f'{URL}{user.pk}/', kw, format='json')

    def test_create_staff_and_log_in(self):
        r = self.create(role='sales', first_name='Sokha')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['role'], 'sales')
        self.assertNotIn('password', r.data)
        self.client.force_authenticate(None)
        token = self.client.post('/api/token/', {'username': 'sokha', 'password': PASSWORD}).data['access']
        self.assertIsNotNone(User.objects.get(username='sokha').last_login)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        self.assertEqual(self.client.get('/api/accounts/staff/me/').data['role'], 'sales')

    def test_create_customer_gets_profile(self):
        r = self.create(role='', phone='012 345 678', is_vip=True)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['role'], r.data['phone'], r.data['is_vip']), ('', '012 345 678', True))
        self.assertFalse(User.objects.get(username='sokha').is_staff)
        self.assertIn('phone', self.create(username='other', phone='012 345 678').data)  # same phone refused

    def test_bad_create_saves_nothing(self):
        for body in ({'password': '12345678'}, {'password': ''}, {'role': 'king'}, {'username': 'boss'},
                     {'role': 'sales', 'phone': '1'}):
            self.assertEqual(self.create(**body).status_code, 400, body)
        self.assertEqual(self.client.post(URL, {'username': 'sokha'}, format='json').status_code, 400)
        self.assertEqual(User.objects.count(), 1)

    def test_change_role_both_ways(self):
        user = make_staff('dara', 'sales')
        user.groups.add(Group.objects.get_or_create(name='VIP')[0])
        self.assertEqual(self.patch(user, role='stock').data['role'], 'stock')
        self.assertEqual(set(user.groups.values_list('name', flat=True)), {'VIP', 'Stock'})
        self.assertEqual(self.patch(user, role='').data['role'], '')
        user.refresh_from_db()
        self.assertFalse(user.is_staff)
        self.assertTrue(CustomerProfile.objects.filter(user=user).exists())

    def test_deactivated_user_cannot_log_in_and_keeps_role(self):
        user = make_staff('dara', 'sales')
        r = self.patch(user, is_active=False)
        self.assertEqual((r.data['is_active'], r.data['role']), (False, 'sales'))
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post('/api/token/', {'username': 'dara', 'password': PASSWORD}).status_code, 401)

    def test_cannot_lock_yourself_out(self):
        self.assertEqual(self.patch(self.admin, role='sales').status_code, 400)
        self.assertEqual(self.patch(self.admin, is_active=False).status_code, 400)
        self.assertEqual(self.patch(self.admin, first_name='Roeun', role='admin', is_active=True).status_code, 200)

    def test_admin_cannot_touch_superuser(self):
        root = User.objects.create_superuser('root', password=PASSWORD)
        self.assertEqual(self.patch(root, email='x@example.com').status_code, 403)
        r = self.client.post(f'{URL}{root.pk}/reset-password/', {'new_password': 'Other-Car-2027'}, format='json')
        self.assertEqual(r.status_code, 403)
        root.refresh_from_db()
        self.assertTrue(root.check_password(PASSWORD))

    def test_cannot_make_superuser_or_delete(self):
        r = self.create(role='sales', is_superuser=True, is_staff=True)
        self.assertFalse(User.objects.get(pk=r.data['id']).is_superuser)
        self.assertEqual(self.client.delete(f"{URL}{r.data['id']}/").status_code, 405)

    def test_reset_password(self):
        user = make_staff('dara', 'sales')
        url = f'{URL}{user.pk}/reset-password/'
        for bad in ('123', '', None, 12345678):
            self.assertEqual(self.client.post(url, {'new_password': bad}, format='json').status_code, 400, bad)
        self.assertEqual(self.client.post(url, {'new_password': 'Other-Car-2027'}, format='json').status_code, 200)
        user.refresh_from_db()
        self.assertTrue(user.check_password('Other-Car-2027'))

    def test_filters(self):
        make_staff('dara', 'sales')
        User.objects.create_superuser('root', password=PASSWORD)
        self.create(role='', phone='099111222')
        names = lambda q: {u['username'] for u in self.client.get(URL + q).data['results']}
        self.assertEqual(names('?type=staff'), {'boss', 'dara', 'root'})
        self.assertEqual(names('?type=customer'), {'sokha'})
        self.assertEqual(names('?role=admin'), {'boss', 'root'})
        self.assertEqual(names('?role=sales'), {'dara'})
        self.assertEqual(names('?search=099111'), {'sokha'})

    def test_migration_keeps_existing_staff_working(self):
        old = User.objects.create_user('old', password=PASSWORD, is_staff=True)
        customer = User.objects.create_user('buyer', password=PASSWORD)
        import_module('accounts.migrations.0003_staff_roles').create_roles(apps, None)
        self.assertEqual(role_of(old), 'admin')
        self.assertEqual(customer.groups.count(), 0)


class UploadErrorTests(APITestCase):
    def test_unwritable_media_folder_gives_a_readable_message(self):
        self.client.force_authenticate(make_staff('store', 'stock'))
        accessory = Accessory.objects.create(name='Mat', price=5)
        with mock.patch('django.core.files.storage.FileSystemStorage._save',
                        side_effect=PermissionError(errno.EACCES, 'Permission denied')), \
                self.assertLogs('config.exceptions', 'ERROR'):
            r = self.client.post('/api/cars/staff/crud/accessory-images/', {
                'accessory': accessory.pk, 'is_primary': 'true', 'order': '1',
                'image': SimpleUploadedFile('a.gif', b'GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!'
                                            b'\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02'
                                            b'\x02D\x01\x00;', 'image/gif')}, format='multipart')
        self.assertEqual(r.status_code, 500)
        self.assertIn('media folder is not writable', r.data['detail'])
        self.assertEqual(accessory.images.count(), 0)

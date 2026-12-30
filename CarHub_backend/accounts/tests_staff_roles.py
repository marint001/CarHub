from django.contrib.auth.models import Group, User
from rest_framework.test import APITestCase

from .models import StaffRole
from .roles import AREAS, EDIT, VIEW, access_of
from .tests_staff_users import PASSWORD, make_staff

URL = '/api/accounts/staff/roles/'
USERS = '/api/accounts/staff/users/'
S = '/api/cars/staff/'


class StaffRoleTests(APITestCase):
    def setUp(self):
        self.admin = make_staff('boss', 'admin')
        self.client.force_authenticate(self.admin)

    def create(self, name='Mechanic', **access):
        return self.client.post(URL, {'name': name, 'access': access}, format='json')

    def test_starts_with_the_three_old_roles(self):
        rows = {r['slug']: r for r in self.client.get(URL).data}
        self.assertEqual(list(rows), ['admin', 'sales', 'stock'])
        self.assertEqual((rows['admin']['is_locked'], rows['admin']['people'], rows['admin']['access']['orders']), (True, 1, EDIT))
        self.assertEqual(rows['sales']['access'], {'orders': EDIT, 'service': EDIT, 'commissions': VIEW})
        self.assertEqual([a['key'] for a in self.client.get(URL + 'areas/').data], list(AREAS))

    def test_custom_role_can_do_exactly_what_was_ticked(self):
        r = self.create(service=EDIT, used_cars=VIEW, orders='')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['slug'], r.data['access']), ('mechanic', {'service': EDIT, 'used_cars': VIEW}))
        r = self.client.post(USERS, {'username': 'vuthy', 'password': PASSWORD, 'role': 'mechanic'}, format='json')
        self.assertEqual((r.status_code, r.data['role'], r.data['role_name']), (201, 'mechanic', 'Mechanic'))

        self.client.force_authenticate(User.objects.get(username='vuthy'))
        me = self.client.get('/api/accounts/staff/me/').data
        self.assertEqual((me['role'], me['role_name'], me['access']), ('mechanic', 'Mechanic', {'service': EDIT, 'used_cars': VIEW}))
        for path, status in (('service-jobs/', 200), ('used-cars/', 200), ('dashboard/', 200), ('orders/', 403),
                             ('purchases/', 403), ('commissions/', 403), ('reports/sales/', 403), ('crud/deliveries/', 403)):
            self.assertEqual(self.client.get(S + path).status_code, status, path)
        self.assertEqual(self.client.post(S + 'used-cars/', {}).status_code, 403)           # only View
        self.assertEqual(self.client.post(S + 'crud/service-types/', {}).status_code, 400)  # Edit; the body is empty
        for url in (URL, USERS):  # users and roles stay with Admin
            self.assertEqual(self.client.get(url).status_code, 403)

    def test_working_with_cars_allows_reading_the_lists_it_needs(self):
        self.create('Buyer', purchases=EDIT)
        self.client.force_authenticate(make_staff('buyer', 'buyer'))
        for path in ('crud/brands/', 'crud/accessories/', 'units/', 'unit-options/', 'used-car-options/', 'crud/suppliers/'):
            self.assertNotEqual(self.client.get(S + path).status_code, 403, path)
        self.assertEqual(self.client.post(S + 'crud/brands/', {'name': 'Kia'}).status_code, 403)

    def test_change_applies_at_once_and_rename_keeps_people(self):
        sales = make_staff('dara', 'sales')
        role = StaffRole.objects.get(slug='sales')
        r = self.client.patch(f'{URL}{role.pk}/', {'name': 'Sales team', 'access': {'orders': VIEW}}, format='json')
        self.assertEqual((r.status_code, r.data['slug'], r.data['people']), (200, 'sales', 1))
        sales = User.objects.get(pk=sales.pk)
        self.assertEqual(access_of(sales), {'orders': VIEW})
        self.client.force_authenticate(sales)
        self.assertEqual(self.client.get(S + 'orders/').status_code, 200)
        self.assertEqual(self.client.post(S + 'orders/new/', {}, format='json').status_code, 403)

    def test_admin_role_is_locked(self):
        url = f"{URL}{StaffRole.objects.get(slug='admin').pk}/"
        self.assertEqual(self.client.patch(url, {'access': {}}, format='json').status_code, 400)
        self.assertEqual(self.client.delete(url).status_code, 400)

    def test_delete_only_when_nobody_has_it(self):
        role = StaffRole.objects.get(pk=self.create().data['id'])
        user = make_staff('vuthy', 'mechanic')
        self.assertIn('1 user(s)', str(self.client.delete(f'{URL}{role.pk}/').data['detail']))
        self.client.patch(f'{USERS}{user.pk}/', {'role': 'stock'}, format='json')
        self.assertEqual(self.client.delete(f'{URL}{role.pk}/').status_code, 204)
        self.assertFalse(Group.objects.filter(name='Mechanic').exists())

    def test_bad_roles_are_refused(self):
        for name in ('sales', 'VIP', 'Customer', '', '   '):
            self.assertEqual(self.create(name).status_code, 400, name)
        for access in ({'moon': EDIT}, {'orders': 'all'}, {'reports': EDIT}, {'settings': VIEW}):
            self.assertEqual(self.create(**access).status_code, 400, access)
        r = self.client.post(URL, {'name': 'List', 'access': ['orders']}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(StaffRole.objects.count(), 3)

    def test_khmer_names_get_a_slug(self):
        self.assertEqual([self.create(n).data['slug'] for n in ('ជាង', 'លក់')], ['role', 'role-2'])

    def test_user_list_does_not_query_per_user(self):
        for i in range(3):
            make_staff(f'a{i}', 'sales')
        with self.assertNumQueries(6):
            self.client.get(USERS)
        for i in range(5):
            make_staff(f'b{i}', 'stock')
        with self.assertNumQueries(6):
            self.client.get(USERS)

from django.contrib.auth.models import User
from rest_framework.test import APITestCase

from .models import CustomerProfile


class ProfileAndPasswordTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user('dara', 'dara@example.com', 'OldPass!2026')
        CustomerProfile.objects.create(user=self.user, phone='012345678', address='Phnom Penh')
        self.client.force_authenticate(self.user)

    # ---- profile ----

    def test_get_profile(self):
        r = self.client.get('/api/accounts/me/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['phone'], '012345678')
        self.assertIn('member_since', r.data)

    def test_patch_changes_only_sent_fields(self):
        r = self.client.patch('/api/accounts/me/', {'phone': '099 111 222', 'email': 'new@example.com'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, 'new@example.com')
        self.assertEqual(self.user.customer_profile.phone, '099 111 222')
        self.assertEqual(self.user.customer_profile.address, 'Phnom Penh')  # not sent, not changed

    def test_patch_refuses_username_and_unknown_keys(self):
        r = self.client.patch('/api/accounts/me/', {'username': 'hacker', 'phone': '1'}, format='json')
        self.assertEqual(r.status_code, 400)
        self.user.refresh_from_db()
        self.assertEqual(self.user.username, 'dara')
        self.assertEqual(self.user.customer_profile.phone, '012345678')  # nothing saved

    def test_patch_bad_email(self):
        r = self.client.patch('/api/accounts/me/', {'email': 'not-an-email'}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_staff_without_profile_gets_404_not_500(self):
        staff = User.objects.create_user('boss', password='x', is_staff=True)
        self.client.force_authenticate(staff)
        self.assertEqual(self.client.get('/api/accounts/me/').status_code, 404)

    def test_needs_login(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/api/accounts/me/').status_code, 401)

    # ---- password ----

    def test_change_password(self):
        r = self.client.post('/api/accounts/change-password/',
                             {'current_password': 'OldPass!2026', 'new_password': 'Brand-new-2027'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('Brand-new-2027'))

    def test_wrong_current_password(self):
        r = self.client.post('/api/accounts/change-password/',
                             {'current_password': 'nope', 'new_password': 'Brand-new-2027'}, format='json')
        self.assertEqual(r.status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('OldPass!2026'))

    def test_weak_new_password_refused(self):
        for weak in ['123', '12345678', 'password']:
            r = self.client.post('/api/accounts/change-password/',
                                 {'current_password': 'OldPass!2026', 'new_password': weak}, format='json')
            self.assertEqual(r.status_code, 400, weak)
            self.assertIn('error', r.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('OldPass!2026'))


class RegisterPasswordTests(APITestCase):
    URL = '/api/accounts/register/'

    def body(self, password, username='sokha'):
        return {'username': username, 'email': 'sokha@example.com', 'password': password}

    def test_weak_password_refused_and_nothing_saved(self):
        # too short, only numbers, too common, too like the username
        for weak in ['Ab1!', '12345678', 'password', 'sokha123']:
            r = self.client.post(self.URL, self.body(weak), format='json')
            self.assertEqual(r.status_code, 400, weak)
            self.assertIn('password', r.data)
        self.assertFalse(User.objects.filter(username='sokha').exists())
        self.assertEqual(CustomerProfile.objects.count(), 0)

    def test_good_password_registers(self):
        r = self.client.post(self.URL, self.body('Blue-Car-2026'), format='json')
        self.assertEqual(r.status_code, 201)
        user = User.objects.get(username='sokha')
        self.assertTrue(user.check_password('Blue-Car-2026'))
        self.assertTrue(CustomerProfile.objects.filter(user=user).exists())

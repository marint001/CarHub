from rest_framework.test import APITestCase

from accounts.models import StaffRole
from accounts.tests_staff_users import make_staff

from .models import FooterColumn, Testimonial

PUBLIC = '/api/website/'
FOOTER = '/api/website/staff/footer/'
CRUD = '/api/cars/staff/crud/testimonials/'


class WebsiteTests(APITestCase):
    def setUp(self):
        self.admin = make_staff('boss', 'admin')
        self.sales = make_staff('dara', 'sales')

    def body(self, url='/used-cars'):
        return {'about': 'Hello', 'bottom': 'Bye', 'columns': [
            {'title': 'Shop', 'links': [{'label': 'B', 'url': url}, {'label': 'A', 'url': '/'}]}, {'title': 'Empty', 'links': []}]}

    def test_public_page_has_a_footer_and_no_invented_customers(self):
        self.client.credentials(HTTP_AUTHORIZATION='Bearer old-token')  # must not matter on a public page
        r = self.client.get(PUBLIC)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['testimonials'], [])
        self.assertEqual([c['title'] for c in r.data['footer']['columns']], ['Quick Links', 'Our Services'])

    def test_hidden_testimonials_stay_hidden(self):
        self.client.force_authenticate(self.admin)
        for name, visible in (('Sokha', 'true'), ('Hidden', 'false')):
            r = self.client.post(CRUD, {'name': name, 'text': 'Good', 'rating': 4, 'is_visible': visible})
            self.assertEqual(r.status_code, 201, r.data)
        self.client.force_authenticate(None)
        rows = self.client.get(PUBLIC).data['testimonials']
        self.assertEqual([(t['name'], t['rating'], t['image']) for t in rows], [('Sokha', 4, None)])

    def test_footer_is_replaced_in_the_given_order(self):
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.put(FOOTER, self.body(), format='json').status_code, 200)
        footer = self.client.get(PUBLIC).data['footer']
        self.assertEqual((footer['about'], footer['bottom']), ('Hello', 'Bye'))
        self.assertEqual([c['title'] for c in footer['columns']], ['Shop', 'Empty'])
        self.assertEqual([link['label'] for link in footer['columns'][0]['links']], ['B', 'A'])

    def test_bad_links_change_nothing(self):
        self.client.force_authenticate(self.admin)
        for url in ('javascript:alert(1)', '//evil.com', 'used-cars', '/a b', ''):
            self.assertEqual(self.client.put(FOOTER, self.body(url), format='json').status_code, 400, url)
        self.assertEqual(FooterColumn.objects.count(), 2)
        for url in ('https://facebook.com/carhub', 'tel:+85512345678', 'mailto:a@b.com'):
            self.assertEqual(self.client.put(FOOTER, self.body(url), format='json').status_code, 200, url)

    def test_who_may_edit_the_website(self):
        self.client.force_authenticate(self.sales)
        self.assertEqual(self.client.get(FOOTER).status_code, 403)
        self.assertEqual(self.client.get(CRUD).status_code, 403)
        StaffRole.objects.filter(slug='sales').update(access={'website': 'view'})
        self.assertEqual(self.client.get(FOOTER).status_code, 200)
        self.assertEqual(self.client.put(FOOTER, self.body(), format='json').status_code, 403)
        self.assertEqual(self.client.post(CRUD, {'name': 'x', 'text': 'y'}).status_code, 403)
        self.assertEqual(Testimonial.objects.count(), 0)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(FOOTER).status_code, 401)

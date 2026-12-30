from datetime import date, datetime
from io import BytesIO

from django.contrib.auth.models import User
from django.test import SimpleTestCase
from openpyxl import load_workbook

from .report_excel import DAY, SHEETS, SUMMARY, TITLES, convert, read_zone
from .service import today
from .tests_service import ServiceBase

REPORTS = '/api/cars/staff/reports/'


class ReportExcelTests(ServiceBase):  # has one completed order: a new car and a used car
    def excel(self, name, **params):
        r = self.client.get(f'{REPORTS}{name}/', {'export': 'xlsx', **params})
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        self.assertIn('spreadsheetml', r['Content-Type'])
        return load_workbook(BytesIO(r.content))

    def rows(self, sheet):
        head, *rows = sheet.iter_rows(values_only=True)
        return [dict(zip(head, row)) for row in rows]

    def test_every_report_downloads(self):
        for name in TITLES:
            book = self.excel(name)
            self.assertEqual(book.sheetnames, ['Summary'] + [s[0] for s in SHEETS[name]])

    def test_sales_are_the_same_as_on_the_page(self):
        data = self.client.get(REPORTS + 'sales/').data
        book = self.excel('sales')
        rows = self.rows(book['Sales'])
        self.assertEqual(len(rows), len(data['rows']))
        for shown, row in zip(data['rows'], rows):
            self.assertEqual(row['Revenue'], float(shown['revenue']))
            self.assertEqual(row['Item'], shown['item'])
        self.assertIsInstance(rows[0]['Date'], datetime)      # a real Excel date
        self.assertEqual(rows[0]['Type'], 'New car')
        summary = dict(book['Summary'].iter_rows(max_col=2, values_only=True))
        self.assertEqual(summary['Revenue'], float(data['summary']['revenue']))
        self.assertTrue(self.rows(book['New car price details']))

    def test_filters_are_used_and_named(self):
        book = self.excel('sales', type='used_car', **{'from': str(today())})
        self.assertEqual({r['Type'] for r in self.rows(book['Sales'])}, {'Used car'})
        summary = dict(book['Summary'].iter_rows(max_col=2, values_only=True))
        self.assertEqual((summary['Type'], summary['From']), ('Used car', str(today())))
        self.assertEqual(self.client.get(REPORTS + 'sales/', {'export': 'xlsx', 'from': 'x'}).status_code, 400)

    def test_a_name_never_becomes_a_formula(self):
        User.objects.filter(pk=self.user.pk).update(first_name='=1+1', last_name='')
        cell = self.excel('sales')['Sales']['C2']
        self.assertEqual((cell.value, cell.data_type), ('=1+1', 's'))

    def test_needs_the_reports_area(self):
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get(REPORTS + 'sales/', {'export': 'xlsx'}).status_code, 403)


class ConvertTests(SimpleTestCase):
    def test_date_follows_the_time_zone_of_the_reader(self):
        moment = '2026-12-29T20:00:00Z'
        self.assertEqual(convert(moment, DAY, read_zone('Asia/Phnom_Penh')), date(2026, 12, 30))
        for bad in (None, '', 'Nowhere/City', '../x'):
            self.assertEqual(convert(moment, DAY, read_zone(bad)), date(2026, 12, 29))

    def test_every_report_is_complete(self):
        self.assertTrue(set(TITLES) == set(SUMMARY) == set(SHEETS))

"""Turn a report (the same data the Reports page shows) into an Excel file: first a Summary sheet, then one
sheet per table. Numbers and dates are real Excel numbers and dates, so they can be summed and sorted.

To add a column: add it to SHEETS. To add a report: add it to TITLES, SUMMARY and SHEETS.
"""
from datetime import date, datetime
from io import BytesIO
from zoneinfo import ZoneInfo

from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from .models import Brand, Supplier

MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
MONEY, NUMBER, PERCENT, DAY, LABEL, LIST, YESNO = 'money', 'number', 'percent', 'day', 'label', 'list', 'yesno'
FORMATS = {MONEY: '"$"#,##0.00', NUMBER: '#,##0', PERCENT: '0.0%', DAY: 'yyyy-mm-dd'}

TITLES = {
    'sales': 'Sales & profit', 'best-sellers': 'Best sellers', 'stock': 'Stock', 'money': 'Deposits & balances',
    'purchases': 'Purchases', 'service': 'Service', 'warranty': 'Warranty',
}

# report -> [(label, key in data['summary'], kind)]
SUMMARY = {
    'sales': [('Completed orders', 'orders', NUMBER), ('Lines', 'lines', NUMBER), ('Revenue', 'revenue', MONEY),
              ('Cost', 'cost', MONEY), ('Profit', 'profit', MONEY), ('Margin', 'margin', PERCENT),
              ('Lines without cost', 'lines_missing_cost', NUMBER),
              ('Revenue of lines without cost (not in profit)', 'revenue_missing_cost', MONEY),
              ('Discount given by staff', 'manual_discount', MONEY)],
    'best-sellers': [],
    'stock': [('New cars available', 'new_available', NUMBER), ('New cars reserved', 'new_reserved', NUMBER),
              ('New cars on order', 'new_on_order', NUMBER), ('New car stock value', 'new_stock_value', MONEY),
              ('Used cars available', 'used_available', NUMBER), ('Used car stock value', 'used_stock_value', MONEY),
              ('Accessories in stock', 'accessory_units', NUMBER),
              ('Accessory stock value', 'accessory_stock_value', MONEY),
              ('Accessories low in stock', 'accessories_low', NUMBER)],
    'money': [('Received in period', 'received', MONEY), ('Refunded in period', 'refunded', MONEY),
              ('Net received', 'net', MONEY), ('Paid to suppliers', 'paid_to_suppliers', MONEY),
              ('Net after suppliers', 'net_after_suppliers', MONEY), ('Still to collect (today)', 'to_collect', MONEY),
              ('Refunds owed (today)', 'refunds_owed', MONEY), ('Deposits kept', 'deposits_kept', MONEY),
              ('Awaiting deposits (today)', 'awaiting_deposits', MONEY),
              ('Owed to suppliers (today)', 'owed_to_suppliers', MONEY)],
    'purchases': [('Purchases', 'purchases', NUMBER), ('Lines', 'lines', NUMBER), ('Received', 'received_total', MONEY),
                  ('Still on order', 'ordered_total', MONEY), ('Total', 'total', MONEY)],
    'service': [('Jobs collected', 'jobs', NUMBER), ('Open jobs (today)', 'open_jobs', NUMBER),
                ('Revenue', 'revenue', MONEY), ('Parts cost', 'parts_cost', MONEY), ('Profit', 'profit', MONEY),
                ('Free services given', 'free_services', NUMBER), ('Value of free services', 'free_value', MONEY)],
    'warranty': [('Claims', 'claims', NUMBER), ('Open', 'open', NUMBER), ('Approved', 'approved', NUMBER),
                 ('Rejected', 'rejected', NUMBER), ('Repairs paid by the shop', 'cost_shop', MONEY),
                 ('Repairs paid by suppliers', 'cost_supplier', MONEY),
                 ('Cars under warranty (today)', 'active_warranties', NUMBER)],
}

SOLD = [('Item', 'item', None), ('Brand', 'brand', None), ('Sold', 'quantity', NUMBER), ('Orders', 'orders', NUMBER),
        ('Revenue', 'revenue', MONEY)]
ORDER = [('Order', 'order_id', None), ('Customer', 'customer', None), ('Status', 'status', LABEL),
         ('Placed', 'created_at', DAY), ('Total', 'total', MONEY), ('Delivery fee', 'delivery_fee', MONEY),
         ('Paid', 'paid', MONEY)]

# report -> [(sheet name, key in data or a function(data) -> rows, [(heading, key in the row, kind)])]
SHEETS = {
    'sales': [
        ('Sales', 'rows', [
            ('Date', 'date', DAY), ('Order', 'order_id', None), ('Customer', 'customer', None), ('Type', 'type', LABEL),
            ('Item', 'item', None), ('VIN / code', 'reference', None), ('Brand', 'brand', None),
            ('Qty', 'quantity', NUMBER), ('Unit price', 'unit_price', MONEY), ('Revenue', 'revenue', MONEY),
            ('Cost', 'cost', MONEY), ('Profit', 'profit', MONEY), ('Margin', 'margin', PERCENT),
            ('Normal price', 'list_price', MONEY), ('Discount by staff', 'manual_discount', MONEY)]),
        ('New car price details', lambda data: [
            {**part, 'order_id': r['order_id'], 'item': r['item'], 'reference': r['reference']}
            for r in data['rows'] for part in r['breakdown'] or []], [
            ('Order', 'order_id', None), ('Car', 'item', None), ('VIN / code', 'reference', None),
            ('Part', 'part', None), ('Choice', 'name', None), ('Price', 'price', MONEY)]),
    ],
    'best-sellers': [('New cars', 'new_cars', SOLD), ('Used cars', 'used_cars', SOLD),
                     ('Accessories', 'accessories', SOLD)],
    'stock': [
        ('New cars', 'new_cars', [
            ('Model', 'item', None), ('Brand', 'brand', None), ('Available', 'available', NUMBER),
            ('Reserved', 'reserved', NUMBER), ('On order', 'on_order', NUMBER), ('Stock value', 'stock_value', MONEY),
            ('Cars without cost', 'units_missing_cost', NUMBER), ('Price', 'price', MONEY)]),
        ('Used cars', 'used_cars', [
            ('Code', 'code', None), ('Car', 'item', None), ('VIN', 'vin', None), ('Mileage (km)', 'mileage', NUMBER),
            ('Condition', 'condition', LABEL), ('Status', 'status', LABEL), ('Cost', 'cost', MONEY),
            ('Price', 'price', MONEY), ('Days in stock', 'days_in_stock', NUMBER)]),
        ('Accessories', 'accessories', [
            ('Code', 'code', None), ('Name', 'name', None), ('Brand', 'brand', None), ('In stock', 'quantity', NUMBER),
            ('Cost', 'cost', MONEY), ('Stock value', 'stock_value', MONEY), ('Price', 'price', MONEY),
            ('Low stock', 'low', YESNO)]),
    ],
    'money': [
        ('Payments', lambda data: [{'kind': k, **v} for k, v in data['payments'].items()], [
            ('Kind', 'kind', LABEL), ('Count', 'count', NUMBER), ('Cash', 'cash', MONEY), ('QR', 'qr_code', MONEY),
            ('Card', 'card', MONEY), ('Total', 'total', MONEY)]),
        ('Paid to suppliers', lambda data: [data['supplier_payments']], [
            ('Payments', 'count', NUMBER), ('Cash', 'cash', MONEY), ('Bank transfer', 'bank_transfer', MONEY),
            ('Card', 'card', MONEY), ('Paid', 'total', MONEY), ('Refunds from suppliers', 'refunds', MONEY)]),
        ('Owed to suppliers', 'owed_to_suppliers', [
            ('Purchase', 'purchase_id', None), ('Supplier', 'supplier', None), ('Status', 'status', LABEL),
            ('Date', 'created_at', DAY), ('Total', 'total', MONEY), ('Paid', 'paid', MONEY),
            ('Still owed', 'balance_due', MONEY)]),
        ('Still to collect', 'to_collect', [*ORDER, ('Balance due', 'balance_due', MONEY)]),
        ('Refunds owed', 'refunds_owed', [*ORDER, ('Refund due', 'refund_due', MONEY),
                                          ('Cancelled', 'cancelled_at', DAY), ('Reason', 'cancel_reason', None)]),
        ('Deposits kept', 'deposits_kept', [*ORDER, ('Kept', 'kept', MONEY), ('Cancelled', 'cancelled_at', DAY),
                                            ('Reason', 'cancel_reason', None)]),
        ('Awaiting deposit', 'awaiting_deposit', [*ORDER, ('Deposit', 'deposit_amount', MONEY),
                                                  ('Pay by', 'pay_by', DAY)]),
    ],
    'purchases': [('Purchases', 'rows', [
        ('Ordered', 'ordered_at', DAY), ('Purchase', 'purchase_id', None), ('Supplier', 'supplier', None),
        ('Type', 'type', LABEL), ('Item', 'item', None), ('Options', 'options', LIST), ('Qty', 'quantity', NUMBER),
        ('Unit cost', 'unit_cost', MONEY), ('Line total', 'line_total', MONEY), ('Status', 'status', LABEL),
        ('Expected', 'expected_date', DAY), ('Received', 'received_date', DAY)])],
    'service': [('Service jobs', 'rows', [
        ('Collected', 'date', DAY), ('Job', 'job_id', None), ('Customer', 'customer', None), ('Car', 'car', None),
        ('Plate', 'plate', None), ('Mileage (km)', 'mileage', NUMBER), ('Mechanic', 'mechanic', None),
        ('Services', 'services', None), ('Free services', 'free_services', NUMBER), ('Free value', 'free_value', MONEY),
        ('Revenue', 'revenue', MONEY), ('Parts cost', 'parts_cost', MONEY), ('Profit', 'profit', MONEY)])],
    'warranty': [
        ('Claims', 'rows', [
            ('Date', 'date', DAY), ('Claim', 'claim_id', None), ('Customer', 'customer', None), ('Car', 'car', None),
            ('VIN', 'vin', None), ('Problem', 'problem', None), ('Status', 'status', LABEL),
            ('Paid by', 'covered_by', LABEL), ('Supplier', 'supplier', None), ('Repair job', 'job_id', None),
            ('Job status', 'job_status', LABEL), ('Cost', 'repair_cost', MONEY)]),
        ('Ending within 60 days', 'ending_soon', [
            ('Car', 'car', None), ('Customer', 'customer', None), ('VIN', 'vin', None),
            ('Warranty until', 'warranty_until', DAY)]),
    ],
}


def read_zone(name):
    """The time zone of the person downloading, so a late-evening sale gets the same date as on their screen."""
    try:
        return ZoneInfo(name)
    except (KeyError, ValueError, TypeError, OSError):
        return timezone.get_default_timezone()


def convert(value, kind, zone):
    """Report value -> what goes in the cell."""
    if value is None or value == '':
        return None
    if kind == MONEY:
        return float(value)
    if kind == PERCENT:
        return value / 100
    if kind == LABEL:
        return str(value).replace('_', ' ').capitalize()
    if kind == LIST:
        return ', '.join(value)
    if kind == YESNO:
        return 'Yes' if value else ''
    if kind == DAY:
        if isinstance(value, str):
            value = parse_datetime(value) or parse_date(value)
        if isinstance(value, datetime):
            return timezone.localtime(value, zone).date() if timezone.is_aware(value) else value.date()
    return value


def put(sheet, row, column, value, kind=None):
    cell = sheet.cell(row, column)
    if isinstance(value, str):
        # always plain text: a customer called "=1+1" must not become a formula
        cell.value = ''.join(c for c in value if c >= ' ' or c in '\n\t')
        cell.data_type = 's'
        if len(value) > 60:
            cell.alignment = Alignment(wrap_text=True, vertical='top')
    else:
        cell.value = value
        if kind in FORMATS:
            cell.number_format = FORMATS[kind]
    return cell


def text_length(value, kind):
    if value is None:
        return 0
    if isinstance(value, date):
        return 10
    return len(f'${value:,.2f}') if kind == MONEY else len(str(value))


def filter_lines(params):
    """The filters used, in words."""
    names = {'from': 'From', 'to': 'To', 'customer': 'Customer', 'type': 'Type', 'low_stock': 'Low stock at or below',
             'brand': 'Brand', 'supplier': 'Supplier', 'status': 'Status'}
    for key, label in names.items():
        value = params.get(key)
        if not value:
            continue
        if key in ('brand', 'supplier'):
            row = (Brand if key == 'brand' else Supplier).objects.filter(pk=value).first()
            value = row.name if row else value
        yield label, convert(value, LABEL, None) if key in ('type', 'status') else value


def build_excel(report, data, params):
    """-> bytes of the .xlsx file"""
    zone = read_zone(params.get('tz'))
    bold, big = Font(bold=True), Font(bold=True, size=14)
    head_font, head_fill = Font(bold=True, color='FFFFFF'), PatternFill('solid', fgColor='333333')
    book = Workbook()

    summary = book.active
    summary.title = 'Summary'
    put(summary, 1, 1, f'CarHub report: {TITLES[report]}').font = big
    n = 2
    put(summary, n, 1, 'Made on')
    put(summary, n, 2, timezone.localtime(timezone.now(), zone).strftime('%Y-%m-%d %H:%M'))
    for label, value in filter_lines(params):
        n += 1
        put(summary, n, 1, label)
        put(summary, n, 2, value)
    n += 1
    for label, key, kind in SUMMARY[report]:
        n += 1
        put(summary, n, 1, label).font = bold
        put(summary, n, 2, convert(data['summary'][key], kind, zone), kind).alignment = Alignment(horizontal='right')
    summary.column_dimensions['A'].width = 46
    summary.column_dimensions['B'].width = 24

    for title, source, columns in SHEETS[report]:
        rows = source(data) if callable(source) else data[source]
        sheet = book.create_sheet(title)
        widths = []
        for c, (heading, _, _) in enumerate(columns, 1):
            cell = put(sheet, 1, c, heading)
            cell.font, cell.fill = head_font, head_fill
            widths.append(len(heading) + 4)  # room for the filter arrow
        for r, row in enumerate(rows, 2):
            for c, (_, key, kind) in enumerate(columns, 1):
                value = convert(row[key], kind, zone)
                put(sheet, r, c, value, kind)
                widths[c - 1] = max(widths[c - 1], text_length(value, kind) + 2)
        for c, width in enumerate(widths, 1):
            sheet.column_dimensions[get_column_letter(c)].width = min(width, 60)
        sheet.freeze_panes = 'A2'
        sheet.auto_filter.ref = f'A1:{get_column_letter(len(columns))}{len(rows) + 1}'

    out = BytesIO()
    book.save(out)
    return out.getvalue()

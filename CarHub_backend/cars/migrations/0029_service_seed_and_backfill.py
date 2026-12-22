"""Start data for maintenance: the two free-service types (placeholder prices: staff set the real ones),
and a CustomerCar for every car already sold, counted from the day its order was completed (user's rule)."""
import calendar
from datetime import date

from django.db import migrations
from django.db.models import Max


def add_months(d, months):
    month = d.month - 1 + months
    year, month = d.year + month // 12, month % 12 + 1
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))


def forwards(apps, schema_editor):
    ServiceType = apps.get_model('cars', 'ServiceType')
    SiteSettings = apps.get_model('cars', 'SiteSettings')
    Order = apps.get_model('cars', 'Order')
    CustomerCar = apps.get_model('cars', 'CustomerCar')

    ServiceType.objects.get_or_create(name='Regular service', defaults={
        'kind': 'regular', 'price': 60,
        'description': 'Every 10,000 km or 6 months: engine oil and oil filter, fluid top-up, brake and tyre check.'})
    ServiceType.objects.get_or_create(name='Big service', defaults={
        'kind': 'big', 'price': 150,
        'description': 'Every 20,000 km: regular service plus air and cabin filters, spark plugs, full inspection.'})

    s = SiteSettings.objects.first()
    warranty_years = s.warranty_years if s else 3
    free_years = s.free_service_years if s else 2
    regular = s.free_regular_services if s else 3
    big = s.free_big_services if s else 1
    months = s.service_interval_months if s else 6
    km = s.service_interval_km if s else 10000

    for order in Order.objects.filter(status='completed').annotate(last_paid=Max('payments__created_at')):
        sold = (order.last_paid or order.updated_at).date()
        common = dict(customer_id=order.customer_id, order_id=order.id, sold_at=sold,
                      free_service_until=add_months(sold, 12 * free_years), free_regular_total=regular,
                      free_big_total=big, next_service_date=add_months(sold, months))
        for item in order.items.exclude(unit=None).select_related('unit'):
            if not CustomerCar.objects.filter(unit_id=item.unit_id).exists():
                CustomerCar.objects.create(unit_id=item.unit_id, vin=item.unit.vin or '', start_mileage=0,
                                           warranty_until=add_months(sold, 12 * warranty_years),
                                           next_service_km=km, **common)
        for line in order.used_cars.select_related('used_car'):
            if not CustomerCar.objects.filter(used_car_id=line.used_car_id).exists():
                CustomerCar.objects.create(used_car_id=line.used_car_id, vin=line.used_car.vin or '',
                                           start_mileage=line.used_car.mileage, current_mileage=line.used_car.mileage,
                                           next_service_km=line.used_car.mileage + km, **common)


class Migration(migrations.Migration):
    dependencies = [('cars', '0028_maintenance_warranty')]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]

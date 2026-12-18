from .models import CarUnit

def find_matching_unit(item):
    candidates = CarUnit.objects.filter(
        status=CarUnit.Status.AVAILABLE,
        car_model=item.car_model,
        engine=item.engine,
        transmission=item.transmission,
        brake=item.brake,
        exhaust=item.exhaust,
        wheel_package=item.wheel_package,
        color=item.color,
    ).order_by('created_at')

    wanted = set(item.features.values_list('id', flat=True))

    for unit in candidates:
        have = set(unit.features.values_list('id', flat=True))
        if have == wanted:
            return unit
        
    return None
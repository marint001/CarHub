"""In-stock new cars for the website.

A "stock car" here is a group of identical CarUnits that are on sale (status available):
same car model, same six options and the same set of features. The customer buys one of
them as-is ("Buy this car"); the options cannot be changed. At deposit time
deposit.assign_units reserves one identical unit, or refuses the deposit if they are all gone.

Never shown to customers: VIN, unit code, cost.
"""
from .models import CarUnit
from .pricing import base_price_for, calculate_unit_price

OPTION_FIELDS = ['engine', 'transmission', 'brake', 'exhaust', 'wheel_package', 'color']


def _units():
    return (CarUnit.objects.filter(status=CarUnit.Status.AVAILABLE)
            .select_related('car_model__car__brand', 'engine__engine', 'transmission__transmission',
                            'brake__brake', 'exhaust__exhaust', 'color__color',
                            'wheel_package__package__wheel_design', 'wheel_package__package__wheel_size')
            .prefetch_related('features__feature__category', 'car_model__images')
            .order_by('created_at'))


def config_key(car_model_id, option_ids, feature_ids):
    """Same key = identical cars. option_ids: the six option ids in OPTION_FIELDS order (None allowed)."""
    return (car_model_id, tuple(option_ids), frozenset(feature_ids))


def unit_key(unit):
    return config_key(unit.car_model_id, [getattr(unit, f'{f}_id') for f in OPTION_FIELDS],
                      [f.id for f in unit.features.all()])


def count_identical(car_model_id, option_ids, feature_ids):
    """How many identical cars are on sale right now (used by the cart and place order)."""
    wanted = config_key(car_model_id, option_ids, feature_ids)
    units = CarUnit.objects.filter(status=CarUnit.Status.AVAILABLE, car_model_id=car_model_id,
                                   **{f'{f}_id': option_ids[i] for i, f in enumerate(OPTION_FIELDS)}
                                   ).prefetch_related('features')
    return sum(1 for u in units if unit_key(u) == wanted)


def _image(car_model, request):
    images = list(car_model.images.all())
    image = next((i for i in images if i.is_primary), images[0] if images else None)
    if image is None:
        return None
    return request.build_absolute_uri(image.image.url) if request else image.image.url


def _group_data(unit, count, request):
    """What the website shows for one group of identical cars. `unit` is the oldest one (its id = the group id)."""
    cm = unit.car_model
    features = sorted(unit.features.all(), key=lambda f: (f.feature.category.name, f.feature.name))
    options = [getattr(unit, f) for f in OPTION_FIELDS]
    wheel = None
    if unit.wheel_package:
        p = unit.wheel_package.package
        wheel = {'id': unit.wheel_package_id, 'name': f'{p.wheel_size.size_inch}" {p.wheel_design.name}'}
    return {
        'unit_id': unit.id,
        'car_model_id': cm.id,
        'brand': cm.car.brand.name,
        'model': cm.car.name,
        'year': cm.year,
        'image': _image(cm, request),
        'description': cm.description,
        'drive': cm.drive,
        'seating_capacity': cm.seating_capacity,
        'count': count,
        'base_price': str(base_price_for(request.user, cm)),
        'price': str(calculate_unit_price(request.user, cm, options, features)),
        'engine': {'id': unit.engine_id, 'name': unit.engine.engine.engine_type,
                   'horsepower': unit.engine.engine.horsepower,
                   'fuel_type': unit.engine.engine.fuel_type} if unit.engine else None,
        'transmission': {'id': unit.transmission_id, 'name': unit.transmission.transmission.name} if unit.transmission else None,
        'brake': {'id': unit.brake_id, 'name': unit.brake.brake.name} if unit.brake else None,
        'exhaust': {'id': unit.exhaust_id, 'name': unit.exhaust.exhaust.name} if unit.exhaust else None,
        'wheel': wheel,
        'color': {'id': unit.color_id, 'name': unit.color.color.name,
                  'hex_code': unit.color.color.hex_code} if unit.color else None,
        'features': [{'id': f.id, 'category': f.feature.category.name, 'name': f.feature.name} for f in features],
    }


def stock_groups(request, car_model_id=None):
    """All in-stock cars, identical ones grouped, oldest first."""
    units = _units()
    if car_model_id:
        units = units.filter(car_model_id=car_model_id)
    groups = {}
    for unit in units:
        key = unit_key(unit)
        if key in groups:
            groups[key][1] += 1
        else:
            groups[key] = [unit, 1]
    return [_group_data(unit, count, request) for unit, count in groups.values()]


def stock_group(request, unit_id):
    """The group a unit belongs to, or None if that unit is no longer on sale."""
    unit = _units().filter(pk=unit_id).first()
    if unit is None:
        return None
    key = unit_key(unit)
    same = [u for u in _units().filter(car_model_id=unit.car_model_id) if unit_key(u) == key]
    # the group id is always its oldest car, so the same group has one address
    return _group_data(same[0], len(same), request)

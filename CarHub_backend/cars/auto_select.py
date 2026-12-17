from .models import CarModelFeature

def standard_features(car):
    return CarModelFeature.objects.filter(
        car_model=car,
        feature__category__is_configurable=False,
        price=0,
    )
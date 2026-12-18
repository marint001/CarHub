from .models import CarModelFeature

def standard_features(car):
    return CarModelFeature.objects.filter(
        car_model=car,
        feature__category__is_configurable=False,
        price=0,
    )

def only_choice_features(car):
    features = CarModelFeature.objects.filter(
        car_model=car,
        feature__category__is_configurable=True,
    )

    result = []
    for f in features:
        how_many = features.filter(feature__category=f.feature.category).count()

        if how_many == 1 and f.price == 0:
            result.append(f)

    return result
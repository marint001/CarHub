def is_vip(user):
    # return True or False
    return user.is_staff or user.groups.filter(name='VIP').exists()

def calculate_unit_price(user, car, options, features):
    # return the price of ONE car
    if is_vip(user) and car.vip_price is not None:
        total = car.vip_price
    else:
        total = car.price

    for option in options:
        if option:
            total += option.price

    for feature in features:
        total += feature.price

    return total

def base_price_for(user, car):
    if is_vip(user) and car.vip_price is not None:
        return car.vip_price
    return car.price
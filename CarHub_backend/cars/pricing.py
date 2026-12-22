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

def accessory_price_for(user, accessory):
    if is_vip(user) and accessory.vip_price is not None:
        return accessory.vip_price
    return accessory.price

def used_car_price_for(user, used_car):
    if is_vip(user) and used_car.vip_price is not None:
        return used_car.vip_price
    return used_car.price

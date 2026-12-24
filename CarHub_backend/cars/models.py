from django.db import models, IntegrityError, transaction
from django.core.validators import MaxValueValidator, RegexValidator, MinValueValidator
from django.core.exceptions import ValidationError
from .code_generator import assign_code
from .images import CompressedImageMixin
from django.db.models.signals import post_delete
from django.conf import settings
import secrets
from decimal import Decimal
from datetime import date

# Create your models here.
class FuelType(models.TextChoices):
    PETROL = 'petrol', 'Petrol'
    DIESEL = 'diesel', 'Diesel'
    HYBRID = 'hybrid', 'Hybrid'
    PLUG_IN_HYBRID = 'plug_in_hybrid', 'Plug-in Hybrid'
    ELECTRIC = 'electric', 'Electric'

class Brand(models.Model):
    name = models.CharField(max_length=255, unique=True)

    def __str__(self):
        return self.name
    
class Car(models.Model):
    brand = models.ForeignKey(Brand, on_delete=models.CASCADE, related_name='cars')
    name = models.CharField(max_length=255)

    def __str__(self):
        return f"{self.brand.name} {self.name}"
    
class CarModel(models.Model):
    car = models.ForeignKey(Car, on_delete=models.CASCADE, related_name='models')

    year = models.IntegerField()
    code = models.CharField(max_length=20, unique=True, blank=True, null=True)

    price = models.DecimalField(max_digits=10, decimal_places=2)
    vip_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    cost = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)

    drive = models.CharField(max_length=50, blank=True)
    fuel_tank = models.IntegerField(null=True, blank=True)
    seating_capacity = models.IntegerField(null=True, blank=True)

    description = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True) 

    def save(self, *args, **kwargs):
        if not self.code:
            for attempt in range(5):
                self.code = assign_code(CarModel, '001')
                try:
                    with transaction.atomic():
                        super().save(*args, **kwargs)
                    return
                except IntegrityError:
                    if CarModel.objects.filter(code=self.code).exists():
                        continue
                    else:   
                        raise
            raise IntegrityError("Could not assign a unique code after 5 attempts")
        else:
            super().save(*args, **kwargs)

    def compatible_accessories(self):
        return Accessory.objects.filter(
            compatibilities__car=self.car,
            compatibilities__year=self.year
        )

    def __str__(self):
        return f"{self.car} {self.year}"
    
class Engine(models.Model):
    fuel_type = models.CharField(
        max_length=20,
        choices=FuelType.choices,
        default=FuelType.PETROL
    )
    engine_type = models.CharField(max_length=255)
    horsepower = models.IntegerField()

    def __str__(self):
        return self.engine_type

class CarModelEngine(models.Model):
    car_model = models.ForeignKey(CarModel, on_delete=models.CASCADE, related_name='car_model_engine')
    engine = models.ForeignKey(Engine, on_delete=models.CASCADE)
    price = models.DecimalField(max_digits=10, decimal_places=2)

    def __str__(self):
        return f"{self.car_model} - {self.engine}"

class FeatureCategory(models.Model):
    name = models.CharField(max_length=100, unique=True)

    display_order = models.PositiveIntegerField(default=0)

    is_configurable = models.BooleanField(
        default=False,
        help_text="Can customers choose an option from this category?"
    )
    class Meta:
        ordering = ["display_order", "name"]
        verbose_name = "Feature Category"
        verbose_name_plural = "Feature Categories"

    def __str__(self):
        return self.name
    
class Feature(models.Model):
    category = models.ForeignKey(FeatureCategory, on_delete=models.CASCADE, related_name='features')
    name = models.CharField(max_length=255)

    def __str__(self):
        return f"{self.category.name} - {self.name}"
    
class CarModelFeature(models.Model):
    car_model = models.ForeignKey(CarModel, on_delete=models.CASCADE, related_name='car_model_features')
    feature = models.ForeignKey(Feature, on_delete=models.CASCADE)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    class Meta:
        unique_together = ('car_model', 'feature')

    def __str__(self):
        return f"{self.car_model} - {self.feature}"
    
class WheelDesign(models.Model):
    name = models.CharField(max_length=255)

    def __str__(self):
        return self.name
    
class WheelSize(models.Model):
    size_inch = models.PositiveIntegerField(unique=True)

    def __str__(self):
        return f'{self.size_inch}"'
    
class Tyre(models.Model):
    name = models.CharField(max_length=255)

    def __str__(self):
        return self.name
    
class TyreSize(models.Model):
    size = models.CharField(max_length=50)

    def __str__(self):
        return self.size
    
class Color(models.Model):
    name = models.CharField(max_length=100)
    hex_code = models.CharField(max_length=7)

    def __str__(self):
        return self.name
    
class WheelPackage(models.Model):
    wheel_design = models.ForeignKey(WheelDesign, on_delete=models.CASCADE)
    wheel_size = models.ForeignKey(WheelSize, on_delete=models.CASCADE)
    tyre = models.ForeignKey(Tyre, on_delete=models.CASCADE)
    tyre_size = models.ForeignKey(TyreSize, on_delete=models.CASCADE)
    color = models.ForeignKey(Color, on_delete=models.CASCADE)

    def __str__(self):
        return (
            f'{self.wheel_design} | '
            f'{self.wheel_size} | '
            f'{self.tyre} | '
            f'{self.tyre_size} | '
            f'{self.color}'
        )
    
class CarModelWheelPackage(models.Model):
    car_model = models.ForeignKey(CarModel, on_delete=models.CASCADE, related_name='wheel_packages')
    package = models.ForeignKey(WheelPackage, on_delete=models.CASCADE)
    price = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        unique_together = ('car_model', 'package')

    def __str__(self):
        return f'{self.car_model} - {self.package}'
    
class Transmission(models.Model):
    name = models.CharField(max_length=100)

    def __str__(self):
        return self.name

class CarModelTransmission(models.Model):
    car_model = models.ForeignKey(CarModel, on_delete=models.CASCADE, related_name='car_model_transmissions')
    transmission = models.ForeignKey(Transmission, on_delete=models.CASCADE)
    price = models.DecimalField(max_digits=10, decimal_places=2)

    def __str__(self):
        return f"{self.car_model} - {self.transmission}"

class Brake(models.Model):
    name = models.CharField(max_length=100)

    class Meta:
        verbose_name = "Brake"
        verbose_name_plural = "Brakes"

    def __str__(self):
        return self.name

class CarModelBrake(models.Model):
    car_model = models.ForeignKey(CarModel, on_delete=models.CASCADE, related_name='car_model_brakes')
    brake = models.ForeignKey(Brake, on_delete=models.CASCADE)
    price = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        verbose_name = "Car Model Brake"
        verbose_name_plural = "Car Model Brakes"

    def __str__(self):
        return f"{self.car_model} - {self.brake}"

class Exhaust(models.Model):
    name = models.CharField(max_length=100)

    class Meta:
        verbose_name = "Exhaust"
        verbose_name_plural = "Exhausts"

    def __str__(self):
        return self.name

class CarModelExhaust(models.Model):
    car_model = models.ForeignKey(CarModel, on_delete=models.CASCADE, related_name='car_model_exhausts')
    exhaust = models.ForeignKey(Exhaust, on_delete=models.CASCADE)
    price = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        verbose_name = "Car Model Exhaust"
        verbose_name_plural = "Car Model Exhausts"

    def __str__(self):
        return f"{self.car_model} - {self.exhaust}"

class CarModelColor(models.Model):
    car_model = models.ForeignKey(CarModel, on_delete=models.CASCADE, related_name='car_model_colors')
    color = models.ForeignKey(Color, on_delete=models.CASCADE)
    price = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        unique_together = ('car_model', 'color')

    def __str__(self):
        return f"{self.car_model} - {self.color}"

class UsedCar(models.Model):
    class Condition(models.TextChoices):
        EXCELLENT = 'excellent', 'Excellent'
        GOOD = 'good', 'Good'
        FAIR = 'fair', 'Fair'
        POOR = 'poor', 'Poor'

    class Status(models.TextChoices):
        AVAILABLE = 'available', 'Available'
        RESERVED = 'reserved', 'Reserved'
        SOLD = 'sold', 'Sold'
        INCOMING = 'incoming', 'Incoming (bought, not received yet)'

    code = models.CharField(max_length=20, unique=True, blank=True, null=True)
    car = models.ForeignKey(Car, on_delete=models.PROTECT, related_name='used_cars')
    year = models.PositiveIntegerField()
    mileage = models.PositiveIntegerField()
    condition = models.CharField(max_length=20, choices=Condition.choices)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.AVAILABLE
    )
    cost = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    price = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    vip_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True
    )
    vin = models.CharField(
        max_length=17,
        unique=True,
        validators=[
            RegexValidator(
                regex=r'^[A-HJ-NPR-Z0-9]{17}$',
                message='Enter a valid 17-character VIN in uppercase.'
            )
        ]
    )
    transmission = models.ForeignKey(
        Transmission,
        on_delete=models.PROTECT,
        related_name='used_cars'
    )
    fuel_type = models.CharField(max_length=20, choices=FuelType.choices)
    exterior_color = models.ForeignKey(
        Color,
        on_delete=models.PROTECT,
        related_name='used_cars'
    )
    description = models.TextField(blank=True)
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True) 

    def save(self, *args, **kwargs):
        if not self.code:
            for attempt in range(5):
                self.code = assign_code(UsedCar, '002')
                try:
                    with transaction.atomic():
                        super().save(*args, **kwargs)
                    return
                except IntegrityError:
                    if UsedCar.objects.filter(code=self.code).exists():
                        continue
                    else:   
                        raise
            raise IntegrityError("Could not assign a unique code after 5 attempts")
        else:
            super().save(*args, **kwargs)

    def compatible_accessories(self):
        return Accessory.objects.filter(
            compatibilities__car=self.car,
            compatibilities__year=self.year
        )

    def __str__(self):
        return f"{self.code} - {self.car} {self.year} ({self.vin[-6:]})"

class UsedCarImage(CompressedImageMixin, models.Model):
    used_car = models.ForeignKey(UsedCar, on_delete=models.CASCADE, related_name='images')
    image = models.ImageField(upload_to='used_car_images/')
    is_primary = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['order']

    def __str__(self):
        return f"{self.used_car} image #{self.order}"

class CarModelSpecification(models.Model):
    car_model = models.OneToOneField(CarModel, on_delete=models.CASCADE, related_name='specs')

    interior_length = models.DecimalField(max_digits=6, decimal_places=2)
    interior_width = models.DecimalField(max_digits=6, decimal_places=2)
    interior_height = models.DecimalField(max_digits=6, decimal_places=2)

    exterior_length = models.DecimalField(max_digits=6, decimal_places=2)
    exterior_width = models.DecimalField(max_digits=6, decimal_places=2)
    exterior_height = models.DecimalField(max_digits=6, decimal_places=2)

class Cart(models.Model):
    customer = models.OneToOneField('accounts.CustomerProfile', on_delete=models.CASCADE, related_name='cart')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.customer.user.username} Cart"
    
class CartItem(models.Model):
    cart = models.ForeignKey( Cart, on_delete=models.CASCADE, related_name='items')

    car_model = models.ForeignKey( CarModel, on_delete=models.CASCADE)

    quantity = models.PositiveIntegerField(default=1)

    base_price = models.DecimalField( max_digits=12, decimal_places=2)

    unit_price = models.DecimalField( max_digits=12, decimal_places=2)

    # True = the customer chose a car on the lot ("Buy this car"): its options are locked, and the
    # deposit must reserve one of those exact cars (refused if they are all gone), never a factory order
    from_stock = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.car_model}"

class CartItemConfiguration(models.Model):
    cart_item = models.OneToOneField(CartItem, on_delete=models.CASCADE, related_name='configuration')

    engine = models.ForeignKey(CarModelEngine, null=True, blank=True, on_delete=models.SET_NULL)

    transmission = models.ForeignKey(CarModelTransmission, null=True, blank=True, on_delete=models.SET_NULL)

    brake = models.ForeignKey(CarModelBrake, null=True, blank=True, on_delete=models.SET_NULL)

    exhaust = models.ForeignKey(CarModelExhaust, null=True, blank=True, on_delete=models.SET_NULL)

    color = models.ForeignKey(CarModelColor, null=True, blank=True, on_delete=models.SET_NULL)

    wheel_package = models.ForeignKey( CarModelWheelPackage, null=True, blank=True, on_delete=models.SET_NULL)

class CartItemFeature(models.Model):
    configuration = models.ForeignKey(CartItemConfiguration, on_delete=models.CASCADE, related_name='features')

    # SET_NULL, not CASCADE: if staff delete a feature, the cart line keeps an empty slot,
    # so the cart can tell the customer instead of silently dropping it and lowering the price
    feature = models.ForeignKey(CarModelFeature, on_delete=models.SET_NULL, null=True)

    def __str__(self):
        return str(self.feature)

class CarModelImage(CompressedImageMixin, models.Model):
    car_model = models.ForeignKey(CarModel, on_delete=models.CASCADE, related_name='images')
    image = models.ImageField(upload_to='car_images/')
    is_primary = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['order']

    def __str__(self):
        return f"{self.car_model} image #{self.order}"

class Accessory(models.Model):
    code = models.CharField(max_length=20, unique=True, blank=True, null=True)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    price = models.DecimalField(
            max_digits=10,
            decimal_places=2
        )
    
    vip_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True
    )
    
    requires_installation = models.BooleanField(default=False)
    installation_fee = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    warranty_months = models.PositiveIntegerField(null=True, blank=True, help_text='Blank = no warranty.')
    stock_quantity = models.PositiveIntegerField(default=0)
    # who made it: a car maker (Toyota) or an accessory brand (Bosch); both live in the Brand table
    brand = models.ForeignKey(Brand, on_delete=models.SET_NULL, null=True, blank=True, related_name='accessories')
    # last purchase cost: overwritten each time a purchase of it is received; staff can also type it
    cost = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.code:
            for attempt in range(5):
                self.code = assign_code(Accessory, '003')
                try:
                    with transaction.atomic():
                        super().save(*args, **kwargs)
                    return
                except IntegrityError:
                    if Accessory.objects.filter(code=self.code).exists():
                        continue
                    else:
                        raise
            raise IntegrityError("Could not assign a unique code after 5 attempts")
        else:
            super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.code} - {self.name}"

class AccessoryImage(CompressedImageMixin, models.Model):
    accessory = models.ForeignKey(Accessory, on_delete=models.CASCADE, related_name='images')
    image = models.ImageField(upload_to='accessory_images/')
    is_primary = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['order']

    def __str__(self):
        return f"{self.accessory} image #{self.order}"

class AccessoryCompatibility(models.Model):
    accessory = models.ForeignKey(Accessory, on_delete=models.CASCADE, related_name='compatibilities')
    car = models.ForeignKey(Car, on_delete=models.CASCADE)
    year = models.PositiveIntegerField()

    class Meta:
        unique_together = ('accessory', 'car', 'year')

class SiteSettings(models.Model):
    deposit_percent = models.DecimalField(max_digits=5, decimal_places=2, default=10.00, validators=[MinValueValidator(0), MaxValueValidator(100)])
    # referral: discount on the cars for a buyer who enters someone's code, or their own code,
    # and the referrer's commission on the cars' price after that discount
    referral_discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=2, validators=[MinValueValidator(0), MaxValueValidator(100)])
    own_code_discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=3, validators=[MinValueValidator(0), MaxValueValidator(100)])
    referral_commission_percent = models.DecimalField(max_digits=5, decimal_places=2, default=1, validators=[MinValueValidator(0), MaxValueValidator(100)])
    # warranty and free service (user's rules 2026-12-22): new cars only get the warranty; new and used cars
    # get free service credits, usable any time within free_service_years of the sale
    warranty_years = models.PositiveIntegerField(default=3)
    free_service_years = models.PositiveIntegerField(default=2)
    free_regular_services = models.PositiveIntegerField(default=3)
    free_big_services = models.PositiveIntegerField(default=1)
    # only for the "next service due" reminder: whichever comes first
    service_interval_months = models.PositiveIntegerField(default=6)
    service_interval_km = models.PositiveIntegerField(default=10000)

    def __str__(self):
        return f"Site Settings - Deposit Percent: {self.deposit_percent}%"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

class CarUnit(models.Model):

    class Status(models.TextChoices):
            AVAILABLE = 'available', 'Available'
            RESERVED = 'reserved', 'Reserved'
            SOLD = 'sold', 'Sold'
            ON_ORDER = 'on_order', 'On Order'

    code = models.CharField(max_length=20, unique=True, blank=True, null=True)
    vin = models.CharField(
            max_length=17,
            unique=True,
            null=True,
            blank=True,
            validators=[
                RegexValidator(
                    regex=r'^[A-HJ-NPR-Z0-9]{17}$',
                    message='Enter a valid 17-character VIN in uppercase.'
                )
            ]
        )
    car_model = models.ForeignKey(CarModel, on_delete=models.PROTECT, related_name='units')
    engine = models.ForeignKey(CarModelEngine, on_delete=models.PROTECT, related_name='units', null=True, blank=True)
    transmission = models.ForeignKey(CarModelTransmission, on_delete=models.PROTECT, related_name='units', null=True, blank=True)
    brake = models.ForeignKey(CarModelBrake, on_delete=models.PROTECT, related_name='units', null=True, blank=True)
    exhaust = models.ForeignKey(CarModelExhaust, on_delete=models.PROTECT, related_name='units', null=True, blank=True)
    wheel_package = models.ForeignKey(CarModelWheelPackage, on_delete=models.PROTECT, related_name='units', null=True, blank=True)
    color = models.ForeignKey(CarModelColor, on_delete=models.PROTECT, related_name='units', null=True, blank=True)
    features = models.ManyToManyField(CarModelFeature, related_name='units', blank=True)
    source = models.CharField(max_length=50, choices=[('lot', 'Lot'), ('factory', 'Factory')], default='factory')
    status = models.CharField(max_length=50, choices=Status.choices, default=Status.ON_ORDER)
    # what the shop paid for this car: filled from the purchase line when received,
    # typed by staff for a factory-ordered car. Blank = reports fall back to CarModel.cost.
    cost = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        for field in ['engine', 'transmission', 'brake', 'exhaust', 'wheel_package', 'color']:
            related_obj = getattr(self, field)
            if related_obj and related_obj.car_model != self.car_model:
                raise ValidationError({field: f'This {field} is not for this car model.'})

    def save(self, *args, **kwargs):
            if not self.code:
                for attempt in range(5):
                    self.code = assign_code(CarUnit, '004')
                    try:
                        with transaction.atomic():
                            super().save(*args, **kwargs)
                        return
                    except IntegrityError:
                        if CarUnit.objects.filter(code=self.code).exists():
                            continue
                        else:
                            raise
                raise IntegrityError("Could not assign a unique code after 5 attempts")
            else:
                super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.code} - {self.car_model}"

class Order(models.Model):

    class Status(models.TextChoices):
        PENDING_DEPOSIT = 'pending_deposit', 'Pending Deposit'
        RESERVED = 'reserved', 'Reserved'
        READY_FOR_PICKUP = 'ready_for_pickup', 'Ready for Pickup'
        COMPLETED = 'completed', 'Completed'
        CANCELLED_BY_CUSTOMER = 'cancelled_by_customer', 'Cancelled by Customer'
        CANCELLED_BY_SHOP = 'cancelled_by_shop', 'Cancelled by Shop'
        EXPIRED = 'expired', 'Expired'

    customer = models.ForeignKey('accounts.CustomerProfile', on_delete=models.PROTECT, related_name='orders')
    status = models.CharField(max_length=50, choices=Status.choices, default=Status.PENDING_DEPOSIT)
    total_price = models.DecimalField(max_digits=12, decimal_places=2)
    deposit_percent = models.DecimalField(max_digits=5, decimal_places=2, default=10.00, validators=[MinValueValidator(0), MaxValueValidator(100)])
    deposit_amount = models.DecimalField(max_digits=12, decimal_places=2)
    # referral, frozen at place order. total_price is already after the discount.
    referral_code = models.CharField(max_length=20, blank=True)
    referrer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                 related_name='referred_orders', help_text='Empty when the buyer used their own code.')
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    commission_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    # set when staff create the order in store (walk-in sale); empty = placed on the website
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='orders_created')
    # cancel (cars/cancel.py): customer cancel keeps up to the deposit, shop cancel keeps nothing
    cancel_reason = models.CharField(max_length=300, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                     related_name='orders_cancelled')
    kept_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0,
                                      help_text='Money the shop keeps after a cancel (the deposit, if the customer cancelled).')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    CLOSED_STATUSES = ('cancelled_by_customer', 'cancelled_by_shop', 'expired')

    def save(self, *args, **kwargs):
        # Covers every way the status changes: API, staff pages, Django admin, expiry.
        # Only stock that was really taken (deposit paid) goes back, and each line only once.
        with transaction.atomic():
            super().save(*args, **kwargs)
            if self.status in self.CLOSED_STATUSES:
                for line in self.accessories.filter(stock_taken=True):
                    line.return_stock()
                for line in self.used_cars.filter(reserved=True):
                    line.release()
                # cancelled = nobody earns anything; a commission already paid out is left for staff to sort out
                Commission.objects.filter(order=self, status=Commission.Status.UNPAID).delete()

    @property
    def paid_amount(self):
        total = 0
        for p in self.payments.all():
            total += -p.amount if p.kind == 'refund' else p.amount
        return total

    @property
    def delivery_fee(self):
        delivery = getattr(self, 'delivery', None)
        return delivery.fee if delivery and delivery.fee is not None else 0

    @property
    def refund_due(self):
        # only for a cancelled order: what the customer paid minus what the shop keeps (refunds already subtracted)
        if self.status not in (self.Status.CANCELLED_BY_CUSTOMER, self.Status.CANCELLED_BY_SHOP):
            return Decimal('0.00')
        return max(Decimal(self.paid_amount) - self.kept_amount, Decimal('0.00'))

    @property
    def balance_due(self):
        # what the customer still pays in store: cars + accessories + delivery fee - what was paid
        return self.total_price + self.delivery_fee - self.paid_amount

    def __str__(self):
        return f"Order #{self.id} - {self.customer.user.username}"

class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items')
    car_model = models.ForeignKey(CarModel, on_delete=models.PROTECT, related_name='order_items')
    engine = models.ForeignKey(CarModelEngine, on_delete=models.PROTECT, related_name='order_items', null=True, blank=True)
    transmission = models.ForeignKey(CarModelTransmission, on_delete=models.PROTECT, related_name='order_items', null=True, blank=True)
    brake = models.ForeignKey(CarModelBrake, on_delete=models.PROTECT, related_name='order_items', null=True, blank=True)
    exhaust = models.ForeignKey(CarModelExhaust, on_delete=models.PROTECT, related_name='order_items', null=True, blank=True)
    wheel_package = models.ForeignKey(CarModelWheelPackage, on_delete=models.PROTECT, related_name='order_items', null=True, blank=True)
    color = models.ForeignKey(CarModelColor, on_delete=models.PROTECT, related_name='order_items', null=True, blank=True)
    features = models.ManyToManyField(CarModelFeature, related_name='order_items', blank=True)
    unit = models.ForeignKey(CarUnit, on_delete=models.PROTECT, related_name='order_items', null=True, blank=True)
    # copied from CartItem.from_stock at place order (see deposit.assign_units)
    from_stock = models.BooleanField(default=False)
    price = models.DecimalField(max_digits=12, decimal_places=2)
    # price breakdown frozen at place order (blank on orders placed before it was recorded);
    # base + the six options + features_price = price
    base_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    engine_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    transmission_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    brake_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    exhaust_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    wheel_package_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    color_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    features_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    # normal price before staff changed it in store (blank = not changed, or a website order)
    list_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)

    def __str__(self):
        return f"Order #{self.order.id} - {self.car_model}"

class Payment(models.Model):
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name='payments')
    # stage = a payment between the deposit and the final one (e.g. when a factory car ships)
    kind = models.CharField(max_length=50, choices=[('deposit', 'Deposit'), ('stage', 'Stage'), ('final', 'Final'), ('refund', 'Refund')])
    method = models.CharField(max_length=50, choices=[('cash', 'Cash'), ('qr_code', 'Qr Code'), ('card', 'Card')])
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Payment #{self.id} - Order #{self.order.id} - {self.amount}"


class Supplier(models.Model):
    name = models.CharField(max_length=150, unique=True)
    contact_name = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)
    notes = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class Purchase(models.Model):
    """The shop buys cars or accessories from a supplier."""

    class Status(models.TextChoices):
        ORDERED = 'ordered', 'Ordered'
        RECEIVED = 'received', 'Received'
        CANCELLED = 'cancelled', 'Cancelled'

    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='purchases')
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ORDERED)
    expected_date = models.DateField(null=True, blank=True)
    received_date = models.DateField(null=True, blank=True)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def total_cost(self):
        return sum((item.line_total for item in self.items.all()), 0)

    # ---- money paid to the supplier (SupplierPayment rows) ----
    @property
    def amount_paid(self):
        """Paid to the supplier minus what the supplier gave back."""
        total = Decimal('0')
        for p in self.supplier_payments.all():
            total += -p.amount if p.kind == SupplierPayment.Kind.REFUND else p.amount
        return total

    @property
    def balance_due(self):
        """Still owed to the supplier. A cancelled purchase owes nothing."""
        if self.status == self.Status.CANCELLED:
            return Decimal('0')
        return max(Decimal(self.total_cost) - self.amount_paid, Decimal('0'))

    @property
    def refund_due(self):
        """What the supplier should give back: everything paid on a cancelled purchase, or any overpayment."""
        if self.status == self.Status.CANCELLED:
            return max(self.amount_paid, Decimal('0'))
        return max(self.amount_paid - Decimal(self.total_cost), Decimal('0'))

    @property
    def payment_status(self):
        """unpaid / partly_paid / paid, or refund_due (supplier owes money back) / none (cancelled, nothing paid)."""
        if self.refund_due > 0:
            return 'refund_due'
        if self.status == self.Status.CANCELLED:
            return 'none'
        paid = self.amount_paid
        if paid <= 0:
            return 'unpaid'
        return 'paid' if self.balance_due <= 0 else 'partly_paid'

    def __str__(self):
        return f"Purchase #{self.id} - {self.supplier}"


PURCHASE_OPTION_FIELDS = ['engine', 'transmission', 'brake', 'exhaust', 'wheel_package', 'color']


class PurchaseItem(models.Model):
    purchase = models.ForeignKey(Purchase, on_delete=models.CASCADE, related_name='items')
    car_model = models.ForeignKey(CarModel, on_delete=models.PROTECT, related_name='purchase_items', null=True, blank=True)
    # options of the new car being bought, copied onto each CarUnit when the purchase is received
    engine = models.ForeignKey(CarModelEngine, on_delete=models.PROTECT, related_name='purchase_items', null=True, blank=True)
    transmission = models.ForeignKey(CarModelTransmission, on_delete=models.PROTECT, related_name='purchase_items', null=True, blank=True)
    brake = models.ForeignKey(CarModelBrake, on_delete=models.PROTECT, related_name='purchase_items', null=True, blank=True)
    exhaust = models.ForeignKey(CarModelExhaust, on_delete=models.PROTECT, related_name='purchase_items', null=True, blank=True)
    wheel_package = models.ForeignKey(CarModelWheelPackage, on_delete=models.PROTECT, related_name='purchase_items', null=True, blank=True)
    color = models.ForeignKey(CarModelColor, on_delete=models.PROTECT, related_name='purchase_items', null=True, blank=True)
    used_car = models.ForeignKey(UsedCar, on_delete=models.PROTECT, related_name='purchase_items', null=True, blank=True)
    accessory = models.ForeignKey(Accessory, on_delete=models.PROTECT, related_name='purchase_items', null=True, blank=True)
    description = models.CharField(max_length=200, blank=True, help_text='For anything that is not a car model or accessory (parts, tools...)')
    # features of the new car being bought (copied onto each new CarUnit when received); empty = the
    # car model's standard + only-choice features, as before
    features = models.ManyToManyField(CarModelFeature, blank=True, related_name='purchase_items')
    quantity = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(0)])

    @property
    def line_total(self):
        return self.quantity * self.unit_cost

    def clean(self):
        chosen = [x for x in (self.car_model, self.used_car, self.accessory) if x]
        if len(chosen) > 1:
            raise ValidationError('Choose only one: a new car model, a used car, or an accessory.')
        if not chosen and not self.description:
            raise ValidationError('Choose a new car model, a used car, an accessory, or write a description.')
        if self.used_car and self.quantity != 1:
            raise ValidationError('A used car is one physical car: quantity must be 1.')
        for field in PURCHASE_OPTION_FIELDS:
            option = getattr(self, field)
            if option is None:
                continue
            if not self.car_model:
                raise ValidationError({field: 'Options are only for a new car model.'})
            if option.car_model_id != self.car_model_id:
                raise ValidationError({field: f'This {field} is not offered for the chosen car model.'})

    def __str__(self):
        return f"{self.quantity} x {self.car_model or self.used_car or self.accessory or self.description}"


class SupplierPayment(models.Model):
    """Money the shop pays a supplier for a purchase (cash now, or later when bought on credit).
    A refund = money the supplier gives back (e.g. the purchase was cancelled after paying)."""

    class Kind(models.TextChoices):
        PAYMENT = 'payment', 'Payment'
        REFUND = 'refund', 'Refund from supplier'

    class Method(models.TextChoices):
        CASH = 'cash', 'Cash'
        BANK_TRANSFER = 'bank_transfer', 'Bank transfer'
        CARD = 'card', 'Card'

    purchase = models.ForeignKey(Purchase, on_delete=models.PROTECT, related_name='supplier_payments')
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.PAYMENT)
    method = models.CharField(max_length=20, choices=Method.choices, default=Method.CASH)
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    paid_on = models.DateField(default=date.today)
    note = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['paid_on', 'id']

    def __str__(self):
        return f"{self.get_kind_display()} {self.amount} for purchase #{self.purchase_id}"


def take_accessory_stock(accessory_id, quantity):
    """Remove stock for a sale. Call inside transaction.atomic(). Raises ValueError if there is not enough."""
    accessory = Accessory.objects.select_for_update().get(pk=accessory_id)
    if accessory.stock_quantity < quantity:
        raise ValueError(f"{accessory.name}: only {accessory.stock_quantity} left in stock.")
    accessory.stock_quantity -= quantity
    accessory.save(update_fields=['stock_quantity'])
    return accessory


class CartAccessory(models.Model):
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name='accessories')
    accessory = models.ForeignKey(Accessory, on_delete=models.CASCADE, related_name='cart_lines')
    quantity = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('cart', 'accessory')

    def __str__(self):
        return f"{self.quantity} x {self.accessory}"


class OrderAccessory(models.Model):
    """An accessory sold in an order: by the customer through the cart, or added by staff for an in-store sale."""
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='accessories')
    accessory = models.ForeignKey(Accessory, on_delete=models.PROTECT, related_name='order_lines')
    quantity = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    unit_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True,
                                     help_text='Leave blank to use the accessory price.')
    # stock is taken when the deposit is paid (or at once for a staff sale on an order already paid)
    stock_taken = models.BooleanField(default=False, editable=False)
    # the accessory's cost when its stock was taken, so later purchases do not change this sale's profit
    unit_cost = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, editable=False)
    list_price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, editable=False)

    @property
    def line_total(self):
        return self.quantity * (self.unit_price or 0)

    def take_stock(self):
        # call inside transaction.atomic(); raises ValueError if there is not enough
        accessory = take_accessory_stock(self.accessory_id, self.quantity)
        self.stock_taken = True
        self.unit_cost = accessory.cost
        OrderAccessory.objects.filter(pk=self.pk).update(stock_taken=True, unit_cost=accessory.cost)

    def return_stock(self):
        Accessory.objects.filter(pk=self.accessory_id).update(
            stock_quantity=models.F('stock_quantity') + self.quantity)
        self.stock_taken = False
        OrderAccessory.objects.filter(pk=self.pk).update(stock_taken=False)

    def clean(self):
        order = Order.objects.filter(pk=self.order_id).first()
        if order and order.status in Order.CLOSED_STATUSES + ('completed',):
            raise ValidationError('Accessories cannot be added to a closed order.')
        if self.pk:
            old = OrderAccessory.objects.get(pk=self.pk)
            if (old.accessory_id, old.quantity, old.unit_price) != (self.accessory_id, self.quantity, self.unit_price):
                raise ValidationError('A sold accessory line cannot be changed. Delete it and add it again.')

    def save(self, *args, **kwargs):
        if not self._state.adding:
            # changing quantity later would make stock wrong: delete the line and add it again instead
            return super().save(*args, **kwargs)
        with transaction.atomic():
            order = Order.objects.select_for_update().get(pk=self.order_id)
            if self.unit_price is None:
                self.unit_price = Accessory.objects.get(pk=self.accessory_id).price
            super().save(*args, **kwargs)
            if order.status != Order.Status.PENDING_DEPOSIT:
                # staff sale on an order whose deposit is already paid: take the stock now
                self.take_stock()
            Order.objects.filter(pk=self.order_id).update(
                total_price=models.F('total_price') + self.line_total)

    def delete(self, *args, **kwargs):
        with transaction.atomic():
            Order.objects.select_for_update().get(pk=self.order_id)
            if self.stock_taken:
                self.return_stock()
            Order.objects.filter(pk=self.order_id).update(
                total_price=models.F('total_price') - self.line_total)
            return super().delete(*args, **kwargs)

    def __str__(self):
        return f"{self.quantity} x {self.accessory}"


class CartUsedCar(models.Model):
    """A used car in the cart. Always one physical car, so there is no quantity."""
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name='used_cars')
    used_car = models.ForeignKey(UsedCar, on_delete=models.CASCADE, related_name='cart_lines')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('cart', 'used_car')

    def __str__(self):
        return str(self.used_car)


class OrderUsedCar(models.Model):
    """A used car sold in an order. Reserved when the deposit is paid, sold when the order is completed."""
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='used_cars')
    used_car = models.ForeignKey(UsedCar, on_delete=models.PROTECT, related_name='order_lines')
    price = models.DecimalField(max_digits=12, decimal_places=2)
    list_price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    # True while this order holds the car (deposit paid); a cancel/expiry gives it back only once
    reserved = models.BooleanField(default=False, editable=False)

    def reserve(self):
        # call inside transaction.atomic(); first to pay the deposit gets the car
        car = UsedCar.objects.select_for_update().get(pk=self.used_car_id)
        if car.status != UsedCar.Status.AVAILABLE:
            raise ValueError(f"{car.car} {car.year} ({car.code}) is no longer available.")
        car.status = UsedCar.Status.RESERVED
        car.save(update_fields=['status', 'updated_at'])
        self.reserved = True
        OrderUsedCar.objects.filter(pk=self.pk).update(reserved=True)

    def release(self):
        UsedCar.objects.filter(pk=self.used_car_id, status=UsedCar.Status.RESERVED).update(
            status=UsedCar.Status.AVAILABLE)
        self.reserved = False
        OrderUsedCar.objects.filter(pk=self.pk).update(reserved=False)

    def __str__(self):
        return str(self.used_car)


class Delivery(models.Model):
    """The customer asked for the car to be brought to their address. Staff set the fee later; it is paid with the final payment."""

    class Status(models.TextChoices):
        REQUESTED = 'requested', 'Requested'
        SCHEDULED = 'scheduled', 'Scheduled'
        OUT_FOR_DELIVERY = 'out_for_delivery', 'Out for delivery'
        DELIVERED = 'delivered', 'Delivered'
        CANCELLED = 'cancelled', 'Cancelled'

    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name='delivery')
    address = models.TextField()
    phone = models.CharField(max_length=30, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.REQUESTED)
    fee = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True,
                              validators=[MinValueValidator(0)],
                              help_text='Leave blank until known. Paid together with the final payment.')
    scheduled_date = models.DateField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    driver_name = models.CharField(max_length=100, blank=True)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = 'deliveries'

    def save(self, *args, **kwargs):
        from django.utils import timezone
        if self.status == self.Status.DELIVERED and self.delivered_at is None:
            self.delivered_at = timezone.now()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Delivery for order #{self.order_id} ({self.get_status_display()})"




REFERRAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'  # no 0/O or 1/I, easy to read out


class ReferralCode(models.Model):
    """One code per account (customer or staff). Created the first time it is asked for."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='referral_code')
    code = models.CharField(max_length=20, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        self.code = (self.code or '').strip().upper()
        if not self.code:
            while True:
                self.code = ''.join(secrets.choice(REFERRAL_ALPHABET) for _ in range(8))
                if not ReferralCode.objects.filter(code=self.code).exists():
                    break
        super().save(*args, **kwargs)

    @classmethod
    def for_user(cls, user):
        code, _ = cls.objects.get_or_create(user=user)
        return code

    def __str__(self):
        return f"{self.code} ({self.user.username})"


class Commission(models.Model):
    """What a referrer earns on an order: created when the order is completed, then marked paid by staff."""

    class Status(models.TextChoices):
        UNPAID = 'unpaid', 'Unpaid'
        PAID = 'paid', 'Paid'

    order = models.OneToOneField(Order, on_delete=models.PROTECT, related_name='commission')
    referrer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='commissions')
    base_amount = models.DecimalField(max_digits=12, decimal_places=2, help_text='Price of the cars after the discount.')
    percent = models.DecimalField(max_digits=5, decimal_places=2)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.UNPAID)
    paid_at = models.DateTimeField(null=True, blank=True)
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Commission order #{self.order_id} - {self.referrer.username} - {self.amount}"



# ---------------- Maintenance and warranty ----------------

class CustomerCar(models.Model):
    """A car the shop services. Created automatically when an order is completed (one per new or used car),
    or by staff for a car bought elsewhere (no warranty, no free services)."""
    customer = models.ForeignKey('accounts.CustomerProfile', on_delete=models.PROTECT, related_name='cars')
    unit = models.OneToOneField(CarUnit, on_delete=models.PROTECT, null=True, blank=True, related_name='customer_car')
    used_car = models.OneToOneField(UsedCar, on_delete=models.PROTECT, null=True, blank=True, related_name='customer_car')
    order = models.ForeignKey(Order, on_delete=models.PROTECT, null=True, blank=True, related_name='customer_cars')
    description = models.CharField(max_length=200, blank=True, help_text='For a car not bought here, e.g. "Honda Civic 2015".')
    plate = models.CharField(max_length=20, blank=True)
    vin = models.CharField(max_length=17, blank=True)
    sold_at = models.DateField(null=True, blank=True)
    start_mileage = models.PositiveIntegerField(default=0)
    current_mileage = models.PositiveIntegerField(default=0)
    # frozen when the record is created (settings may change later)
    warranty_until = models.DateField(null=True, blank=True)
    warranty_void = models.BooleanField(default=False)
    warranty_void_reason = models.CharField(max_length=200, blank=True)
    free_service_until = models.DateField(null=True, blank=True)
    free_regular_total = models.PositiveIntegerField(default=0)
    free_big_total = models.PositiveIntegerField(default=0)
    next_service_date = models.DateField(null=True, blank=True)
    next_service_km = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def clean(self):
        if self.unit_id and self.used_car_id:
            raise ValidationError('A customer car is either a new car unit or a used car, not both.')
        if not (self.unit_id or self.used_car_id or self.description):
            raise ValidationError('Describe the car (it was not bought here).')

    @property
    def label(self):
        if self.unit_id:
            m = self.unit.car_model
            return f"{m.car.brand.name} {m.car.name} {m.year}"
        if self.used_car_id:
            u = self.used_car
            return f"{u.car.brand.name} {u.car.name} {u.year} (used)"
        return self.description

    def __str__(self):
        return f"{self.label} - {self.customer}"


class ServiceType(models.Model):
    """The service list. Regular and big services can be free (credits); 'other' is always paid."""

    class Kind(models.TextChoices):
        REGULAR = 'regular', 'Regular service'
        BIG = 'big', 'Big service'
        OTHER = 'other', 'Other'

    name = models.CharField(max_length=100, unique=True)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.OTHER)
    price = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(0)])
    description = models.TextField(blank=True, help_text='What is included (checklist, standard parts).')
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.name


class ServiceJob(models.Model):
    """One visit to the workshop. Paid when the customer collects the car."""

    class Status(models.TextChoices):
        REQUESTED = 'requested', 'Requested'
        CONFIRMED = 'confirmed', 'Confirmed'
        IN_PROGRESS = 'in_progress', 'In progress'
        DONE = 'done', 'Done'
        COLLECTED = 'collected', 'Collected'
        CANCELLED = 'cancelled', 'Cancelled'

    car = models.ForeignKey(CustomerCar, on_delete=models.PROTECT, related_name='jobs')
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.REQUESTED)
    requested_date = models.DateField(null=True, blank=True)
    scheduled_date = models.DateField(null=True, blank=True)
    mileage = models.PositiveIntegerField(null=True, blank=True, help_text='Odometer when the car came in.')
    mechanic_name = models.CharField(max_length=100, blank=True)
    customer_note = models.TextField(blank=True)
    staff_note = models.TextField(blank=True)
    # warranty repair: the customer pays nothing; the lines show what it cost the shop
    is_warranty = models.BooleanField(default=False, editable=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='service_jobs_created')
    done_at = models.DateTimeField(null=True, blank=True)
    collected_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def total(self):
        if self.is_warranty:
            return Decimal('0.00')
        return sum((line.line_total for line in self.lines.all() if not line.free), Decimal('0.00'))

    @property
    def paid(self):
        return sum(((-p.amount if p.kind == 'refund' else p.amount) for p in self.payments.all()), Decimal('0.00'))

    @property
    def balance_due(self):
        return self.total - self.paid

    def __str__(self):
        return f"Service #{self.id} - {self.car}"


class ServiceJobLine(models.Model):
    class Kind(models.TextChoices):
        SERVICE = 'service', 'Service'
        PART = 'part', 'Part from stock'
        LABOUR = 'labour', 'Labour'
        REPAIR = 'repair', 'Other repair'

    job = models.ForeignKey(ServiceJob, on_delete=models.CASCADE, related_name='lines')
    kind = models.CharField(max_length=10, choices=Kind.choices)
    service_type = models.ForeignKey(ServiceType, on_delete=models.PROTECT, null=True, blank=True)
    accessory = models.ForeignKey(Accessory, on_delete=models.PROTECT, null=True, blank=True, related_name='service_lines')
    description = models.CharField(max_length=200, blank=True)
    quantity = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    unit_price = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(0)])
    # free = a free service credit was used: the customer pays nothing for this line
    free = models.BooleanField(default=False)
    stock_taken = models.BooleanField(default=False, editable=False)
    unit_cost = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def line_total(self):
        return self.quantity * self.unit_price

    def __str__(self):
        return f"{self.quantity} x {self.service_type or self.accessory or self.description}"


class ServicePayment(models.Model):
    job = models.ForeignKey(ServiceJob, on_delete=models.PROTECT, related_name='payments')
    kind = models.CharField(max_length=10, choices=[('payment', 'Payment'), ('refund', 'Refund')], default='payment')
    method = models.CharField(max_length=50, choices=[('cash', 'Cash'), ('qr_code', 'Qr Code'), ('card', 'Card')])
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Service payment #{self.id} - job #{self.job_id} - {self.amount}"


class WarrantyClaim(models.Model):
    class Status(models.TextChoices):
        OPEN = 'open', 'Open'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'

    class CoveredBy(models.TextChoices):
        SHOP = 'shop', 'Shop'
        SUPPLIER = 'supplier', 'Supplier / factory'

    car = models.ForeignKey(CustomerCar, on_delete=models.PROTECT, related_name='warranty_claims')
    problem = models.TextField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.OPEN)
    decision_note = models.CharField(max_length=200, blank=True)
    covered_by = models.CharField(max_length=10, choices=CoveredBy.choices, default=CoveredBy.SHOP)
    supplier = models.ForeignKey(Supplier, on_delete=models.SET_NULL, null=True, blank=True)
    job = models.OneToOneField(ServiceJob, on_delete=models.SET_NULL, null=True, blank=True, related_name='warranty_claim')
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='warranty_claims_created')
    decided_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Warranty claim #{self.id} - {self.car}"


# Remove an image's file from disk when its row is deleted (also on cascade).
for _image_model in (UsedCarImage, CarModelImage, AccessoryImage):
    post_delete.connect(CompressedImageMixin.delete_image_file, sender=_image_model)

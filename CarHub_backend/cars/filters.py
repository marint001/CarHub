import django_filters
from .models import CarModel, UsedCar, FuelType, Accessory, AccessoryCompatibility

class CarModelFilter(django_filters.FilterSet):
    brand = django_filters.CharFilter(
        field_name='car__brand__name',
        lookup_expr='icontains'
    )

    year = django_filters.NumberFilter(field_name='year')

    min_price = django_filters.NumberFilter(
        field_name='price', lookup_expr='gte'
    )
    max_price = django_filters.NumberFilter(
        field_name='price', lookup_expr='lte'
    )

    class Meta:
        model = CarModel
        fields = ['brand', 'year']

class UsedCarFilter(django_filters.FilterSet):
    brand = django_filters.CharFilter(
        field_name='car__brand__name',
        lookup_expr='icontains'
    )

    year = django_filters.NumberFilter(field_name='year')

    min_price = django_filters.NumberFilter(
        field_name='price', lookup_expr='gte'
    )
    max_price = django_filters.NumberFilter(
        field_name='price', lookup_expr='lte'
    )

    condition = django_filters.ChoiceFilter(
        field_name='condition',
        choices=UsedCar.Condition.choices
    )

    fuel_type = django_filters.ChoiceFilter(
        field_name='fuel_type',
        choices=FuelType.choices
    )

    class Meta:
        model = UsedCar
        fields = ['brand', 'year', 'condition', 'fuel_type']

class AccessoryFilter(django_filters.FilterSet):
    # ?brand=Toyota: made by Toyota, or fits a Toyota
    brand = django_filters.CharFilter(method='filter_brand')

    year = django_filters.NumberFilter(field_name='compatibilities__year', distinct=True)

    def filter_brand(self, queryset, name, value):
        from django.db.models import Q
        year = self.form.cleaned_data.get('year')
        if year:
            # brand + year together: both must be true for the SAME fitting (not Toyota 2018 + Honda 2020),
            # or the accessory is made by that brand and fits that year
            return queryset.filter(
                Q(compatibilities__car__brand__name__icontains=value, compatibilities__year=year)
                | Q(brand__name__icontains=value, compatibilities__year=year)
            ).distinct()
        return queryset.filter(
            Q(brand__name__icontains=value) | Q(compatibilities__car__brand__name__icontains=value)
        ).distinct()

    min_price = django_filters.NumberFilter(
        field_name='price', lookup_expr='gte'
    )
    max_price = django_filters.NumberFilter(
        field_name='price', lookup_expr='lte'
    )

    requires_installation = django_filters.BooleanFilter(field_name='requires_installation')

    # ?car_model=<id> or ?used_car=<id>: only accessories that fit that car (same model family and year)
    car_model = django_filters.NumberFilter(method='filter_car_model')
    used_car = django_filters.NumberFilter(method='filter_used_car')
    in_stock = django_filters.BooleanFilter(method='filter_in_stock')

    def _fits(self, queryset, vehicle):
        if vehicle is None:
            return queryset.none()
        return queryset.filter(
            compatibilities__car_id=vehicle.car_id,
            compatibilities__year=vehicle.year,
        ).distinct()

    def filter_car_model(self, queryset, name, value):
        return self._fits(queryset, CarModel.objects.filter(pk=value).first())

    def filter_used_car(self, queryset, name, value):
        return self._fits(queryset, UsedCar.objects.filter(pk=value).first())

    def filter_in_stock(self, queryset, name, value):
        return queryset.filter(stock_quantity__gt=0) if value else queryset.filter(stock_quantity=0)

    class Meta:
        model = Accessory
        fields = ['brand', 'year', 'requires_installation']
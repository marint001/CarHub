"""
Generic staff CRUD API: one registry, one auto-built endpoint per model.

  GET    /api/cars/staff/crud/                      -> list of registered resources
  GET    /api/cars/staff/crud/<slug>/meta/          -> field definitions (to draw the form)
  GET    /api/cars/staff/crud/<slug>/               -> paginated list (?search=, ?<field>=, ?ordering=)
  POST   /api/cars/staff/crud/<slug>/               -> create
  GET    /api/cars/staff/crud/<slug>/<id>/          -> detail
  PATCH  /api/cars/staff/crud/<slug>/<id>/          -> update
  DELETE /api/cars/staff/crud/<slug>/<id>/          -> delete

To add a model to the admin panel, add one entry to RESOURCES below.
"""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models as dj_models
from django.db.models import ProtectedError, RestrictedError
from rest_framework import serializers, viewsets, filters, status
from rest_framework.decorators import api_view, permission_classes, action
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response

from accounts.roles import AdminOnly, AnyStaffRole, staff_can

from website.models import Testimonial

from . import models as m

# slug -> config.  group = sidebar section.  search = fields used by ?search=
#   readonly = extra read-only fields (auto codes etc.)   columns = list-table columns
RESOURCES = {
    # --- Catalogue building blocks ---
    'brands':        dict(model=m.Brand, label='Brands', group='Catalogue', search=['name']),
    'cars':          dict(model=m.Car, label='Cars (make & model name)', group='Catalogue', search=['name', 'brand__name']),
    'car-models':    dict(model=m.CarModel, label='Car Models (year/trim)', group='Catalogue',
                          search=['code', 'car__name', 'car__brand__name', 'year'], readonly=['code'],
                          columns=['code', 'car', 'year', 'price', 'vip_price']),
    # --- Options library ---
    'engines':       dict(model=m.Engine, label='Engines', group='Options library', search=['engine_type'],
                          columns=['engine_type', 'fuel_type', 'horsepower']),
    'transmissions': dict(model=m.Transmission, label='Transmissions', group='Options library', search=['name']),
    'brakes':        dict(model=m.Brake, label='Brakes', group='Options library', search=['name']),
    'exhausts':      dict(model=m.Exhaust, label='Exhausts', group='Options library', search=['name']),
    'colors':        dict(model=m.Color, label='Colors', group='Options library', search=['name'],
                          columns=['name', 'hex_code']),
    'feature-categories': dict(model=m.FeatureCategory, label='Feature categories', group='Options library',
                          search=['name'], columns=['name', 'display_order', 'is_configurable']),
    'features':      dict(model=m.Feature, label='Features', group='Options library',
                          search=['name', 'category__name'], columns=['category', 'name']),
    'wheel-designs': dict(model=m.WheelDesign, label='Wheel designs', group='Options library', search=['name']),
    'wheel-sizes':   dict(model=m.WheelSize, label='Wheel sizes', group='Options library', search=[]),
    'tyres':         dict(model=m.Tyre, label='Tyres', group='Options library', search=['name']),
    'tyre-sizes':    dict(model=m.TyreSize, label='Tyre sizes', group='Options library', search=['size']),
    'wheel-packages': dict(model=m.WheelPackage, label='Wheel packages', group='Options library', search=[]),
    # --- What each car model offers (price per option) ---
    'model-engines':       dict(model=m.CarModelEngine, label='Model engines', group='Car model options', search=['car_model__car__name', 'engine__engine_type']),
    'model-transmissions': dict(model=m.CarModelTransmission, label='Model transmissions', group='Car model options', search=['car_model__car__name', 'transmission__name']),
    'model-brakes':        dict(model=m.CarModelBrake, label='Model brakes', group='Car model options', search=['car_model__car__name', 'brake__name']),
    'model-exhausts':      dict(model=m.CarModelExhaust, label='Model exhausts', group='Car model options', search=['car_model__car__name', 'exhaust__name']),
    'model-wheel-packages': dict(model=m.CarModelWheelPackage, label='Model wheel packages', group='Car model options', search=['car_model__car__name']),
    'model-colors':        dict(model=m.CarModelColor, label='Model colors', group='Car model options', search=['car_model__car__name', 'color__name']),
    'model-features':      dict(model=m.CarModelFeature, label='Model features', group='Car model options', search=['car_model__car__name', 'feature__name']),
    'model-specs':         dict(model=m.CarModelSpecification, label='Model specifications', group='Car model options', search=['car_model__car__name']),
    'model-images':        dict(model=m.CarModelImage, label='Model images', group='Car model options', search=['car_model__car__name']),
    # --- Accessories ---
    'accessories':   dict(model=m.Accessory, label='Accessories', group='Accessories', search=['code', 'name'],
                          readonly=['code'], columns=['code', 'name', 'price', 'vip_price', 'stock_quantity']),
    'accessory-images': dict(model=m.AccessoryImage, label='Accessory images', group='Accessories', search=['accessory__name']),
    'accessory-compatibility': dict(model=m.AccessoryCompatibility, label='Accessory compatibility', group='Accessories', search=['accessory__name', 'car__name']),
    # --- Delivery ---
    'deliveries':    dict(model=m.Delivery, label='Deliveries', group='Delivery',
                          search=['order__id', 'address', 'phone', 'driver_name'], readonly=['delivered_at'],
                          columns=['order', 'status', 'scheduled_date', 'fee', 'driver_name']),
    # --- Purchasing ---
    'suppliers':     dict(model=m.Supplier, label='Suppliers', group='Purchasing', search=['name', 'contact_name', 'phone', 'email'],
                          columns=['name', 'contact_name', 'phone', 'is_active']),
    'purchases':     dict(model=m.Purchase, label='Purchases', group='Purchasing', search=['supplier__name', 'note'],
                          readonly=['status', 'received_date'],
                          columns=['id', 'supplier', 'status', 'expected_date', 'received_date']),
    'order-accessories': dict(model=m.OrderAccessory, label='Order accessories', group='Purchasing',
                          search=['accessory__name', 'order__id'], columns=['order', 'accessory', 'quantity', 'unit_price']),
    # hidden = not shown in the sidebar; only there so dropdowns (e.g. a purchase line's used car) can list rows.
    # Used cars keep their own page (Cars).
    'used-car-choices': dict(model=m.UsedCar, label='Used cars', group='Purchasing', hidden=True,
                          search=['code', 'vin', 'car__name'], readonly=['code']),
    # --- Service --- the service list (regular / big services use free credits)
    'service-types': dict(model=m.ServiceType, label='Service types', group='Service', search=['name'],
                          columns=['name', 'kind', 'price', 'is_active']),
    # --- Referral --- codes are created automatically; staff can change one (e.g. a nicer code for an agent)
    'referral-codes': dict(model=m.ReferralCode, label='Referral codes', group='Referral', search=['code', 'user__username'],
                          readonly=['user'], columns=['code', 'user', 'created_at']),
    'purchase-items': dict(model=m.PurchaseItem, label='Purchase items', group='Purchasing', search=['description', 'purchase__supplier__name']),
    # --- Customer website --- (the footer has its own page, website/views.py)
    'testimonials': dict(model=Testimonial, label='Testimonials', group='Website', search=['name', 'detail', 'text'],
                          columns=['image', 'name', 'detail', 'rating', 'display_order', 'is_visible']),
}

# Which area of the Roles page a resource belongs to (accounts/roles.py). A resource that is not listed = 'parts'
# (brands, car names, engines, colors, features...). model-* = the options of a new car model.
AREA_OF = {
    'deliveries': 'orders', 'order-accessories': 'orders', 'referral-codes': 'orders',
    'service-types': 'service',
    'car-models': 'new_cars', 'used-car-choices': 'used_cars',
    'accessories': 'accessories', 'accessory-images': 'accessories', 'accessory-compatibility': 'accessories',
    'suppliers': 'purchases', 'purchases': 'purchases', 'purchase-items': 'purchases',
    'testimonials': 'website',
}
CATALOGUE = ['parts', 'new_cars', 'used_cars', 'accessories']


def area_of(slug):
    return AREA_OF.get(slug) or ('new_cars' if slug.startswith('model-') else 'parts')


def permission_for(slug):
    """Changing needs Edit on the resource's own area. The catalogue may also be READ by every role that works
    with cars: its forms have dropdowns with brands, models, accessories..."""
    area = area_of(slug)
    if area in CATALOGUE:
        return staff_can(area, read_for=[*CATALOGUE, 'orders', 'service', 'purchases'])
    if slug == 'suppliers':
        return staff_can(area, read_for=['service'])  # a warranty claim can be paid by a supplier
    return staff_can(area)


MODEL_TO_SLUG = {c['model']: slug for slug, c in RESOURCES.items()}
READONLY_NAMES = {'created_at', 'updated_at'}


class CrudPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 1000


def _fk_names(model):
    return [f.name for f in model._meta.concrete_fields if f.is_relation]


def build_serializer(slug):
    cfg = RESOURCES[slug]
    model = cfg['model']
    fk_names = _fk_names(model)
    readonly = list(cfg.get('readonly', []))

    class Meta:
        pass
    Meta.model = model
    Meta.fields = '__all__'
    Meta.read_only_fields = readonly

    def to_representation(self, instance):
        data = super(serializer_cls, self).to_representation(instance)
        data['_label'] = str(instance)
        for name in fk_names:
            related = getattr(instance, name, None)
            data[f'{name}_label'] = str(related) if related is not None else None
        return data

    def validate(self, attrs):
        # Run the model's own clean() rules (same checks Django admin runs).
        attrs = super(serializer_cls, self).validate(attrs)
        data = {}
        if self.instance is not None:
            for f in model._meta.concrete_fields:
                if not f.primary_key:
                    data[f.attname] = getattr(self.instance, f.attname)
        for k, v in attrs.items():
            field = model._meta.get_field(k)
            data[field.attname] = v.pk if hasattr(v, 'pk') else v
        tmp = model(**data)
        try:
            tmp.clean()
        except DjangoValidationError as e:
            raise serializers.ValidationError(e.message_dict if hasattr(e, 'error_dict') else e.messages)
        return attrs

    serializer_cls = type(f'{model.__name__}CrudSerializer', (serializers.ModelSerializer,), {
        'Meta': Meta, 'to_representation': to_representation, 'validate': validate,
    })
    return serializer_cls


def field_meta(slug, name, field):
    cfg = RESOURCES[slug]
    model = cfg['model']
    model_field = model._meta.get_field(name)
    info = {
        'name': name,
        'label': (getattr(model_field, 'verbose_name', name) or name).capitalize(),
        'required': field.required,
        'read_only': field.read_only or name in READONLY_NAMES or name in cfg.get('readonly', []),
        'help': getattr(model_field, 'help_text', '') or '',
    }
    if isinstance(field, serializers.ChoiceField):
        info['type'] = 'select'
        info['choices'] = [{'value': k, 'label': v} for k, v in field.choices.items()]
    elif isinstance(field, serializers.PrimaryKeyRelatedField):
        info['type'] = 'fk'
        # not field.queryset: a read-only field has none
        info['target'] = MODEL_TO_SLUG.get(model_field.related_model)
        info['allow_null'] = field.allow_null
    elif isinstance(field, serializers.BooleanField):
        info['type'] = 'boolean'
        info['default'] = model_field.default is True  # a new row starts ticked, like the model says
    elif isinstance(field, serializers.ImageField):
        info['type'] = 'image'
    elif isinstance(field, serializers.DecimalField):
        info['type'] = 'decimal'
    elif isinstance(field, serializers.IntegerField):
        info['type'] = 'integer'
    elif isinstance(field, serializers.DateTimeField):
        info['type'] = 'datetime'
        info['read_only'] = True
    elif isinstance(field, serializers.DateField):
        info['type'] = 'date'
    elif isinstance(model_field, dj_models.TextField):
        info['type'] = 'textarea'
    else:
        info['type'] = 'text'
        info['max_length'] = getattr(field, 'max_length', None)
    return info


def default_columns(slug, serializer_cls):
    cfg = RESOURCES[slug]
    if cfg.get('columns'):
        return cfg['columns']
    cols = []
    for name, f in serializer_cls().fields.items():
        if name == 'id' or name in READONLY_NAMES or isinstance(f, serializers.ImageField):
            continue
        cols.append(name)
    return cols[:5]


class CrudViewSet(viewsets.ModelViewSet):
    permission_classes = [AdminOnly]  # make_viewset sets the real one per resource
    pagination_class = CrudPagination
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    slug = None

    def get_serializer_class(self):
        return build_serializer(self.slug)

    @property
    def search_fields(self):
        return RESOURCES[self.slug].get('search', [])

    @property
    def ordering_fields(self):
        return [f.name for f in RESOURCES[self.slug]['model']._meta.concrete_fields]

    def get_queryset(self):
        model = RESOURCES[self.slug]['model']
        qs = model.objects.all()
        fks = _fk_names(model)
        if fks:
            qs = qs.select_related(*fks)
        # ?<field>=<value> exact filters, only on real fields
        names = {f.name for f in model._meta.concrete_fields}
        for key, value in self.request.query_params.items():
            if key in names and value != '':
                qs = qs.filter(**{key: value})
        if not model._meta.ordering:
            qs = qs.order_by('-id')
        return qs

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except (ProtectedError, RestrictedError) as e:
            blockers = sorted({o.__class__._meta.verbose_name for o in e.protected_objects}) \
                if hasattr(e, 'protected_objects') else []
            return Response(
                {'detail': 'Cannot delete: it is used by ' + (', '.join(blockers) or 'other records') + '.'},
                status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['get'])
    def meta(self, request, **kwargs):
        ser_cls = self.get_serializer_class()
        fields = [field_meta(self.slug, n, f) for n, f in ser_cls().fields.items() if n != 'id']
        return Response({
            'slug': self.slug,
            'label': RESOURCES[self.slug]['label'],
            'fields': fields,
            'columns': default_columns(self.slug, ser_cls),
        })


def make_viewset(slug):
    return type(f'{slug.title().replace("-", "")}ViewSet', (CrudViewSet,), {
        'slug': slug, 'permission_classes': [permission_for(slug)]})


@api_view(['GET'])
@permission_classes([AnyStaffRole])
def crud_index(request):
    return Response([
        {'slug': slug, 'label': c['label'], 'group': c['group']} for slug, c in RESOURCES.items()
        if not c.get('hidden')
    ])

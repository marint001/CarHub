"""
  GET     /api/website/               public: visible testimonials + footer, for the customer website
  GET|PUT /api/website/staff/footer/  footer editor of the admin dashboard; PUT replaces the whole footer

Testimonials are edited through the generic staff CRUD: /api/cars/staff/crud/testimonials/ (cars/staff_crud.py).
"""
from django.db import transaction
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from accounts.roles import staff_can

from .models import FooterColumn, FooterLink, FooterText, Testimonial


class TestimonialSerializer(serializers.ModelSerializer):
    class Meta:
        model = Testimonial
        fields = ['id', 'name', 'detail', 'text', 'rating', 'image', 'date']


class FooterLinkSerializer(serializers.ModelSerializer):
    class Meta:
        model = FooterLink
        fields = ['label', 'url']


class FooterColumnSerializer(serializers.ModelSerializer):
    links = FooterLinkSerializer(many=True, max_length=15)

    class Meta:
        model = FooterColumn
        fields = ['title', 'links']


class FooterSerializer(serializers.Serializer):
    about = serializers.CharField(max_length=300, allow_blank=True)
    bottom = serializers.CharField(max_length=200, allow_blank=True)
    columns = FooterColumnSerializer(many=True, max_length=5)


def footer_data():
    text = FooterText.objects.filter(pk=1).first() or FooterText()
    return {'about': text.about, 'bottom': text.bottom,
            'columns': FooterColumnSerializer(FooterColumn.objects.prefetch_related('links'), many=True).data}


@api_view(['GET'])
@authentication_classes([])  # public, so an old login token must not turn this into a 401
@permission_classes([AllowAny])
def website(request):
    testimonials = Testimonial.objects.filter(is_visible=True)
    return Response({
        'testimonials': TestimonialSerializer(testimonials, many=True, context={'request': request}).data,
        'footer': footer_data(),
    })


@api_view(['GET', 'PUT'])
@permission_classes([staff_can('website')])
def staff_footer(request):
    if request.method == 'PUT':
        serializer = FooterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with transaction.atomic():
            FooterText.objects.update_or_create(pk=1, defaults={'about': data['about'], 'bottom': data['bottom']})
            FooterColumn.objects.all().delete()
            for i, column in enumerate(data['columns']):
                row = FooterColumn.objects.create(title=column['title'], display_order=i)
                FooterLink.objects.bulk_create([
                    FooterLink(column=row, display_order=j, **link) for j, link in enumerate(column['links'])])
    return Response(footer_data())

"""Texts of the customer website that staff edit in the admin dashboard (section "Website")."""
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.signals import post_delete

from cars.images import CompressedImageMixin


class Testimonial(CompressedImageMixin, models.Model):
    """What a real customer said. The website hides the whole section when none is visible."""
    name = models.CharField(max_length=100, verbose_name='customer name')
    detail = models.CharField(max_length=100, blank=True, verbose_name='line under the name',
                              help_text='For example: Toyota Camry owner, Phnom Penh')
    text = models.TextField(max_length=600, verbose_name='what they said',
                            help_text='Only use the words of a real customer who agreed to be shown.')
    rating = models.PositiveSmallIntegerField(default=5, choices=[(n, f'{n} star{"s" if n > 1 else ""}') for n in (5, 4, 3, 2, 1)])
    image = models.ImageField(upload_to='testimonials/', blank=True, verbose_name='photo',
                              help_text='Optional. Without a photo the website shows the first letter of the name.')
    date = models.DateField(null=True, blank=True)
    display_order = models.PositiveIntegerField(default=0, help_text='Lower numbers are shown first.')
    is_visible = models.BooleanField(default=True, verbose_name='show on the website')

    class Meta:
        ordering = ['display_order', '-id']

    def __str__(self):
        return self.name


post_delete.connect(Testimonial.delete_image_file, sender=Testimonial)


def check_link(url):
    """A page of the website ('/used-cars') or a full address. Refuses e.g. 'javascript:...'."""
    ok = url.startswith('/') and not url.startswith(('//', '/\\'))
    ok = ok or url.lower().startswith(('https://', 'http://', 'mailto:', 'tel:'))
    if not ok or any(c.isspace() for c in url):
        raise ValidationError('Use a page like /used-cars, or an address that starts with https://, mailto: or tel:')


class FooterText(models.Model):
    """One row (pk=1)."""
    about = models.CharField(max_length=300, blank=True)
    bottom = models.CharField(max_length=200, blank=True)


class FooterColumn(models.Model):
    title = models.CharField(max_length=60)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['display_order', 'id']

    def __str__(self):
        return self.title


class FooterLink(models.Model):
    column = models.ForeignKey(FooterColumn, on_delete=models.CASCADE, related_name='links')
    label = models.CharField(max_length=60)
    url = models.CharField(max_length=300, validators=[check_link])
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['display_order', 'id']

    def __str__(self):
        return self.label

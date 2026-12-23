"""Convert images already stored to WebP: python manage.py compress_images [--dry-run]"""
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction

from cars.images import compress_to_webp, webp_name
from cars.models import AccessoryImage, CarModelImage, UsedCarImage


class Command(BaseCommand):
    help = 'Re-encode stored car, used-car and accessory images as WebP and delete the originals.'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Only report what would be saved.')

    def handle(self, *args, dry_run=False, **options):
        before_total = after_total = done = skipped = 0
        for model in (CarModelImage, UsedCarImage, AccessoryImage):
            for row in model.objects.exclude(image='').iterator():
                name = row.image.name
                storage = row.image.storage
                if name.lower().endswith('.webp'):
                    continue
                if not storage.exists(name):
                    self.stdout.write(self.style.WARNING(f'Missing file, skipped: {name}'))
                    skipped += 1
                    continue
                with storage.open(name, 'rb') as f:
                    original = f.read()
                    data = compress_to_webp(f)
                if data is None or len(data) >= len(original):
                    skipped += 1
                    continue
                before_total += len(original)
                after_total += len(data)
                done += 1
                if dry_run:
                    continue
                with transaction.atomic():
                    # Saving writes the new file; the mixin deletes the old one after commit.
                    row.image.save(webp_name(name), ContentFile(data), save=False)
                    row.save(update_fields=['image'])

        mb = lambda n: n / 1024 / 1024
        verb = 'Would convert' if dry_run else 'Converted'
        self.stdout.write(self.style.SUCCESS(
            f'{verb} {done} images: {mb(before_total):.1f} MB -> {mb(after_total):.1f} MB '
            f'(saved {mb(before_total - after_total):.1f} MB). Skipped {skipped}.'
        ))

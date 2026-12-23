import shutil
import tempfile
from decimal import Decimal
from io import BytesIO, StringIO

from django.core.files.base import ContentFile
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from PIL import Image

from .models import Accessory, AccessoryImage

TEMP_MEDIA = tempfile.mkdtemp()


def photo_bytes(size=(1200, 900)):
    """A noisy JPEG, big enough that WebP clearly beats it."""
    img = Image.effect_noise(size, 60).convert('RGB')
    out = BytesIO()
    img.save(out, 'JPEG', quality=98)
    return out.getvalue()


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class ImageCompressionTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA, ignore_errors=True)

    def setUp(self):
        self.accessory = Accessory.objects.create(name='Floor mats', price=Decimal('50'))

    def upload(self, data, name='photo.jpg'):
        return AccessoryImage.objects.create(
            accessory=self.accessory, image=SimpleUploadedFile(name, data, content_type='image/jpeg'))

    def test_upload_is_stored_as_smaller_webp(self):
        original = photo_bytes()
        row = self.upload(original)
        self.assertTrue(row.image.name.endswith('.webp'))
        self.assertLess(row.image.size, len(original))
        with Image.open(row.image.path) as img:
            self.assertEqual(img.format, 'WEBP')
            self.assertEqual(img.size, (1200, 900))  # no resizing while MAX_SIDE is None

    def test_not_an_image_is_stored_unchanged(self):
        row = self.upload(b'not an image', name='broken.jpg')
        self.assertTrue(row.image.name.endswith('.jpg'))

    def test_delete_row_removes_file(self):
        row = self.upload(photo_bytes())
        storage, name = row.image.storage, row.image.name
        with self.captureOnCommitCallbacks(execute=True):
            row.delete()
        self.assertFalse(storage.exists(name))

    def test_cascade_delete_removes_file(self):
        row = self.upload(photo_bytes())
        storage, name = row.image.storage, row.image.name
        with self.captureOnCommitCallbacks(execute=True):
            self.accessory.delete()
        self.assertFalse(storage.exists(name))

    def test_replacing_image_removes_old_file(self):
        row = self.upload(photo_bytes())
        storage, old_name = row.image.storage, row.image.name
        row.image = SimpleUploadedFile('new.jpg', photo_bytes((600, 400)), content_type='image/jpeg')
        with self.captureOnCommitCallbacks(execute=True):
            row.save()
        self.assertFalse(storage.exists(old_name))
        self.assertTrue(storage.exists(row.image.name))

    def test_command_converts_existing_images(self):
        # An image stored before compression existed: write the JPEG without going through the mixin.
        row = self.upload(b'placeholder', name='old.jpg')
        jpeg_name = row.image.storage.save('accessory_images/old_photo.jpg', ContentFile(photo_bytes()))
        AccessoryImage.objects.filter(pk=row.pk).update(image=jpeg_name)

        out = StringIO()
        with self.captureOnCommitCallbacks(execute=True):
            call_command('compress_images', stdout=out)
        row.refresh_from_db()
        self.assertTrue(row.image.name.endswith('.webp'))
        self.assertFalse(row.image.storage.exists(jpeg_name))
        self.assertIn('Converted 1 images', out.getvalue())

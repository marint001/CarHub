"""Image compression for uploaded photos (car model, used car, accessory images).

Every new upload is re-encoded as WebP before it is stored, and a file is
removed from disk when its row is deleted or its image is replaced.
"""
import logging
from io import BytesIO
from pathlib import PurePosixPath

from django.core.files.base import ContentFile
from django.db import models, transaction
from PIL import Image, ImageOps

logger = logging.getLogger(__name__)

WEBP_QUALITY = 80
# Longest side in pixels; None keeps the original size. Set to e.g. 1600 to also shrink.
MAX_SIDE = None


def compress_to_webp(fileobj):
    """Return WebP bytes for an image file, or None if it can't be read as an image."""
    try:
        fileobj.seek(0)
        with Image.open(fileobj) as img:
            img = ImageOps.exif_transpose(img)  # keep phone photos upright once EXIF is dropped
            has_alpha = img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info)
            img = img.convert('RGBA' if has_alpha else 'RGB')
            if MAX_SIDE:
                img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
            out = BytesIO()
            img.save(out, 'WEBP', quality=WEBP_QUALITY, method=4)
            return out.getvalue()
    except Exception:
        logger.warning('Could not compress image %s; storing it unchanged', getattr(fileobj, 'name', ''), exc_info=True)
        return None
    finally:
        try:
            fileobj.seek(0)
        except Exception:
            pass


def webp_name(name):
    return PurePosixPath(name).with_suffix('.webp').name


def delete_file_on_commit(storage, name):
    """Delete a stored file once the current transaction commits (never on rollback)."""
    if name:
        transaction.on_commit(lambda: storage.exists(name) and storage.delete(name))


class CompressedImageMixin(models.Model):
    """For models with an `image` ImageField: store new uploads as WebP, clean up old files."""

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        old_name = None
        if self.pk:
            old_name = type(self).objects.filter(pk=self.pk).values_list('image', flat=True).first()

        if self.image and not self.image._committed:  # a new upload, not yet written to storage
            data = compress_to_webp(self.image.file)
            if data is not None:
                self.image.save(webp_name(self.image.name), ContentFile(data), save=False)

        super().save(*args, **kwargs)

        if old_name and old_name != self.image.name:
            delete_file_on_commit(self.image.storage, old_name)

    @classmethod
    def delete_image_file(cls, sender, instance, **kwargs):
        """post_delete receiver: also fires for cascades and queryset deletes."""
        if instance.image:
            delete_file_on_commit(instance.image.storage, instance.image.name)

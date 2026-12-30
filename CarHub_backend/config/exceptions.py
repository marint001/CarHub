import errno
import logging

from rest_framework.response import Response
from rest_framework.views import exception_handler, set_rollback

logger = logging.getLogger(__name__)


def api_exception_handler(exc, context):
    """DRF's normal handling, plus a readable message when an uploaded photo cannot be written to disk.
    Without this the admin only sees "Save failed"; the full error still goes to the server log."""
    if isinstance(exc, OSError) and exc.errno in (errno.EACCES, errno.EPERM, errno.EROFS, errno.ENOSPC):
        logger.exception('Could not write an uploaded file')
        set_rollback()
        reason = 'the disk is full' if exc.errno == errno.ENOSPC else 'the media folder is not writable'
        return Response({'detail': f'The server could not store the file: {reason}. Nothing was saved.'}, status=500)
    return exception_handler(exc, context)

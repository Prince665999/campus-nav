"""
media_files.py

Serves photos that are kept in the database (MEDIA_STORAGE=db):

    GET /media/<place id>/<hash>_<variant>.webp

When photos are kept on disk this router is not used and the files are
served from the media folder instead (see main.py).

A photo's name contains a hash of its contents, so the same name always
means the same picture. Browsers and the CDN can therefore keep it for a
year.
"""

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from ..dependencies import db_session
from ..models.media_file import MediaFile

router = APIRouter(tags=["media"])

_CACHE = "public, max-age=31536000, immutable"


@router.get("/media/{file_name:path}")
def get_media_file(file_name: str, session: Session = Depends(db_session)):
    row = session.get(MediaFile, file_name)
    if row is None:
        raise HTTPException(status_code=404, detail="Photo not found")
    return Response(
        content=bytes(row.data),
        media_type=row.content_type,
        headers={"Cache-Control": _CACHE},
    )
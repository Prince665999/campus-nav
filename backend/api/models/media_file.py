"""
media_file.py

The bytes of one photo variant, for when photos are kept in the database
(MEDIA_STORAGE=db). One row per variant: thumb, card and full each get a
row. `name` is the same path that is used in the photo's URL, for example
"3/9f2c1ab4e7d05566_card.webp".

Nothing here is used when photos are kept on disk.
"""

from sqlalchemy import LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base


class MediaFile(Base):
    __tablename__ = "media_files"

    name: Mapped[str] = mapped_column(String(255), primary_key=True)
    content_type: Mapped[str] = mapped_column(
        String(64), nullable=False, default="image/webp"
    )
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
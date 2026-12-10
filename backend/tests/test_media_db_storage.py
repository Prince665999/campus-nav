"""
Tests for keeping photos in the database (MEDIA_STORAGE=db), which is what
a host with a wiped-on-restart disk needs, and for the unchanged disk mode.
"""

import io

import pytest
from PIL import Image


def _png(color="red", size=(60, 40)):
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture
def place_id(temp_db):
    from backend.api.db.session import session_scope
    from backend.api.models.place import Place

    with session_scope() as s:
        p = Place(osm_type="node", osm_id="1", name="Library",
                  lat=-8.9, lon=33.4, kind="outdoor")
        s.add(p)
        s.flush()
        return p.id


@pytest.fixture
def db_mode(temp_db, monkeypatch):
    from backend.api.services import media_service

    monkeypatch.setattr(media_service, "MEDIA_STORAGE", "db")
    return media_service


def _count_files():
    from backend.api.db.session import session_scope
    from backend.api.models.media_file import MediaFile

    with session_scope() as s:
        return s.query(MediaFile).count()


class TestDatabaseStorage:
    def test_upload_stores_three_variants_in_the_database_not_on_disk(
        self, db_mode, place_id, tmp_path
    ):
        from backend.api.db.session import session_scope

        with session_scope() as s:
            media = db_mode.upload(s, place_id, _png())
            prefix = media.stored_path_prefix
        assert _count_files() == 3
        assert not any((tmp_path / "media").rglob("*.webp"))  # nothing on disk
        assert prefix.startswith(f"{place_id}/")

    def test_url_has_the_usual_shape(self, db_mode, place_id):
        from backend.api.db.session import session_scope

        with session_scope() as s:
            media = db_mode.upload(s, place_id, _png())
            url = db_mode.url_for(media, "card")
        assert url.endswith(f"/media/{media.stored_path_prefix}_card.webp")

    def test_uploading_the_same_photo_twice_does_not_duplicate_files(
        self, db_mode, place_id
    ):
        from backend.api.db.session import session_scope

        data = _png("blue")
        with session_scope() as s:
            db_mode.upload(s, place_id, data)
        with session_scope() as s:
            db_mode.upload(s, place_id, data)
        assert _count_files() == 3

    def test_delete_removes_the_files(self, db_mode, place_id):
        from backend.api.db.session import session_scope
        from backend.api.models.media import Media

        with session_scope() as s:
            db_mode.upload(s, place_id, _png())
        assert _count_files() == 3
        with session_scope() as s:
            media = s.query(Media).one()
            assert db_mode.delete(s, media.id) is True
        assert _count_files() == 0

    def test_stored_bytes_are_a_real_webp_image(self, db_mode, place_id):
        from backend.api.db.session import session_scope
        from backend.api.models.media_file import MediaFile

        with session_scope() as s:
            db_mode.upload(s, place_id, _png())
        with session_scope() as s:
            row = s.query(MediaFile).filter(MediaFile.name.like("%_card.webp")).one()
            img = Image.open(io.BytesIO(bytes(row.data)))
            assert img.format == "WEBP"


class TestDiskStorageStillWorks:
    def test_default_mode_writes_files_and_no_rows(self, temp_db, place_id, tmp_path):
        from backend.api.db.session import session_scope
        from backend.api.services import media_service

        assert media_service.MEDIA_STORAGE == "disk"
        with session_scope() as s:
            media_service.upload(s, place_id, _png())
        assert len(list((tmp_path / "media").rglob("*.webp"))) == 3
        assert _count_files() == 0


class TestServingRoute:
    @pytest.fixture
    def client(self, db_mode, place_id):
        import importlib

        import backend.api.dependencies as deps_module

        importlib.reload(deps_module)

        from fastapi import FastAPI
        from fastapi.testclient import TestClient

        from backend.api.routers import media_files

        app = FastAPI()
        app.include_router(media_files.router)
        return TestClient(app)

    def test_serves_a_stored_photo_with_long_cache(self, client, db_mode, place_id):
        from backend.api.db.session import session_scope

        with session_scope() as s:
            prefix = db_mode.upload(s, place_id, _png()).stored_path_prefix
        r = client.get(f"/media/{prefix}_card.webp")
        assert r.status_code == 200
        assert r.headers["content-type"] == "image/webp"
        assert "immutable" in r.headers["cache-control"]
        assert Image.open(io.BytesIO(r.content)).format == "WEBP"

    def test_unknown_photo_is_404(self, client):
        assert client.get("/media/9/nope_card.webp").status_code == 404
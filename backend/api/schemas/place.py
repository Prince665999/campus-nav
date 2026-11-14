"""
place.py

Request and response shapes for the places endpoints.
"""

from pydantic import BaseModel, ConfigDict, Field

from .common import LatLon


class PlaceSummary(BaseModel):
    """The shape returned by /api/places/search and /api/places."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    name_sw: str | None = None
    # Alternative names, as typed in the alt_name tag (separated by ;).
    alt_names: str | None = None
    category: str | None = None
    category_icon_key: str | None = None
    intents: str | None = None
    kind: str = "outdoor"
    building_name: str | None = None
    level: str | None = None
    room_name: str | None = None
    location: LatLon
    is_landmark: bool = False
    primary_photo_url: str | None = None
    # First ~160 characters of the public description (the one written in
    # the admin site), for cards. The full text is on PlaceDetail.
    description_preview: str | None = None


class PlaceDetail(BaseModel):
    """The shape returned by /api/places/{id}. Adds fields the summary
    doesn't need."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    name_sw: str | None = None
    alt_names: str | None = None
    description: str | None = None
    category: str | None = None
    intents: str | None = None
    kind: str = "outdoor"
    building_name: str | None = None
    level: str | None = None
    room_name: str | None = None
    ref: str | None = None
    location: LatLon
    wheelchair: str | None = None
    opening_hours: str | None = None
    is_landmark: bool = False
    has_wifi: bool = False
    wifi_ssid: str | None = None


class PlaceListParams(BaseModel):
    """Query params for /api/places."""

    q: str | None = None
    category: str | None = None
    intent: str | None = None
    kind: str | None = None
    building_name: str | None = None
    level: str | None = None
    lat: float | None = Field(None, ge=-90, le=90)
    lon: float | None = Field(None, ge=-180, le=180)
    radius_m: float = Field(500, gt=0, le=5000)
    limit: int = Field(50, gt=0, le=2000)
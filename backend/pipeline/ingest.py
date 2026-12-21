"""
ingest.py

Reads map.osm once and writes:
  - one row per named OSM node  → places (kind="outdoor")
  - one row per named OSM way   → areas
  - one row per routable edge   → path_edges

Then reads final.osm and writes:
  - one row per door node       → places (kind="indoor")
  - one row per entrance node   → places (kind="entrance")
  - one row per indoor polygon  → indoor_areas (rooms, corridors and floor outlines)
  - one row per walkable edge   → indoor_path_edges

Run:
    python -m backend.pipeline.ingest
    python -m backend.pipeline.ingest path/to/other.osm

Uses campus_graph.py for parsing and graph building. Never edits the
frozen file.
"""

import os
import re
import sys
from pathlib import Path

from sqlalchemy import delete, inspect as sa_inspect

from backend.api.db.init_db import init_db
from backend.api.db.session import session_scope
from backend.api.models.area import Area
from backend.api.models.indoor_area import IndoorArea
from backend.api.models.indoor_path_edge import IndoorPathEdge
from backend.api.models.path_edge import PathEdge
from backend.api.models.place import Place
from backend.api.settings import (
    INDOOR_OSM_PATH,
    INGEST_REPLACE,
    MAP_OSM_PATH,
)
from backend.core.campus_graph import (
    parse_osm,
    build_graph,
    named_nodes,
    named_areas,
    haversine_m,
)
from backend.pipeline.validate_map import validate_map



# ---------------------------------------------------------------------------
# Sync helpers: keep hand-entered data, remove what left the map
# ---------------------------------------------------------------------------
#
# The ingest only ever ADDED and UPDATED rows. When you changed the map
# (redrew a path, moved or renamed a room, re-exported from JOSM and got
# new node ids) the old rows stayed behind. That is where the duplicates
# and the "route not found" errors came from, and why INGEST_REPLACE=true
# looked necessary. But replace wiped the places table, and with it every
# photo, description and category set in the admin site.
#
# Now every ingest is a SYNC:
#   1. update / add everything that is in the map files (as before)
#   2. remember which rows the map files produced ("seen")
#   3. rows that are no longer in the map are removed. Before a place or
#      area is removed, we look for the new row that replaced it (same
#      name + building + floor close by, or the only thing within 5 m).
#      If there is one, the OLD row is kept and re-pointed at the new map
#      id, so its photos, description, categories and favourites stay.

class _Seen:
    """Which rows the map files produced during this run."""

    def __init__(self):
        self.places = set()
        self.areas = set()
        self.edges = set()
        self.indoor_areas = set()
        self.indoor_edges = set()


# Safety brake: if a sync would remove more than this share of the
# places, something is probably wrong (wrong map file, half-saved
# export). The prune is skipped unless INGEST_FORCE_PRUNE=true.
_PRUNE_MAX_SHARE = 0.5
_PRUNE_MIN_ROWS = 10

# How close a replaced place must be to its old row to count as the same.
_ADOPT_SAME_NAME_M = 60.0
_ADOPT_SAME_SPOT_M = 5.0


def _norm(text):
    return re.sub(r"\s+", " ", (text or "").strip().lower())


def _is_blank(value):
    return value is None or value is False or (isinstance(value, str) and value == "")


def _merge_into_old(session, model, old, new):
    """Keep the OLD row (so its photos and favourites stay attached) and
    copy the NEW row's map data onto it. Blank values from the map never
    erase hand-entered ones. The new row is deleted."""
    skip = {"id", "created_at", "updated_at"}
    values = {
        a.key: getattr(new, a.key)
        for a in sa_inspect(model).column_attrs
        if a.key not in skip
    }
    session.delete(new)
    session.flush()  # frees the unique osm_id before the old row takes it
    for key, value in values.items():
        if key in ("osm_id", "osm_type") or not _is_blank(value):
            setattr(old, key, value)


def _pick_adoptions(new_rows, stale_rows):
    """Pair each new place with the stale place it replaced.
    Returns a list of (old_row, new_row)."""
    def key(r):
        # A QR point is never the same place as a door/room that shares its
        # name, so the QR flag is part of the key.
        return (r.kind, _norm(r.name), _norm(r.building_name), str(r.level or ""),
                r.category == QR_CATEGORY)

    def dist(a, b):
        return haversine_m(a.lat, a.lon, b.lat, b.lon)

    taken = set()
    pairs = []
    remaining = []

    # Pass A: same name, same building, same floor, nearby.
    for new in new_rows:
        if new.category == QR_CATEGORY:
            continue  # QR points hold no hand-entered data
        cands = [
            s for s in stale_rows
            if s.id not in taken and key(s) == key(new)
            and dist(s, new) <= _ADOPT_SAME_NAME_M
        ]
        if cands:
            best = min(cands, key=lambda s: dist(s, new))
            taken.add(best.id)
            pairs.append((best, new))
        else:
            remaining.append(new)

    # Pass B: renamed in the map. Accept only when it is unambiguous:
    # exactly one old place at (almost) the same spot, same kind, same
    # building and floor, and nobody else wants it.
    cand_map = {}
    for new in remaining:
        cand_map[new.id] = [
            s for s in stale_rows
            if s.id not in taken and s.kind == new.kind
            and s.category != QR_CATEGORY
            and _norm(s.building_name) == _norm(new.building_name)
            and str(s.level or "") == str(new.level or "")
            and dist(s, new) <= _ADOPT_SAME_SPOT_M
        ]
    claims = {}
    for cands in cand_map.values():
        for s in cands:
            claims[s.id] = claims.get(s.id, 0) + 1
    for new in remaining:
        cands = cand_map[new.id]
        if len(cands) == 1 and claims[cands[0].id] == 1:
            pairs.append((cands[0], new))
    return pairs


def _sync_places(session, seen, before_ids, indoor_ran):
    """Remove places that left the map, keeping the data of those that
    were only re-numbered or renamed. Returns (adopted, removed)."""
    session.flush()
    new_ids = seen.places - before_ids
    stale_ids = before_ids - seen.places
    if not stale_ids:
        return 0, 0

    stale_rows = session.query(Place).filter(Place.osm_id.in_(stale_ids)).all()
    if not indoor_ran:
        # Indoor map file missing: do not treat indoor places as gone.
        stale_rows = [r for r in stale_rows if r.kind == "outdoor"]
    if not stale_rows:
        return 0, 0

    forced = os.environ.get("INGEST_FORCE_PRUNE", "false").lower() == "true"
    if (
        not forced
        and len(before_ids) >= _PRUNE_MIN_ROWS
        and len(stale_rows) / len(before_ids) > _PRUNE_MAX_SHARE
    ):
        print(
            f"  WARNING: {len(stale_rows)} of {len(before_ids)} places are not in "
            f"the map files. That is too many to be an edit, so nothing was "
            f"removed. Check the map path. To remove them anyway, set "
            f"INGEST_FORCE_PRUNE=true."
        )
        return 0, 0

    new_rows = (
        session.query(Place).filter(Place.osm_id.in_(new_ids)).all() if new_ids else []
    )
    if not indoor_ran:
        new_rows = [r for r in new_rows if r.kind == "outdoor"]

    pairs = _pick_adoptions(new_rows, stale_rows)
    adopted_ids = set()
    for old, new in pairs:
        print(f"  kept data: {old.name!r} -> {new.name!r} (map id changed)")
        adopted_ids.add(old.id)
        _merge_into_old(session, Place, old, new)

    gone = [r for r in stale_rows if r.id not in adopted_ids]
    for row in gone:
        print(f"  removed place no longer on the map: {row.name!r} ({row.kind})")
        session.delete(row)
    session.flush()
    return len(pairs), len(gone)


def _sync_areas(session, seen, before_ids):
    """Same idea for outdoor areas (buildings): keep the description when
    a building was redrawn with a new way id and the same name."""
    session.flush()
    new_ids = seen.areas - before_ids
    stale_ids = before_ids - seen.areas
    if not stale_ids:
        return 0, 0
    stale_rows = session.query(Area).filter(Area.osm_id.in_(stale_ids)).all()
    new_rows = (
        session.query(Area).filter(Area.osm_id.in_(new_ids)).all() if new_ids else []
    )

    by_name_new, by_name_old = {}, {}
    for r in new_rows:
        by_name_new.setdefault(_norm(r.name), []).append(r)
    for r in stale_rows:
        by_name_old.setdefault(_norm(r.name), []).append(r)

    adopted = 0
    adopted_ids = set()
    for name, news in by_name_new.items():
        olds = by_name_old.get(name, [])
        if name and len(news) == 1 and len(olds) == 1:
            print(f"  kept data: area {olds[0].name!r} (map id changed)")
            adopted_ids.add(olds[0].id)
            _merge_into_old(session, Area, olds[0], news[0])
            adopted += 1

    gone = [r for r in stale_rows if r.id not in adopted_ids]
    for row in gone:
        print(f"  removed area no longer on the map: {row.name!r}")
        session.delete(row)
    session.flush()
    return adopted, len(gone)


def _prune_edges(session, model, seen_pairs):
    """Edges hold no hand-entered data: anything not in the map is stale."""
    session.flush()
    stale = [
        row_id
        for row_id, a, b in session.query(
            model.id, model.node_a_osm, model.node_b_osm
        )
        if (a, b) not in seen_pairs
    ]
    for i in range(0, len(stale), 500):
        session.execute(delete(model).where(model.id.in_(stale[i:i + 500])))
    return len(stale)


def _prune_indoor_areas(session, seen_ids):
    session.flush()
    stale = [
        row_id
        for row_id, osm_id in session.query(IndoorArea.id, IndoorArea.osm_id)
        if osm_id not in seen_ids
    ]
    for i in range(0, len(stale), 500):
        session.execute(delete(IndoorArea).where(IndoorArea.id.in_(stale[i:i + 500])))
    return len(stale)


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

_CATEGORY_TAGS = (
    "amenity",
    "office",
    "building",
    "shop",
    "tourism",
    "leisure",
    "healthcare",
)


def _category_from_tags(tags):
    """First recognised category tag, or None."""
    for key in _CATEGORY_TAGS:
        if key in tags:
            return f"{key}={tags[key]}"
    return None


# ---------------------------------------------------------------------------
# Outdoor ingestion
# ---------------------------------------------------------------------------

def ingest_places(nodes, session, seen=None):
    """Write one row per named node. Returns count written."""
    named = named_nodes(nodes)
    written = 0
    for node_id, node in named.items():
        tags = node["tags"]
        existing = session.query(Place).filter_by(osm_id=node_id).one_or_none()

        if existing is None:
            existing = Place(
                osm_type="node", osm_id=node_id, kind="outdoor"
            )
            session.add(existing)

        existing.name = tags["name"]
        existing.lat = node["lat"]
        existing.lon = node["lon"]
        if seen is not None:
            seen.places.add(node_id)

        if tags.get("name:sw"):
            existing.name_sw = tags["name:sw"]
        if tags.get("alt_name"):
            existing.alt_names = tags["alt_name"]
        if tags.get("description"):
            existing.description_ai = tags["description"]

        existing.category = _category_from_tags(tags) or existing.category
        existing.ref = tags.get("ref", existing.ref)
        existing.wheelchair = tags.get("wheelchair", existing.wheelchair)
        existing.opening_hours = tags.get("opening_hours", existing.opening_hours)
        existing.is_landmark = tags.get("landmark") == "yes" or existing.is_landmark
        existing.has_wifi = tags.get("wifi") == "yes" or existing.has_wifi
        existing.wifi_ssid = tags.get("wifi:ssid", existing.wifi_ssid)
        existing.wifi_password = tags.get("wifi:password", existing.wifi_password)

        written += 1
    return written


def ingest_areas(nodes, ways, session, seen=None):
    """Write one row per named way. Returns count written."""
    areas = named_areas(nodes, ways)
    written = 0

    for area in areas:
        tags = area["tags"]
        existing = session.query(Area).filter_by(osm_id=area["id"]).one_or_none()

        if existing is None:
            existing = Area(osm_type="way", osm_id=area["id"])
            session.add(existing)

        coords = ", ".join(f"{lon} {lat}" for lat, lon in area["vertices"])
        first_lat, first_lon = area["vertices"][0]
        last_lat, last_lon = area["vertices"][-1]
        if (first_lat, first_lon) != (last_lat, last_lon):
            coords += f", {first_lon} {first_lat}"
        existing.geometry_wkt = f"POLYGON(({coords}))"

        existing.name = area["name"]
        if seen is not None:
            seen.areas.add(area["id"])
        if tags.get("name:sw"):
            existing.name_sw = tags["name:sw"]
        if tags.get("alt_name"):
            existing.alt_names = tags["alt_name"]
        if tags.get("description"):
            existing.description_ai = tags["description"]
        existing.category = _category_from_tags(tags) or existing.category

        existing.is_landmark = tags.get("landmark") != "no"

        written += 1
    return written


def ingest_path_edges(nodes, ways, session, seen=None):
    """Write one row per edge in the outdoor routing graph."""
    _graph, _footpath_edges, edge_tags = build_graph(nodes, ways)
    written = 0
    seen_pairs = set()

    for pair_key, tags in edge_tags.items():
        a, b = sorted(pair_key)
        if (a, b) in seen_pairs:
            continue
        seen_pairs.add((a, b))

        if a not in nodes or b not in nodes:
            continue

        length = haversine_m(
            nodes[a]["lat"], nodes[a]["lon"],
            nodes[b]["lat"], nodes[b]["lon"],
        )

        existing = (
            session.query(PathEdge)
            .filter_by(node_a_osm=a, node_b_osm=b)
            .one_or_none()
        )
        if existing is None:
            existing = PathEdge(node_a_osm=a, node_b_osm=b)
            session.add(existing)

        if seen is not None:
            seen.edges.add((a, b))
        existing.length_m = length
        existing.highway = tags.get("highway", existing.highway)
        existing.surface = tags.get("surface", existing.surface)
        existing.lit = tags.get("lit", existing.lit)
        existing.covered = tags.get("covered", existing.covered)
        existing.incline = tags.get("incline", existing.incline)
        existing.wheelchair = tags.get("wheelchair", existing.wheelchair)
        existing.access = tags.get("access", existing.access)
        existing.description_ai = tags.get("description", existing.description_ai)

        written += 1
    return written


# ---------------------------------------------------------------------------
# Indoor ingestion
# ---------------------------------------------------------------------------

_INDOOR_WALKABLE_HIGHWAY = {"footway", "corridor", "path"}
_INDOOR_STAIRS_HIGHWAY = "steps"

# "level" is the outline of a whole floor (draw one closed way around the
# building on each floor and tag it indoor=level, level=<n>, building_name=<name>).
# The phone fills it with the interior colour and draws its outline; it is
# never a room, so it is not searchable and gets no label.
#
# "stairs" is a stairwell, drawn in its own colour. Tag a closed way
# indoor=stairs, level=<n> (or level=0;1 for a stair that serves two floors;
# it is then drawn on both), building_name=<name>. Like "level" it is never
# a room: not searchable, no label. (The walkable stair LINE used for routing
# is separate: highway=steps.)
_INDOOR_POLYGON_TYPES = {"room", "corridor", "level", "stairs"}


def _is_door(tags):
    return bool(tags.get("door")) or tags.get("indoor") == "door"


def _is_entrance(tags):
    return bool(tags.get("entrance"))


# A QR point is a plain node on a corridor with a `qr=<code>` tag. It becomes
# a Place so a student who scans the printed code can start a route from it.
# Codes are letters, digits, "-" and "_" only, at most 32 characters, so they
# fit in a URL and can't be confused when typed by hand.
_QR_CODE_RE = re.compile(r"^[A-Za-z0-9_-]{1,32}$")
QR_CATEGORY = "qr"


def ingest_indoor_places(nodes, ways, session, seen=None):
    """
    Write one Place row per door node, one Place row per entrance
    node, one IndoorArea row per room or corridor polygon, and one
    IndoorPathEdge row per walkable edge.

    Returns a dict of counts.
    """
    door_node_ids = {nid for nid, d in nodes.items() if _is_door(d["tags"])}
    entrance_node_ids = {
        nid for nid, d in nodes.items() if _is_entrance(d["tags"])
    }

    # ---- Places: one per door node ----
    rooms_of_door: dict[str, list[str]] = {}
    for way in ways:
        tags = way["tags"]
        if tags.get("indoor") != "room":
            continue
        rname = (tags.get("name") or tags.get("ref") or "").strip()
        if not rname:
            continue
        for ref in way["refs"]:
            if ref in door_node_ids:
                rooms_of_door.setdefault(ref, []).append(rname)

    places_written = 0
    door_places: dict[str, Place] = {}  # kept so polygons can reach their door
    for nid in door_node_ids:
        node = nodes[nid]
        tags = node["tags"]

        name = (tags.get("name") or tags.get("ref") or "").strip()
        if not name:
            name = f"door {nid}"

        level = tags.get("level")
        if level is not None:
            level = str(level).split(";")[0]

        building_name = tags.get("building_name")
        if building_name:
            building_name = building_name.strip() or None

        room_names = rooms_of_door.get(nid, [])
        room_name = "; ".join(sorted(set(room_names))) if room_names else None

        existing = session.query(Place).filter_by(osm_id=nid).one_or_none()
        if existing is None:
            existing = Place(osm_type="node", osm_id=nid, kind="indoor")
            session.add(existing)

        existing.name = name
        existing.lat = node["lat"]
        existing.lon = node["lon"]
        existing.kind = "indoor"
        # A door is never a QR point. Clears a "qr" category that an old
        # row may have carried over (it hid the room from search).
        if existing.category == QR_CATEGORY:
            existing.category = None
        existing.building_name = building_name
        existing.level = level
        existing.room_name = room_name
        existing.ref = tags.get("ref") or existing.ref
        existing.description_ai = tags.get("description") or existing.description_ai
        # Alternative names, e.g. alt_name=Lab A;Computer lab. Shown in brackets
        # after the room name in the app. Only set when the tag is present,
        # so a value edited in the admin page is not wiped.
        if (tags.get("alt_name") or "").strip():
            existing.alt_names = tags["alt_name"].strip()

        door_places[nid] = existing
        if seen is not None:
            seen.places.add(nid)
        places_written += 1

    # ---- Places: one per QR point ----
    # A QR point is NOT a door and NOT a room. It is a spot on a corridor.
    # It is stored as an indoor place with category "qr", so routing treats it
    # like any indoor start, while the search screens hide it (they skip
    # category "qr" — see place_service).
    qr_written = 0
    seen_codes: dict[str, str] = {}
    for nid, node in nodes.items():
        tags = node["tags"]
        raw_code = (tags.get("qr") or "").strip()
        if not raw_code:
            continue

        if not _QR_CODE_RE.match(raw_code):
            print(f"  WARNING: node {nid} has an invalid qr code {raw_code!r} "
                  f"(use letters, digits, - and _ only, max 32). Skipped.")
            continue

        if nid in door_node_ids or nid in entrance_node_ids:
            print(f"  WARNING: node {nid} has qr={raw_code} but is also a "
                  f"door or entrance. Put the QR code on a plain corridor "
                  f"node instead. Skipped.")
            continue

        key = raw_code.lower()
        if key in seen_codes:
            print(f"  WARNING: qr code {raw_code!r} is used by nodes "
                  f"{seen_codes[key]} and {nid}. Codes must be unique. "
                  f"The second one is skipped.")
            continue
        seen_codes[key] = nid

        name = (tags.get("name") or tags.get("loc_name") or "").strip()
        if not name:
            name = f"corridor point {raw_code}"

        level = tags.get("level")
        if level is not None:
            level = str(level).split(";")[0]

        building_name = tags.get("building_name")
        if building_name:
            building_name = building_name.strip() or None

        existing = session.query(Place).filter_by(osm_id=nid).one_or_none()
        if existing is None:
            existing = Place(osm_type="node", osm_id=nid, kind="indoor")
            session.add(existing)

        existing.name = name
        existing.lat = node["lat"]
        existing.lon = node["lon"]
        existing.kind = "indoor"
        existing.category = QR_CATEGORY
        existing.building_name = building_name
        existing.level = level
        existing.ref = raw_code
        existing.description_ai = tags.get("description") or existing.description_ai

        if seen is not None:
            seen.places.add(nid)
        qr_written += 1

    # ---- Places: one per entrance node ----
    entrances_written = 0
    for nid in entrance_node_ids:
        node = nodes[nid]
        tags = node["tags"]

        # Skip doors that are ALSO tagged as entrances — they're
        # already in the places table as kind="indoor". We don't want
        # two rows for the same node.
        if nid in door_node_ids:
            continue

        name = (tags.get("name") or tags.get("ref") or "").strip()
        if not name:
            # Use the entrance type as a fallback name.
            name = f"entrance {nid}"

        building_name = tags.get("building_name")
        if building_name:
            building_name = building_name.strip() or None

        level = tags.get("level")
        if level is not None:
            level = str(level).split(";")[0]

        existing = session.query(Place).filter_by(osm_id=nid).one_or_none()
        if existing is None:
            existing = Place(osm_type="node", osm_id=nid, kind="entrance")
            session.add(existing)

        existing.name = name
        existing.lat = node["lat"]
        existing.lon = node["lon"]
        existing.kind = "entrance"
        if existing.category == QR_CATEGORY:
            existing.category = None
        existing.building_name = building_name
        existing.level = level
        existing.ref = tags.get("ref") or existing.ref
        existing.description_ai = tags.get("description") or existing.description_ai
        # Alternative names, e.g. alt_name=Lab A;Computer lab. Shown in brackets
        # after the room name in the app. Only set when the tag is present,
        # so a value edited in the admin page is not wiped.
        if (tags.get("alt_name") or "").strip():
            existing.alt_names = tags["alt_name"].strip()

        if seen is not None:
            seen.places.add(nid)
        entrances_written += 1

    # ---- Indoor areas: rooms, corridors, floor outlines and stairs ----
    areas_written = 0
    for way in ways:
        tags = way["tags"]
        polygon_type = tags.get("indoor")
        if polygon_type not in _INDOOR_POLYGON_TYPES:
            continue

        rname = (tags.get("name") or tags.get("ref") or "").strip()
        if not rname:
            rname = {
                "corridor": "corridor",
                "level": "floor outline",
                "stairs": "stairs",
            }.get(polygon_type, "unnamed")

        refs = [r for r in way["refs"] if r in nodes]
        if len(refs) < 3:
            continue

        coords = ", ".join(
            f"{nodes[r]['lon']} {nodes[r]['lat']}" for r in refs
        )
        first_lat = nodes[refs[0]]["lat"]
        first_lon = nodes[refs[0]]["lon"]
        last_lat = nodes[refs[-1]]["lat"]
        last_lon = nodes[refs[-1]]["lon"]
        if (first_lat, first_lon) != (last_lat, last_lon):
            coords += f", {first_lon} {first_lat}"
        wkt = f"POLYGON(({coords}))"

        raw_level = tags.get("level")
        if polygon_type == "stairs" and raw_level is not None:
            # A stair can serve several floors (level=0;1): one row per floor,
            # so it is drawn on each of them.
            levels = [x.strip() for x in str(raw_level).split(";") if x.strip()]
            levels = levels or [None]
        elif raw_level is not None:
            levels = [str(raw_level).split(";")[0]]
        else:
            levels = [None]

        building_name = tags.get("building_name")
        if building_name:
            building_name = building_name.strip() or None

        shared_doors = [r for r in way["refs"] if r in door_node_ids]
        door_node_id = shared_doors[0] if shared_doors else None

        for position, level in enumerate(levels):
            # The first floor keeps the way's own id; extra floors get
            # "<id>@<level>" so every row still has a unique id.
            area_osm_id = way["id"] if position == 0 else f"{way['id']}@{level}"

            existing = (
                session.query(IndoorArea)
                .filter_by(osm_id=area_osm_id)
                .one_or_none()
            )
            if existing is None:
                existing = IndoorArea(osm_type="way", osm_id=area_osm_id)
                session.add(existing)

            existing.name = rname
            existing.ref = tags.get("ref")
            existing.level = level
            existing.building_name = building_name
            existing.type = polygon_type
            existing.geometry_wkt = wkt
            existing.door_node_id = door_node_id
            if seen is not None:
                seen.indoor_areas.add(area_osm_id)

            areas_written += 1

        # alt_name written on the ROOM POLYGON (instead of on the door node)
        # is passed to the room's door place, unless the door has its own.
        if (tags.get("alt_name") or "").strip():
            for shared_door_id in shared_doors:
                # Not a database query: this session does not auto-flush, so
                # the door places written above are not visible to one yet.
                door_place = door_places.get(shared_door_id)
                if door_place is not None and not door_place.alt_names:
                    door_place.alt_names = tags["alt_name"].strip()

    # ---- Indoor path edges: one per walkable segment ----
    edges_written = 0
    seen_pairs = set()
    for way in ways:
        tags = way["tags"]
        hw = tags.get("highway", "")
        if hw not in _INDOOR_WALKABLE_HIGHWAY and hw != _INDOOR_STAIRS_HIGHWAY:
            continue

        kind = "stairs" if hw == _INDOOR_STAIRS_HIGHWAY else "walk"
        level = tags.get("level")
        corridor = str(tags.get("corridor", "")).strip().lower() in (
            "yes", "true", "1"
        )

        refs = way["refs"]
        for i in range(len(refs) - 1):
            a, b = refs[i], refs[i + 1]
            if a not in nodes or b not in nodes:
                continue
            pair = tuple(sorted((a, b)))
            if pair in seen_pairs:
                continue
            seen_pairs.add(pair)

            length = haversine_m(
                nodes[a]["lat"], nodes[a]["lon"],
                nodes[b]["lat"], nodes[b]["lon"],
            )

            existing = (
                session.query(IndoorPathEdge)
                .filter_by(node_a_osm=pair[0], node_b_osm=pair[1])
                .one_or_none()
            )
            if existing is None:
                existing = IndoorPathEdge(
                    node_a_osm=pair[0], node_b_osm=pair[1]
                )
                session.add(existing)

            existing.length_m = length
            existing.highway = hw
            existing.level = level
            existing.kind = kind
            existing.corridor = corridor
            existing.description = tags.get("description")
            if seen is not None:
                seen.indoor_edges.add(pair)

            edges_written += 1

    return {
        "places": places_written,
        "entrances": entrances_written,
        "qr_points": qr_written,
        "areas": areas_written,
        "edges": edges_written,
    }


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def run_ingest(osm_path=None, indoor_osm_path=None, replace=None, wipe_places=None):
    """Run the full pipeline (outdoor + indoor). Returns a dict of counts.

    Every run is a SYNC: rows are added or updated from the map files, and
    rows that are no longer in the map are removed. Photos, descriptions
    and categories set in the admin site are kept (see the sync helpers).

    replace      Old flag, kept so existing .env files still work. It now
                 only rebuilds the routing edges from scratch. It does NOT
                 touch places, so it can no longer lose your data.
    wipe_places  The old destructive behaviour: delete ALL places (and so
                 every photo and favourite). Off by default. Set it with
                 INGEST_WIPE_PLACES=true or wipe_places=True.
    """
    osm_path = Path(osm_path or MAP_OSM_PATH)
    indoor_osm_path = Path(indoor_osm_path or INDOOR_OSM_PATH)
    if replace is None:
        replace = INGEST_REPLACE
    if wipe_places is None:
        wipe_places = os.environ.get("INGEST_WIPE_PLACES", "false").lower() == "true"

    if not osm_path.exists():
        raise FileNotFoundError(f"map.osm not found at {osm_path}")

    print(f"Validating {osm_path} ...")
    issues = validate_map(osm_path)
    print(issues.summary())
    print()

    print(f"Parsing {osm_path} ...")
    nodes, ways = parse_osm(str(osm_path))
    print(f"  {len(nodes)} nodes, {len(ways)} ways")

    print("Ensuring schema exists ...")
    init_db()

    seen = _Seen()
    with session_scope() as session:
        if wipe_places:
            print("Wiping ALL rows including places (INGEST_WIPE_PLACES=true) ...")
            print("  Photos, descriptions and favourites will be lost.")
            session.execute(delete(IndoorPathEdge))
            session.execute(delete(IndoorArea))
            session.execute(delete(PathEdge))
            session.execute(delete(Area))
            session.execute(delete(Place))
        elif replace:
            print("Rebuilding routing edges (INGEST_REPLACE=true). "
                  "Places, photos and descriptions are kept.")
            session.execute(delete(IndoorPathEdge))
            session.execute(delete(PathEdge))

        before_places = {r[0] for r in session.query(Place.osm_id)}
        before_areas = {r[0] for r in session.query(Area.osm_id)}

        n_places = ingest_places(nodes, session, seen)
        print(f"  outdoor places: {n_places}")

        n_areas = ingest_areas(nodes, ways, session, seen)
        print(f"  areas: {n_areas}")

        n_edges = ingest_path_edges(nodes, ways, session, seen)
        print(f"  path edges: {n_edges}")

        print(f"\nReading indoor map {indoor_osm_path} ...")
        indoor_ran = indoor_osm_path.exists()
        if not indoor_ran:
            print(f"  indoor map not found at {indoor_osm_path} — skipping")
            n_indoor_places = n_entrances = n_indoor_areas = n_indoor_edges = 0
            n_qr = 0
        else:
            indoor_nodes, indoor_ways = parse_osm(str(indoor_osm_path))
            counts = ingest_indoor_places(indoor_nodes, indoor_ways, session, seen)
            n_indoor_places = counts["places"]
            n_entrances = counts["entrances"]
            n_indoor_areas = counts["areas"]
            n_indoor_edges = counts["edges"]
            n_qr = counts["qr_points"]
            print(f"  indoor door places: {n_indoor_places}")
            print(f"  indoor entrances: {n_entrances}")
            print(f"  QR points: {n_qr}")
            print(f"  indoor rooms + corridors + floor outlines: {n_indoor_areas}")
            print(f"  indoor path edges: {n_indoor_edges}")

        print("\nSyncing with the map (removing what is no longer there) ...")
        places_kept, places_removed = _sync_places(
            session, seen, before_places, indoor_ran
        )
        areas_kept, areas_removed = _sync_areas(session, seen, before_areas)
        edges_removed = _prune_edges(session, PathEdge, seen.edges)
        if indoor_ran:
            edges_removed += _prune_edges(session, IndoorPathEdge, seen.indoor_edges)
            _prune_indoor_areas(session, seen.indoor_areas)
        print(
            f"  places: {places_kept} kept their data after a map-id change, "
            f"{places_removed} removed"
        )
        print(
            f"  areas: {areas_kept} kept their data after a map-id change, "
            f"{areas_removed} removed"
        )
        print(f"  stale path edges removed: {edges_removed}")

    print("\nIngest complete.")
    return {
        "places": n_places,
        "areas": n_areas,
        "edges": n_edges,
        "indoor_places": n_indoor_places,
        "entrances": n_entrances,
        "indoor_areas": n_indoor_areas,
        "indoor_edges": n_indoor_edges,
        "qr_points": n_qr,
        "places_kept_after_renumber": places_kept,
        "places_removed": places_removed,
        "areas_removed": areas_removed,
        "edges_removed": edges_removed,
    }


if __name__ == "__main__":
    path_arg = sys.argv[1] if len(sys.argv) > 1 else None
    run_ingest(osm_path=path_arg)
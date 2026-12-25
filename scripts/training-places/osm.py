"""Reads what the training places need from OpenStreetMap (ODbL). All coordinates come out in the Dutch grid."""

import subprocess
from dataclasses import dataclass, field

import numpy as np
import osmium
import shapely
from pyproj import Transformer

EXTRACT = "https://download.openstreetmap.fr/extracts/europe/netherlands-latest.osm.pbf"
TO_GRID = Transformer.from_crs(4326, 28992, always_xy=True)
TO_DEGREES = Transformer.from_crs(28992, 4326, always_xy=True)

WALKABLE = {"path", "footway", "track", "bridleway", "cycleway", "steps", "unclassified", "residential", "living_street", "pedestrian", "tertiary"}
FOOTPATHS = {"path", "track", "bridleway", "footway"}
CLOSED = {"no", "private"}
AREA_TAGS = ["leisure=track,nature_reserve,park,pitch,sports_centre", "natural=wood,dune,heath", "landuse=forest,military", "military=training_area,range,danger_area,base", "amenity=parking"]
MIN_AREA_HA = 50
MIN_PARK_HA = 30


@dataclass
class Osm:
    provinces: list = field(default_factory=list)
    military: list = field(default_factory=list)
    areas: list = field(default_factory=list)  # (name, shape)
    tracks: list = field(default_factory=list)  # (x, y, hectares, name, lit)
    parking: list = field(default_factory=list)
    stations: list = field(default_factory=list)
    towns: list = field(default_factory=list)  # (x, y, name, kind)
    hills: list = field(default_factory=list)
    stairs: list = field(default_factory=list)  # (points, length, steps, name, lit)
    path_middles: list = field(default_factory=list)  # (x, y, length)


def filtered(work):
    source, out = work / "netherlands.osm.pbf", work / "filtered.osm.pbf"
    if not source.exists():
        subprocess.run(["curl", "-sSfL", "--retry", "5", "-o", f"{source}.part", EXTRACT], check=True)
        source.with_suffix(".pbf.part").rename(source)
    if not out.exists():
        subprocess.run([
            "osmium", "tags-filter", str(source), "-o", str(out), "--overwrite",
            "w/highway=" + ",".join(sorted(WALKABLE)), *[f"wr/{tag}" for tag in AREA_TAGS],
            "nwr/sport", "n/natural=hill,peak", "n/railway=station,halt", "n/place=city,town,village,hamlet",
            "r/admin_level=4", "n/amenity=parking",
        ], check=True)
    return out


def grid(shape):
    return shapely.transform(shape, lambda c: np.column_stack(TO_GRID.transform(c[:, 0], c[:, 1])))


def is_athletics(tags):
    sport, leisure = tags.get("sport") or "", tags.get("leisure")
    if leisure == "track":
        return "athletics" in sport or "running" in sport
    return (leisure == "pitch" and "athletics" in sport) or (leisure == "sports_centre" and sport == "athletics")


class Shapes(osmium.SimpleHandler):
    def __init__(self, out):
        super().__init__()
        self.out = out
        self.wkb = osmium.geom.WKBFactory()

    def node(self, n):
        t = n.tags
        if not n.location.valid():
            return
        x, y = TO_GRID.transform(n.location.lon, n.location.lat)
        if t.get("natural") in ("hill", "peak") and t.get("name"):
            self.out.hills.append((x, y, t["name"]))
        elif t.get("railway") in ("station", "halt") and t.get("name") and t.get("station") not in ("subway", "light_rail", "miniature") and t.get("usage") != "tourism":
            if t.get("train") == "yes" or t.get("network") == "NS" or "railway:ref" in t:
                self.out.stations.append((x, y, t["name"]))
        elif t.get("place") in ("city", "town", "village", "hamlet") and t.get("name"):
            self.out.towns.append((x, y, t["name"], t["place"]))
        elif t.get("amenity") == "parking" and t.get("access") in (None, "yes", "public", "permissive"):
            self.out.parking.append((x, y))

    def way(self, w):
        if is_athletics(w.tags) and w.tags.get("access") not in CLOSED:
            points = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
            if len(points) >= 3:
                self.track(shapely.MultiPoint(points), w.tags)

    def track(self, shape, tags):
        hull = grid(shape.convex_hull)
        self.out.tracks.append((hull.centroid.x, hull.centroid.y, hull.area / 10_000, tags.get("name") or "", tags.get("lit") == "yes"))

    def area(self, a):
        t = a.tags
        province = t.get("admin_level") == "4" and t.get("boundary") == "administrative" and t.get("ref")
        army = t.get("landuse") == "military" or t.get("military")
        parking = t.get("amenity") == "parking"
        nature = t.get("name") and t.get("access") not in CLOSED and (t.get("leisure") in ("nature_reserve", "park") or t.get("natural") in ("wood", "heath", "dune") or t.get("landuse") == "forest")
        athletics = not a.from_way() and is_athletics(t) and t.get("access") not in CLOSED
        if not (province or army or parking or nature or athletics):
            return
        try:
            degrees = shapely.from_wkb(self.wkb.create_multipolygon(a))
        except RuntimeError:
            return
        if athletics:
            self.track(degrees, t)
            return
        shape = shapely.make_valid(grid(degrees))
        if province:
            self.out.provinces.append((t.get("name"), shape))
        elif army:
            self.out.military.append(shape)
        elif parking:
            if t.get("access") in (None, "yes", "public", "permissive"):
                middle = shape.representative_point()
                self.out.parking.append((middle.x, middle.y))
        elif shape.area >= (MIN_PARK_HA if t.get("leisure") == "park" else MIN_AREA_HA) * 10_000:
            self.out.areas.append((t["name"], shape))


class Ways:
    """The walkable network on the tiles with relief: nodes, and edges with the way they belong to."""

    def __init__(self, path, tiles, osm):
        near = set()
        for x, y in tiles:
            gx, gy = np.meshgrid(np.arange(x - 500, x + 5_501, 500), np.arange(y - 500, y + 5_501, 500))
            lon, lat = TO_DEGREES.transform(gx.ravel(), gy.ravel())
            near |= set(zip((lon * 50).astype(int).tolist(), (lat * 50).astype(int).tolist()))
        index, lon, lat, edges, kinds, middles, stairs = {}, [], [], [], {}, [], []
        ways = osmium.FileProcessor(str(path)).with_locations().with_filter(osmium.filter.EntityFilter(osmium.osm.WAY)).with_filter(osmium.filter.KeyFilter("highway"))
        for w in ways:
            t = w.tags
            kind = t["highway"]
            if kind not in WALKABLE or (t.get("foot") or t.get("access")) in CLOSED or t.get("access") == "customers":
                continue
            nodes = [n for n in w.nodes if n.location.valid()]
            if len(nodes) < 2:
                continue
            inside = t.get("indoor") in ("yes", "room") or t.get("tunnel") not in (None, "no")
            if kind in FOOTPATHS and t.get("footway") not in ("sidewalk", "crossing"):
                middle = nodes[len(nodes) // 2]
                middles.append((middle.lon, middle.lat, osmium.geom.haversine_distance(w.nodes) if len(nodes) == len(w.nodes) else 0))
            if kind == "steps" and not inside and not t.get("conveying"):
                steps = t.get("step_count") or ""
                stairs.append(([(n.lon, n.lat) for n in nodes], int(steps) if steps.isdigit() else 0, t.get("name") or "", t.get("lit") == "yes"))
            if inside or t.get("bridge") not in (None, "no") or (int(nodes[0].lon * 50), int(nodes[0].lat * 50)) not in near:
                continue
            tag = kinds.setdefault((kind, t.get("surface") or "", t.get("lit") == "yes", t.get("name") or ""), len(kinds))
            previous = None
            for n in nodes:
                i = index.get(n.ref)
                if i is None:
                    i = index[n.ref] = len(lon)
                    lon.append(n.lon)
                    lat.append(n.lat)
                if previous is not None and previous != i:
                    edges.append((previous, i, tag))
                previous = i
        self.x, self.y = TO_GRID.transform(np.array(lon), np.array(lat))
        self.edges = np.array(edges, np.int32)
        self.kinds = list(kinds)
        mx, my = TO_GRID.transform([m[0] for m in middles], [m[1] for m in middles])
        osm.path_middles = np.column_stack([mx, my, [m[2] for m in middles]])
        for points, steps, name, lit in stairs:
            line = np.column_stack(TO_GRID.transform([p[0] for p in points], [p[1] for p in points]))
            osm.stairs.append((line, float(np.hypot(*np.diff(line, axis=0).T).sum()), steps, name, lit))


def read(path):
    out = Osm()
    Shapes(out).apply_file(str(path), locations=True)
    return out

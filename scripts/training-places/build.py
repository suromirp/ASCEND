"""Makes src/data/openPlaces/ from OpenStreetMap and AHN. See README.md."""

import argparse
import json
import math
import re
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely import Point, STRtree

import climbs
import heights
import osm

OUT = Path(__file__).resolve().parents[2] / "src" / "data" / "openPlaces"
CLIMB, STAIRS, TRACK, NATURE = range(4)
ONE_CLIMB_PER_M = 1_000
MIN_STAIRS_M = 8
STEPS_PER_M = 4, 8
MIN_TRACK_HA = 0.8
MIN_PATHS_KM = 8
# A climb that differs more from the ground at 0.5 m is left out.
MAX_ERROR_M = 3
NAMED_HILL_M = 450
PARKING_M = 500
PAVED = {"asphalt", "paving_stones", "concrete", "paved", "sett", "bricks", "cobblestone", "concrete:plates", "metal", "wood"}
ROADS = {"residential", "tertiary", "unclassified", "living_street"}
# How far a town reaches, so that a place belongs to the city beside it and not to a nearer hamlet.
REACH = {"city": 0.45, "town": 0.6, "village": 1, "hamlet": 1.6}
SIZE = {"city": 0, "town": 1, "village": 2}


def spread(items, metres):
    """Keeps an (x, y, ...) only when nothing kept before lies this near. The order of the items decides."""
    cells, kept = defaultdict(list), []
    for item in items:
        x, y = item[0], item[1]
        cx, cy = int(x // metres), int(y // metres)
        near = (o for i in (-1, 0, 1) for j in (-1, 0, 1) for o in cells[cx + i, cy + j])
        if any(math.hypot(o[0] - x, o[1] - y) < metres for o in near):
            continue
        cells[cx, cy].append(item)
        kept.append(item)
    return kept


class Country:
    def __init__(self, data):
        self.data = data
        self.province_tree = STRtree([shape for _, shape in data.provinces])
        self.army_tree = STRtree(data.military)
        self.area_tree = STRtree([shape for _, shape in data.areas])
        self.hill_tree = cKDTree([h[:2] for h in data.hills])
        self.town_tree = cKDTree([t[:2] for t in data.towns])
        self.station_tree = cKDTree([s[:2] for s in data.stations])
        self.parking = np.array(data.parking)
        self.parking_tree = cKDTree(self.parking)
        self.town_province = [self.province(*t[:2]) for t in data.towns]

    def province(self, x, y):
        hit = self.province_tree.query(Point(x, y), predicate="within")
        return self.data.provinces[hit[0]][0] if len(hit) else None

    def allowed(self, x, y):
        return self.province(x, y) is not None and len(self.army_tree.query(Point(x, y), predicate="within")) == 0

    def area(self, x, y):
        hits = self.area_tree.query(Point(x, y), predicate="within")
        return min(((self.data.areas[i][1].area, self.data.areas[i][0]) for i in hits), default=(0, ""))[1]

    def town(self, x, y):
        province = self.province(x, y)
        distance, index = self.town_tree.query((x, y), k=40)
        # Across a province border often means across water.
        cost = [d * REACH[self.data.towns[i][3]] * (1 if self.town_province[i] == province else 4) for d, i in zip(distance, index)]
        return self.data.towns[index[int(np.argmin(cost))]][2]

    def row(self, kind, x, y, name="", is_area=False, size=0, length=0, top=0, extra=0, lit=False):
        km, station = self.station_tree.query((x, y))
        lon, lat = osm.TO_DEGREES.transform(x, y)
        parked = self.parking_tree.query((x, y))[0] < PARKING_M
        return [kind, clean(name), int(is_area), self.town(x, y), round(lat * 10_000), round(lon * 10_000), round(size), round(length), round(top), extra, int(lit), self.data.stations[station][2], round(km / 100), int(parked)]


def clean(name):
    return re.sub(r"\s*[\u2013\u2014]\s*", " - ", name).strip()


def climb_rows(country, ways, z):
    found = climbs.find(ways, z)
    feet = [(ways.x[c.path[0]], ways.y[c.path[0]], c) for c in found]
    feet = [f for f in feet if country.allowed(*f[:2]) and country.allowed(ways.x[f[2].path[-1]], ways.y[f[2].path[-1]])]
    kept = [f[2] for f in spread(feet, ONE_CLIMB_PER_M)]
    # Two climbs from other sides to one top are one place.
    kept = [t[2] for t in spread([(ways.x[c.path[-1]], ways.y[c.path[-1]], c) for c in kept], ONE_CLIMB_PER_M * 0.6)]
    exact = heights.exact([(ways.x[c.path[i]], ways.y[c.path[i]]) for c in kept for i in (0, -1)])
    kind_of = {}
    on_path = {frozenset(pair) for c in kept for pair in zip(c.path, c.path[1:])}
    for a, b, kind in ways.edges.tolist():
        if frozenset((a, b)) in on_path:
            kind_of[frozenset((a, b))] = ways.kinds[kind]
    rows, dropped = [], 0
    for c, foot, top in zip(kept, exact[::2], exact[1::2]):
        if foot is None or top is None or abs(top - foot - c.gain) > MAX_ERROR_M:
            dropped += 1
            continue
        names, surfaces, lit = Counter(), Counter(), 0.0
        for a, b in zip(c.path, c.path[1:]):
            road, surface, is_lit, name = kind_of[frozenset((a, b))]
            metres = math.hypot(ways.x[a] - ways.x[b], ways.y[a] - ways.y[b])
            names[name] += metres
            surfaces[1 if surface in PAVED or (not surface and road in ROADS) else 2 if surface or road in ("path", "track", "bridleway") else 0] += metres
            lit += metres * is_lit
        (fx, fy), (tx, ty) = ((ways.x[i], ways.y[i]) for i in (c.path[0], c.path[-1]))
        far, hill = country.hill_tree.query((tx, ty))
        street = max(((m, n) for n, m in names.items() if n), default=(0, ""))
        is_area = False
        if far < NAMED_HILL_M:
            name = country.data.hills[hill][2]
        elif street[0] > c.length / 2:
            name = street[1]
        else:
            name = country.area(tx, ty)
            is_area = bool(name)
        rows.append(country.row(CLIMB, fx, fy, name, is_area, c.gain, round(c.length, -1), z[c.path[-1]], surfaces.most_common(1)[0][0], lit > 0.7 * c.length))
    print("climbs", len(rows), "left out by the check at 0.5 m", dropped)
    return rows


def stair_rows(country, ground):
    """Flights with ends within 15 m of each other are one stairway."""
    flights = country.data.stairs
    ends = np.array([p for line, *_ in flights for p in (line[0], line[-1])])
    parent = list(range(len(flights)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, j in sorted(cKDTree(ends).query_pairs(15)):
        parent[root(i // 2)] = root(j // 2)
    z = ground.at(ends[:, 0], ends[:, 1])
    groups = defaultdict(list)
    for i in range(len(flights)):
        groups[root(i)].append(i)
    found = []
    for group in groups.values():
        points = [k for i in group for k in (2 * i, 2 * i + 1) if np.isfinite(z[k])]
        length = sum(flights[i][1] for i in group)
        if len(points) < 2 or length < 12:
            continue
        foot, top = min(points, key=lambda k: z[k]), max(points, key=lambda k: z[k])
        gain = float(z[top] - z[foot])
        if gain < MIN_STAIRS_M or not country.allowed(*ends[foot]):
            continue
        steps = [flights[i][2] for i in group]
        # Side by side or partly counted flights give a number that does not fit the height.
        counted = sum(steps) if all(steps) and STEPS_PER_M[0] <= sum(steps) / gain <= STEPS_PER_M[1] else 0
        name = next((flights[i][3] for i in group if flights[i][3]), "")
        found.append((*ends[foot], gain, length, counted, name, any(flights[i][4] for i in group)))
    found.sort(key=lambda s: (-s[2], s[0], s[1]))
    return [country.row(STAIRS, x, y, name or country.area(x, y), not name and bool(country.area(x, y)), gain, length, 0, steps, lit) for x, y, gain, length, steps, name, lit in spread(found, 400)]


def track_rows(country):
    full = sorted((t for t in country.data.tracks if t[2] >= MIN_TRACK_HA and country.allowed(*t[:2])), key=lambda t: (-bool(t[3]), t[0], t[1]))
    return [country.row(TRACK, x, y, name, lit=lit) for x, y, _, name, lit in spread(full, 500)]


def nature_rows(country):
    paths = country.data.path_middles
    cell = np.floor(paths[:, 0] / 250).astype(np.int64) * 10**6 + np.floor(paths[:, 1] / 250).astype(np.int64)
    keys, index = np.unique(cell, return_inverse=True)
    km = np.bincount(index, paths[:, 2]) / 1_000
    middles = np.column_stack([keys // 10**6 * 250 + 125, keys % 10**6 * 250 + 125])
    cells, cell_tree = STRtree(shapely.points(middles)), cKDTree(middles)
    lots = STRtree(shapely.points(country.parking))
    found = []
    for name, shape in country.data.areas:
        inside = cells.query(shape, predicate="contains")
        total = float(km[inside].sum())
        if total < MIN_PATHS_KM or re.search(r"militair|oefenterrein|schiet", name, re.I):
            continue
        # Start at the public parking with the most paths around it, or else where the paths are densest.
        near = lots.query(shape.buffer(250), predicate="contains")
        options = country.parking[near] if len(near) else middles[inside]
        x, y = options[int(np.argmax([km[cell_tree.query_ball_point(p, 700)].sum() for p in options]))]
        if country.allowed(x, y):
            found.append((x, y, total, shape.area / 10_000, name))
    found.sort(key=lambda a: (-a[2], a[4], a[0]))
    rows, same_name = [], defaultdict(list)
    for x, y, total, hectares, name in spread(found, 700):
        if any(math.hypot(x - a, y - b) < 5_000 for a, b in same_name[name]):
            continue
        same_name[name].append((x, y))
        rows.append(country.row(NATURE, x, y, name, size=hectares, length=total))
    return rows


def home_rows(country):
    towns = [(t, p) for t, p in zip(country.data.towns, country.town_province) if p and t[3] in SIZE]
    count = Counter(t[2] for t, _ in towns)
    rows = {}
    for (x, y, name, kind), province in towns:
        lon, lat = osm.TO_DEGREES.transform(x, y)
        label = clean(name) if count[name] == 1 else f"{clean(name)} ({province})"
        rows.setdefault(label, [label, SIZE[kind], round(lat * 100), round(lon * 100)])
    return sorted(rows.values(), key=lambda r: (r[1], r[0]))


def text(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def lines(rows):
    return "[\n" + ",\n".join(map(text, rows)) + "\n]"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, required=True, help="folder for the downloads, outside the repository")
    work = parser.parse_args().work
    work.mkdir(parents=True, exist_ok=True)
    source = osm.filtered(work)
    ground = heights.Heights(work)
    ground.load()
    data = osm.read(source)
    ways = osm.Ways(source, ground.tiles, data)
    country = Country(data)
    rows = climb_rows(country, ways, ground.at(ways.x, ways.y)) + stair_rows(country, ground) + track_rows(country) + nature_rows(country)
    unique = {(r[0], r[4], r[5]): r for r in reversed(rows)}
    rows = sorted(unique.values(), key=lambda r: (r[0], r[4], r[5]))
    towns, stations = sorted({r[3] for r in rows}), sorted({r[11] for r in rows})
    town_index, station_index = {t: i for i, t in enumerate(towns)}, {s: i for i, s in enumerate(stations)}
    for r in rows:
        r[3], r[11] = town_index[r[3]], station_index[r[11]]
    homes = home_rows(country)
    OUT.mkdir(parents=True, exist_ok=True)
    made = date.fromtimestamp((work / "netherlands.osm.pbf").stat().st_mtime).isoformat()
    licence = "ODbL 1.0, © OpenStreetMap contributors"
    (OUT / "places.json").write_text(f'{{"licence":{text(licence + "; heights AHN, CC0")},"date":{text(made)},"towns":{text(towns)},"stations":{text(stations)},"places":{lines(rows)}}}\n', "utf-8")
    (OUT / "homes.json").write_text(f'{{"licence":{text(licence)},"homes":{lines(homes)}}}\n', "utf-8")
    print("places", len(rows), dict(Counter(r[0] for r in rows)), "homes", len(homes))


if __name__ == "__main__":
    main()

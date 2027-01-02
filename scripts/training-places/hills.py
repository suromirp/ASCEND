"""Makes src/data/openPlaces/hills.json: for every climb of places.json its top and up to three ways up. See README.md."""

import argparse
import heapq
import json
import math
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree

import build
import climbs
import heights
import osm

MAX_LENGTH_M = 1_000
MIN_LENGTH_M = 150
# The top you turn at is at least this share of the highest ground near the foot, so a short steep way is not lost to a
# long flat one behind it.
TOP_SHARE = 0.85
# Another way up gives at least this share of the climb, and is a way of its own.
WAY_SHARE = 0.7
MAX_SHARED = 0.4
APART_M = 150
MAX_WAYS = 3
# One metre of climb costs a runner as much as five on the flat (engine/route/planner/runTime.ts).
CLIMB_FLAT_M = 5

_ways = None


def _rate(gain, length):
    return gain / (2 * length + CLIMB_FLAT_M * gain)


def _reach(start):
    """Every node within MAX_LENGTH_M over paths, with its distance and the node before it."""
    starts, ends, lengths = _ways[:3]
    distance, previous, done, queue = {start: 0.0}, {}, set(), [(0.0, start)]
    while queue:
        length, node = heapq.heappop(queue)
        if node in done:
            continue
        done.add(node)
        for i in range(starts[node], starts[node + 1]):
            other, further = int(ends[i]), length + float(lengths[i])
            if further <= MAX_LENGTH_M and further < distance.get(other, math.inf):
                distance[other], previous[other] = further, node
                heapq.heappush(queue, (further, other))
    return distance, previous


def _path(previous, node):
    path = [node]
    while node in previous:
        node = previous[node]
        path.append(node)
    return path


def _hill(foot):
    x, y, z = _ways[3:]
    distance, _ = _reach(foot)
    gains = {n: float(z[n] - z[foot]) for n, d in distance.items() if d >= MIN_LENGTH_M / 2}
    most = max(gains.values(), default=0)
    if most < climbs.MIN_CLIMB_M:
        return None
    top = max((n for n, g in gains.items() if g >= max(climbs.MIN_CLIMB_M, TOP_SHARE * most)), key=lambda n: (_rate(gains[n], distance[n]), -n))
    distance, previous = _reach(top)
    climb = float(z[top] - z[foot])
    steps = lambda path: {frozenset(p) for p in zip(path, path[1:])}
    length_of = lambda pairs: sum(math.hypot(x[a] - x[b], y[a] - y[b]) for a, b in map(tuple, pairs))
    ways = [(foot, distance[foot], climb)]
    used = steps(_path(previous, foot))
    options = [(n, d, float(z[top] - z[n])) for n, d in distance.items() if d >= MIN_LENGTH_M and z[top] - z[n] >= max(climbs.MIN_CLIMB_M, WAY_SHARE * climb)]
    for node, length, gain in sorted(options, key=lambda o: (-_rate(o[2], o[1]), o[0])):
        if len(ways) == MAX_WAYS:
            break
        if any(math.hypot(x[node] - x[w[0]], y[node] - y[w[0]]) < APART_M for w in ways):
            continue
        path = steps(_path(previous, node))
        if length_of(path & used) > MAX_SHARED * length:
            continue
        ways.append((node, length, gain))
        used |= path
    return top, ways


def find(ways, z, feet):
    global _ways
    a, b = ways.edges[:, 0], ways.edges[:, 1]
    length = np.hypot(ways.x[a] - ways.x[b], ways.y[a] - ways.y[b])
    grade = np.abs(z[a] - z[b]) / np.maximum(length, 10)
    ok = (length < 400) & np.isfinite(z[a]) & np.isfinite(z[b]) & (grade <= climbs.CLIFF_GRADE)
    a, b, length = a[ok], b[ok], np.maximum(length[ok], 0.5).astype(np.float32)
    graph = csr_matrix((np.r_[length, length], (np.r_[a, b], np.r_[b, a])), shape=(len(ways.x),) * 2)
    _ways = graph.indptr, graph.indices, graph.data, ways.x, ways.y, z
    with_path = np.flatnonzero(np.diff(graph.indptr) > 0)
    _, near = cKDTree(np.column_stack([ways.x[with_path], ways.y[with_path]])).query(feet)
    with Pool() as pool:
        return pool.map(_hill, with_path[near].tolist(), 20)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, required=True, help="the folder build.py used")
    work = parser.parse_args().work
    places = json.loads((build.OUT / "places.json").read_text("utf-8"))
    rows = [r for r in places["places"] if r[0] == build.CLIMB]
    feet = np.column_stack(osm.TO_GRID.transform([r[5] / 10_000 for r in rows], [r[4] / 10_000 for r in rows]))
    source = osm.filtered(work)
    ground = heights.Heights(work)
    ground.load()
    ways = osm.Ways(source, ground.tiles, osm.read(source))

    def spot(node):
        lon, lat = osm.TO_DEGREES.transform(ways.x[node], ways.y[node])
        return [round(lat * 100_000), round(lon * 100_000)]

    found = [h for h in find(ways, ground.at(ways.x, ways.y), feet) if h]
    out = sorted([*spot(top), [[*spot(n), round(length), round(gain)] for n, length, gain in ups]] for top, ups in found)
    licence = "ODbL 1.0, © OpenStreetMap contributors; heights AHN, CC0"
    (build.OUT / "hills.json").write_text(f'{{"licence":{build.text(licence)},"hills":{build.lines(out)}}}\n', "utf-8")
    print("hills", len(out), "of", len(rows), "ways up", {n: sum(len(h[2]) == n for h in out) for n in range(1, MAX_WAYS + 1)})


if __name__ == "__main__":
    main()

"""Ground level of the Netherlands from AHN (CC0), through the WCS and WMS of PDOK, in metres in the Dutch grid."""

import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from scipy.ndimage import distance_transform_edt, maximum_filter, minimum_filter

WCS = "https://service.pdok.nl/rws/ahn/wcs/v1_0?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=dtm_05m&FORMAT=image/tiff"
WMS = "https://service.pdok.nl/rws/ahn/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=dtm_05m&QUERY_LAYERS=dtm_05m&STYLES=&CRS=EPSG:28992&WIDTH=3&HEIGHT=3&I=1&J=1&INFO_FORMAT=application/json"
WEST, NORTH, EAST, SOUTH = 10_000, 618_750, 280_000, 306_250
TILE = 5_000
CELL = 10
STEP = 50
# A tile counts when somewhere within about 600 m the ground differs this much.
RELIEF_M = 9
# A hole in the ground level (a building, a pond) up to this many cells is filled from its edge.
HOLE_CELLS = 8


def fetch(url, tries=4):
    for attempt in range(tries):
        try:
            return urllib.request.urlopen(url, timeout=60).read()
        except OSError:
            if attempt == tries - 1:
                raise


class Heights:
    def __init__(self, work):
        self.dir = work / "ahn"
        self.dir.mkdir(parents=True, exist_ok=True)
        self.last = None

    def block(self, x, y, size, cells):
        path = self.dir / f"{size}_{x}_{y}.tif"
        if not path.exists():
            data = fetch(f"{WCS}&SUBSET=x({x},{x + size})&SUBSET=y({y},{y + size})&SCALESIZE=x({cells}),y({cells})")
            if data[:2] not in (b"II", b"MM"):
                raise RuntimeError(f"AHN gave no picture for {x},{y}")
            path.write_bytes(data)
        with rasterio.open(path) as src:
            grid = src.read(1)
        return np.where(np.abs(grid) > 10_000, np.nan, grid)

    def country(self):
        """The whole country on a 50 m grid, the first row in the north. NaN where there is no ground, as in water."""
        big, step = 50_000, STEP
        whole = np.full(((NORTH - SOUTH) // step, (EAST - WEST) // step), np.nan, np.float32)
        corners = sorted({(min(x, EAST - big), min(y, NORTH - big)) for x in range(WEST, EAST, big) for y in range(SOUTH, NORTH, big)})
        with ThreadPoolExecutor(4) as pool:
            for (x, y), grid in zip(corners, pool.map(lambda c: self.block(*c, big, big // step), corners)):
                row, col = (NORTH - y - big) // step, (x - WEST) // step
                whole[row:row + 1000, col:col + 1000] = grid
        return whole

    def load(self):
        """Finds the tiles with relief on the 50 m grid and downloads those at 10 m."""
        whole = self.country()
        known = np.isfinite(whole)
        relief = maximum_filter(np.where(known, whole, -99), 13) - minimum_filter(np.where(known, whole, 999), 13)
        rows, cols = np.nonzero(known & (relief >= RELIEF_M))
        per = TILE // STEP
        self.tiles = {(WEST + int(c) * TILE, NORTH - (int(r) + 1) * TILE) for r, c in {(r // per, c // per) for r, c in zip(rows, cols)}}
        with ThreadPoolExecutor(5) as pool:
            list(pool.map(lambda t: self.block(*t, TILE, TILE // CELL).shape, sorted(self.tiles)))

    def corner(self, x, y):
        col = np.floor((np.asarray(x) - WEST) / TILE).astype(int)
        row = np.floor((NORTH - np.asarray(y)) / TILE).astype(int)
        return WEST + col * TILE, NORTH - (row + 1) * TILE

    def at(self, x, y):
        """Height per point, between the four cells around it. NaN outside the tiles with relief."""
        x, y = np.asarray(x, float), np.asarray(y, float)
        out = np.full(len(x), np.nan, np.float32)
        tx, ty = self.corner(x, y)
        key = tx.astype(np.int64) * 10**7 + ty
        order = np.argsort(key, kind="stable")
        edges = np.flatnonzero(np.r_[True, np.diff(key[order]) != 0, True])
        for start, end in zip(edges[:-1], edges[1:]):
            i = order[start:end]
            tile = int(tx[i[0]]), int(ty[i[0]])
            if tile not in self.tiles:
                continue
            grid = self.block(*tile, TILE, TILE // CELL)
            hole = np.isnan(grid)
            if hole.all():
                continue
            if hole.any():
                far, (rows, cols) = distance_transform_edt(hole, return_indices=True)
                grid = np.where(far <= HOLE_CELLS, grid[rows, cols], np.nan)
            top = TILE // CELL - 1.001
            px = np.clip((x[i] - tile[0]) / CELL - 0.5, 0, top)
            py = np.clip((tile[1] + TILE - y[i]) / CELL - 0.5, 0, top)
            c, r = px.astype(int), py.astype(int)
            fx, fy = px - c, py - r
            out[i] = grid[r, c] * (1 - fx) * (1 - fy) + grid[r, c + 1] * fx * (1 - fy) + grid[r + 1, c] * (1 - fx) * fy + grid[r + 1, c + 1] * fx * fy
        return out


def exact(points):
    """The ground at 0.5 m per (x, y), None where there is none, as under a building."""
    def one(p):
        x, y = p
        answer = json.loads(fetch(f"{WMS}&BBOX={x - 0.75:.2f},{y - 0.75:.2f},{x + 0.75:.2f},{y + 0.75:.2f}"))
        try:
            value = float(answer["features"][0]["properties"]["value_list"])
        except (IndexError, KeyError, ValueError):
            return None
        return value if -20 < value < 400 else None

    with ThreadPoolExecutor(6) as pool:
        return list(pool.map(one, points))

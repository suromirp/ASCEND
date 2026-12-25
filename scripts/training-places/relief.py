"""Makes relief.json: how much the ground differs within 1,500 m, for a grid of points over the Netherlands. See README.md."""

import argparse
import itertools
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer
from scipy.ndimage import maximum_filter, minimum_filter, uniform_filter

import heights

OUT = Path(__file__).resolve().parents[2] / "src/data/openPlaces/relief.json"
RADIUS_M = 1_500
# About 500 m each way, in degrees.
WEST, NORTH, D_LON, D_LAT, COLS, ROWS = 3.35, 53.56, 0.0073, 0.0045, 532, 627
# One letter per 5 m, rounded down.
UNIT_M = 5
LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
# With less ground than this around it (sea, a lake, across the border) a point says nothing.
MIN_GROUND = 0.7


def relief(whole):
    """Highest minus lowest ground within the radius, on a 100 m grid that keeps the extremes of the 50 m one."""
    rows, cols = (n // 2 * 2 for n in whole.shape)
    four = whole[:rows, :cols].reshape(rows // 2, 2, cols // 2, 2)
    known = np.isfinite(four)
    high = np.where(known, four, -999).max(axis=(1, 3))
    low = np.where(known, four, 999).min(axis=(1, 3))
    r = RADIUS_M // (2 * heights.STEP)
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    disc = x * x + y * y <= r * r
    ground = uniform_filter(known.mean(axis=(1, 3), dtype=np.float32), 2 * r + 1, mode="constant")
    out = maximum_filter(high, footprint=disc) - minimum_filter(low, footprint=disc)
    return np.where(ground >= MIN_GROUND, out, np.nan)


def packed(row):
    """A row of letters with the length of each run before it, a dot where nothing is known."""
    runs = ((letter, len(list(same))) for letter, same in itertools.groupby(row))
    return "".join(f"{n if n > 1 else ''}{letter}" for letter, n in runs)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--work", type=Path, required=True)
    grid = relief(heights.Heights(parser.parse_args().work).country())
    lon, lat = np.meshgrid(WEST + np.arange(COLS) * D_LON, NORTH - np.arange(ROWS) * D_LAT)
    x, y = Transformer.from_crs(4326, 28992, always_xy=True).transform(lon, lat)
    col = np.floor((x - heights.WEST) / (2 * heights.STEP)).astype(int)
    row = np.floor((heights.NORTH - y) / (2 * heights.STEP)).astype(int)
    inside = (col >= 0) & (row >= 0) & (row < grid.shape[0]) & (col < grid.shape[1])
    value = np.where(inside, grid[np.clip(row, 0, grid.shape[0] - 1), np.clip(col, 0, grid.shape[1] - 1)], np.nan)
    lines = [packed("." if np.isnan(v) else LETTERS[min(int(v // UNIT_M), len(LETTERS) - 1)] for v in line) for line in value]
    head = {"licence": "heights AHN, CC0", "west": WEST, "north": NORTH, "dLon": D_LON, "dLat": D_LAT}
    body = ",\n".join(json.dumps(line) for line in lines)
    OUT.write_text(json.dumps(head, separators=(",", ":"))[:-1] + f',"rows":[\n{body}\n]}}\n', "utf-8")
    print("points", int(np.isfinite(value).sum()), "from 30 m", int((value >= 30).sum()), "highest", float(np.nanmax(value)))


if __name__ == "__main__":
    main()

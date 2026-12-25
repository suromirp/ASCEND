import { describe, expect, it } from 'vitest';
import {
  decodeTerrarium,
  densify,
  elevateLine,
  heightAt,
  inLidarArea,
  inNetherlands,
  pdokVerdict,
  terrariumHeight,
  tileCoord,
  tileKeyText,
  tilesFor,
  topAndFoot,
  TILE_ZOOM,
  type GridLookup,
  type HeightGrid,
  type TileKey,
} from './tileHeights';
import { climbAndDescent, ELEVATION_THRESHOLD_M, lineThresholdM } from './elevation';
import { hillLoop, HILL_TOP, plannerHeights, terrain, tileRgba, trueAscent } from '../../test/fixtures/hillTiles';

const gridCache = new Map<string, HeightGrid | undefined>();
const hillLookup =
  (only?: (k: TileKey) => boolean): GridLookup =>
  (k) => {
    if (only && !only(k)) return undefined;
    const key = tileKeyText(k);
    if (!gridCache.has(key)) gridCache.set(key, decodeTerrarium(tileRgba(k), 512, 512));
    return gridCache.get(key);
  };

const ascent = (eles: (number | undefined)[], threshold: number) => climbAndDescent(eles, threshold).ascentM;

describe('Terrarium', () => {
  it('converts RGB to metres', () => {
    expect(terrariumHeight(128, 0, 0)).toBe(0);
    expect(terrariumHeight(129, 10, 64)).toBeCloseTo(266.25, 2);
  });

  it('rejects a tile that is not right', () => {
    expect(decodeTerrarium(new Uint8ClampedArray(16), 2, 1)).toBeUndefined();
    const transparent = tileRgba({ z: TILE_ZOOM, x: 0, y: 0 }, 4, () => 100);
    transparent[3] = 0;
    expect(decodeTerrarium(transparent, 4, 4)).toBeUndefined();
    const tooHigh = tileRgba({ z: TILE_ZOOM, x: 0, y: 0 }, 4, () => 12_000);
    expect(decodeTerrarium(tooHigh, 4, 4)).toBeUndefined();
  });

  it('rejects noise (too many jumps between neighbours)', () => {
    let seed = 7;
    const noise = tileRgba({ z: TILE_ZOOM, x: 0, y: 0 }, 64, () => {
      seed = (seed * 16807) % 2147483647;
      return (seed % 4000) - 500;
    });
    expect(decodeTerrarium(noise, 64, 64)).toBeUndefined();
  });

  it('reads the elevation at a point back as it is in the tile', () => {
    const p = { lat: HILL_TOP.lat + 0.003, lon: HILL_TOP.lon - 0.004 };
    expect(heightAt(p.lat, p.lon, hillLookup())).toBeCloseTo(terrain(p.lat, p.lon), 0);
  });
});

describe('densifying and tiles', () => {
  it('places a point every 10 m and keeps the points of the route planner', () => {
    const line = [
      { lat: 50, lon: 10, surface: 'paved' as const },
      { lat: 50.001, lon: 10, surface: 'unpaved' as const },
    ];
    const dense = densify(line);
    expect(dense[0]).toEqual(line[0]);
    expect(dense[dense.length - 1]).toEqual(line[1]);
    expect(dense.length).toBeGreaterThanOrEqual(11);
    expect(dense[5].surface).toBe('unpaved');
  });

  it('finds the tiles under a line', () => {
    const keys = tilesFor(hillLoop());
    const t = tileCoord(HILL_TOP.lat, HILL_TOP.lon, TILE_ZOOM);
    expect(keys.some((k) => k.x === Math.floor(t.x) && k.y === Math.floor(t.y))).toBe(true);
    expect(keys.length).toBeLessThanOrEqual(4);
  });

  it('falls back on the parent at zoom 12', () => {
    const at12: GridLookup = hillLookup((k) => k.z === 12);
    expect(heightAt(HILL_TOP.lat, HILL_TOP.lon, at12)).toBeCloseTo(terrain(HILL_TOP.lat, HILL_TOP.lon), -1);
  });

  it('gives no half line', () => {
    expect(elevateLine(hillLoop(), () => undefined)).toBeUndefined();
  });
});

describe('the trial: a hill loop', () => {
  const loop = plannerHeights(hillLoop());
  const truth = trueAscent(loop);
  const made = elevateLine(loop, hillLookup());

  it('is a loop in the Lidar area, outside the Netherlands', () => {
    expect(inLidarArea(loop)).toBe(true);
    expect(loop.some(inNetherlands)).toBe(false);
    expect(made?.kind).toBe('lidar');
  });

  it('counts close to the real climb with the tiles', () => {
    expect(made).toBeDefined();
    const fromTiles = ascent(
      made!.points.map((p) => p.ele),
      lineThresholdM([], made!.kind),
    );
    expect(Math.abs(fromTiles - truth) / truth).toBeLessThan(0.1);
  });

  it('is closer to the real climb than the elevation of the route planner', () => {
    const fromTiles = ascent(
      made!.points.map((p) => p.ele),
      ELEVATION_THRESHOLD_M.lidar,
    );
    const fromPlanner = ascent(
      loop.map((p) => p.ele),
      lineThresholdM(loop.map((p) => p.ele)),
    );
    expect(Math.abs(fromTiles - truth)).toBeLessThan(Math.abs(fromPlanner - truth));
  });
});

describe('PDOK as a check', () => {
  const line = [
    { lat: 52, lon: 5, ele: 10 },
    { lat: 52.001, lon: 5, ele: 40 },
    { lat: 52.002, lon: 5, ele: 20 },
  ];

  it('picks the top and the foot', () => {
    expect(topAndFoot(line).map((p) => p.ele)).toEqual([40, 10]);
  });

  it('agreed within 5 m, otherwise not; without an answer no verdict', () => {
    const tf = topAndFoot(line);
    expect(pdokVerdict(tf, [41, 9])).toBe('agree');
    expect(pdokVerdict(tf, [41, 30])).toBe('disagree');
    expect(pdokVerdict(tf, [undefined, undefined])).toBeUndefined();
  });
});

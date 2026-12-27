import { describe, expect, it } from 'vitest';
import { PbfWriter } from 'pbf';
import { mapGround, pavedOf, waysOfTile } from './groundTiles';
import { GROUND_ZOOM } from '../engine/running/runGround';
import { tileCoord } from '../engine/route/tileHeights';

// Made-up tiles in the middle of the sea; the bytes are written here in the vector tile format.
const N = 2 ** GROUND_ZOOM;
const X = Math.floor(tileCoord(0.5, 0.5, GROUND_ZOOM).x);
const Y = Math.floor(tileCoord(0.5, 0.5, GROUND_ZOOM).y);
const at = (x: number, y: number) => ({ lon: (x / N) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * 180) / Math.PI });
const track = Array.from({ length: 61 }, (_, i) => at(X + 0.5 + (3 * i) / 60, Y + 0.5));

// One layer "transportation" with one line straight through the middle.
function tile(tags: Record<string, string>): Uint8Array {
  const keys = Object.keys(tags);
  const pbf = new PbfWriter();
  pbf.writeMessage(3, (_: unknown, p: PbfWriter) => {
    p.writeVarintField(15, 2);
    p.writeStringField(1, 'transportation');
    p.writeMessage(2, (_f: unknown, f: PbfWriter) => {
      f.writePackedVarint(2, keys.flatMap((_k, i) => [i, i]));
      f.writeVarintField(3, 2);
      const zig = (n: number) => (n << 1) ^ (n >> 31);
      f.writePackedVarint(4, [9, zig(0), zig(2048), 10, zig(4096), zig(0)]);
    }, undefined);
    for (const k of keys) p.writeStringField(3, k);
    for (const k of keys) p.writeMessage(4, (_v: unknown, v: PbfWriter) => v.writeStringField(1, tags[k]), undefined);
    p.writeVarintField(5, 4096);
  }, undefined);
  return pbf.finish();
}

const TEMPLATE = 'https://tiles.openfreemap.org/planet/20260101_000000_pt/{z}/{x}/{y}.pbf';
function server(tiles: (x: number) => Uint8Array | number, template = TEMPLATE) {
  const calls: string[] = [];
  const fetchImpl = (async (url: string) => {
    calls.push(String(url));
    if (String(url).endsWith('/planet')) return new Response(JSON.stringify({ tiles: [template] }), { status: 200 });
    const got = tiles(Number(String(url).split('/').at(-2)) - X);
    return typeof got === 'number' ? new Response(null, { status: got }) : new Response(got as unknown as BodyInit, { status: 200 });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

describe('paved or unpaved per way', () => {
  it('the tag wins, else the kind of way decides', () => {
    expect(pavedOf({ class: 'path', subclass: 'path', surface: 'paved' })).toBe(true);
    expect(pavedOf({ class: 'minor', surface: 'unpaved' })).toBe(false);
    expect(pavedOf({ class: 'track' })).toBe(false);
    expect(pavedOf({ class: 'path', subclass: 'path' })).toBe(false);
    expect(pavedOf({ class: 'path', subclass: 'bridleway' })).toBe(false);
    expect(pavedOf({ class: 'path', subclass: 'cycleway' })).toBe(true);
    expect(pavedOf({ class: 'path', subclass: 'footway' })).toBe(true);
    expect(pavedOf({ class: 'minor' })).toBe(true);
  });

  it('a railway, a ferry or a motorway is no way to run on', () => {
    for (const kind of ['rail', 'transit', 'ferry', 'aerialway', 'motorway', 'trunk', 'motorway_construction']) expect(pavedOf({ class: kind })).toBeUndefined();
    expect(pavedOf({})).toBeUndefined();
  });

  it('reads a real vector tile into ways with tile coordinates', async () => {
    const ways = await waysOfTile(tile({ class: 'track' }), { z: GROUND_ZOOM, x: X, y: Y });
    expect(ways).toEqual([{ paved: false, line: [{ x: X, y: Y + 0.5 }, { x: X + 1, y: Y + 0.5 }] }]);
    expect(await waysOfTile(tile({ class: 'rail' }), { z: GROUND_ZOOM, x: X, y: Y })).toEqual([]);
  });
});

describe('asking the map', () => {
  it('asks only the tiles in between, without a point of the track, and gives the shares', async () => {
    const s = server((dx) => tile({ class: dx === 1 ? 'minor' : 'track' }));
    const got = await mapGround({ fetchImpl: s.fetchImpl })(track);
    expect(got.ok && got.paved).toBeCloseTo(1 / 3, 1);
    expect(got.ok && got.unpaved).toBeCloseTo(1 / 3, 1);
    expect(s.calls).toEqual(['https://tiles.openfreemap.org/planet', ...[1, 2].map((dx) => TEMPLATE.replace('{z}', String(GROUND_ZOOM)).replace('{x}', String(X + dx)).replace('{y}', String(Y)))]);
  });

  it('a second run in the same area asks nothing again', async () => {
    const s = server(() => tile({ class: 'minor' }));
    const ground = mapGround({ fetchImpl: s.fetchImpl });
    await ground(track);
    const before = s.calls.length;
    await ground(track);
    expect(s.calls).toHaveLength(before);
  });

  it('a run around its start asks nothing and knows nothing', async () => {
    const s = server(() => 500);
    expect(await mapGround({ fetchImpl: s.fetchImpl })(track.slice(0, 5))).toEqual({ ok: true, paved: 0, unpaved: 0 });
    expect(s.calls).toEqual([]);
  });

  it('an empty tile is unknown ground, a failed one means another time', async () => {
    expect(await mapGround({ fetchImpl: server(() => 404).fetchImpl })(track)).toEqual({ ok: true, paved: 0, unpaved: 0 });
    expect(await mapGround({ fetchImpl: server((dx) => (dx === 1 ? 503 : tile({ class: 'minor' }))).fetchImpl })(track)).toEqual({ ok: false, reason: 'failed' });
    expect(await mapGround({ fetchImpl: server(() => new Uint8Array([255, 255, 255])).fetchImpl })(track)).toEqual({ ok: false, reason: 'failed' });
  });

  it('never follows an address at another host, and stops at the time limit', async () => {
    const s = server(() => tile({ class: 'minor' }), 'https://example.com/{z}/{x}/{y}.pbf');
    expect(await mapGround({ fetchImpl: s.fetchImpl })(track)).toEqual({ ok: false, reason: 'failed' });
    expect(s.calls).toHaveLength(1);
    const never = ((_: string, init?: RequestInit) => new Promise((_r, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
    expect(await mapGround({ fetchImpl: never, timeoutMs: 10 })(track)).toEqual({ ok: false, reason: 'failed' });
  });
});

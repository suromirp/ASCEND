import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteAnswer, RouteFn, RoutePoint } from '../models/route';
import { BROUTER_PROFILE, brouterRoute, brouterUrl, mapBrouter, unmappedWaypoint } from './brouter';
import { decodePolyline6, mapValhalla, spreadElevation, valhallaRoute, valhallaUrl } from './valhalla';
import { createGate, requestText, routeWithFallback } from './routing';

// Made-up points and answers.
const A: RoutePoint = { lat: 52.12, lon: 5.65 };
const B: RoutePoint = { lat: 52.1312345, lon: 5.6612345 };

const geojson = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { 'track-length': '1500' }, geometry: { type: 'LineString', coordinates: [[5.65, 52.12, 20], [5.655, 52.125, 31.5], [5.66123, 52.13123, 40]] } }] };
const text = (body: string, status = 200) => new Response(body, { status });

// The pauses between two requests are measured on the real clock.
beforeEach(() => { vi.useRealTimers(); });

describe('BRouter', () => {
  it('asks with longitude first, five decimals and the walking profile; no name', () => {
    const url = brouterUrl([A, B, A]);
    expect(url).toBe(`https://brouter.de/brouter?lonlats=5.65,52.12|5.66123,52.13123|5.65,52.12&profile=${BROUTER_PROFILE}&profile:consider_noise=1&profile:correctMisplacedViaPoints=1&alternativeidx=0&format=geojson`);
  });

  it('lets the route planner correct waypoints, also without avoiding major roads; Valhalla does not (decision 2026-12-01-real-loop.md)', () => {
    expect(brouterUrl([A, B, A])).toContain('&profile:correctMisplacedViaPoints=1&');
    expect(brouterUrl([A, B, A], BROUTER_PROFILE, [], false)).toContain('&profile:correctMisplacedViaPoints=1&');
    expect(valhallaUrl([A, B, A])).not.toContain('correctMisplacedViaPoints');
  });

  it('reads the points with elevation', () => {
    expect(mapBrouter(geojson)).toEqual([{ lat: 52.12, lon: 5.65, ele: 20 }, { lat: 52.125, lon: 5.655, ele: 31.5 }, { lat: 52.13123, lon: 5.66123, ele: 40 }]);
    expect(mapBrouter({ features: [] })).toBeUndefined();
    expect(mapBrouter({ features: [{ geometry: { coordinates: [[5.65, 'x']] } }] })).toBeUndefined();
    expect(mapBrouter(null)).toBeUndefined();
  });

  it('recognises the point without a path nearby', () => {
    expect(unmappedWaypoint('from-position not mapped in existing datafile', 4)).toBe(0);
    expect(unmappedWaypoint('via2-position not mapped in existing datafile', 4)).toBe(2);
    expect(unmappedWaypoint('to-position not mapped in existing datafile', 4)).toBe(3);
    expect(unmappedWaypoint('iets anders', 4)).toBeUndefined();
  });

  it('gives a line, or a reason, and never throws', async () => {
    const ok = await brouterRoute({ fetchImpl: vi.fn(async () => text(JSON.stringify(geojson))) })([A, B]);
    expect(ok.ok && ok.line.source).toBe('brouter');
    expect(await brouterRoute({ fetchImpl: vi.fn(async () => text('via1-position not mapped in existing datafile', 400)) })([A, B, A])).toEqual({ ok: false, reason: 'unmapped', waypoint: 1 });
    expect(await brouterRoute({ fetchImpl: vi.fn(async () => text('stuk', 500)) })([A, B])).toEqual({ ok: false, reason: 'error' });
    expect(await brouterRoute({ fetchImpl: vi.fn(async () => text('<html>')) })([A, B])).toEqual({ ok: false, reason: 'error' });
    expect(await brouterRoute({ fetchImpl: vi.fn(async () => { throw new TypeError('net'); }) })([A, B])).toEqual({ ok: false, reason: 'error' });
    expect(await brouterRoute()([A])).toEqual({ ok: false, reason: 'error' });
  });

  it('sticks to the time limit', async () => {
    const hang = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('abort', 'AbortError')))));
    expect(await brouterRoute({ fetchImpl: hang, timeoutMs: 20 })([A, B])).toEqual({ ok: false, reason: 'timeout' });
  });
});

describe('Valhalla', () => {
  it('asks on foot, without directions, with elevation every thirty metres', () => {
    const url = valhallaUrl([A, B]);
    const body = JSON.parse(decodeURIComponent(url.split('?json=')[1]));
    expect(url.startsWith('https://valhalla1.openstreetmap.de/route?json=')).toBe(true);
    expect(body).toEqual({ locations: [{ lat: 52.12, lon: 5.65 }, { lat: 52.13123, lon: 5.66123 }], costing: 'pedestrian', costing_options: { pedestrian: { walkway_factor: 0.8 } }, directions_type: 'none', elevation_interval: 30 });
  });

  it('reads an encoded line with six decimals', () => {
    // The well-known example of the polyline format, here read with six decimals.
    const pts = decodePolyline6('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(pts).toHaveLength(3);
    expect(pts[0]).toEqual({ lat: 3.85, lon: -12.02 });
    expect(pts[2].lat).toBeCloseTo(4.3252, 4);
  });

  it('puts the elevations at their distance along the line', () => {
    const line = [0, 30, 45, 60].map((m) => ({ lat: 52.12 + m / 111_195, lon: 5.65 }));
    const out = spreadElevation(line, [10, 20, 40]);
    expect(out.map((p) => Math.round(p.ele as number))).toEqual([10, 20, 30, 40]);
    expect(spreadElevation(line, [])).toBe(line);
  });

  it('joins the pieces one after another and keeps the line also without elevation', () => {
    const shape = '_p~iF~ps|U_ulLnnqC';
    const two = mapValhalla({ trip: { legs: [{ shape, elevation: [5, 6] }, { shape }] } });
    expect(two).toHaveLength(3);
    expect(two?.[0].ele).toBe(5);
    expect(mapValhalla({ trip: { legs: [] } })).toBeUndefined();
    expect(mapValhalla({ trip: { legs: [{ shape: 5 }] } })).toBeUndefined();
  });

  it('gives a line, or a reason', async () => {
    const good = JSON.stringify({ trip: { legs: [{ shape: '_p~iF~ps|U_ulLnnqC', elevation: [1, 2, 3] }] } });
    const ok = await valhallaRoute({ fetchImpl: vi.fn(async () => text(good)) })([A, B]);
    expect(ok.ok && ok.line.source).toBe('valhalla');
    expect(await valhallaRoute({ fetchImpl: vi.fn(async () => text(JSON.stringify({ error_code: 171 }), 400)) })([A, B])).toEqual({ ok: false, reason: 'unmapped' });
    expect(await valhallaRoute({ fetchImpl: vi.fn(async () => text('{}', 429)) })([A, B])).toEqual({ ok: false, reason: 'error' });
  });
});

describe('requestText', () => {
  it('asks nothing without network', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const doFetch = vi.fn();
    expect(await requestText('https://voorbeeld.invalid/', 100, doFetch as unknown as typeof fetch)).toBe('offline');
    expect(doFetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('routeWithFallback', () => {
  const line: RouteAnswer = { ok: true, line: { source: 'valhalla', points: [A, B] } };
  const source = (...answers: RouteAnswer[]) => {
    let i = 0;
    return vi.fn<RouteFn>(async () => answers[Math.min(i++, answers.length - 1)]);
  };

  it('asks the second source when the first does not answer, and then skips the silent source', async () => {
    const first = source({ ok: false, reason: 'timeout' });
    const second = source(line);
    const route = routeWithFallback([first, second], createGate(0));
    expect(await route([A, B])).toBe(line);
    expect(await route([A, B])).toBe(line);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
  });

  it('asks no further without network or at a point without a path', async () => {
    for (const reason of ['offline', 'unmapped'] as const) {
      const second = source(line);
      expect(await routeWithFallback([source({ ok: false, reason }), second], createGate(0))([A, B])).toEqual({ ok: false, reason });
      expect(second).not.toHaveBeenCalled();
    }
  });

  it('after stopping no call goes out anymore, not even what was already queued', async () => {
    let stopped = false;
    const first = source({ ok: false, reason: 'error' });
    const second = source(line);
    const route = routeWithFallback([first, second], createGate(0), () => stopped);
    const waiting = route([A, B]);
    stopped = true;
    expect(await waiting).toEqual({ ok: false, reason: 'timeout' });
    expect(await route([A, B])).toEqual({ ok: false, reason: 'timeout' });
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it('sends the requests one by one, with a pause in between', async () => {
    const starts: number[] = [];
    let running = 0;
    let most = 0;
    const slow: RouteFn = async () => {
      starts.push(Date.now());
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 10));
      running--;
      return line;
    };
    // Two searches share one gate: together they still ask one at a time.
    const gate = createGate(40);
    const route = routeWithFallback([slow], gate);
    const other = routeWithFallback([slow], gate);
    await Promise.all([route([A, B]), other([A, B]), route([A, B])]);
    expect(most).toBe(1);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(38);
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(38);
  });

  it('if searching stops during the second in between, the waiting request no longer goes out', async () => {
    const calls: number[] = [];
    const source: RouteFn = async () => { calls.push(Date.now()); return { ok: true, line: { source: 'brouter', points: [A, B] } }; };
    let stopped = false;
    const route = routeWithFallback([source], createGate(60), () => stopped);
    await route([A, B]);
    const waiting = route([A, B]);
    setTimeout(() => { stopped = true; }, 10);
    expect(await waiting).toEqual({ ok: false, reason: 'timeout' });
    expect(calls).toHaveLength(1);
  });
});

describe('avoiding a section', () => {
  const area = { lat: 52.1, lon: 5.9, radiusM: 120 };
  it('BRouter gets it as nogos: lon,lat,radius; without a section no nogos', () => {
    expect(brouterUrl([A, B], BROUTER_PROFILE, [area])).toContain('&nogos=5.9,52.1,120&');
    expect(brouterUrl([A, B])).not.toContain('nogos');
  });
  it('Valhalla gets it as a closed octagon in exclude_polygons', () => {
    const body = JSON.parse(decodeURIComponent(valhallaUrl([A, B], [area]).split('?json=')[1])) as { exclude_polygons: [number, number][][] };
    const ring = body.exclude_polygons[0];
    expect(ring).toHaveLength(9);
    expect(ring[0]).toEqual(ring[8]);
    expect(JSON.parse(decodeURIComponent(valhallaUrl([A, B]).split('?json=')[1]))).not.toHaveProperty('exclude_polygons');
  });
  it('the backup source gets the same sections', async () => {
    const seen: unknown[] = [];
    const first: RouteFn = async (_w, o) => { seen.push(o); return { ok: false, reason: 'error' }; };
    const second: RouteFn = async (_w, o) => { seen.push(o); return { ok: false, reason: 'error' }; };
    await routeWithFallback([first, second], createGate(0))([A, B], { avoid: [area] });
    expect(seen).toEqual([{ avoid: [area] }, { avoid: [area] }]);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_RADIUS_M, OVERPASS_QUERY_TIMEOUT_S, OVERPASS_SPARE_URL, OVERPASS_URL, OVERPASS_TIMEOUT_MS, distanceMeters, elevationUrl, fetchNearbyTerrain, fetchNearbyTerrainResult, fetchScenery, adventureQuery, mapAdventure, fetchAdventurePlaces, mapElevation, mapOverpass, overpassQuery, sceneryQuery, resetOverpassCooldown, fetchRoundabouts, mapRoundabouts, roundaboutQuery } from './overpass';

// A made-up place and made-up answers.
const place = { name: 'Ergens', lat: 52.123456, lon: 5.654321 };
const rounded = { name: '', lat: 52.12, lon: 5.65 };

const answer = {
  elements: [
    { type: 'node', id: 1, lat: 52.13, lon: 5.65, tags: { natural: 'hill' } },
    { type: 'way', id: 2, center: { lat: 52.121, lon: 5.651 }, tags: { highway: 'steps' } },
    { type: 'way', id: 3, center: { lat: 52.125, lon: 5.66 }, tags: { highway: 'path', surface: 'dirt' } },
    { type: 'way', id: 4, center: { lat: 52.122, lon: 5.652 }, tags: { leisure: 'track', sport: 'athletics' } },
    // outside the radius
    { type: 'node', id: 5, lat: 52.3, lon: 5.9, tags: { natural: 'hill' } },
    // without a position
    { type: 'node', id: 6, tags: { natural: 'hill' } },
    // no kind of ours
    { type: 'node', id: 7, lat: 52.121, lon: 5.651, tags: { amenity: 'bench' } },
  ],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('the Overpass query', () => {
  it('sends only a rounded place, never the exact position or the name', () => {
    const q = overpassQuery(place);
    expect(q).toContain('52.12,5.65');
    expect(q).not.toContain('52.123456');
    expect(q).not.toContain('5.654321');
    expect(q).not.toContain('Ergens');
    expect(q).toContain(`around:${DEFAULT_RADIUS_M}`);
  });

  it('with exact (the own start point of a loop) the search area lies around the point itself, to four decimals', () => {
    const q = overpassQuery(place, DEFAULT_RADIUS_M, true);
    expect(q).toContain('52.1235,5.6543');
    expect(q).not.toContain('52.123456');
    expect(q).not.toContain('Ergens');
  });

  it('the elevation call also gets only rounded or map points', () => {
    expect(elevationUrl([{ lat: 52.12, lon: 5.65 }, { lat: 52.13, lon: 5.65 }])).toBe('https://api.open-meteo.com/v1/elevation?latitude=52.12,52.13&longitude=5.65,5.65');
  });
});

describe('mapOverpass', () => {
  it('turns an answer into kinds with a distance, nearest first', () => {
    const f = mapOverpass(answer, rounded);
    expect(f.map((x) => x.kind)).toEqual(['steps', 'track', 'dirt_path', 'hill']);
    expect(f[0].distanceM).toBeLessThan(f[1].distanceM + 1);
    expect(f.every((x) => x.distanceM <= DEFAULT_RADIUS_M * 1.1)).toBe(true);
  });

  it('knows water and forest, from the same query, for Andere route Soort', () => {
    const f = mapOverpass({ elements: [
      { type: 'way', id: 11, center: { lat: 52.121, lon: 5.651 }, tags: { natural: 'water' } },
      { type: 'way', id: 12, center: { lat: 52.122, lon: 5.652 }, tags: { waterway: 'canal' } },
      { type: 'way', id: 13, center: { lat: 52.123, lon: 5.653 }, tags: { landuse: 'forest' } },
      { type: 'way', id: 14, center: { lat: 52.124, lon: 5.654 }, tags: { leisure: 'park' } },
    ] }, rounded);
    expect(f.map((x) => x.kind).sort()).toEqual(['water', 'water', 'wood', 'wood']);
    // Water and woods are in a second query of their own; the first one, for the loops, does not wait for it.
    const q = overpassQuery({ name: '', lat: 52.12, lon: 5.65 });
    expect(q).not.toContain('"natural"="water"');
    expect(q).not.toContain('"landuse"="forest"');
    const s = sceneryQuery({ name: '', lat: 52.12, lon: 5.65 });
    expect(s).toContain('"natural"="water"');
    expect(s).toContain('"landuse"="forest"');
    expect(s).not.toContain('"highway"');
    expect(q.match(/\[out:json\]/g)).toHaveLength(1);
  });

  it('our time limit per server is above the time limit of the query itself', () => {
    expect(overpassQuery(rounded)).toContain(`[timeout:${OVERPASS_QUERY_TIMEOUT_S}]`);
    expect(OVERPASS_TIMEOUT_MS).toBeGreaterThan(OVERPASS_QUERY_TIMEOUT_S * 1000);
  });

  it('an empty answer is an empty list, a broken answer an error', () => {
    expect(mapOverpass({ elements: [] }, rounded)).toEqual([]);
    expect(() => mapOverpass({ remark: 'te druk' }, rounded)).toThrow();
    expect(() => mapOverpass(null, rounded)).toThrow();
  });

  it('distance is about right: 0,01 degree of latitude is more than a kilometre', () => {
    const d = distanceMeters(52.12, 5.65, 52.13, 5.65);
    expect(d).toBeGreaterThan(1100);
    expect(d).toBeLessThan(1120);
  });
});

describe('mapElevation', () => {
  it('gives the elevations or nothing when the count or the numbers are wrong', () => {
    expect(mapElevation({ elevation: [3, 60] }, 2)).toEqual([3, 60]);
    expect(mapElevation({ elevation: [3] }, 2)).toBeUndefined();
    expect(mapElevation({ elevation: [3, 'x'] }, 2)).toBeUndefined();
    expect(mapElevation({}, 2)).toBeUndefined();
  });
});

describe('fetchNearbyTerrain', () => {
  const route = (overpass: () => Promise<Response>, elevation: () => Promise<Response>) =>
    vi.fn(async (url: string | URL | Request) => (String(url).startsWith(OVERPASS_URL) ? overpass() : elevation()));

  it('searches, asks for the elevations and gives the elevation difference with the place', async () => {
    const f = route(async () => json(answer), async () => json({ elevation: [10, 70] }));
    const t = await fetchNearbyTerrain(place, { fetchImpl: f as unknown as typeof fetch, now: new Date('2026-11-08T10:00:00.000Z') });
    expect(t?.source).toBe('osm');
    expect(t?.place).toEqual(rounded);
    expect(t?.features.find((x) => x.kind === 'hill')?.heightM).toBe(60);
    // Overpass got a POST without the exact position.
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect(String(init.body)).not.toContain('52.123456');
    expect(JSON.stringify(t)).not.toContain('Ergens');
  });

  it('with exact: distance and elevation difference count from the point itself, not from the rounded place', async () => {
    const f = route(async () => json(answer), async () => json({ elevation: [40, 70] }));
    const t = await fetchNearbyTerrain(place, { fetchImpl: f as unknown as typeof fetch, exact: true });
    expect(t?.place).toEqual({ name: '', lat: 52.1235, lon: 5.6543 });
    const hill = t?.features.find((x) => x.kind === 'hill');
    expect(hill?.heightM).toBe(30);
    expect(hill?.distanceM).toBe(distanceMeters(52.1235, 5.6543, 52.13, 5.65));
    // The height of the point itself is the first in the height request.
    expect(String(f.mock.calls[1][0])).toContain('latitude=52.1235,');
  });

  it('a failed elevation leaves the hill without a size', async () => {
    const f = route(async () => json(answer), async () => json({}, 500));
    const t = await fetchNearbyTerrain(place, { fetchImpl: f as unknown as typeof fetch });
    expect(t?.features.find((x) => x.kind === 'hill')).toBeDefined();
    expect(t?.features.find((x) => x.kind === 'hill')?.heightM).toBeUndefined();
  });

  it('empty: there is nothing nearby is a real answer, without an elevation call', async () => {
    const f = route(async () => json({ elements: [] }), async () => json({ elevation: [] }));
    const t = await fetchNearbyTerrain(place, { fetchImpl: f as unknown as typeof fetch });
    expect(t?.features).toEqual([]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('stays silent on an error, an outage, no network and a broken answer', async () => {
    expect(await fetchNearbyTerrain(place, { fetchImpl: vi.fn(async () => json({}, 429)) as unknown as typeof fetch })).toBeUndefined();
    expect(await fetchNearbyTerrain(place, { fetchImpl: vi.fn(async () => json({}, 504)) as unknown as typeof fetch })).toBeUndefined();
    expect(await fetchNearbyTerrain(place, { fetchImpl: vi.fn(async () => { throw new TypeError('offline'); }) as unknown as typeof fetch })).toBeUndefined();
    expect(await fetchNearbyTerrain(place, { fetchImpl: vi.fn(async () => json({ remark: 'x' })) as unknown as typeof fetch })).toBeUndefined();
  });

  it('aborts after the time limit when nothing comes back', async () => {
    vi.useFakeTimers();
    try {
      const hanging = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_res, rej) => {
        init.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
      }));
      const pending = fetchNearbyTerrainResult(place, { fetchImpl: hanging as unknown as typeof fetch });
      // The main server and the spare one, each with its own limit.
      await vi.advanceTimersByTimeAsync(2 * OVERPASS_TIMEOUT_MS + 100);
      const r = await pending;
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.failure.tries.map((t) => [t.server, t.kind])).toEqual([['main', 'timeout'], ['spare', 'timeout']]);
      expect(hanging).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the reason and the backup server', () => {
  const as = (f: unknown) => f as typeof fetch;
  const byServer = (main: () => Promise<Response>, spare: () => Promise<Response>, elevation = async () => json({ elevation: [10, 70] })) =>
    vi.fn(async (url: string | URL | Request) => (String(url).startsWith(OVERPASS_URL) ? main() : String(url).startsWith(OVERPASS_SPARE_URL) ? spare() : elevation()));

  it('the main server refuses with 429: the backup answers and the map is there', async () => {
    const f = byServer(async () => json({}, 429), async () => json(answer));
    const r = await fetchNearbyTerrainResult(place, { fetchImpl: as(f) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.server).toBe('spare');
    expect(r.value.features.find((x) => x.kind === 'hill')?.heightM).toBe(60);
    // The spare server got the same query, also without the exact position.
    const spareCall = f.mock.calls.find(([u]) => String(u).startsWith(OVERPASS_SPARE_URL)) as unknown as [string, RequestInit];
    expect(String(spareCall[1].body)).not.toContain('52.123456');
  });

  it('the main server answers: the backup is not asked', async () => {
    const f = byServer(async () => json(answer), async () => json(answer));
    await fetchNearbyTerrainResult(place, { fetchImpl: as(f) });
    expect(f.mock.calls.some(([u]) => String(u).startsWith(OVERPASS_SPARE_URL))).toBe(false);
  });

  it('both fail: the reason per server, with status', async () => {
    const r = await fetchNearbyTerrainResult(place, { fetchImpl: as(byServer(async () => json({}, 504), async () => { throw new TypeError('Failed to fetch'); })) });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.failure.tries.map(({ server, kind, status }) => ({ server, kind, status }))).toEqual([
      { server: 'main', kind: 'refused', status: 504 },
      { server: 'spare', kind: 'network', status: undefined },
    ]);
  });

  it('an unreadable answer and a server that says itself its time was up', async () => {
    const r = await fetchNearbyTerrainResult(place, { fetchImpl: as(byServer(async () => new Response('<html>druk</html>', { status: 200 }), async () => json({ elements: [], remark: 'runtime error: Query timed out in "query" at line 1 after 10 seconds.' }))) });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.failure.tries.map((t) => t.kind)).toEqual(['unreadable', 'timeout']);
  });

  it('an empty list with a remark is not "there is nothing": that is an error', async () => {
    expect(await fetchNearbyTerrain(place, { fetchImpl: as(vi.fn(async () => json({ elements: [], remark: 'runtime error: out of memory' }))) })).toBeUndefined();
  });

  it('without network on the phone: no attempt at the backup', async () => {
    const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    try {
      const f = vi.fn(async () => { throw new TypeError('offline'); });
      const r = await fetchNearbyTerrainResult(place, { fetchImpl: as(f) });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.failure.tries.map((t) => t.kind)).toEqual(['offline']);
      expect(f).toHaveBeenCalledTimes(1);
    } finally {
      if (was) Object.defineProperty(globalThis, 'navigator', was);
      else delete (globalThis as { navigator?: unknown }).navigator;
    }
  });

  it('the second step gives only water and forest', async () => {
    const mixed = { elements: [
      { type: 'way', id: 11, center: { lat: 52.121, lon: 5.651 }, tags: { natural: 'water' } },
      { type: 'way', id: 13, center: { lat: 52.123, lon: 5.653 }, tags: { leisure: 'park' } },
      { type: 'way', id: 2, center: { lat: 52.121, lon: 5.651 }, tags: { highway: 'steps' } },
    ] };
    const r = await fetchScenery(place, { fetchImpl: as(vi.fn(async () => json(mixed))) });
    expect(r.ok && r.value.map((f) => f.kind).sort()).toEqual(['water', 'wood']);
  });
});

describe('adventurous places', () => {
  const as = (f: unknown) => f as typeof fetch;
  const found = { elements: [
    { type: 'node', id: 21, lat: 52.2, lon: 5.7, tags: { natural: 'peak', name: ' Hoge Kop ' } },
    { type: 'way', id: 22, center: { lat: 52.15, lon: 5.68 }, tags: { leisure: 'nature_reserve', name: 'Het Veld' } },
    { type: 'relation', id: 23, center: { lat: 52.3, lon: 5.9 }, tags: { boundary: 'national_park', leisure: 'nature_reserve', name: 'Groot Park' } },
    // without a name
    { type: 'node', id: 24, lat: 52.13, lon: 5.66, tags: { tourism: 'viewpoint' } },
    { type: 'node', id: 25, lat: 53.5, lon: 7.0, tags: { natural: 'peak', name: 'Te ver' } },
    { type: 'node', id: 26, lat: 52.14, lon: 5.67, tags: { amenity: 'bench', name: 'Bank' } },
  ] };

  it('the query: only the rounded place, only named places, bounded', () => {
    const q = adventureQuery(rounded, 25_000);
    expect(q).toContain('52.12,5.65');
    expect(q).toContain('around:25000');
    expect(q).toContain('[timeout:20]');
    expect(q).toContain('out center tags 300');
    expect(q.match(/\["name"\]/g)?.length).toBe(5);
  });

  it('the answer: kind, name, distance; without a name, too far or no kind drops out', () => {
    const got = mapAdventure(found, rounded, 25_000);
    expect(got.map((p) => [p.kind, p.name])).toEqual([['reserve', 'Het Veld'], ['peak', 'Hoge Kop'], ['park', 'Groot Park']]);
    expect(got[0].distanceM).toBeLessThan(got[1].distanceM);
    expect(() => mapAdventure({ remark: 'x' }, rounded, 25_000)).toThrow();
  });

  it('never sends the exact start or the name; on an error the backup once', async () => {
    const f = vi.fn(async (url: string | URL | Request) => (String(url).startsWith(OVERPASS_URL) ? json({}, 504) : json(found)));
    const r = await fetchAdventurePlaces(place, 75_000, { fetchImpl: as(f) });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.server).toBe('spare');
    expect(f).toHaveBeenCalledTimes(2);
    for (const [, init] of f.mock.calls as unknown as [string, RequestInit][]) {
      const body = decodeURIComponent(String(init.body));
      expect(body).not.toContain('52.123456');
      expect(body).not.toContain('Ergens');
      expect(body).toContain('52.12,5.65');
    }
  });

  it('both servers gone: a reason, no list', async () => {
    const r = await fetchAdventurePlaces(place, 25_000, { fetchImpl: as(vi.fn(async () => json({}, 429))) });
    expect(r.ok).toBe(false);
  });
});

// Every test starts without a 429 of an earlier test.
beforeEach(() => resetOverpassCooldown());

describe('a lighter query and 30 s after a 429', () => {
  const where = { name: '', lat: 52.12, lon: 5.65 };
  it('maxsize 32 MiB, only fixed values up front, of the fields only sports_ground', () => {
    for (const q of [overpassQuery(where), sceneryQuery(where)]) expect(q).toContain('[maxsize:33554432]');
    const q = overpassQuery(where);
    expect(q).not.toMatch(/\["(natural|highway|leisure)"~/);
    expect(q).toContain('nwr["natural"="hill"]');
    expect(q).toContain('nwr["natural"="peak"]');
    expect(q).toContain('way["highway"="footway"]["surface"~');
    expect(q).toContain('nwr["leisure"="sports_ground"]');
    expect(q).not.toContain('pitch');
  });

  it('after a 429 from the main server a new attempt within 30 s asks only the backup, after that both again', async () => {
    const urls: string[] = [];
    let status = 429;
    const f = (async (url: string) => {
      urls.push(String(url));
      if (String(url) === OVERPASS_URL && status !== 200) return new Response('', { status });
      return new Response(JSON.stringify({ elements: [] }), { status: 200 });
    }) as unknown as typeof fetch;
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-11-29T08:00:00.000Z'));
      expect((await fetchNearbyTerrainResult(where, { fetchImpl: f })).ok).toBe(true);
      expect(urls).toEqual([OVERPASS_URL, OVERPASS_SPARE_URL]);
      urls.length = 0;
      vi.setSystemTime(new Date('2026-11-29T08:00:20.000Z'));
      expect((await fetchNearbyTerrainResult(where, { fetchImpl: f })).ok).toBe(true);
      expect(urls).toEqual([OVERPASS_SPARE_URL]);
      urls.length = 0;
      expect((await fetchNearbyTerrainResult(where, { fetchImpl: f, automatic: true })).ok).toBe(false);
      expect(urls).toEqual([]);
      status = 200;
      vi.setSystemTime(new Date('2026-11-29T08:00:31.000Z'));
      await fetchNearbyTerrainResult(where, { fetchImpl: f });
      expect(urls).toEqual([OVERPASS_URL]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('roundabouts on a loop', () => {
  const LOOP = [{ lat: 52.00123, lon: 5.00456 }, { lat: 52.02, lon: 5.03 }];
  const ring = [[0, 0.0002], [0.0003, 0], [0, -0.0002], [-0.0003, 0]].map(([lon, lat]) => ({ lat: 52 + lat, lon: 5 + lon }));

  it('sends only the rounded corners of the area, and nothing for an area that is too large', () => {
    const query = roundaboutQuery(LOOP)!;
    expect(query).toContain('(52.000,5.003,52.021,5.031)');
    expect(query).not.toContain('52.00123');
    expect(roundaboutQuery([LOOP[0], { lat: 53, lon: 5 }])).toBeUndefined();
  });

  it('makes one circle of a ring in pieces', () => {
    const [one, ...more] = mapRoundabouts({ elements: [{ geometry: ring.slice(0, 3) }, { geometry: [ring[2], ring[3], ring[0]] }, { geometry: null }] });
    expect(more).toEqual([]);
    expect(one.lat).toBeCloseTo(52, 5);
    expect(one.lon).toBeCloseTo(5, 5);
    expect(one.radiusM).toBeGreaterThan(18);
    expect(one.radiusM).toBeLessThan(24);
  });

  it('knows none from no answer', async () => {
    resetOverpassCooldown();
    expect(await fetchRoundabouts(LOOP, { fetchImpl: async () => new Response('{"elements":[]}') })).toEqual([]);
    expect(await fetchRoundabouts(LOOP, { fetchImpl: async () => new Response('', { status: 504 }) })).toBeUndefined();
  });
});

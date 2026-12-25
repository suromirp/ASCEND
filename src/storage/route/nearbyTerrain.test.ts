import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { clearExactTerrain, coveringTerrain, getNearbyTerrain, getTerrainFailure, grantTerrainConsent, hasTerrainConsent, prefetchPlaceTerrain, refreshNearbyTerrain, terrainKey, TERRAIN_FETCH_DAYS, TERRAIN_MAX_PLACES, TERRAIN_SHORT_DAYS, TERRAIN_SHORT_PLACES } from './nearbyTerrain';
import { SettingsRepo } from '../settings/databaseSettings';
import { OVERPASS_SPARE_URL, resetOverpassCooldown } from '../../integrations/overpass';

// Made-up places and answers: no network.
const place = { name: 'Ergens', lat: 52.123456, lon: 5.654321 };
const answer = { elements: [{ type: 'way', id: 2, center: { lat: 52.121, lon: 5.651 }, tags: { highway: 'steps' } }] };
const ok = () => vi.fn(async () => new Response(JSON.stringify(answer), { status: 200 }));
const as = (f: unknown) => f as typeof fetch;

beforeEach(async () => {
  await wipeAllData();
});

describe('nearby hills in the storage', () => {
  it('keeps per rounded place and does not ask again within thirty days', async () => {
    const f = ok();
    const now = new Date('2026-11-08T08:00:00.000Z');
    expect((await refreshNearbyTerrain(place, { fetchImpl: as(f), now }))?.features).toHaveLength(1);
    expect(terrainKey(place)).toBe('52.12,5.65');
    expect(await getNearbyTerrain({ name: 'Anders', lat: 52.1201, lon: 5.6499 })).toBeDefined();
    await refreshNearbyTerrain(place, { fetchImpl: as(f), now: new Date(now.getTime() + (TERRAIN_FETCH_DAYS - 1) * 86_400_000) });
    expect(f).toHaveBeenCalledTimes(1);
    await refreshNearbyTerrain(place, { fetchImpl: as(f), now: new Date(now.getTime() + (TERRAIN_FETCH_DAYS + 1) * 86_400_000) });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('a place from before water and woods is asked once more for Soort, after that no more', async () => {
    const now = new Date('2026-11-08T08:00:00.000Z');
    await MetaRepo.set('nearbyTerrain', { [terrainKey(place)]: { source: 'osm', fetchedAt: now.toISOString(), place: { name: '', lat: 52.12, lon: 5.65 }, radiusM: 3000, features: [] } });
    const f = ok();
    await refreshNearbyTerrain(place, { fetchImpl: as(f), now });
    expect(f).toHaveBeenCalledTimes(0);
    expect((await refreshNearbyTerrain(place, { fetchImpl: as(f), now, needScenery: true }))?.scenery).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    await refreshNearbyTerrain(place, { fetchImpl: as(f), now, needScenery: true });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('keeps the old result on an error and without a network there is nothing new', async () => {
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()), now: new Date('2026-09-01T08:00:00.000Z') });
    const fail = vi.fn(async () => new Response('', { status: 500 }));
    expect(await refreshNearbyTerrain(place, { fetchImpl: as(fail), now: new Date('2026-11-08T08:00:00.000Z') })).toBeDefined();
    const other = { name: '', lat: 48.5, lon: 7.5 };
    expect(await refreshNearbyTerrain(other, { fetchImpl: as(fail) })).toBeUndefined();
  });

  it('a starting point of your own (exact) has its own place in the cache, beside the rounded place', async () => {
    const f = ok();
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    const exact = await refreshNearbyTerrain(point, { fetchImpl: as(f), exact: true });
    expect(exact?.place).toEqual(point);
    expect(terrainKey(point, true)).toBe('52.1235,5.6543');
    expect(await getNearbyTerrain(point, true)).toEqual(exact);
    // The rounded place is another key, which does not exist yet.
    expect(await getNearbyTerrain(point, false, false)).toBeUndefined();
    await refreshNearbyTerrain(point, { fetchImpl: as(f), exact: true });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('wiping the exact places takes the point out of the cache and leaves the rounded place', async () => {
    const f = ok();
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    await refreshNearbyTerrain(point, { fetchImpl: as(f), exact: true });
    await refreshNearbyTerrain(place, { fetchImpl: as(f) });
    await clearExactTerrain();
    expect(await getNearbyTerrain(point, true, false)).toBeUndefined();
    expect(await getNearbyTerrain(place)).toBeDefined();
    expect(JSON.stringify(await MetaRepo.get('nearbyTerrain'))).not.toContain('52.1235');
  });

  it('wiping during a running search: the wiped point does not come back', async () => {
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    const other = { name: '', lat: 51.4321, lon: 4.1234 };
    await refreshNearbyTerrain(other, { fetchImpl: as(ok()), exact: true });
    // The answer arrives only after the start point was cleared.
    const slow = vi.fn(async () => {
      await clearExactTerrain();
      return new Response(JSON.stringify(answer), { status: 200 });
    });
    expect(await refreshNearbyTerrain(point, { fetchImpl: as(slow), exact: true })).toBeDefined();
    expect(await getNearbyTerrain(point, true, false)).toBeUndefined();
    // Another cleared point does not come back through the old read either.
    expect(await getNearbyTerrain(other, true, false)).toBeUndefined();
    expect(JSON.stringify(await MetaRepo.get('nearbyTerrain'))).not.toMatch(/52\.1235|51\.4321/);
  });

  it('a search that fails after the wipe writes nothing back', async () => {
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    const failAfterClear = vi.fn(async () => {
      await clearExactTerrain();
      return new Response('', { status: 500 });
    });
    expect(await refreshNearbyTerrain(point, { fetchImpl: as(failAfterClear), exact: true })).toBeUndefined();
    expect(await getNearbyTerrain(point, true, false)).toBeUndefined();
  });

  it('a rounded place is simply kept, also when the exact points are wiped in the meantime', async () => {
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    await refreshNearbyTerrain(point, { fetchImpl: as(ok()), exact: true });
    const slow = vi.fn(async () => {
      await clearExactTerrain();
      return new Response(JSON.stringify(answer), { status: 200 });
    });
    await refreshNearbyTerrain(place, { fetchImpl: as(slow) });
    expect(await getNearbyTerrain(place)).toBeDefined();
    expect(await getNearbyTerrain(point, true, false)).toBeUndefined();
  });

  it('a rounded search does not write back a point that is wiped in the meantime (wipe not awaited)', async () => {
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    await refreshNearbyTerrain(point, { fetchImpl: as(ok()), exact: true });
    let clearing: Promise<void> | undefined;
    const slow = vi.fn(async () => {
      clearing = clearExactTerrain();
      return new Response(JSON.stringify(answer), { status: 200 });
    });
    await refreshNearbyTerrain(place, { fetchImpl: as(slow) });
    await clearing;
    expect(await getNearbyTerrain(place)).toBeDefined();
    expect(await getNearbyTerrain(point, true, false)).toBeUndefined();
    expect(JSON.stringify(await MetaRepo.get('nearbyTerrain'))).not.toContain('52.1235');
  });

  it('two searches at once with a wipe in between: both rounded places stay, the point does not', async () => {
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    const second = { name: '', lat: 48.5, lon: 7.5 };
    await refreshNearbyTerrain(point, { fetchImpl: as(ok()), exact: true });
    let clearing: Promise<void> | undefined;
    const withClear = vi.fn(async () => {
      clearing = clearExactTerrain();
      return new Response(JSON.stringify(answer), { status: 200 });
    });
    await Promise.all([
      refreshNearbyTerrain(place, { fetchImpl: as(withClear) }),
      refreshNearbyTerrain(second, { fetchImpl: as(ok()) }),
    ]);
    await clearing;
    expect(await getNearbyTerrain(place)).toBeDefined();
    expect(await getNearbyTerrain(second)).toBeDefined();
    expect(await getNearbyTerrain(point, true, false)).toBeUndefined();
  });

  it('an exact search running during an unawaited wipe does not keep its point', async () => {
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    let clearing: Promise<void> | undefined;
    const slow = vi.fn(async () => {
      clearing = clearExactTerrain();
      return new Response(JSON.stringify(answer), { status: 200 });
    });
    expect(await refreshNearbyTerrain(point, { fetchImpl: as(slow), exact: true })).toBeDefined();
    await clearing;
    expect(await getNearbyTerrain(point, true, false)).toBeUndefined();
  });

  it('the key of an exact point rounds like the place that is kept', () => {
    for (const v of [52.12345, 52.123449999, 1.00005, -0.00005, 8.34565]) {
      const r = Math.round(v * 10_000) / 10_000;
      expect(terrainKey({ name: '', lat: v, lon: v }, true)).toBe(`${r.toFixed(4)},${r.toFixed(4)}`);
    }
  });

  it('keeps at most thirty places, with the setting at six', async () => {
    const at = (i: number) => ({ name: '', lat: 40 + i * 0.5, lon: 5 });
    for (let i = 0; i < 32; i++) await refreshNearbyTerrain(at(i), { fetchImpl: as(ok()), now: new Date(Date.UTC(2026, 10, 1, i)) });
    expect(TERRAIN_MAX_PLACES).toBe(30);
    expect(await getNearbyTerrain(at(1), false, false)).toBeUndefined();
    expect(await getNearbyTerrain(at(2), false, false)).toBeDefined();
    await SettingsRepo.set({ terrainKeepLong: false });
    await refreshNearbyTerrain(at(40), { fetchImpl: as(ok()), now: new Date(Date.UTC(2026, 10, 3)) });
    expect(Object.keys((await MetaRepo.get<Record<string, unknown>>('nearbyTerrain')) ?? {})).toHaveLength(TERRAIN_SHORT_PLACES);
  });

  it('does not keep the name and exact position, and never goes along in the backup', async () => {
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()) });
    await grantTerrainConsent();
    const stored = JSON.stringify(await getNearbyTerrain(place));
    expect(stored).not.toContain('Ergens');
    expect(stored).not.toContain('52.123456');
    // The reason of a failed fetch does not travel either.
    await refreshNearbyTerrain({ name: '', lat: 40, lon: 3 }, { fetchImpl: as(vi.fn(async () => new Response('{}', { status: 429 }))) });
    expect(await getTerrainFailure({ name: '', lat: 40, lon: 3 })).toBeDefined();
    const backup = JSON.stringify(await buildBackupEnvelope());
    expect(backup).not.toContain('nearbyTerrain');
    expect(backup).not.toContain('"source":"osm"');
  });

  it('the first question: without yes no permission, with yes it stays', async () => {
    expect(await hasTerrainConsent()).toBe(false);
    await grantTerrainConsent();
    expect(await hasTerrainConsent()).toBe(true);
  });
});

describe('the reason of a failed map and the two steps', () => {
  const status = (code: number) => vi.fn(async () => new Response('{}', { status: code }));

  it('keeps why the map did not come, per server, and clears that after a successful fetch', async () => {
    const now = new Date('2026-11-28T08:00:00.000Z');
    expect(await refreshNearbyTerrain(place, { fetchImpl: as(status(429)), now })).toBeUndefined();
    const failure = await getTerrainFailure(place);
    expect(failure?.tries.map((t) => [t.server, t.kind, t.status])).toEqual([['main', 'refused', 429], ['spare', 'refused', 429]]);
    // Saved on this device, also beyond memory (same key space as the cache, without a name).
    expect(JSON.stringify(await MetaRepo.get('nearbyTerrainFailure'))).not.toContain('Ergens');
    // After 30 s the question is allowed again.
    resetOverpassCooldown();
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()), now });
    expect(await getTerrainFailure(place)).toBeUndefined();
  });

  it('the first step asks no water and woods; Soort asks for them afterwards as a second step, without the hills again', async () => {
    const now = new Date('2026-11-28T08:00:00.000Z');
    const bodies: string[] = [];
    const scenery = { elements: [{ type: 'way', id: 9, center: { lat: 52.122, lon: 5.652 }, tags: { natural: 'water' } }] };
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      const body = decodeURIComponent(String(init.body));
      bodies.push(body);
      return new Response(JSON.stringify(body.includes('"natural"="water"') ? scenery : answer), { status: 200 });
    });
    const first = await refreshNearbyTerrain(place, { fetchImpl: as(f), now });
    expect(first?.scenery).toBeUndefined();
    expect(bodies[0]).not.toContain('"natural"="water"');
    const second = await refreshNearbyTerrain(place, { fetchImpl: as(f), now, needScenery: true });
    expect(second?.scenery).toBe(true);
    expect(second?.features.map((x) => x.kind).sort()).toEqual(['steps', 'water']);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toContain('"natural"="water"');
    expect(bodies[1]).not.toContain('"highway"');
  });

  it('if the second step fails, the hills stay, without water and woods', async () => {
    const now = new Date('2026-11-28T08:00:00.000Z');
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()), now });
    const t = await refreshNearbyTerrain(place, { fetchImpl: as(status(504)), now, needScenery: true });
    expect(t?.features.map((x) => x.kind)).toEqual(['steps']);
    expect(t?.scenery).toBeUndefined();
  });

  it('the main server refuses: the backup server fills the map and no reason is left behind', async () => {
    const f = vi.fn(async (u: string) => (String(u).startsWith(OVERPASS_SPARE_URL) ? new Response(JSON.stringify(answer), { status: 200 }) : new Response('{}', { status: 504 })));
    expect((await refreshNearbyTerrain(place, { fetchImpl: as(f) }))?.features).toHaveLength(1);
    expect(await getTerrainFailure(place)).toBeUndefined();
  });

  it('clears the reason around a starting point of your own together with that point', async () => {
    const exact = { name: '', lat: 51.43211, lon: 5.12345 };
    await refreshNearbyTerrain(exact, { fetchImpl: as(status(429)), exact: true });
    expect(await getTerrainFailure(exact, true)).toBeDefined();
    await clearExactTerrain();
    expect(await getTerrainFailure(exact, true)).toBeUndefined();
    expect(JSON.stringify(await MetaRepo.get('nearbyTerrainFailure') ?? {})).not.toContain('51.4321');
  });
});

// Each test starts without a 429 from an earlier test.
beforeEach(() => resetOverpassCooldown());

describe('fallback, keeping and fetching ahead', () => {
  const fail = () => vi.fn(async () => new Response('', { status: 504 }));
  const now = new Date('2026-11-29T08:00:00.000Z');

  it('new starting point 300 m beside a kept place, the map fails: the map of that place as an old map, measured again, not kept', async () => {
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()), now });
    const start = { name: '', lat: 52.1227, lon: 5.6544 };
    const got = await refreshNearbyTerrain(start, { fetchImpl: as(fail()), exact: true, now });
    expect(got?.stale).toBe(true);
    expect(got?.place).toEqual({ name: '', lat: 52.1227, lon: 5.6544 });
    expect(got?.features[0].distanceM).toBeLessThan(500);
    expect(await getNearbyTerrain(start, true, false)).toBeUndefined();
    // Offline or past the time limit the search reads the cache, so the nearby place counts too.
    expect((await getNearbyTerrain(start, true))?.stale).toBe(true);
    // Too far from the centre: the circle does not cover the point amply.
    expect(coveringTerrain({ a: (await getNearbyTerrain(place))! }, { name: '', lat: 52.145, lon: 5.65 })).toBeUndefined();
  });

  it('a map past its time that cannot be refreshed is stale; a fresh one is not', async () => {
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()), now });
    expect((await refreshNearbyTerrain(place, { fetchImpl: as(fail()), now }))?.stale).toBeUndefined();
    const later = new Date(now.getTime() + (TERRAIN_FETCH_DAYS + 1) * 86_400_000);
    expect((await refreshNearbyTerrain(place, { fetchImpl: as(fail()), now: later }))?.stale).toBe(true);
    expect((await getNearbyTerrain(place, false, false))?.stale).toBeUndefined();
  });

  it('with the setting off 30 days applies', async () => {
    await SettingsRepo.set({ terrainKeepLong: false });
    const f = ok();
    await refreshNearbyTerrain(place, { fetchImpl: as(f), now });
    await refreshNearbyTerrain(place, { fetchImpl: as(f), now: new Date(now.getTime() + (TERRAIN_SHORT_DAYS + 1) * 86_400_000) });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('fetching ahead: only after the permission, with the setting on, without a fresh map and after an error only the next day', async () => {
    const f = ok();
    expect(await prefetchPlaceTerrain(place, { fetchImpl: as(f), now })).toBe('skipped');
    await grantTerrainConsent();
    await SettingsRepo.set({ terrainPrefetch: false });
    expect(await prefetchPlaceTerrain(place, { fetchImpl: as(f), now })).toBe('skipped');
    expect(f).not.toHaveBeenCalled();
    await SettingsRepo.set({ terrainPrefetch: true });
    expect(await prefetchPlaceTerrain(place, { fetchImpl: as(f), now })).toBe('fetched');
    expect(await prefetchPlaceTerrain(place, { fetchImpl: as(f), now })).toBe('skipped');
    const other = { name: '', lat: 48.5, lon: 7.5 };
    const bad = fail();
    expect(await prefetchPlaceTerrain(other, { fetchImpl: as(bad), now })).toBe('failed');
    expect(await prefetchPlaceTerrain(other, { fetchImpl: as(bad), now: new Date(now.getTime() + 3_600_000) })).toBe('skipped');
    expect(bad).toHaveBeenCalledTimes(2);
  });

  it('fetching ahead after a 429: not a single request within 30 s', async () => {
    await grantTerrainConsent();
    const busy = vi.fn(async () => new Response('', { status: 429 }));
    await refreshNearbyTerrain(place, { fetchImpl: as(busy), now });
    const calls = busy.mock.calls.length;
    const f = ok();
    expect(await prefetchPlaceTerrain({ name: '', lat: 48.5, lon: 7.5 }, { fetchImpl: as(f), now })).toBe('skipped');
    expect(f).not.toHaveBeenCalled();
    expect(busy).toHaveBeenCalledTimes(calls);
    // Skipped is no failure: no reason saved, so after 30 s it may ask right away.
    expect(await getTerrainFailure({ name: '', lat: 48.5, lon: 7.5 })).toBeUndefined();
    const other = { name: '', lat: 47.5, lon: 7.5 };
    expect(await refreshNearbyTerrain(other, { fetchImpl: as(f), now })).toBeUndefined();
    expect(await getTerrainFailure(other)).toBeUndefined();
    resetOverpassCooldown();
    expect(await prefetchPlaceTerrain({ name: '', lat: 48.5, lon: 7.5 }, { fetchImpl: as(f), now })).toBe('fetched');
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { clearExactTerrain, coveringTerrain, getNearbyTerrain, getTerrainFailure, grantTerrainConsent, hasTerrainConsent, prefetchPlaceTerrain, refreshNearbyTerrain, terrainKey, TERRAIN_FETCH_DAYS, TERRAIN_MAX_PLACES, TERRAIN_SHORT_DAYS, TERRAIN_SHORT_PLACES } from './nearbyTerrain';
import { SettingsRepo } from './databaseSettings';
import { OVERPASS_SPARE_URL } from '../integrations/overpass';
import { resetOverpassCooldown } from '../integrations/overpass';

// Nagemaakte plekken en antwoorden: geen netwerk.
const place = { name: 'Ergens', lat: 52.123456, lon: 5.654321 };
const answer = { elements: [{ type: 'way', id: 2, center: { lat: 52.121, lon: 5.651 }, tags: { highway: 'steps' } }] };
const ok = () => vi.fn(async () => new Response(JSON.stringify(answer), { status: 200 }));
const as = (f: unknown) => f as typeof fetch;

beforeEach(async () => {
  await wipeAllData();
});

describe('heuvels in de buurt in de opslag', () => {
  it('bewaart per afgeronde plek en vraagt binnen dertig dagen niet opnieuw', async () => {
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

  it('een plek van voor water en bos wordt voor Soort eenmalig opnieuw gevraagd, daarna niet meer', async () => {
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

  it('houdt het oude resultaat bij een fout en zonder netwerk is er niets nieuws', async () => {
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()), now: new Date('2026-09-01T08:00:00.000Z') });
    const fail = vi.fn(async () => new Response('', { status: 500 }));
    expect(await refreshNearbyTerrain(place, { fetchImpl: as(fail), now: new Date('2026-11-08T08:00:00.000Z') })).toBeDefined();
    const other = { name: '', lat: 48.5, lon: 7.5 };
    expect(await refreshNearbyTerrain(other, { fetchImpl: as(fail) })).toBeUndefined();
  });

  it('een eigen startpunt (exact) heeft een eigen plek in de cache, naast de afgeronde plek', async () => {
    const f = ok();
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    const exact = await refreshNearbyTerrain(point, { fetchImpl: as(f), exact: true });
    expect(exact?.place).toEqual(point);
    expect(terrainKey(point, true)).toBe('52.1235,5.6543');
    expect(await getNearbyTerrain(point, true)).toEqual(exact);
    // De afgeronde plek is een andere sleutel: die is er nog niet.
    expect(await getNearbyTerrain(point, false, false)).toBeUndefined();
    await refreshNearbyTerrain(point, { fetchImpl: as(f), exact: true });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('wissen van de exacte plekken haalt het punt uit de cache en laat de afgeronde plek staan', async () => {
    const f = ok();
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    await refreshNearbyTerrain(point, { fetchImpl: as(f), exact: true });
    await refreshNearbyTerrain(place, { fetchImpl: as(f) });
    await clearExactTerrain();
    expect(await getNearbyTerrain(point, true, false)).toBeUndefined();
    expect(await getNearbyTerrain(place)).toBeDefined();
    expect(JSON.stringify(await MetaRepo.get('nearbyTerrain'))).not.toContain('52.1235');
  });

  it('wissen tijdens een lopende zoektocht: het gewiste punt komt niet terug', async () => {
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    const other = { name: '', lat: 51.4321, lon: 4.1234 };
    await refreshNearbyTerrain(other, { fetchImpl: as(ok()), exact: true });
    // Het antwoord komt pas als het startpunt intussen gewist is.
    const slow = vi.fn(async () => {
      await clearExactTerrain();
      return new Response(JSON.stringify(answer), { status: 200 });
    });
    expect(await refreshNearbyTerrain(point, { fetchImpl: as(slow), exact: true })).toBeDefined();
    expect(await getNearbyTerrain(point, true, false)).toBeUndefined();
    // Ook een ander gewist punt komt niet terug via de oude lezing.
    expect(await getNearbyTerrain(other, true, false)).toBeUndefined();
    expect(JSON.stringify(await MetaRepo.get('nearbyTerrain'))).not.toMatch(/52\.1235|51\.4321/);
  });

  it('een zoektocht die faalt na het wissen schrijft niets terug', async () => {
    const point = { name: '', lat: 52.1235, lon: 5.6543 };
    const failAfterClear = vi.fn(async () => {
      await clearExactTerrain();
      return new Response('', { status: 500 });
    });
    expect(await refreshNearbyTerrain(point, { fetchImpl: as(failAfterClear), exact: true })).toBeUndefined();
    expect(await getNearbyTerrain(point, true, false)).toBeUndefined();
  });

  it('een afgeronde plek wordt gewoon bewaard, ook als intussen de exacte punten gewist worden', async () => {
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

  it('een afgeronde zoektocht schrijft een punt dat intussen gewist wordt niet terug (wis niet afgewacht)', async () => {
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

  it('twee zoektochten tegelijk met een wis ertussen: beide afgeronde plekken blijven, het punt niet', async () => {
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

  it('een exacte zoektocht die loopt tijdens een niet afgewachte wis bewaart zijn punt niet', async () => {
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

  it('de sleutel van een exact punt rondt zoals de plek die bewaard wordt', () => {
    for (const v of [52.12345, 52.123449999, 1.00005, -0.00005, 8.34565]) {
      const r = Math.round(v * 10_000) / 10_000;
      expect(terrainKey({ name: '', lat: v, lon: v }, true)).toBe(`${r.toFixed(4)},${r.toFixed(4)}`);
    }
  });

  it('bewaart hoogstens dertig plekken, met de instelling uit zes', async () => {
    const at = (i: number) => ({ name: '', lat: 40 + i * 0.5, lon: 5 });
    for (let i = 0; i < 32; i++) await refreshNearbyTerrain(at(i), { fetchImpl: as(ok()), now: new Date(Date.UTC(2026, 10, 1, i)) });
    expect(TERRAIN_MAX_PLACES).toBe(30);
    expect(await getNearbyTerrain(at(1), false, false)).toBeUndefined();
    expect(await getNearbyTerrain(at(2), false, false)).toBeDefined();
    await SettingsRepo.set({ terrainKeepLong: false });
    await refreshNearbyTerrain(at(40), { fetchImpl: as(ok()), now: new Date(Date.UTC(2026, 10, 3)) });
    expect(Object.keys((await MetaRepo.get<Record<string, unknown>>('nearbyTerrain')) ?? {})).toHaveLength(TERRAIN_SHORT_PLACES);
  });

  it('bewaart de naam en exacte positie niet, en gaat nooit mee in de back-up', async () => {
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()) });
    await grantTerrainConsent();
    const stored = JSON.stringify(await getNearbyTerrain(place));
    expect(stored).not.toContain('Ergens');
    expect(stored).not.toContain('52.123456');
    // Ook de reden van een mislukte ophaling (I-172) gaat niet mee.
    await refreshNearbyTerrain({ name: '', lat: 40, lon: 3 }, { fetchImpl: as(vi.fn(async () => new Response('{}', { status: 429 }))) });
    expect(await getTerrainFailure({ name: '', lat: 40, lon: 3 })).toBeDefined();
    const backup = JSON.stringify(await buildBackupEnvelope());
    expect(backup).not.toContain('nearbyTerrain');
    expect(backup).not.toContain('"source":"osm"');
  });

  it('de eerste vraag: zonder ja geen toestemming, met ja blijft hij staan', async () => {
    expect(await hasTerrainConsent()).toBe(false);
    await grantTerrainConsent();
    expect(await hasTerrainConsent()).toBe(true);
  });
});

describe('de reden van een mislukte kaart en de twee stappen (I-172)', () => {
  const status = (code: number) => vi.fn(async () => new Response('{}', { status: code }));

  it('bewaart waarom de kaart niet kwam, per server, en wist dat na een gelukte ophaling', async () => {
    const now = new Date('2026-11-28T08:00:00.000Z');
    expect(await refreshNearbyTerrain(place, { fetchImpl: as(status(429)), now })).toBeUndefined();
    const failure = await getTerrainFailure(place);
    expect(failure?.tries.map((t) => [t.server, t.kind, t.status])).toEqual([['main', 'refused', 429], ['spare', 'refused', 429]]);
    // Bewaard op dit toestel, ook na het geheugen (zelfde sleutelruimte als de cache, zonder naam).
    expect(JSON.stringify(await MetaRepo.get('nearbyTerrainFailure'))).not.toContain('Ergens');
    // Na 30 s mag de vraag weer (I-219).
    resetOverpassCooldown();
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()), now });
    expect(await getTerrainFailure(place)).toBeUndefined();
  });

  it('de eerste stap vraagt geen water en bos; Soort vraagt ze daarna als tweede stap, zonder de heuvels opnieuw', async () => {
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

  it('lukt de tweede stap niet, dan blijven de heuvels staan, zonder water en bos', async () => {
    const now = new Date('2026-11-28T08:00:00.000Z');
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()), now });
    const t = await refreshNearbyTerrain(place, { fetchImpl: as(status(504)), now, needScenery: true });
    expect(t?.features.map((x) => x.kind)).toEqual(['steps']);
    expect(t?.scenery).toBeUndefined();
  });

  it('de hoofdserver weigert: de reserve vult de kaart en er blijft geen reden achter', async () => {
    const f = vi.fn(async (u: string) => (String(u).startsWith(OVERPASS_SPARE_URL) ? new Response(JSON.stringify(answer), { status: 200 }) : new Response('{}', { status: 504 })));
    expect((await refreshNearbyTerrain(place, { fetchImpl: as(f) }))?.features).toHaveLength(1);
    expect(await getTerrainFailure(place)).toBeUndefined();
  });

  it('wist de reden rond een eigen startpunt samen met dat punt', async () => {
    const exact = { name: '', lat: 51.43211, lon: 5.12345 };
    await refreshNearbyTerrain(exact, { fetchImpl: as(status(429)), exact: true });
    expect(await getTerrainFailure(exact, true)).toBeDefined();
    await clearExactTerrain();
    expect(await getTerrainFailure(exact, true)).toBeUndefined();
    expect(JSON.stringify(await MetaRepo.get('nearbyTerrainFailure') ?? {})).not.toContain('51.4321');
  });
});

// Elke test begint zonder 429 van een eerdere test (I-219).
beforeEach(() => resetOverpassCooldown());

describe('I-219: terugval, bewaren en vooraf ophalen', () => {
  const fail = () => vi.fn(async () => new Response('', { status: 504 }));
  const now = new Date('2026-11-29T08:00:00.000Z');

  it('nieuw startpunt 300 m naast een bewaarde plek, de kaart faalt: de kaart van die plek als oude kaart, opnieuw gemeten, niet bewaard', async () => {
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()), now });
    const start = { name: '', lat: 52.1227, lon: 5.6544 };
    const got = await refreshNearbyTerrain(start, { fetchImpl: as(fail()), exact: true, now });
    expect(got?.stale).toBe(true);
    expect(got?.place).toEqual({ name: '', lat: 52.1227, lon: 5.6544 });
    expect(got?.features[0].distanceM).toBeLessThan(500);
    expect(await getNearbyTerrain(start, true, false)).toBeUndefined();
    // Zonder netwerk of na de tijdgrens leest de zoektocht de cache: ook dan de plek vlakbij.
    expect((await getNearbyTerrain(start, true))?.stale).toBe(true);
    // Te ver van het midden: de cirkel dekt het punt niet ruim genoeg.
    expect(coveringTerrain({ a: (await getNearbyTerrain(place))! }, { name: '', lat: 52.145, lon: 5.65 })).toBeUndefined();
  });

  it('een kaart over zijn tijd die niet ververst kan worden, is stale; vers niet', async () => {
    await refreshNearbyTerrain(place, { fetchImpl: as(ok()), now });
    expect((await refreshNearbyTerrain(place, { fetchImpl: as(fail()), now }))?.stale).toBeUndefined();
    const later = new Date(now.getTime() + (TERRAIN_FETCH_DAYS + 1) * 86_400_000);
    expect((await refreshNearbyTerrain(place, { fetchImpl: as(fail()), now: later }))?.stale).toBe(true);
    expect((await getNearbyTerrain(place, false, false))?.stale).toBeUndefined();
  });

  it('met de instelling uit geldt 30 dagen', async () => {
    await SettingsRepo.set({ terrainKeepLong: false });
    const f = ok();
    await refreshNearbyTerrain(place, { fetchImpl: as(f), now });
    await refreshNearbyTerrain(place, { fetchImpl: as(f), now: new Date(now.getTime() + (TERRAIN_SHORT_DAYS + 1) * 86_400_000) });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('vooraf ophalen: alleen na de toestemming, met de instelling aan, zonder verse kaart en na een fout pas de dag erna', async () => {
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

  it('vooraf ophalen na een 429: geen enkele vraag binnen 30 s', async () => {
    await grantTerrainConsent();
    const busy = vi.fn(async () => new Response('', { status: 429 }));
    await refreshNearbyTerrain(place, { fetchImpl: as(busy), now });
    const calls = busy.mock.calls.length;
    const f = ok();
    expect(await prefetchPlaceTerrain({ name: '', lat: 48.5, lon: 7.5 }, { fetchImpl: as(f), now })).toBe('skipped');
    expect(f).not.toHaveBeenCalled();
    expect(busy).toHaveBeenCalledTimes(calls);
    // Overgeslagen is geen fout: geen reden bewaard, dus na de 30 s mag hij meteen.
    expect(await getTerrainFailure({ name: '', lat: 48.5, lon: 7.5 })).toBeUndefined();
    const other = { name: '', lat: 47.5, lon: 7.5 };
    expect(await refreshNearbyTerrain(other, { fetchImpl: as(f), now })).toBeUndefined();
    expect(await getTerrainFailure(other)).toBeUndefined();
    resetOverpassCooldown();
    expect(await prefetchPlaceTerrain({ name: '', lat: 48.5, lon: 7.5 }, { fetchImpl: as(f), now })).toBe('fetched');
  });
});

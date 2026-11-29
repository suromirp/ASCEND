import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_RADIUS_M, OVERPASS_QUERY_TIMEOUT_S, OVERPASS_SPARE_URL, OVERPASS_URL, OVERPASS_TIMEOUT_MS, distanceMeters, elevationUrl, fetchNearbyTerrain, fetchNearbyTerrainResult, fetchScenery, adventureQuery, mapAdventure, fetchAdventurePlaces, mapElevation, mapOverpass, overpassQuery, sceneryQuery } from './overpass';
import { resetOverpassCooldown } from './overpass';

// Nagemaakte plek en antwoorden: geen netwerk, geen echte plaats.
const place = { name: 'Ergens', lat: 52.123456, lon: 5.654321 };
const rounded = { name: '', lat: 52.12, lon: 5.65 };

const answer = {
  elements: [
    { type: 'node', id: 1, lat: 52.13, lon: 5.65, tags: { natural: 'hill' } },
    { type: 'way', id: 2, center: { lat: 52.121, lon: 5.651 }, tags: { highway: 'steps' } },
    { type: 'way', id: 3, center: { lat: 52.125, lon: 5.66 }, tags: { highway: 'path', surface: 'dirt' } },
    { type: 'way', id: 4, center: { lat: 52.122, lon: 5.652 }, tags: { leisure: 'track', sport: 'athletics' } },
    { type: 'node', id: 5, lat: 52.3, lon: 5.9, tags: { natural: 'hill' } }, // buiten de straal
    { type: 'node', id: 6, tags: { natural: 'hill' } }, // zonder positie
    { type: 'node', id: 7, lat: 52.121, lon: 5.651, tags: { amenity: 'bench' } }, // geen soort van ons
  ],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('de Overpass-vraag', () => {
  it('stuurt alleen een afgeronde plek mee, nooit de exacte positie of de naam', () => {
    const q = overpassQuery(place);
    expect(q).toContain('52.12,5.65');
    expect(q).not.toContain('52.123456');
    expect(q).not.toContain('5.654321');
    expect(q).not.toContain('Ergens');
    expect(q).toContain(`around:${DEFAULT_RADIUS_M}`);
  });

  it('met exact (het eigen startpunt van een lus) ligt het zoekgebied om het punt zelf, op vier decimalen', () => {
    const q = overpassQuery(place, DEFAULT_RADIUS_M, true);
    expect(q).toContain('52.1235,5.6543');
    expect(q).not.toContain('52.123456');
    expect(q).not.toContain('Ergens');
  });

  it('de hoogte-aanroep krijgt ook alleen afgeronde of kaartpunten', () => {
    expect(elevationUrl([{ lat: 52.12, lon: 5.65 }, { lat: 52.13, lon: 5.65 }])).toBe('https://api.open-meteo.com/v1/elevation?latitude=52.12,52.13&longitude=5.65,5.65');
  });
});

describe('mapOverpass', () => {
  it('maakt van een antwoord soorten met een afstand, dichtstbijzijnde eerst', () => {
    const f = mapOverpass(answer, rounded);
    expect(f.map((x) => x.kind)).toEqual(['steps', 'track', 'dirt_path', 'hill']);
    expect(f[0].distanceM).toBeLessThan(f[1].distanceM + 1);
    expect(f.every((x) => x.distanceM <= DEFAULT_RADIUS_M * 1.1)).toBe(true);
  });

  it('kent water en bos, uit dezelfde vraag, voor Andere lus Soort', () => {
    const f = mapOverpass({ elements: [
      { type: 'way', id: 11, center: { lat: 52.121, lon: 5.651 }, tags: { natural: 'water' } },
      { type: 'way', id: 12, center: { lat: 52.122, lon: 5.652 }, tags: { waterway: 'canal' } },
      { type: 'way', id: 13, center: { lat: 52.123, lon: 5.653 }, tags: { landuse: 'forest' } },
      { type: 'way', id: 14, center: { lat: 52.124, lon: 5.654 }, tags: { leisure: 'park' } },
    ] }, rounded);
    expect(f.map((x) => x.kind).sort()).toEqual(['water', 'water', 'wood', 'wood']);
    // I-172: water en bos in een eigen, tweede vraag; de eerste vraag (voor de lussen) wacht er niet op.
    const q = overpassQuery({ name: '', lat: 52.12, lon: 5.65 });
    expect(q).not.toContain('"natural"="water"');
    expect(q).not.toContain('"landuse"="forest"');
    const s = sceneryQuery({ name: '', lat: 52.12, lon: 5.65 });
    expect(s).toContain('"natural"="water"');
    expect(s).toContain('"landuse"="forest"');
    expect(s).not.toContain('"highway"');
    expect(q.match(/\[out:json\]/g)).toHaveLength(1);
  });

  it('onze tijdgrens per server ligt boven de tijdgrens van de vraag zelf', () => {
    expect(overpassQuery(rounded)).toContain(`[timeout:${OVERPASS_QUERY_TIMEOUT_S}]`);
    expect(OVERPASS_TIMEOUT_MS).toBeGreaterThan(OVERPASS_QUERY_TIMEOUT_S * 1000);
  });

  it('een leeg antwoord is een lege lijst, een kapot antwoord een fout', () => {
    expect(mapOverpass({ elements: [] }, rounded)).toEqual([]);
    expect(() => mapOverpass({ remark: 'te druk' }, rounded)).toThrow();
    expect(() => mapOverpass(null, rounded)).toThrow();
  });

  it('afstand klopt ongeveer: 0,01 graad breedte is ruim een kilometer', () => {
    const d = distanceMeters(52.12, 5.65, 52.13, 5.65);
    expect(d).toBeGreaterThan(1100);
    expect(d).toBeLessThan(1120);
  });
});

describe('mapElevation', () => {
  it('geeft de hoogtes of niets als het aantal of de getallen niet kloppen', () => {
    expect(mapElevation({ elevation: [3, 60] }, 2)).toEqual([3, 60]);
    expect(mapElevation({ elevation: [3] }, 2)).toBeUndefined();
    expect(mapElevation({ elevation: [3, 'x'] }, 2)).toBeUndefined();
    expect(mapElevation({}, 2)).toBeUndefined();
  });
});

describe('fetchNearbyTerrain', () => {
  const route = (overpass: () => Promise<Response>, elevation: () => Promise<Response>) =>
    vi.fn(async (url: string | URL | Request) => (String(url).startsWith(OVERPASS_URL) ? overpass() : elevation()));

  it('zoekt, vraagt de hoogtes en geeft het hoogteverschil met de plek', async () => {
    const f = route(async () => json(answer), async () => json({ elevation: [10, 70] }));
    const t = await fetchNearbyTerrain(place, { fetchImpl: f as unknown as typeof fetch, now: new Date('2026-11-08T10:00:00.000Z') });
    expect(t?.source).toBe('osm');
    expect(t?.place).toEqual(rounded);
    expect(t?.features.find((x) => x.kind === 'hill')?.heightM).toBe(60);
    // Overpass kreeg een POST zonder exacte positie.
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect(String(init.body)).not.toContain('52.123456');
    expect(JSON.stringify(t)).not.toContain('Ergens');
  });

  it('met exact: afstand en hoogteverschil tellen vanaf het punt zelf, niet vanaf de afgeronde plek', async () => {
    const f = route(async () => json(answer), async () => json({ elevation: [40, 70] }));
    const t = await fetchNearbyTerrain(place, { fetchImpl: f as unknown as typeof fetch, exact: true });
    expect(t?.place).toEqual({ name: '', lat: 52.1235, lon: 5.6543 });
    const hill = t?.features.find((x) => x.kind === 'hill');
    expect(hill?.heightM).toBe(30);
    expect(hill?.distanceM).toBe(distanceMeters(52.1235, 5.6543, 52.13, 5.65));
    // De hoogte van het punt zelf is de eerste in de hoogte-aanroep.
    expect(String(f.mock.calls[1][0])).toContain('latitude=52.1235,');
  });

  it('een mislukte hoogte laat de heuvel staan zonder maat', async () => {
    const f = route(async () => json(answer), async () => json({}, 500));
    const t = await fetchNearbyTerrain(place, { fetchImpl: f as unknown as typeof fetch });
    expect(t?.features.find((x) => x.kind === 'hill')).toBeDefined();
    expect(t?.features.find((x) => x.kind === 'hill')?.heightM).toBeUndefined();
  });

  it('leeg: er ligt niets in de buurt is een echt antwoord, zonder hoogte-aanroep', async () => {
    const f = route(async () => json({ elements: [] }), async () => json({ elevation: [] }));
    const t = await fetchNearbyTerrain(place, { fetchImpl: f as unknown as typeof fetch });
    expect(t?.features).toEqual([]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('zwijgt bij een fout, een storing, geen netwerk en een kapot antwoord', async () => {
    expect(await fetchNearbyTerrain(place, { fetchImpl: vi.fn(async () => json({}, 429)) as unknown as typeof fetch })).toBeUndefined();
    expect(await fetchNearbyTerrain(place, { fetchImpl: vi.fn(async () => json({}, 504)) as unknown as typeof fetch })).toBeUndefined();
    expect(await fetchNearbyTerrain(place, { fetchImpl: vi.fn(async () => { throw new TypeError('offline'); }) as unknown as typeof fetch })).toBeUndefined();
    expect(await fetchNearbyTerrain(place, { fetchImpl: vi.fn(async () => json({ remark: 'x' })) as unknown as typeof fetch })).toBeUndefined();
  });

  it('breekt af na de tijdgrens als er niets terugkomt', async () => {
    vi.useFakeTimers();
    try {
      const hanging = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_res, rej) => {
        init.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
      }));
      const pending = fetchNearbyTerrainResult(place, { fetchImpl: hanging as unknown as typeof fetch });
      // Hoofdserver en reserve, elk met zijn eigen grens.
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

describe('de reden en de reserveserver (I-172)', () => {
  const as = (f: unknown) => f as typeof fetch;
  const byServer = (main: () => Promise<Response>, spare: () => Promise<Response>, elevation = async () => json({ elevation: [10, 70] })) =>
    vi.fn(async (url: string | URL | Request) => (String(url).startsWith(OVERPASS_URL) ? main() : String(url).startsWith(OVERPASS_SPARE_URL) ? spare() : elevation()));

  it('de hoofdserver weigert met 429: de reserve antwoordt en de kaart is er', async () => {
    const f = byServer(async () => json({}, 429), async () => json(answer));
    const r = await fetchNearbyTerrainResult(place, { fetchImpl: as(f) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.server).toBe('spare');
    expect(r.value.features.find((x) => x.kind === 'hill')?.heightM).toBe(60);
    // De reserve kreeg dezelfde vraag, ook zonder exacte positie.
    const spareCall = f.mock.calls.find(([u]) => String(u).startsWith(OVERPASS_SPARE_URL)) as unknown as [string, RequestInit];
    expect(String(spareCall[1].body)).not.toContain('52.123456');
  });

  it('de hoofdserver antwoordt: de reserve wordt niet gevraagd', async () => {
    const f = byServer(async () => json(answer), async () => json(answer));
    await fetchNearbyTerrainResult(place, { fetchImpl: as(f) });
    expect(f.mock.calls.some(([u]) => String(u).startsWith(OVERPASS_SPARE_URL))).toBe(false);
  });

  it('beide falen: de reden per server, met status', async () => {
    const r = await fetchNearbyTerrainResult(place, { fetchImpl: as(byServer(async () => json({}, 504), async () => { throw new TypeError('Failed to fetch'); })) });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.failure.tries.map(({ server, kind, status }) => ({ server, kind, status }))).toEqual([
      { server: 'main', kind: 'refused', status: 504 },
      { server: 'spare', kind: 'network', status: undefined },
    ]);
  });

  it('een onleesbaar antwoord en een server die zelf zegt dat zijn tijd op was', async () => {
    const r = await fetchNearbyTerrainResult(place, { fetchImpl: as(byServer(async () => new Response('<html>druk</html>', { status: 200 }), async () => json({ elements: [], remark: 'runtime error: Query timed out in "query" at line 1 after 10 seconds.' }))) });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.failure.tries.map((t) => t.kind)).toEqual(['unreadable', 'timeout']);
  });

  it('een lege lijst met een remark is geen "er ligt niets": dat is een fout', async () => {
    expect(await fetchNearbyTerrain(place, { fetchImpl: as(vi.fn(async () => json({ elements: [], remark: 'runtime error: out of memory' }))) })).toBeUndefined();
  });

  it('zonder netwerk op de telefoon: geen poging bij de reserve', async () => {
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

  it('de tweede stap geeft alleen water en bos', async () => {
    const mixed = { elements: [
      { type: 'way', id: 11, center: { lat: 52.121, lon: 5.651 }, tags: { natural: 'water' } },
      { type: 'way', id: 13, center: { lat: 52.123, lon: 5.653 }, tags: { leisure: 'park' } },
      { type: 'way', id: 2, center: { lat: 52.121, lon: 5.651 }, tags: { highway: 'steps' } },
    ] };
    const r = await fetchScenery(place, { fetchImpl: as(vi.fn(async () => json(mixed))) });
    expect(r.ok && r.value.map((f) => f.kind).sort()).toEqual(['water', 'wood']);
  });
});

describe('avontuurlijke plekken (I-216)', () => {
  const as = (f: unknown) => f as typeof fetch;
  const found = { elements: [
    { type: 'node', id: 21, lat: 52.2, lon: 5.7, tags: { natural: 'peak', name: ' Hoge Kop ' } },
    { type: 'way', id: 22, center: { lat: 52.15, lon: 5.68 }, tags: { leisure: 'nature_reserve', name: 'Het Veld' } },
    { type: 'relation', id: 23, center: { lat: 52.3, lon: 5.9 }, tags: { boundary: 'national_park', leisure: 'nature_reserve', name: 'Groot Park' } },
    { type: 'node', id: 24, lat: 52.13, lon: 5.66, tags: { tourism: 'viewpoint' } }, // zonder naam
    { type: 'node', id: 25, lat: 53.5, lon: 7.0, tags: { natural: 'peak', name: 'Te ver' } },
    { type: 'node', id: 26, lat: 52.14, lon: 5.67, tags: { amenity: 'bench', name: 'Bank' } },
  ] };

  it('de vraag: alleen de afgeronde plek, alleen benoemde plekken, begrensd', () => {
    const q = adventureQuery(rounded, 25_000);
    expect(q).toContain('52.12,5.65');
    expect(q).toContain('around:25000');
    expect(q).toContain('[timeout:20]');
    expect(q).toContain('out center tags 300');
    expect(q.match(/\["name"\]/g)?.length).toBe(5);
  });

  it('het antwoord: soort, naam, afstand; zonder naam, te ver of geen soort valt weg', () => {
    const got = mapAdventure(found, rounded, 25_000);
    expect(got.map((p) => [p.kind, p.name])).toEqual([['reserve', 'Het Veld'], ['peak', 'Hoge Kop'], ['park', 'Groot Park']]);
    expect(got[0].distanceM).toBeLessThan(got[1].distanceM);
    expect(() => mapAdventure({ remark: 'x' }, rounded, 25_000)).toThrow();
  });

  it('stuurt nooit de exacte start of de naam; bij een fout één keer de reserve', async () => {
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

  it('beide servers weg: een reden, geen lijst', async () => {
    const r = await fetchAdventurePlaces(place, 25_000, { fetchImpl: as(vi.fn(async () => json({}, 429))) });
    expect(r.ok).toBe(false);
  });
});

// Elke test begint zonder 429 van een eerdere test (I-219).
beforeEach(() => resetOverpassCooldown());

describe('I-219: een lichtere vraag en 30 s na een 429', () => {
  const where = { name: '', lat: 52.12, lon: 5.65 };
  it('maxsize 32 MiB, alleen vaste waarden vooraan, van de velden alleen sports_ground', () => {
    for (const q of [overpassQuery(where), sceneryQuery(where)]) expect(q).toContain('[maxsize:33554432]');
    const q = overpassQuery(where);
    expect(q).not.toMatch(/\["(natural|highway|leisure)"~/);
    expect(q).toContain('nwr["natural"="hill"]');
    expect(q).toContain('nwr["natural"="peak"]');
    expect(q).toContain('way["highway"="footway"]["surface"~');
    expect(q).toContain('nwr["leisure"="sports_ground"]');
    expect(q).not.toContain('pitch');
  });

  it('na een 429 van de hoofdserver vraagt een nieuwe poging binnen 30 s alleen de reserve, daarna weer beide', async () => {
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

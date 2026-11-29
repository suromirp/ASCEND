// ASCEND: Overpass-adapter (OpenStreetMap). Zoekt rond een plek heuvels, trappen, onverharde paden,
// sportvelden en een atletiekbaan, en vraagt de hoogte bij Open-Meteo om het hoogteverschil te
// kennen. Zonder sleutel, zonder account, rechtstreeks vanaf de telefoon.
//
// Standaard gaat alleen een plek afgerond op twee decimalen (ongeveer een kilometer) de deur uit.
// Met `exact` (het eigen startpunt van een lus, besluit 2026-11-11-route-verfijnen.md) gaat het punt
// op vier decimalen: dan liggen het zoekgebied en de hoogte waarmee heuvels vergeleken worden om
// het startpunt zelf. Nooit een naam van de gebruiker. De adapter gooit nooit.
//
// I-172 (besluit 2026-11-28-kaart-van-de-omgeving.md): twee stappen. Eerst alleen hellingen, trappen, paden en
// velden (de vraag voor de lussen); water en bos pas als Andere lus, Soort erom vraagt (`fetchScenery`). Elke
// stap probeert eerst de hoofdserver en bij elke fout één keer de reserveserver; lukt geen van beide, dan komt de
// reden terug (soort, status, duur), nooit een stille `undefined`. Onze grens per server ligt boven de
// `[timeout:..]` van de vraag zelf, zodat de server zijn eigen fout kan geven.
//   POST https://overpass-api.de/api/interpreter            (body: data=<query>)
//   POST https://overpass.private.coffee/api/interpreter    (reserve, zelfde vraag)
//   GET  https://api.open-meteo.com/v1/elevation?latitude=a,b&longitude=c,d
// Kaartgegevens van OpenStreetMap, licentie ODbL (https://www.openstreetmap.org/copyright), op beide servers.

import type { NearbyTerrain, TerrainFailure, TerrainFeature, TerrainKind, TerrainServerFailure } from '../models/nearbyTerrain';
import type { WeatherPlace } from '../models/weather';
import { roundCoordinate } from './openMeteo';
import type { AdventureCandidate, AdventureKind } from '../engine/adventurePlaces';

export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
export const OVERPASS_SPARE_URL = 'https://overpass.private.coffee/api/interpreter';
export const OVERPASS_SERVERS: { server: TerrainServerFailure['server']; url: string }[] = [
  { server: 'main', url: OVERPASS_URL },
  { server: 'spare', url: OVERPASS_SPARE_URL },
];
export const ELEVATION_URL = 'https://api.open-meteo.com/v1/elevation';
export const OSM_COPYRIGHT = 'https://www.openstreetmap.org/copyright';
export const DEFAULT_RADIUS_M = 3000;
// De vraag zegt zelf [timeout:10]; wij wachten per server iets langer, zodat de server zijn eigen fout kan geven.
export const OVERPASS_QUERY_TIMEOUT_S = 10;
export const OVERPASS_TIMEOUT_MS = 13_000;
export const ELEVATION_TIMEOUT_MS = 8_000;
// Zoveel heuvels krijgen een hoogte; de dichtstbijzijnde eerst.
export const MAX_HILLS_WITH_HEIGHT = 12;
const MAX_PER_KIND = 8;
const UNPAVED = '^(dirt|ground|earth|grass|gravel|fine_gravel|compacted|unpaved|sand)$';

export interface OverpassOptions {
  fetchImpl?: typeof fetch;
  radiusM?: number;
  now?: Date;
  // Zoek om het punt zelf (vier decimalen) in plaats van om de afgeronde plek.
  exact?: boolean;
  // Een poging zonder tik van de gebruiker (vooraf ophalen bij een bewaarde plek): na een 429 van een server binnen
  // OVERPASS_COOLDOWN_MS gaat er dan helemaal geen vraag uit (I-219).
  automatic?: boolean;
}

const r4 = (v: number) => Math.round(v * 10_000) / 10_000;
const centre = (value: number, exact?: boolean) => (exact ? r4(value) : roundCoordinate(value));

const aroundOf = (place: WeatherPlace, radiusM: number, exact: boolean) => `(around:${Math.round(radiusM)},${centre(place.lat, exact)},${centre(place.lon, exact)})`;

// Hoeveel geheugen de vraag hoogstens vraagt (32 MiB in plaats van de standaard 512 MiB): de server rekent vooraf
// met timeout en maxsize en neemt een lichte vraag eerder aan (I-219, onderzoek Kaart van de omgeving betrouwbaar).
export const OVERPASS_MAXSIZE = 33_554_432;
const PATH_KINDS = ['path', 'track', 'footway'] as const;

// De eerste stap: alleen wat de lussen nodig hebben (hellingen, trappen, onverharde paden, baan en velden). Elke regel
// begint met een vaste waarde (`=`), die de server in zijn index opzoekt; alleen de ondergrond van een pad is een
// lijst. Van de velden alleen `sports_ground`: losse speelvelden (`pitch`) zijn in de stad het grootste deel van het
// antwoord en de lussen hebben er weinig aan.
export function overpassQuery(place: WeatherPlace, radiusM = DEFAULT_RADIUS_M, exact = false): string {
  const at = aroundOf(place, radiusM, exact);
  return [
    `[out:json][timeout:${OVERPASS_QUERY_TIMEOUT_S}][maxsize:${OVERPASS_MAXSIZE}];(`,
    `nwr["natural"="hill"]${at};`,
    `nwr["natural"="peak"]${at};`,
    `way["highway"]["incline"]${at};`,
    `way["highway"="steps"]${at};`,
    ...PATH_KINDS.map((k) => `way["highway"="${k}"]["surface"~"${UNPAVED}"]${at};`),
    `nwr["leisure"="track"]["sport"~"athletics|running"]${at};`,
    `nwr["leisure"="sports_ground"]${at};`,
    ');out center tags 300;',
  ].join('');
}

// De tweede stap, alleen voor Andere lus, Soort: water en bos of groen, een eigen vraag zodat de heuvels er niet op wachten.
export function sceneryQuery(place: WeatherPlace, radiusM = DEFAULT_RADIUS_M, exact = false): string {
  const at = aroundOf(place, radiusM, exact);
  return [
    `[out:json][timeout:${OVERPASS_QUERY_TIMEOUT_S}][maxsize:${OVERPASS_MAXSIZE}];(`,
    `nwr["natural"="water"]${at};`,
    `way["waterway"~"^(river|canal)$"]${at};`,
    `nwr["landuse"="forest"]${at};`,
    `nwr["natural"="wood"]${at};`,
    `nwr["leisure"~"^(park|nature_reserve)$"]${at};`,
    ');out center tags 200;',
  ].join('');
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

// Hemelsbreed, in meters (haversine).
export function distanceMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

function kindOf(tags: Record<string, unknown>): TerrainKind | undefined {
  const t = (k: string) => (typeof tags[k] === 'string' ? (tags[k] as string) : '');
  if (t('natural') === 'hill' || t('natural') === 'peak') return 'hill';
  if (t('leisure') === 'track' && /athletics|running/.test(t('sport'))) return 'track';
  if (t('highway') === 'steps') return 'steps';
  if (t('highway') && t('incline')) return 'hill';
  if (t('leisure') === 'pitch' || t('leisure') === 'sports_ground') return 'sports_ground';
  if (t('natural') === 'water' || /^(river|canal)$/.test(t('waterway'))) return 'water';
  if (t('landuse') === 'forest' || t('natural') === 'wood' || t('leisure') === 'park' || t('leisure') === 'nature_reserve') return 'wood';
  if (t('highway') && new RegExp(UNPAVED).test(t('surface'))) return 'dirt_path';
  return undefined;
}

// Zet een Overpass-antwoord om in dingen met een afstand. Elementen zonder positie of soort
// vallen weg; per soort blijven de dichtstbijzijnde over. Gooit bij een antwoord zonder lijst.
export function mapOverpass(raw: unknown, place: WeatherPlace, radiusM = DEFAULT_RADIUS_M, exact = false): TerrainFeature[] {
  const elements = (raw as { elements?: unknown } | null)?.elements;
  if (!Array.isArray(elements)) throw new Error('response');
  const lat0 = centre(place.lat, exact);
  const lon0 = centre(place.lon, exact);
  const out: TerrainFeature[] = [];
  for (const el of elements as Record<string, unknown>[]) {
    const tags = (el?.tags ?? {}) as Record<string, unknown>;
    const kind = kindOf(tags);
    const center = (el?.center ?? {}) as Record<string, unknown>;
    const lat = num(el?.lat) ?? num(center.lat);
    const lon = num(el?.lon) ?? num(center.lon);
    if (!kind || lat === undefined || lon === undefined) continue;
    const distanceM = distanceMeters(lat0, lon0, lat, lon);
    if (distanceM > radiusM * 1.1) continue;
    out.push({ kind, lat: r4(lat), lon: r4(lon), distanceM });
  }
  out.sort((a, b) => a.distanceM - b.distanceM);
  const count: Partial<Record<TerrainKind, number>> = {};
  return out.filter((f) => {
    count[f.kind] = (count[f.kind] ?? 0) + 1;
    return count[f.kind]! <= (f.kind === 'hill' ? MAX_HILLS_WITH_HEIGHT : MAX_PER_KIND);
  });
}

export function elevationUrl(points: { lat: number; lon: number }[]): string {
  const lat = points.map((p) => p.lat).join(',');
  const lon = points.map((p) => p.lon).join(',');
  return `${ELEVATION_URL}?latitude=${lat}&longitude=${lon}`;
}

// Hoogtes in meters, in de volgorde van de punten; undefined als het antwoord niet klopt.
export function mapElevation(raw: unknown, expected: number): number[] | undefined {
  const e = (raw as { elevation?: unknown } | null)?.elevation;
  if (!Array.isArray(e) || e.length !== expected || !e.every((v) => num(v) !== undefined)) return undefined;
  return e as number[];
}

// De telefoon zegt zelf dat hij geen netwerk heeft; zonder navigator (tests) is er netwerk.
const noNetwork = () => typeof navigator !== 'undefined' && navigator.onLine === false;

type Answer = { ok: true; body: unknown } | { ok: false; kind: TerrainServerFailure['kind']; status?: number };

async function request(url: string, init: RequestInit, timeoutMs: number, doFetch: typeof fetch): Promise<Answer> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  // De tijdgrens loopt ook door tot de body binnen is: een trage verbinding hangt niet eeuwig.
  try {
    let response: Response;
    try {
      response = await doFetch(url, { ...init, signal: controller.signal });
    } catch {
      return { ok: false, kind: timedOut ? 'timeout' : noNetwork() ? 'offline' : 'network' };
    }
    if (!response.ok) return { ok: false, kind: 'refused', status: response.status };
    try {
      return { ok: true, body: await response.json() };
    } catch {
      return { ok: false, kind: timedOut ? 'timeout' : 'unreadable' };
    }
  } finally {
    clearTimeout(timer);
  }
}

// Overpass antwoordt soms met 200 en een `remark` als zijn eigen tijd of geheugen op was; de lijst is dan onvolledig.
// Dat is geen antwoord "er ligt niets", maar een fout.
const serverGaveUp = (body: unknown): boolean => {
  const remark = (body as { remark?: unknown } | null)?.remark;
  return typeof remark === 'string' && /runtime error|timed out|out of memory/i.test(remark);
};

export type OverpassAnswer<T> = { ok: true; value: T; server: TerrainServerFailure['server'] } | { ok: false; failure: TerrainFailure };

// Na een 429 (te veel vragen van dit IP) minstens zo lang geen vraag meer aan die server: de beheerders vragen 30 s
// en blokkeren een IP dat 429 negeert (I-219). Opnieuw proberen binnen die tijd vraagt dus alleen de reserve; een
// automatische poging vraagt dan niets. Alleen in het geheugen: na een herstart is de tijd toch om.
export const OVERPASS_COOLDOWN_MS = 30_000;
const refusedAt: Partial<Record<TerrainServerFailure['server'], number>> = {};
const cooling = (server: TerrainServerFailure['server'], at: number) => {
  const t = refusedAt[server];
  return t !== undefined && at - t < OVERPASS_COOLDOWN_MS;
};
// Wacht een server nog na een 429? Vooraf ophalen slaat dan over in plaats van een fout te bewaren.
export const overpassCooling = (): boolean => OVERPASS_SERVERS.some(({ server }) => cooling(server, Date.now()));
// Een fout die alleen uit overgeslagen servers bestaat (0 ms, 429): geen echte poging, dus geen reden om te bewaren.
// Een echte 429 kan ook 0 ms duren; daarom houdt het geheugen bij welke pogingen overgeslagen zijn (nooit bewaard).
const skipped = new WeakSet<TerrainServerFailure>();
const skip = (server: TerrainServerFailure['server']): TerrainServerFailure => {
  const t: TerrainServerFailure = { server, kind: 'refused', status: 429, ms: 0 };
  skipped.add(t);
  return t;
};
export const onlyCooldown = (failure: TerrainFailure): boolean => failure.tries.length > 0 && failure.tries.every((t) => skipped.has(t));
// Voor tests: vergeet elke 429.
export function resetOverpassCooldown(): void {
  for (const k of Object.keys(refusedAt) as TerrainServerFailure['server'][]) delete refusedAt[k];
}

// Eén vraag, eerst bij de hoofdserver en bij elke fout één keer bij de reserve. Een server die binnen
// OVERPASS_COOLDOWN_MS een 429 gaf, slaat hij over (een poging van 0 ms met die status); `automatic` vraagt dan niets.
// `read` zet het antwoord om en gooit bij een antwoord zonder lijst (dat telt als onleesbaar). Gooit nooit.
async function askOverpass<T>(query: string, read: (body: unknown) => T, doFetch: typeof fetch, now: () => Date, timeoutMs = OVERPASS_TIMEOUT_MS, automatic = false): Promise<OverpassAnswer<T>> {
  const tries: TerrainServerFailure[] = [];
  const start = Date.now();
  if (automatic && OVERPASS_SERVERS.some(({ server }) => cooling(server, start))) {
    return { ok: false, failure: { at: now().toISOString(), tries: OVERPASS_SERVERS.map(({ server }) => skip(server)) } };
  }
  for (const { server, url } of OVERPASS_SERVERS) {
    if (cooling(server, Date.now())) {
      tries.push(skip(server));
      continue;
    }
    const began = Date.now();
    const answer = await request(
      url,
      { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(query)}` },
      timeoutMs,
      doFetch,
    );
    const ms = Math.max(0, Date.now() - began);
    if (answer.ok) {
      if (serverGaveUp(answer.body)) {
        tries.push({ server, kind: 'timeout', ms });
        continue;
      }
      try {
        return { ok: true, value: read(answer.body), server };
      } catch {
        tries.push({ server, kind: 'unreadable', ms });
        continue;
      }
    }
    tries.push({ server, kind: answer.kind, ...(answer.status !== undefined ? { status: answer.status } : {}), ms });
    if (answer.status === 429) refusedAt[server] = Date.now();
    // Zonder netwerk heeft de reserve geen zin.
    if (answer.kind === 'offline') break;
  }
  return { ok: false, failure: { at: now().toISOString(), tries } };
}

// Het hoogteverschil van de heuvels met de plek, met de hoogte-aanroep van Open-Meteo. Lukt die
// niet, dan blijven de heuvels zonder hoogte staan.
async function addHeights(place: WeatherPlace, features: TerrainFeature[], doFetch: typeof fetch, exact = false): Promise<TerrainFeature[]> {
  const hills = features.filter((f) => f.kind === 'hill');
  if (hills.length === 0) return features;
  const points = [{ lat: centre(place.lat, exact), lon: centre(place.lon, exact) }, ...hills.map((h) => ({ lat: h.lat, lon: h.lon }))];
  const answer = await request(elevationUrl(points), { method: 'GET', headers: { Accept: 'application/json' } }, ELEVATION_TIMEOUT_MS, doFetch);
  const heights = answer.ok ? mapElevation(answer.body, points.length) : undefined;
  if (!heights) return features;
  const base = heights[0];
  return features.map((f) => {
    const i = hills.indexOf(f);
    return i < 0 ? f : { ...f, heightM: Math.round(heights[i + 1] - base) };
  });
}

// Wat er rond de plek ligt (de eerste stap, zonder water en bos), of de reden waarom niet. Een lege lijst is een
// echt antwoord: er ligt niets in de buurt.
export async function fetchNearbyTerrainResult(place: WeatherPlace, options: OverpassOptions = {}): Promise<OverpassAnswer<NearbyTerrain>> {
  const doFetch = options.fetchImpl ?? fetch;
  const radiusM = options.radiusM ?? DEFAULT_RADIUS_M;
  const exact = options.exact === true;
  const now = () => options.now ?? new Date();
  const rounded: WeatherPlace = { name: '', lat: centre(place.lat, exact), lon: centre(place.lon, exact) };
  const answer = await askOverpass(overpassQuery(rounded, radiusM, exact), (body) => mapOverpass(body, rounded, radiusM, exact), doFetch, now, OVERPASS_TIMEOUT_MS, options.automatic === true);
  if (!answer.ok) return answer;
  const features = await addHeights(rounded, answer.value, doFetch, exact);
  // De naam van de plek wordt niet in het resultaat bewaard, alleen de positie.
  return { ok: true, server: answer.server, value: { source: 'osm', fetchedAt: now().toISOString(), place: rounded, radiusM, features } };
}

// Zoals fetchNearbyTerrainResult, zonder de reden: undefined als de kaart niet binnenkwam.
export async function fetchNearbyTerrain(place: WeatherPlace, options: OverpassOptions = {}): Promise<NearbyTerrain | undefined> {
  const answer = await fetchNearbyTerrainResult(place, options);
  return answer.ok ? answer.value : undefined;
}

// De tweede stap: water en bos of groen rond dezelfde plek, voor Andere lus, Soort. Alleen die soorten.
export async function fetchScenery(place: WeatherPlace, options: OverpassOptions = {}): Promise<OverpassAnswer<TerrainFeature[]>> {
  const doFetch = options.fetchImpl ?? fetch;
  const radiusM = options.radiusM ?? DEFAULT_RADIUS_M;
  const exact = options.exact === true;
  const rounded: WeatherPlace = { name: '', lat: centre(place.lat, exact), lon: centre(place.lon, exact) };
  return askOverpass(
    sceneryQuery(rounded, radiusM, exact),
    (body) => mapOverpass(body, rounded, radiusM, exact).filter((f) => f.kind === 'water' || f.kind === 'wood'),
    doFetch,
    () => options.now ?? new Date(),
  );
}

// ---------- Avontuurlijke plekken (I-216) ----------
// Benoemde toppen, kammen, uitkijkpunten, natuurgebieden en nationale parken binnen het bereik van de training (25 of 75
// km), om de afgeronde start. Alleen met een naam; geen bos zonder naam, geen paden en geen routes. Het antwoord is
// begrensd in tijd, grootte en aantal; besluit docs/beslissingen/2026-11-29-hoogte-per-plek.md.
export const ADVENTURE_QUERY_TIMEOUT_S = 20;
export const ADVENTURE_TIMEOUT_MS = 23_000;
export const ADVENTURE_MAX_ELEMENTS = 300;

export function adventureQuery(place: WeatherPlace, radiusM: number): string {
  const at = aroundOf(place, radiusM, false);
  return [
    `[out:json][timeout:${ADVENTURE_QUERY_TIMEOUT_S}][maxsize:16000000];(`,
    `node["natural"="peak"]["name"]${at};`,
    `way["natural"="ridge"]["name"]${at};`,
    `node["tourism"="viewpoint"]["name"]${at};`,
    `nwr["leisure"="nature_reserve"]["name"]${at};`,
    `nwr["boundary"="national_park"]["name"]${at};`,
    `);out center tags ${ADVENTURE_MAX_ELEMENTS};`,
  ].join('');
}

function adventureKindOf(tags: Record<string, unknown>): AdventureKind | undefined {
  const t = (k: string) => (typeof tags[k] === 'string' ? (tags[k] as string) : '');
  if (t('natural') === 'peak') return 'peak';
  if (t('natural') === 'ridge') return 'ridge';
  if (t('tourism') === 'viewpoint') return 'viewpoint';
  if (t('boundary') === 'national_park') return 'park';
  if (t('leisure') === 'nature_reserve') return 'reserve';
  return undefined;
}

// Zet het antwoord om in benoemde plekken met een afstand. Gooit bij een antwoord zonder lijst.
export function mapAdventure(raw: unknown, place: WeatherPlace, radiusM: number): AdventureCandidate[] {
  const elements = (raw as { elements?: unknown } | null)?.elements;
  if (!Array.isArray(elements)) throw new Error('response');
  const lat0 = centre(place.lat, false);
  const lon0 = centre(place.lon, false);
  const out: AdventureCandidate[] = [];
  for (const el of elements as Record<string, unknown>[]) {
    const tags = (el?.tags ?? {}) as Record<string, unknown>;
    const kind = adventureKindOf(tags);
    const name = typeof tags.name === 'string' ? tags.name.trim().slice(0, 80) : '';
    const center = (el?.center ?? {}) as Record<string, unknown>;
    const lat = num(el?.lat) ?? num(center.lat);
    const lon = num(el?.lon) ?? num(center.lon);
    if (!kind || !name || lat === undefined || lon === undefined) continue;
    const distanceM = distanceMeters(lat0, lon0, lat, lon);
    if (distanceM > radiusM * 1.1) continue;
    out.push({ kind, name, lat: r4(lat), lon: r4(lon), distanceM });
  }
  return out.sort((a, b) => a.distanceM - b.distanceM);
}

// De plekken binnen bereik, of de reden waarom niet. Alleen de afgeronde start gaat de deur uit. Gooit nooit.
export async function fetchAdventurePlaces(place: WeatherPlace, radiusM: number, options: { fetchImpl?: typeof fetch; now?: Date } = {}): Promise<OverpassAnswer<AdventureCandidate[]>> {
  const doFetch = options.fetchImpl ?? fetch;
  const rounded: WeatherPlace = { name: '', lat: centre(place.lat, false), lon: centre(place.lon, false) };
  return askOverpass(adventureQuery(rounded, radiusM), (body) => mapAdventure(body, rounded, radiusM), doFetch, () => options.now ?? new Date(), ADVENTURE_TIMEOUT_MS);
}

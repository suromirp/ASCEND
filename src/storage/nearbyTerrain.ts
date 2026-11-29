// ASCEND: wat er rond een plek ligt voor heuvels en trappen (engine/nearbyTerrain.ts), per plek op
// dit toestel bewaard onder een eigen sleutel. Een cache van kaartgegevens: hij gaat nooit mee in de
// back-up en bevat geen adres en geen naam; alleen bij een eigen startpunt van een lus (`exact`)
// staat dat punt erin op vier decimalen, anders alleen de afgeronde plek. Per plek hoogstens eens per
// 90 dagen opgehaald, hoogstens 30 plekken bewaard; met de instelling Kaart van de omgeving langer bewaren uit
// 30 dagen en zes plekken (I-219). Komt de kaart van een punt niet binnen, dan de bewaarde kaart van een plek
// vlakbij die het punt dekt, als oude kaart. Gooit nooit: zonder antwoord is er gewoon geen regel.
//
// De eerste vraag ("mag ASCEND heuvels zoeken?") is ook een eigen sleutel op dit toestel: pas na een
// ja gaat er een afgeronde plek naar OpenStreetMap, ook als de schakelaar in de instellingen aan staat.

import { MetaRepo } from './database';
import { SettingsRepo } from './databaseSettings';
import { distanceMeters, fetchNearbyTerrainResult, fetchScenery, onlyCooldown, overpassCooling, type OverpassOptions } from '../integrations/overpass';
import { roundCoordinate } from '../integrations/openMeteo';
import type { NearbyTerrain, TerrainFailure } from '../models/nearbyTerrain';
import type { WeatherPlace } from '../models/weather';

const KEY = 'nearbyTerrain';
const ASKED_KEY = 'nearbyTerrainAsked';
// I-172: waarom de kaart van een plek het laatst niet binnenkwam (soort, status, duur per server), per sleutel.
// Zo kan het blad de reden zeggen en is de telefoon van de gebruiker de meting. Zelfde cache-regels: nooit in een
// back-up, geen naam, hoogstens TERRAIN_MAX_PLACES plekken; een gelukte ophaling wist de reden van die plek.
const FAILURE_KEY = 'nearbyTerrainFailure';
export const TERRAIN_FETCH_DAYS = 90;
export const TERRAIN_MAX_PLACES = 30;
// Met Kaart van de omgeving langer bewaren uit: de oude grenzen.
export const TERRAIN_SHORT_DAYS = 30;
export const TERRAIN_SHORT_PLACES = 6;
// Een bewaarde kaart dekt een punt als het punt zoveel binnen zijn cirkel ligt (de lussen lopen er nog omheen).
export const TERRAIN_COVER_MARGIN_M = 1_000;

export interface TerrainLimits {
  days: number;
  places: number;
}

// De grenzen uit de instelling; zonder instelling of zonder opslag de lange.
export async function terrainLimits(): Promise<TerrainLimits> {
  try {
    const s = await SettingsRepo.get();
    return s.terrainKeepLong === false ? { days: TERRAIN_SHORT_DAYS, places: TERRAIN_SHORT_PLACES } : { days: TERRAIN_FETCH_DAYS, places: TERRAIN_MAX_PLACES };
  } catch {
    return { days: TERRAIN_FETCH_DAYS, places: TERRAIN_MAX_PLACES };
  }
}

// `exact` (het eigen startpunt van een lus): een eigen sleutel op vier decimalen, naast de afgeronde plek.
const r4 = (v: number) => Math.round(v * 10_000) / 10_000;
export const terrainKey = (place: WeatherPlace, exact = false): string =>
  exact ? `${r4(place.lat).toFixed(4)},${r4(place.lon).toFixed(4)}` : `${roundCoordinate(place.lat).toFixed(2)},${roundCoordinate(place.lon).toFixed(2)}`;

function valid(t: unknown): t is NearbyTerrain {
  const x = t as NearbyTerrain | undefined;
  return !!x && typeof x.fetchedAt === 'string' && Array.isArray(x.features) && typeof x.place?.lat === 'number' && typeof x.place?.lon === 'number';
}

async function readAll(): Promise<Record<string, NearbyTerrain>> {
  try {
    const all = await MetaRepo.get<Record<string, NearbyTerrain>>(KEY);
    if (!all || typeof all !== 'object') return {};
    return Object.fromEntries(Object.entries(all).filter(([, v]) => valid(v)));
  } catch {
    return {};
  }
}

// De bewaarde kaart van een plek vlakbij waarvan de cirkel het punt ruim dekt, de dichtstbijzijnde eerst, met de
// afstanden opnieuw gerekend vanaf het punt en als oude kaart gemarkeerd. Undefined als er geen is.
export function coveringTerrain(all: Record<string, NearbyTerrain>, place: WeatherPlace, exact = false): NearbyTerrain | undefined {
  const lat = exact ? r4(place.lat) : roundCoordinate(place.lat);
  const lon = exact ? r4(place.lon) : roundCoordinate(place.lon);
  let best: { t: NearbyTerrain; d: number } | undefined;
  for (const t of Object.values(all)) {
    const d = distanceMeters(lat, lon, t.place.lat, t.place.lon);
    if (d + TERRAIN_COVER_MARGIN_M >= t.radiusM) continue;
    if (!best || d < best.d) best = { t, d };
  }
  if (!best) return undefined;
  const features = best.t.features.map((f) => ({ ...f, distanceM: distanceMeters(lat, lon, f.lat, f.lon) })).sort((a, b) => a.distanceM - b.distanceM);
  return { ...best.t, place: { name: '', lat, lon }, radiusM: best.t.radiusM - best.d, features, stale: true };
}

// De bewaarde kaart van deze plek; zonder die (`nearby`, standaard) de kaart van een plek vlakbij als oude kaart.
export async function getNearbyTerrain(place: WeatherPlace, exact = false, nearby = true): Promise<NearbyTerrain | undefined> {
  const all = await readAll();
  return all[terrainKey(place, exact)] ?? (nearby ? coveringTerrain(all, place, exact) : undefined);
}

// Of de gebruiker op dit toestel ja zei op de eerste vraag. Een nee wordt niet bewaard: dat zet de
// schakelaar uit, en zet je hem later weer aan, dan vraagt de app het opnieuw.
export async function hasTerrainConsent(): Promise<boolean> {
  try {
    return (await MetaRepo.get<string>(ASKED_KEY)) === 'yes';
  } catch {
    return false;
  }
}

export async function grantTerrainConsent(): Promise<void> {
  try {
    await MetaRepo.set(ASKED_KEY, 'yes');
  } catch {
    // Zonder opslag vraagt de app het bij de volgende keer opnieuw.
  }
}

const inFlight = new Map<string, Promise<NearbyTerrain | undefined>>();

function validFailure(f: unknown): f is TerrainFailure {
  const x = f as TerrainFailure | undefined;
  return !!x && typeof x.at === 'string' && Array.isArray(x.tries);
}

async function readFailures(): Promise<Record<string, TerrainFailure>> {
  try {
    const all = await MetaRepo.get<Record<string, TerrainFailure>>(FAILURE_KEY);
    if (!all || typeof all !== 'object') return {};
    return Object.fromEntries(Object.entries(all).filter(([, v]) => validFailure(v)));
  } catch {
    return {};
  }
}

// De reden van de laatste mislukte ophaling voor deze plek, of undefined als de laatste lukte of er nooit een was.
export async function getTerrainFailure(place: WeatherPlace, exact = false): Promise<TerrainFailure | undefined> {
  return (await inQueue(readFailures))[terrainKey(place, exact)];
}

function noteFailure(key: string, failure: TerrainFailure | null, maxPlaces = TERRAIN_MAX_PLACES): Promise<void> {
  return inQueue(async () => {
    try {
      const all = await readFailures();
      if (failure) all[key] = failure;
      else if (!(key in all)) return;
      else delete all[key];
      const newest = Object.entries(all).sort((a, b) => Date.parse(b[1].at) - Date.parse(a[1].at)).slice(0, maxPlaces);
      await MetaRepo.set(FAILURE_KEY, Object.fromEntries(newest));
    } catch {
      // Zonder opslag blijft de reden alleen in het geheugen.
    }
  });
}

// Een sleutel op vier decimalen: een eigen startpunt (`exact`).
const isExactKey = (key: string) => /^-?\d+\.\d{4},-?\d+\.\d{4}$/.test(key);

// Eén wachtrij voor elke stap die deze cache leest en terugschrijft (een nieuwe plek bewaren, de exacte
// punten wissen, alles wissen). Zo leest een zoektocht nooit een stand van voor een wis en schrijft hij
// een gewist punt niet terug, en schrijven twee zoektochten met verschillende sleutels elkaars plek niet
// weg. Het ophalen zelf staat buiten de wachtrij: een wis wacht nooit op het netwerk. Een tweede tabblad
// heeft een eigen wachtrij en wordt hier niet gezien.
let queue: Promise<unknown> = Promise.resolve();
function inQueue<T>(step: () => Promise<T>): Promise<T> {
  const run = queue.then(step, step);
  queue = run.catch(() => undefined);
  return run;
}

// Telt elk wissen, op het moment dat het gevraagd wordt. De wachtrij alleen is niet genoeg voor de plek van
// een zoektocht die al liep: na de wis is die plek weg uit de lezing, en zonder deze telling zette de
// zoektocht hem er gewoon weer bij.
const clears = { exact: 0 };

const fresh = (t: NearbyTerrain, now: Date, days = TERRAIN_FETCH_DAYS) => now.getTime() - Date.parse(t.fetchedAt) < days * 86_400_000;
const withoutScenery = (t: NearbyTerrain) => t.features.filter((f) => f.kind !== 'water' && f.kind !== 'wood');

// Water en bos erbij (de tweede stap). Lukt dat niet, dan blijft de plek zonder: Soort zegt dan dat ze nog niet opgehaald zijn.
async function addScenery(base: NearbyTerrain, place: WeatherPlace, options: OverpassOptions): Promise<NearbyTerrain> {
  const answer = await fetchScenery(place, options);
  if (!answer.ok) return base;
  return { ...base, features: [...withoutScenery(base), ...answer.value].sort((a, b) => a.distanceM - b.distanceM), scenery: true };
}

// Wat er bewaard is als het vers genoeg is, anders een nieuwe zoektocht. Bij een fout blijft het
// oude resultaat van dezelfde plek staan, zonder het te vernieuwen, en is de reden te lezen met getTerrainFailure.
// Is er van deze plek niets, dan de kaart van een plek vlakbij die het punt dekt (coveringTerrain). Wat over zijn
// tijd is of van een plek vlakbij komt, heeft `stale` en wordt nooit zo bewaard.
// `needScenery` (Andere lus, Soort): dan ook water en bos, als tweede stap; een verse plek zonder ze vraagt alleen die.
export function refreshNearbyTerrain(place: WeatherPlace, options: OverpassOptions & { needScenery?: boolean } = {}): Promise<NearbyTerrain | undefined> {
  const key = terrainKey(place, options.exact);
  const flightKey = options.needScenery ? `${key}+scenery` : key;
  const running = inFlight.get(flightKey);
  if (running) return running;
  const job = (async () => {
    const now = options.now ?? new Date();
    const clearsAtStart = { ...clears };
    const limits = await terrainLimits();
    const all = await inQueue(readAll);
    const have = all[key];
    const haveFresh = have && fresh(have, now, limits.days);
    if (haveFresh && (!options.needScenery || have.scenery)) return have;
    let next: NearbyTerrain;
    if (haveFresh) {
      next = await addScenery(have, place, { ...options, now });
      if (next === have) return have;
    } else {
      const answer = await fetchNearbyTerrainResult(place, { ...options, now });
      if (!answer.ok) {
        // Alleen overgeslagen na een 429 (geen vraag gesteld): de vorige reden blijft staan.
        if (!onlyCooldown(answer.failure)) await noteFailure(key, answer.failure, limits.places);
        return have ? { ...have, stale: true as const } : coveringTerrain(all, place, options.exact);
      }
      await noteFailure(key, null, limits.places);
      next = options.needScenery ? await addScenery(answer.value, place, { ...options, now }) : answer.value;
    }
    // Bewaren in de wachtrij: opnieuw lezen en de nieuwe plek erbij. Wat intussen gewist is, staat niet
    // meer in die lezing en komt dus niet terug. Werd de plek van deze zoektocht zelf gewist terwijl hij
    // liep (het startpunt weg of vervangen), dan bewaren we hem niet.
    await inQueue(async () => {
      if (isExactKey(key) && clears.exact !== clearsAtStart.exact) return;
      const stored = await readAll();
      stored[key] = next;
      const newest = Object.entries(stored).sort((a, b) => Date.parse(b[1].fetchedAt) - Date.parse(a[1].fetchedAt)).slice(0, limits.places);
      try {
        await MetaRepo.set(KEY, Object.fromEntries(newest));
      } catch {
        // Niet kunnen bewaren is geen reden om het antwoord weg te gooien.
      }
    });
    return next;
  })().finally(() => {
    inFlight.delete(flightKey);
  });
  inFlight.set(flightKey, job);
  return job;
}

// Wist de plekken op vier decimalen (rond een eigen startpunt van een lus): wordt het startpunt
// gewist of vervangen, dan blijft het niet in deze cache achter. De afgeronde plekken blijven. Ook de reden van
// een mislukte ophaling rond zo'n punt gaat weg: de sleutel is het punt zelf.
export function clearExactTerrain(): Promise<void> {
  clears.exact++;
  return inQueue(async () => {
    try {
      const all = await readAll();
      const rounded = Object.entries(all).filter(([key]) => !isExactKey(key));
      if (rounded.length !== Object.keys(all).length) await MetaRepo.set(KEY, Object.fromEntries(rounded));
      const failures = await readFailures();
      const kept = Object.entries(failures).filter(([key]) => !isExactKey(key));
      if (kept.length !== Object.keys(failures).length) await MetaRepo.set(FAILURE_KEY, Object.fromEntries(kept));
    } catch {
      // niets te wissen
    }
  });
}

// Vooraf ophalen (I-219): de kaart van een bewaarde plek op de achtergrond, buiten de route-zoektocht, zodat die hem
// in de cache vindt. Alleen na de toestemming die er al is, met de instelling aan, met netwerk, zonder verse kaart, en
// na een fout hoogstens eens per dag per plek. Na een 429 vraagt hij niets (`automatic`). Gooit nooit.
export const PREFETCH_RETRY_MS = 86_400_000;
export async function prefetchPlaceTerrain(place: WeatherPlace, options: OverpassOptions = {}): Promise<'fetched' | 'skipped' | 'failed'> {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'skipped';
    if (!(await hasTerrainConsent())) return 'skipped';
    const settings = await SettingsRepo.get();
    if (settings.terrainPrefetch === false) return 'skipped';
    const now = options.now ?? new Date();
    const key = terrainKey(place, options.exact);
    const limits = await terrainLimits();
    const have = (await inQueue(readAll))[key];
    if (have && fresh(have, now, limits.days)) return 'skipped';
    const failed = (await inQueue(readFailures))[key];
    if (failed && now.getTime() - Date.parse(failed.at) < PREFETCH_RETRY_MS) return 'skipped';
    if (overpassCooling()) return 'skipped';
    const got = await refreshNearbyTerrain(place, { ...options, now, automatic: true });
    return got && !got.stale ? 'fetched' : 'failed';
  } catch {
    return 'failed';
  }
}

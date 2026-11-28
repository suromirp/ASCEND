// ASCEND: wat er rond een plek ligt voor heuvels en trappen (engine/nearbyTerrain.ts), per plek op
// dit toestel bewaard onder een eigen sleutel. Een cache van kaartgegevens: hij gaat nooit mee in de
// back-up en bevat geen adres en geen naam; alleen bij een eigen startpunt van een lus (`exact`)
// staat dat punt erin op vier decimalen, anders alleen de afgeronde plek. Per plek hoogstens eens per
// dertig dagen opgehaald; hoogstens zes plekken bewaard. Gooit nooit: zonder antwoord is er gewoon
// geen regel.
//
// De eerste vraag ("mag ASCEND heuvels zoeken?") is ook een eigen sleutel op dit toestel: pas na een
// ja gaat er een afgeronde plek naar OpenStreetMap, ook als de schakelaar in de instellingen aan staat.

import { MetaRepo } from './database';
import { fetchNearbyTerrainResult, fetchScenery, type OverpassOptions } from '../integrations/overpass';
import { roundCoordinate } from '../integrations/openMeteo';
import type { NearbyTerrain, TerrainFailure } from '../models/nearbyTerrain';
import type { WeatherPlace } from '../models/weather';

const KEY = 'nearbyTerrain';
const ASKED_KEY = 'nearbyTerrainAsked';
// I-172: waarom de kaart van een plek het laatst niet binnenkwam (soort, status, duur per server), per sleutel.
// Zo kan het blad de reden zeggen en is de telefoon van de gebruiker de meting. Zelfde cache-regels: nooit in een
// back-up, geen naam, hoogstens TERRAIN_MAX_PLACES plekken; een gelukte ophaling wist de reden van die plek.
const FAILURE_KEY = 'nearbyTerrainFailure';
export const TERRAIN_FETCH_DAYS = 30;
export const TERRAIN_MAX_PLACES = 6;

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

export async function getNearbyTerrain(place: WeatherPlace, exact = false): Promise<NearbyTerrain | undefined> {
  return (await readAll())[terrainKey(place, exact)];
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

function noteFailure(key: string, failure: TerrainFailure | null): Promise<void> {
  return inQueue(async () => {
    try {
      const all = await readFailures();
      if (failure) all[key] = failure;
      else if (!(key in all)) return;
      else delete all[key];
      const newest = Object.entries(all).sort((a, b) => Date.parse(b[1].at) - Date.parse(a[1].at)).slice(0, TERRAIN_MAX_PLACES);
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

const fresh = (t: NearbyTerrain, now: Date) => now.getTime() - Date.parse(t.fetchedAt) < TERRAIN_FETCH_DAYS * 86_400_000;
const withoutScenery = (t: NearbyTerrain) => t.features.filter((f) => f.kind !== 'water' && f.kind !== 'wood');

// Water en bos erbij (de tweede stap). Lukt dat niet, dan blijft de plek zonder: Soort zegt dan dat ze nog niet opgehaald zijn.
async function addScenery(base: NearbyTerrain, place: WeatherPlace, options: OverpassOptions): Promise<NearbyTerrain> {
  const answer = await fetchScenery(place, options);
  if (!answer.ok) return base;
  return { ...base, features: [...withoutScenery(base), ...answer.value].sort((a, b) => a.distanceM - b.distanceM), scenery: true };
}

// Wat er bewaard is als het vers genoeg is, anders een nieuwe zoektocht. Bij een fout blijft het
// oude resultaat van dezelfde plek staan, zonder het te vernieuwen, en is de reden te lezen met getTerrainFailure.
// `needScenery` (Andere lus, Soort): dan ook water en bos, als tweede stap; een verse plek zonder ze vraagt alleen die.
export function refreshNearbyTerrain(place: WeatherPlace, options: OverpassOptions & { needScenery?: boolean } = {}): Promise<NearbyTerrain | undefined> {
  const key = terrainKey(place, options.exact);
  const flightKey = options.needScenery ? `${key}+scenery` : key;
  const running = inFlight.get(flightKey);
  if (running) return running;
  const job = (async () => {
    const now = options.now ?? new Date();
    const clearsAtStart = { ...clears };
    const all = await inQueue(readAll);
    const have = all[key];
    const haveFresh = have && fresh(have, now);
    if (haveFresh && (!options.needScenery || have.scenery)) return have;
    let next: NearbyTerrain;
    if (haveFresh) {
      next = await addScenery(have, place, { ...options, now });
      if (next === have) return have;
    } else {
      const answer = await fetchNearbyTerrainResult(place, { ...options, now });
      if (!answer.ok) {
        await noteFailure(key, answer.failure);
        return have;
      }
      await noteFailure(key, null);
      next = options.needScenery ? await addScenery(answer.value, place, { ...options, now }) : answer.value;
    }
    // Bewaren in de wachtrij: opnieuw lezen en de nieuwe plek erbij. Wat intussen gewist is, staat niet
    // meer in die lezing en komt dus niet terug. Werd de plek van deze zoektocht zelf gewist terwijl hij
    // liep (het startpunt weg of vervangen), dan bewaren we hem niet.
    await inQueue(async () => {
      if (isExactKey(key) && clears.exact !== clearsAtStart.exact) return;
      const stored = await readAll();
      stored[key] = next;
      const newest = Object.entries(stored).sort((a, b) => Date.parse(b[1].fetchedAt) - Date.parse(a[1].fetchedAt)).slice(0, TERRAIN_MAX_PLACES);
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

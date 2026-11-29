// ASCEND: avontuurlijke plekken (I-216) per afgeronde start en bereik op dit toestel bewaard. Een cache van
// openbare kaartgegevens: benoemde plekken uit OpenStreetMap en het hoogteverschil uit één tegel per plek. Gaat nooit
// mee in de back-up, bevat geen adres en geen naam van jou; alleen de afgeronde start (twee decimalen) is de sleutel.
// Per start en bereik hoogstens eens per dertig dagen opgehaald, hoogstens zes bewaard. Gooit nooit: zonder antwoord
// is er geen lijst. Besluit docs/beslissingen/2026-11-29-hoogte-per-plek.md, ontwerp docs/visie/Ontwerp Avontuurlijke
// plekken.md.
//
// Alles verwijderen wist hem mee (clearAllStores leegt de hele meta-store).
// Vraagt alleen na het ja op "mag ASCEND heuvels zoeken?" (dezelfde toestemming als de kaart van de omgeving).

import { MetaRepo } from './database';
import { hasTerrainConsent, terrainKey } from './nearbyTerrain';

// Eigen grenzen, los van de kaart van de omgeving (die ging bij I-219 naar 90 dagen en 30 plekken).
const ADVENTURE_FETCH_DAYS = 30;
const ADVENTURE_MAX_PLACES = 6;
import { fetchAdventurePlaces } from '../integrations/overpass';
import { reliefOfPlaces, type TileDecoder } from '../integrations/elevationTiles';
import { adventureKey, candidatePool, rankAdventurePlaces, type AdventureCandidate, type AdventurePlace } from '../engine/adventurePlaces';
import type { WeatherPlace } from '../models/weather';

const KEY = 'adventurePlaces';

interface Stored {
  fetchedAt: string;
  candidates: AdventureCandidate[];
  // Hoogteverschil per plek (adventureKey). Een plek zonder getal (tegel kwam niet) probeert het bij de volgende keer opnieuw.
  reliefs: Record<string, number>;
}

export const adventureCacheKey = (place: WeatherPlace, radiusKm: number) => `${terrainKey(place)}|${Math.round(radiusKm)}`;

function valid(x: unknown): x is Stored {
  const s = x as Stored | undefined;
  return !!s && typeof s.fetchedAt === 'string' && Array.isArray(s.candidates) && !!s.reliefs && typeof s.reliefs === 'object';
}

async function readAll(): Promise<Record<string, Stored>> {
  try {
    const all = await MetaRepo.get<Record<string, Stored>>(KEY);
    if (!all || typeof all !== 'object') return {};
    return Object.fromEntries(Object.entries(all).filter(([, v]) => valid(v)));
  } catch {
    return {};
  }
}

const inFlight = new Map<string, Promise<Stored | undefined>>();

export interface AdventureOptions {
  // Hoogte per plek (stap 4); uit = geen tegels, alleen de namen.
  relief: boolean;
  // Namen die al in je plekken of in de vaste lijst staan.
  exclude: readonly string[];
  needsClimb: boolean;
  now?: Date;
  fetchImpl?: typeof fetch;
  decode?: TileDecoder;
}

// Hoogstens drie plekken binnen bereik, of een lege lijst (geen toestemming, geen netwerk, een fout). Gooit nooit.
export async function adventurePlacesNear(place: WeatherPlace, radiusKm: number, options: AdventureOptions): Promise<AdventurePlace[]> {
  try {
    if (!(await hasTerrainConsent())) return [];
    const stored = await load(place, radiusKm, options);
    if (!stored) return [];
    const pool = candidatePool(stored.candidates, options.exclude);
    const reliefs = new Map<string, number | undefined>();
    if (options.relief) for (const c of pool) reliefs.set(adventureKey(c), stored.reliefs[adventureKey(c)]);
    return rankAdventurePlaces(pool, reliefs, options.needsClimb);
  } catch {
    return [];
  }
}

function load(place: WeatherPlace, radiusKm: number, options: AdventureOptions): Promise<Stored | undefined> {
  const key = adventureCacheKey(place, radiusKm);
  const flight = `${key}|${options.relief ? 'r' : ''}`;
  const running = inFlight.get(flight);
  if (running) return running;
  const job = (async () => {
    const now = options.now ?? new Date();
    const all = await readAll();
    const have = all[key];
    const fresh = have && now.getTime() - Date.parse(have.fetchedAt) < ADVENTURE_FETCH_DAYS * 86_400_000;
    let next: Stored;
    if (fresh) {
      // Vers, maar de hoogte stond eerder uit en nu aan: alleen de tegels erbij.
      const missing = options.relief ? candidatePool(have.candidates, options.exclude).filter((c) => !(adventureKey(c) in have.reliefs)) : [];
      if (missing.length === 0) return have;
      next = { ...have, reliefs: { ...have.reliefs, ...(await reliefsOf(missing, options)) } };
    } else {
      const answer = await fetchAdventurePlaces(place, radiusKm * 1000, { fetchImpl: options.fetchImpl, now });
      if (!answer.ok) return have;
      const pool = candidatePool(answer.value, options.exclude);
      next = { fetchedAt: now.toISOString(), candidates: answer.value.slice(0, 60), reliefs: options.relief ? await reliefsOf(pool, options) : {} };
    }
    try {
      const stored = await readAll();
      stored[key] = next;
      const newest = Object.entries(stored).sort((a, b) => Date.parse(b[1].fetchedAt) - Date.parse(a[1].fetchedAt)).slice(0, ADVENTURE_MAX_PLACES);
      await MetaRepo.set(KEY, Object.fromEntries(newest));
    } catch {
      // Niet kunnen bewaren is geen reden om het antwoord weg te gooien.
    }
    return next;
  })().finally(() => inFlight.delete(flight));
  inFlight.set(flight, job);
  return job;
}

async function reliefsOf(pool: readonly AdventureCandidate[], options: AdventureOptions): Promise<Record<string, number>> {
  const got = await reliefOfPlaces(pool, adventureKey, { fetchImpl: options.fetchImpl, decode: options.decode });
  const out: Record<string, number> = {};
  for (const [k, v] of got) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  return out;
}

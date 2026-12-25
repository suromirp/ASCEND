// Adventurous places per rounded start and reach, cached on this device and never in a backup.
// Holds named OpenStreetMap places and one height difference each, keyed on the rounded start
// only. At most once per thirty days per key, at most six kept. Never throws. Asks only after
// consent to search for hills.

import { MetaRepo } from '../core/database';
import { hasTerrainConsent, terrainKey } from './nearbyTerrain';
import { fetchAdventurePlaces } from '../../integrations/overpass';
import { reliefOfPlaces, type TileDecoder } from '../../integrations/elevationTiles';
import { loadGroundRelief } from '../../data/openPlaces/load';
import { groundReliefAt } from '../../engine/route/groundRelief';
import { inNetherlands } from '../../engine/route/tileHeights';
import { adventureKey, candidatePool, rankAdventurePlaces, type AdventureCandidate, type AdventurePlace } from '../../engine/route/adventurePlaces';
import type { WeatherPlace } from '../../models/weather';

// Own limits, separate from those of the area map.
const ADVENTURE_FETCH_DAYS = 30;
const ADVENTURE_MAX_PLACES = 6;

const KEY = 'adventurePlaces';

interface Stored {
  fetchedAt: string;
  candidates: AdventureCandidate[];
  // Height difference per place (adventureKey). A place without a number (the tile did not
  // arrive) tries again next time.
  reliefs: Record<string, number>;
}

const adventureCacheKey = (place: WeatherPlace, radiusKm: number) => `${terrainKey(place)}|${Math.round(radiusKm)}`;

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
  // Height per place; off means only names, no tiles.
  relief: boolean;
  // Names already among your places or in the fixed list.
  exclude: readonly string[];
  needsClimb: boolean;
  now?: Date;
  fetchImpl?: typeof fetch;
  decode?: TileDecoder;
}

// At most three places within reach, or an empty list (no consent, no network, an error).
export async function adventurePlacesNear(place: WeatherPlace, radiusKm: number, options: AdventureOptions): Promise<AdventurePlace[]> {
  try {
    if (!(await hasTerrainConsent())) return [];
    const stored = await load(place, radiusKm, options);
    if (!stored) return [];
    const pool = candidatePool(stored.candidates, options.exclude);
    const reliefs = new Map<string, number | undefined>();
    if (options.relief) {
      const ground = await groundOf(pool);
      // The ground goes first, also over a number that an older version stored from a tile.
      for (const c of pool) reliefs.set(adventureKey(c), ground[adventureKey(c)] ?? stored.reliefs[adventureKey(c)]);
    }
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
      // Fresh, but height was off before and is on now: only the tiles are added.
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
      // Failing to save is no reason to drop the answer.
    }
    return next;
  })().finally(() => inFlight.delete(flight));
  inFlight.set(flight, job);
  return job;
}

// In the Netherlands the ground itself, without a request. Elsewhere, or when the grid does not load, nothing.
async function groundOf(pool: readonly AdventureCandidate[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  if (!pool.some(inNetherlands)) return out;
  try {
    const file = await loadGroundRelief();
    for (const c of pool) {
      const m = groundReliefAt(file, c);
      if (m !== undefined) out[adventureKey(c)] = m;
    }
  } catch {
    // The tiles then answer.
  }
  return out;
}

async function reliefsOf(pool: readonly AdventureCandidate[], options: AdventureOptions): Promise<Record<string, number>> {
  const out = await groundOf(pool);
  const elsewhere = pool.filter((c) => !(adventureKey(c) in out));
  const got = await reliefOfPlaces(elsewhere, adventureKey, { fetchImpl: options.fetchImpl, decode: options.decode });
  for (const [k, v] of got) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  return out;
}

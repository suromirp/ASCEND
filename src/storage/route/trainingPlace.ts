// The choice "Waar train je?" per planned training, on this device: the chosen key and the day.
// Deliberately not exported or backed up, so no migration; what really happened is in the log.
// Reading and writing never throw: without storage the default applies.

import { MetaRepo } from '../core/database';
import { addDays, todayISO } from '../../utils/dates';

export const TRAINING_PLACE_KEY = 'trainingPlaces';
// Older entries (by training day) go at the next choice, with a ceiling for safety.
const KEEP_DAYS = 14;
const MAX_ENTRIES = 100;

interface PlaceEntry {
  key: string;
  date: string;
}

type PlaceMap = Record<string, PlaceEntry>;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function cleanMap(raw: unknown): PlaceMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: PlaceMap = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const v = value as Partial<PlaceEntry> | null;
    if (v && typeof v === 'object' && typeof v.key === 'string' && typeof v.date === 'string' && ISO_DATE.test(v.date)) {
      out[id] = { key: v.key, date: v.date };
    }
  }
  return out;
}

// The last read or saved values, so a screen opening later shows the right state at once. A tap
// is shown at once (`pending`) until saved, and drops away if saving fails. Saving runs one at a
// time (`chain`) so two taps do not overwrite each other.
let cache: PlaceMap | undefined;
const pending = new Map<string, PlaceEntry>();
const listeners = new Set<() => void>();
let chain: Promise<unknown> = Promise.resolve();

function notify(): void {
  for (const l of listeners) l();
}

function view(): PlaceMap | undefined {
  if (!cache && pending.size === 0) return undefined;
  return { ...(cache ?? {}), ...Object.fromEntries(pending) };
}

async function readStored(): Promise<PlaceMap | undefined> {
  try {
    return cleanMap(await MetaRepo.get<unknown>(TRAINING_PLACE_KEY));
  } catch {
    return undefined;
  }
}

async function readMap(): Promise<PlaceMap> {
  const stored = await readStored();
  if (stored) cache = stored;
  return view() ?? {};
}

// All saved choices per planned training, unread.
export async function getTrainingPlaces(): Promise<Record<string, string>> {
  return keysOf(await readMap());
}

// The last known values without waiting; undefined before the first read.
export function peekTrainingPlaces(): Record<string, string> | undefined {
  const map = view();
  return map ? keysOf(map) : undefined;
}

export function onTrainingPlaceChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// For tests only: as if the app just started.
export function resetTrainingPlaceCache(): void {
  cache = undefined;
  pending.clear();
}

function keysOf(map: PlaceMap): Record<string, string> {
  return Object.fromEntries(Object.entries(map).map(([id, e]) => [id, e.key]));
}

// Unread: the engine says whether it still applies.
export async function getTrainingPlace(plannedSessionId: string): Promise<string | undefined> {
  return (await readMap())[plannedSessionId]?.key;
}

// Returns whether saving worked; failure just means the default applies.
export function saveTrainingPlace(plannedSessionId: string, date: string, key: string, today: string = todayISO()): Promise<boolean> {
  const entry: PlaceEntry = { key, date };
  pending.set(plannedSessionId, entry);
  notify();
  const run = chain.then(async () => {
    let ok = false;
    try {
      const stored = await readStored();
      if (stored) {
        const map = { ...stored, [plannedSessionId]: entry };
        const from = addDays(today, -KEEP_DAYS);
        const kept = Object.entries(map)
          .filter(([, e]) => e.date >= from)
          .sort((a, b) => b[1].date.localeCompare(a[1].date))
          .slice(0, MAX_ENTRIES);
        const next = Object.fromEntries(kept);
        await MetaRepo.set(TRAINING_PLACE_KEY, next);
        cache = next;
        ok = true;
      }
    } catch {
      ok = false;
    }
    // A newer tap on the same training stays until it is saved itself.
    if (pending.get(plannedSessionId) === entry) pending.delete(plannedSessionId);
    notify();
    return ok;
  });
  chain = run;
  return run;
}

// A training you catch up is a new row: the way you chose goes along, under the day it is caught up on.
export async function carryTrainingPlace(fromId: string, toId: string, date: string, today: string = todayISO()): Promise<void> {
  const key = await getTrainingPlace(fromId);
  if (key !== undefined) await saveTrainingPlace(toId, date, key, today);
}

// Back to the advice: the own choice goes. If clearing fails it stays and the screen says so.
export function clearTrainingPlace(plannedSessionId: string): Promise<boolean> {
  pending.delete(plannedSessionId);
  // Keep the old value: if clearing fails the cache is restored and the screen shows what is
  // really stored.
  const previous = cache?.[plannedSessionId];
  if (cache && plannedSessionId in cache) {
    const { [plannedSessionId]: _gone, ...rest } = cache;
    cache = rest;
  }
  notify();
  const run = chain.then(async () => {
    let ok = false;
    try {
      const stored = await readStored();
      if (stored) {
        if (plannedSessionId in stored) {
          const { [plannedSessionId]: _gone, ...rest } = stored;
          await MetaRepo.set(TRAINING_PLACE_KEY, rest);
          cache = rest;
        }
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && previous && cache && !(plannedSessionId in cache)) cache = { ...cache, [plannedSessionId]: previous };
    notify();
    return ok;
  });
  chain = run;
  return run;
}

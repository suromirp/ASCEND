// Avalanche danger for a trip, in two caches on this device and never in a backup: which warning
// region a rounded place belongs to (a month, also "no region") and the danger level per day and
// region (at most once per three hours). The region files are too large to keep. Fifteen second
// limit, never throws.

import { MetaRepo } from '../core/database';
import { fetchRatings, fetchRegions, type FetchOptions } from '../../integrations/eaws';
import { regionAt, regionFilesAt } from '../../engine/route/avalanche';
import { roundCoordinate } from '../../integrations/openMeteo';
import type { WeatherPlace } from '../../models/weather';

const REGION_KEY = 'avalancheRegions';
const LEVEL_KEY = 'avalancheLevels';
const REGION_KEEP_DAYS = 30;
const LEVEL_FETCH_HOURS = 3;
const AVALANCHE_LIMIT_MS = 15_000;
const MAX_REGIONS = 8;
const MAX_LEVELS = 4;

interface RegionMemo { key: string; region: string | null; checkedAt: string }
interface LevelMemo { date: string; region: string; level: number | null; fetchedAt: string }

const placeKey = (p: WeatherPlace) => `${roundCoordinate(p.lat)},${roundCoordinate(p.lon)}`;

async function readList<T>(key: string, ok: (x: T) => boolean): Promise<T[]> {
  try {
    const v = await MetaRepo.get<unknown>(key);
    return Array.isArray(v) ? (v as T[]).filter((x) => !!x && typeof x === 'object' && ok(x)) : [];
  } catch {
    return [];
  }
}

async function write(key: string, value: unknown): Promise<void> {
  try {
    await MetaRepo.set(key, value);
  } catch {
    // Not saved: asked again next time.
  }
}

const age = (iso: string, now: Date) => now.getTime() - Date.parse(iso);

async function regionFor(place: WeatherPlace, date: string, now: Date, options: FetchOptions): Promise<string | undefined> {
  const key = placeKey(place);
  const memos = await readList<RegionMemo>(REGION_KEY, (m) => typeof m.key === 'string' && typeof m.checkedAt === 'string');
  const memo = memos.find((m) => m.key === key);
  if (memo && age(memo.checkedAt, now) < REGION_KEEP_DAYS * 86_400_000) return memo.region ?? undefined;
  let region: string | undefined;
  const files = regionFilesAt(place.lat, place.lon);
  let answered = 0;
  for (const file of files) {
    try {
      region = regionAt(await fetchRegions(file, options), place.lat, place.lon, date);
      answered += 1;
    } catch {
      // This file did not arrive; the next one may still hold the region.
    }
    if (region) break;
  }
  // Only remember what is certain: a region, or a place for which every file answered without
  // one. An error or timeout is never a no.
  if (region || answered === files.length) {
    await write(REGION_KEY, [{ key, region: region ?? null, checkedAt: now.toISOString() }, ...memos.filter((m) => m.key !== key)].slice(0, MAX_REGIONS));
  }
  return region;
}

async function levelFor(region: string, date: string, now: Date, options: FetchOptions): Promise<number | undefined> {
  const memos = await readList<LevelMemo>(LEVEL_KEY, (m) => typeof m.date === 'string' && typeof m.region === 'string' && typeof m.fetchedAt === 'string');
  const memo = memos.find((m) => m.date === date && m.region === region);
  if (memo && age(memo.fetchedAt, now) < LEVEL_FETCH_HOURS * 3_600_000) return memo.level ?? undefined;
  try {
    const level = (await fetchRatings(date, options))[region];
    await write(LEVEL_KEY, [{ date, region, level: level ?? null, fetchedAt: now.toISOString() }, ...memos.filter((m) => !(m.date === date && m.region === region))].slice(0, MAX_LEVELS));
    return level;
  } catch {
    // No bulletin for that day (not out yet or off season) or no network: the previous one, or
    // nothing.
    return memo?.level ?? undefined;
  }
}

// The danger level (1 to 5) for that place and day, or undefined.
export function refreshAvalancheLevel(place: WeatherPlace, date: string, options: FetchOptions & { now?: Date; limitMs?: number } = {}): Promise<number | undefined> {
  const now = options.now ?? new Date();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), options.limitMs ?? AVALANCHE_LIMIT_MS); });
  const work = (async () => {
    const region = await regionFor(place, date, now, options);
    return region ? levelFor(region, date, now, options) : undefined;
  })().catch(() => undefined);
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

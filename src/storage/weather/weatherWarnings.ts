// Weather for warnings, cached per place on this device and never in a backup. Fetched at most
// once an hour per rounded place, with a ten second limit. Never throws: the previous one stays,
// or there is no line.

import { MetaRepo } from '../core/database';
import { roundCoordinate, type FetchOptions } from '../../integrations/openMeteo';
import { fetchWarningForecast, type WarningForecast } from '../../integrations/openMeteoWarnings';
import type { WeatherPlace } from '../../models/weather';

const KEY = 'weatherWarningCache';
const WARNING_FETCH_MINUTES = 60;
const WARNING_FETCH_LIMIT_MS = 10_000;
// Room for home, the trip and a spare.
const MAX_PLACES = 4;

const placeKey = (p: WeatherPlace) => `${roundCoordinate(p.lat)},${roundCoordinate(p.lon)}`;

const valid = (f: unknown): f is WarningForecast => {
  const x = f as WarningForecast | null;
  return !!x && typeof x.fetchedAt === 'string' && Array.isArray(x.hours) && typeof x.place?.lat === 'number' && typeof x.place?.lon === 'number' && typeof x.utcOffsetSec === 'number';
};

async function readAll(): Promise<WarningForecast[]> {
  try {
    const all = await MetaRepo.get<unknown>(KEY);
    return Array.isArray(all) ? all.filter(valid) : [];
  } catch {
    return [];
  }
}

export async function getWarningForecast(place: WeatherPlace): Promise<WarningForecast | undefined> {
  return (await readAll()).find((f) => placeKey(f.place) === placeKey(place));
}

const inFlight = new Map<string, Promise<WarningForecast | undefined>>();

export function refreshWarningForecast(place: WeatherPlace, options: FetchOptions & { now?: Date; limitMs?: number } = {}): Promise<WarningForecast | undefined> {
  const key = placeKey(place);
  const running = inFlight.get(key);
  if (running) return running;
  const now = options.now ?? new Date();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = (async () => {
    const all = await readAll();
    const have = all.find((f) => placeKey(f.place) === key);
    if (have && now.getTime() - Date.parse(have.fetchedAt) < WARNING_FETCH_MINUTES * 60_000) return have;
    const limit = new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), options.limitMs ?? WARNING_FETCH_LIMIT_MS); });
    const fetching = fetchWarningForecast(place, { fetchImpl: options.fetchImpl, now }).catch(() => undefined);
    const next = await Promise.race([fetching, limit]);
    if (!next) return have;
    try {
      const rest = all.filter((f) => placeKey(f.place) !== key);
      await MetaRepo.set(KEY, [next, ...rest].slice(0, MAX_PLACES));
    } catch {
      // Not saved: the line of now is still right, next time it is asked again.
    }
    return next;
  })().catch(() => undefined).finally(() => {
    clearTimeout(timer);
    inFlight.delete(key);
  });
  inFlight.set(key, work);
  return work;
}

// Cached on this device under its own key and never in a backup. At most once per
// MIN_FETCH_INTERVAL_MINUTES per place and height, only when Today asks. Never throws: the
// previous one stays.

import { MetaRepo } from '../core/database';
import { fetchMountainForecast, roundCoordinate, type FetchOptions, type MountainForecast } from '../../integrations/openMeteo';
import type { WeatherPlace } from '../../models/weather';
import { MIN_FETCH_INTERVAL_MINUTES } from './weather';

const KEY = 'mountainWeather';

const same = (f: MountainForecast, place: WeatherPlace, elevationM: number) =>
  roundCoordinate(f.place.lat) === roundCoordinate(place.lat) && roundCoordinate(f.place.lon) === roundCoordinate(place.lon) && f.elevationM === Math.round(elevationM);

export async function getMountainWeather(): Promise<MountainForecast | undefined> {
  try {
    const f = await MetaRepo.get<MountainForecast>(KEY);
    return f && typeof f.fetchedAt === 'string' && Array.isArray(f.hours) && typeof f.place?.lat === 'number' && typeof f.elevationM === 'number' ? f : undefined;
  } catch {
    return undefined;
  }
}

// One request at a time per place and height.
let inFlight: { key: string; promise: Promise<MountainForecast | undefined> } | undefined;

const keyOf = (place: WeatherPlace, elevationM: number) => `${roundCoordinate(place.lat)},${roundCoordinate(place.lon)}@${Math.round(elevationM)}`;

export function refreshMountainWeather(place: WeatherPlace, elevationM: number, options: FetchOptions & { now?: Date } = {}): Promise<MountainForecast | undefined> {
  const key = keyOf(place, elevationM);
  if (inFlight?.key === key) return inFlight.promise;
  const promise = (async () => {
    const now = options.now ?? new Date();
    const have = await getMountainWeather();
    const fresh = have && same(have, place, elevationM) && now.getTime() - Date.parse(have.fetchedAt) < MIN_FETCH_INTERVAL_MINUTES * 60_000;
    if (fresh) return have;
    try {
      const next = await fetchMountainForecast(place, elevationM, { fetchImpl: options.fetchImpl, now });
      await MetaRepo.set(KEY, next);
      return next;
    } catch {
      return have && same(have, place, elevationM) ? have : undefined;
    }
  })().finally(() => {
    if (inFlight?.promise === promise) inFlight = undefined;
  });
  inFlight = { key, promise };
  return promise;
}

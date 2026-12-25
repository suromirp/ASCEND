// Air quality of the coming days, cached on this device under its own key and never in a backup.
// Fetched at most once per three hours per place, only when a screen asks. Never throws.

import { MetaRepo } from '../core/database';
import { fetchAirQuality, roundCoordinate, type AirQualityForecast, type FetchOptions } from '../../integrations/openMeteo';
import type { WeatherPlace } from '../../models/weather';

const KEY = 'airQuality';
const AIR_FETCH_MINUTES = 180;

const samePlace = (a: WeatherPlace, b: WeatherPlace) => roundCoordinate(a.lat) === roundCoordinate(b.lat) && roundCoordinate(a.lon) === roundCoordinate(b.lon);

export async function getAirQuality(): Promise<AirQualityForecast | undefined> {
  try {
    const f = await MetaRepo.get<AirQualityForecast>(KEY);
    return f && typeof f.fetchedAt === 'string' && Array.isArray(f.hours) && typeof f.place?.lat === 'number' ? f : undefined;
  } catch {
    return undefined;
  }
}

let inFlight: Promise<AirQualityForecast | undefined> | undefined;

// The saved forecast when fresh enough, otherwise a new one. On failure the old one of the same
// place stays.
export function refreshAirQuality(place: WeatherPlace, options: FetchOptions & { now?: Date } = {}): Promise<AirQualityForecast | undefined> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const now = options.now ?? new Date();
    const have = await getAirQuality();
    const fresh = have && samePlace(have.place, place) && now.getTime() - Date.parse(have.fetchedAt) < AIR_FETCH_MINUTES * 60_000;
    if (fresh) return have;
    try {
      const next = await fetchAirQuality(place, { fetchImpl: options.fetchImpl, now });
      await MetaRepo.set(KEY, next);
      return next;
    } catch {
      return have && samePlace(have.place, place) ? have : undefined;
    }
  })().finally(() => {
    inFlight = undefined;
  });
  return inFlight;
}

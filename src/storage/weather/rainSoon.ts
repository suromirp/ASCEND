// Rain of the coming hour per quarter. Kept in memory only, fetched at most once per ten minutes
// per place, with a ten second limit. Never throws: without an answer there is no line.

import { fetchRainSoon, roundCoordinate, type FetchOptions, type RainSoonForecast } from '../../integrations/openMeteo';
import type { WeatherPlace } from '../../models/weather';

const RAIN_FETCH_MINUTES = 10;
const RAIN_FETCH_LIMIT_MS = 10_000;

let cached: RainSoonForecast | undefined;
// Per rounded place, so a second place does not get the first one's answer.
const inFlight = new Map<string, Promise<RainSoonForecast | undefined>>();

const placeKey = (place: WeatherPlace) => `${roundCoordinate(place.lat)},${roundCoordinate(place.lon)}`;

const samePlace = (a: WeatherPlace, b: WeatherPlace) => roundCoordinate(a.lat) === roundCoordinate(b.lat) && roundCoordinate(a.lon) === roundCoordinate(b.lon);

export function clearRainSoonCache(): void {
  cached = undefined;
  inFlight.clear();
}

export function refreshRainSoon(place: WeatherPlace, options: FetchOptions & { now?: Date; limitMs?: number } = {}): Promise<RainSoonForecast | undefined> {
  const now = options.now ?? new Date();
  if (cached && samePlace(cached.place, place) && now.getTime() - Date.parse(cached.fetchedAt) < RAIN_FETCH_MINUTES * 60_000) return Promise.resolve(cached);
  const key = placeKey(place);
  const running = inFlight.get(key);
  if (running) return running;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), options.limitMs ?? RAIN_FETCH_LIMIT_MS); });
  const fetching = (async () => {
    try {
      const next = await fetchRainSoon(place, { fetchImpl: options.fetchImpl, now });
      cached = next;
      return next;
    } catch {
      return undefined;
    }
  })();
  const pending: Promise<RainSoonForecast | undefined> = Promise.race([fetching, limit]).finally(() => {
    clearTimeout(timer);
    if (inFlight.get(key) === pending) inFlight.delete(key);
  });
  inFlight.set(key, pending);
  return pending;
}

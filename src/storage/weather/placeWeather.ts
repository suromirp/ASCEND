// The forecast for the chosen place in the Briefing, cached per place on this device (at most
// six), never in a backup. Never throws: a failure is an outcome and the row then shows home.

import { MetaRepo } from '../core/database';
import { isFetchDue } from './weather';
import { fetchForecast, roundCoordinate, type FetchOptions } from '../../integrations/openMeteo';
import type { WeatherForecast, WeatherPlace } from '../../models/weather';

export const PLACE_WEATHER_KEY = 'placeWeatherForecast';

export type PlaceWeatherResult = { status: 'ok'; forecast: WeatherForecast } | { status: 'failed' };

// The oldest place drops off beyond this number.
export const MAX_CACHED_PLACES = 6;

const keyOf = (p: { lat: number; lon: number }) => `${roundCoordinate(p.lat)},${roundCoordinate(p.lon)}`;

function validForecast(raw: unknown): WeatherForecast | undefined {
  const f = raw as Partial<WeatherForecast> | null | undefined;
  const ok = !!f && typeof f === 'object' && typeof f.fetchedAt === 'string' && Array.isArray(f.hours) && Array.isArray(f.days) && typeof f.place?.lat === 'number' && typeof f.place?.lon === 'number';
  return ok ? (f as WeatherForecast) : undefined;
}

// The old shape with one `forecast` counts as one place. It is a cache, so no migration.
export function readPlaceCache(raw: unknown): Record<string, WeatherForecast> {
  const out: Record<string, WeatherForecast> = {};
  if (!raw || typeof raw !== 'object') return out;
  const old = validForecast((raw as { forecast?: unknown }).forecast);
  if (old) out[keyOf(old.place)] = old;
  const places = (raw as { places?: unknown }).places;
  if (places && typeof places === 'object' && !Array.isArray(places)) {
    for (const value of Object.values(places as Record<string, unknown>)) {
      const f = validForecast(value);
      if (f) out[keyOf(f.place)] = f;
    }
  }
  return out;
}

// Adds a forecast; the newest MAX_CACHED_PLACES stay.
function withForecast(cache: Record<string, WeatherForecast>, forecast: WeatherForecast): { places: Record<string, WeatherForecast> } {
  const kept = Object.values({ ...cache, [keyOf(forecast.place)]: forecast })
    .sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt))
    .slice(0, MAX_CACHED_PLACES);
  return { places: Object.fromEntries(kept.map((f) => [keyOf(f.place), f])) };
}

const inFlight = new Map<string, Promise<PlaceWeatherResult>>();
// Saves run one after another, read and write in one link, so two places arriving together do
// not erase each other.
let writes: Promise<unknown> = Promise.resolve();

function store(forecast: WeatherForecast): Promise<void> {
  const run = writes.then(async () => {
    const current = readPlaceCache(await MetaRepo.get<unknown>(PLACE_WEATHER_KEY).catch(() => undefined));
    await MetaRepo.set(PLACE_WEATHER_KEY, withForecast(current, forecast));
  });
  writes = run.catch(() => undefined);
  return run;
}

// The saved forecast when under an hour old, otherwise a new one. Any failure is 'failed'.
// `force` always fetches, within the same time limit.
export function loadPlaceWeather(place: WeatherPlace, options: FetchOptions & { now?: Date; force?: boolean } = {}): Promise<PlaceWeatherResult> {
  // A forced call never shares the answer of a normal one already running, which may come from
  // the cache.
  const key = `${keyOf(place)}${options.force ? '|force' : ''}`;
  const busy = inFlight.get(key);
  if (busy) return busy;
  const promise = run(place, options).finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

async function run(place: WeatherPlace, options: FetchOptions & { now?: Date; force?: boolean }): Promise<PlaceWeatherResult> {
  const now = options.now ?? new Date();
  if (!options.force) {
    try {
      const stored = readPlaceCache(await MetaRepo.get<unknown>(PLACE_WEATHER_KEY))[keyOf(place)];
      if (stored && !isFetchDue({ forecast: stored }, place, now)) return { status: 'ok', forecast: stored };
    } catch {
      // Storage that cannot be read: just fetch; saving may fail too.
    }
  }
  try {
    const forecast = await fetchForecast(place, { fetchImpl: options.fetchImpl, signal: options.signal, now });
    try {
      // Reads again just before writing, inside the queue, so another place that arrived
      // meanwhile stays.
      await store(forecast);
    } catch {
      // Not saved: the forecast is usable now and is fetched again next time.
    }
    return { status: 'ok', forecast };
  } catch {
    return { status: 'failed' };
  }
}

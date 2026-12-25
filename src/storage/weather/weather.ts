// The last forecast and last error under their own meta key, so Today still shows the weather
// offline. It is a cache of someone else's data and never part of the export. The place itself
// is AppSettings.homeLocation.

import { MetaRepo } from '../core/database';
import { fetchForecast, openMeteoErrorMessage, roundCoordinate, type FetchOptions } from '../../integrations/openMeteo';
import type { WeatherForecast, WeatherPlace } from '../../models/weather';
import { weatherText } from '../../text/weather';

const STATE_KEY = 'weatherForecast';

// At most once an hour for the same place.
export const MIN_FETCH_INTERVAL_MINUTES = 60;

export interface WeatherState {
  forecast?: WeatherForecast;
  // What the last failed attempt said; cleared by the next success.
  lastError?: string;
}

export async function getWeatherState(): Promise<WeatherState> {
  const stored = await MetaRepo.get<Partial<WeatherState>>(STATE_KEY);
  const f = stored?.forecast;
  const valid = !!f && typeof f.fetchedAt === 'string' && Array.isArray(f.hours) && Array.isArray(f.days) && typeof f.place?.lat === 'number' && typeof f.place?.lon === 'number';
  return { forecast: valid ? f : undefined, lastError: typeof stored?.lastError === 'string' ? stored.lastError : undefined };
}

async function putWeatherState(state: WeatherState): Promise<void> {
  await MetaRepo.set(STATE_KEY, state);
  notifyWeatherChange();
}

// Without a place there is nothing to show, so the forecast goes too.
export async function clearWeather(): Promise<void> {
  await MetaRepo.set(STATE_KEY, {});
  notifyWeatherChange();
}

// The fetch runs in the background, so Today has to be told when it finishes.
const listeners = new Set<() => void>();
export function onWeatherChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function notifyWeatherChange(): void {
  listeners.forEach((l) => l());
}

const samePlace = (a: WeatherPlace, b: WeatherPlace) => roundCoordinate(a.lat) === roundCoordinate(b.lat) && roundCoordinate(a.lon) === roundCoordinate(b.lon);

// Due when there is no forecast, it is of another place, or it is an hour old.
export function isFetchDue(state: WeatherState, place: WeatherPlace, now: Date, minMinutes = MIN_FETCH_INTERVAL_MINUTES): boolean {
  const f = state.forecast;
  if (!f || !samePlace(f.place, place)) return true;
  const last = Date.parse(f.fetchedAt);
  if (!Number.isFinite(last)) return true;
  return now.getTime() - last >= minMinutes * 60_000;
}

export type WeatherSyncResult =
  | { status: 'no-place' }
  | { status: 'too-soon' }
  | { status: 'ok' }
  | { status: 'error'; message: string };

export interface WeatherSyncOptions extends FetchOptions {
  // Skips the hourly pause, for a manual refresh.
  force?: boolean;
  now?: Date;
}

let inFlight: { place: WeatherPlace; promise: Promise<WeatherSyncResult> } | undefined;

// Never throws: a failure becomes a message and the last forecast stays. Two callers at once
// share one request.
export function syncWeather(place: WeatherPlace | undefined, options: WeatherSyncOptions = {}): Promise<WeatherSyncResult> {
  if (!place) return Promise.resolve({ status: 'no-place' });
  if (inFlight) {
    // The same place shares the running request; another place waits for it and then fetches its
    // own.
    return samePlace(inFlight.place, place) ? inFlight.promise : inFlight.promise.then(() => syncWeather(place, options));
  }
  const promise = run(place, options).finally(() => {
    inFlight = undefined;
  });
  inFlight = { place, promise };
  return promise;
}

async function run(place: WeatherPlace, options: WeatherSyncOptions): Promise<WeatherSyncResult> {
  const now = options.now ?? new Date();
  let state: WeatherState;
  try {
    state = await getWeatherState();
    if (!options.force && !isFetchDue(state, place, now)) return { status: 'too-soon' };
  } catch {
    return { status: 'error', message: weatherText.source.unreadable };
  }
  try {
    const forecast = await fetchForecast(place, { fetchImpl: options.fetchImpl, now });
    await putWeatherState({ forecast, lastError: undefined });
    return { status: 'ok' };
  } catch (err) {
    const message = openMeteoErrorMessage(err);
    try {
      // The old forecast of the same place stays; one of another place goes.
      const keep = state.forecast && samePlace(state.forecast.place, place) ? state.forecast : undefined;
      await putWeatherState({ forecast: keep, lastError: message });
    } catch {
      // A storage problem on top of a fetch problem: the message still reaches the caller.
    }
    return { status: 'error', message };
  }
}

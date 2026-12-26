// The training, and the place chosen for it, travel from the Briefing to the Weather page in the
// router state, not in the address or storage: they hold for this visit only.

import type { WeatherForecast, WeatherPlace } from '../../models/weather';
import type { PlaceWeatherState } from './placeWeather';
import { validStartPoint } from '../route/routeStart';
import { weatherText } from '../../text/weather';

export interface WeatherPageLink {
  // Absent: the weather of home.
  place?: WeatherPlace;
  templateId: string;
  date: string;
  // The duration the weather row uses (an adjusted one wins), so the page shows the same hour.
  // Absent or broken: the page works it out.
  minutes?: number;
}

// One key in the router state, so other users of `state` do not collide with it.
export interface WeatherPageState {
  weatherPlace: WeatherPageLink;
}

// The training always travels: the page would otherwise take the next outdoor one, and with two on a day that can be
// the other one.
export function weatherPageLink(place: WeatherPlace | undefined, templateId: string, date: string, minutes?: number): WeatherPageState {
  return { weatherPlace: { ...(place ? { place: { name: place.name, lat: place.lat, lon: place.lon } } : {}), templateId, date, ...(validMinutes(minutes) ? { minutes } : {}) } };
}

// A whole number of minutes between 1 and a day.
function validMinutes(raw: unknown): raw is number {
  return typeof raw === 'number' && Number.isInteger(raw) && raw > 0 && raw <= 24 * 60;
}

// What the Briefing passed, otherwise the planned duration, otherwise the full one of the
// program. Same order as the Briefing (engine/today/briefing/briefing.ts).
export function weatherCardMinutes(link: WeatherPageLink | undefined, plannedMinutes: number | undefined, fullMinutes: number): number {
  if (link?.minutes !== undefined) return link.minutes;
  return validMinutes(plannedMinutes) ? plannedMinutes : fullMinutes;
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

// Anything wrong means home, without an error: nothing passed, a broken shape, unusable
// coordinates, no training, no day, or a day that has passed.
export function readWeatherPageLink(raw: unknown, today: string): WeatherPageLink | undefined {
  const link = (raw as { weatherPlace?: unknown } | null | undefined)?.weatherPlace as Partial<Record<keyof WeatherPageLink, unknown>> | null | undefined;
  if (!link || typeof link !== 'object') return undefined;
  const point = link.place === undefined ? undefined : validStartPoint(link.place);
  if (link.place !== undefined && !point) return undefined;
  if (typeof link.templateId !== 'string' || !link.templateId) return undefined;
  if (typeof link.date !== 'string' || !ISO_DAY.test(link.date) || link.date < today) return undefined;
  const name = (link.place as { name?: unknown } | undefined)?.name;
  return {
    ...(point ? { place: { name: typeof name === 'string' ? name.trim() : '', lat: round2(point.lat), lon: round2(point.lon) } } : {}),
    templateId: link.templateId,
    date: link.date,
    ...(validMinutes(link.minutes) ? { minutes: link.minutes } : {}),
  };
}

const where = (name: string) => (name ? weatherText.place.at(name) : weatherText.place.atYours);
export const weatherPageNote = {
  loading: (name: string): string => weatherText.place.loading(where(name)),
  shown: (name: string): string => (name ? weatherText.place.shown(name) : weatherText.place.shownUnnamed),
  failed: (name: string, hasHome: boolean): string => (hasHome ? weatherText.place.notLoadedHome : weatherText.place.notLoaded)(where(name)),
};

// A manual refresh reloads home and the place from the Briefing, and the outcome names what
// failed. `home` is the home error, or empty.
export function weatherRefreshOutcome(name: string | undefined, placeOk: boolean, homeError: string | undefined): { tone: 'ok' | 'error'; text: string } {
  if (name === undefined) return homeError ? { tone: 'error', text: homeError } : { tone: 'ok', text: weatherText.place.refreshed };
  const at = where(name);
  if (placeOk && !homeError) return { tone: 'ok', text: weatherText.place.refreshedBoth(at) };
  if (placeOk) return { tone: 'error', text: weatherText.place.refreshedPlace(at, homeError ?? '') };
  if (!homeError) return { tone: 'error', text: weatherText.place.refreshedHome(at) };
  return { tone: 'error', text: weatherText.place.refreshedNone(at, homeError) };
}

export interface WeatherPageView {
  forecast: WeatherForecast | undefined;
  // The place is still loading: the card shows the line and no numbers.
  loading: boolean;
  // Says which place this weather is of, or that it did not load.
  note?: string;
  // True: the weather of the place, not of home.
  place?: true;
}

// With a place there are no home numbers while loading (they would jump), then the named place,
// or home with one honest line when it failed.
export function weatherPageView(link: WeatherPageLink | undefined, state: PlaceWeatherState | undefined, home: WeatherForecast | undefined): WeatherPageView {
  if (!link?.place) return { forecast: home, loading: false };
  const name = link.place.name;
  if (!state || state.status === 'loading') return { forecast: undefined, loading: true, note: weatherPageNote.loading(name) };
  if (state.status === 'ok') return { forecast: state.forecast, loading: false, note: weatherPageNote.shown(name), place: true };
  return { forecast: home, loading: false, note: weatherPageNote.failed(name, !!home) };
}

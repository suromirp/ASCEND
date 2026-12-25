// The weather of the chosen place in the Briefing when it lies more than 10 km from home. Says
// which second forecast is needed and which one the row shows; fetching is in
// storage/weather/placeWeather.ts.

import type { RoutePoint } from '../../models/route';
import type { WeatherForecast, WeatherPlace } from '../../models/weather';
import { nearestPlace, weatherAtPlace } from '../route/places';
import type { Place } from '../../models/place';
import { validStartPoint } from '../route/routeStart';
import { weatherText } from '../../text/weather';

export interface PlaceWeatherInput {
  on: boolean;
  // The chosen start place (saved or searched), unvalidated.
  place?: { name: string; point: unknown };
  // The home place, unvalidated; absent or broken counts as no home.
  home?: unknown;
  // The place the home weather is for, unvalidated.
  weatherHome?: unknown;
}

// Two decimals, like the home weather: about a kilometre, so the exact spot is never sent.
const round2 = (v: number) => Math.round(v * 100) / 100;

// Undefined when the setting is off, the coordinates are unusable or the place is within 10 km
// of home. Home is both the home place and the weather place; without either every place with
// coordinates counts.
export function placeWeatherTarget(i: PlaceWeatherInput): WeatherPlace | undefined {
  if (!i.on || !i.place) return undefined;
  const point = validStartPoint(i.place.point);
  if (!point) return undefined;
  const refs = [validStartPoint(i.home), validStartPoint(i.weatherHome)].filter((p): p is RoutePoint => !!p);
  if (refs.length > 0 && !refs.some((ref) => weatherAtPlace(point, ref))) return undefined;
  return { name: i.place.name.trim(), lat: round2(point.lat), lon: round2(point.lon) };
}

export type PlaceWeatherState = { status: 'loading' } | { status: 'ok'; forecast: WeatherForecast } | { status: 'failed' };

export interface BriefingWeather {
  forecast?: WeatherForecast;
  // 'shown' is the weather of the place. 'failed' and 'home' (start place failed, none chosen
  // yet) mean the weather of home, and the line says so.
  place?: { name: string; state: 'shown' | 'failed' | 'home' };
}

// While the place loads the home weather shows without a name, never an empty row. On failure
// home stays with one honest line. `asking`: the Briefing is asking where the loop starts.
export function briefingWeather(target: WeatherPlace | undefined, state: PlaceWeatherState | undefined, home: WeatherForecast | undefined, asking = false): BriefingWeather {
  if (!target && asking) return { forecast: home, place: { name: '', state: 'home' } };
  if (!target || !state || state.status === 'loading') return { forecast: home };
  if (state.status === 'ok') return { forecast: state.forecast, place: { name: target.name, state: 'shown' } };
  return { forecast: home, place: { name: target.name, state: 'failed' } };
}

export function placeWeatherLine(name: string, line: string): string {
  const said = `${line.charAt(0).toLowerCase()}${line.slice(1)}`;
  return name ? weatherText.place.line(name, said) : weatherText.place.lineUnnamed(said);
}
export const placeWeatherFailed = (name: string): string => (name ? weatherText.place.failed(name) : weatherText.place.failedUnnamed);
export const PLACE_WEATHER_FROM_HOME = weatherText.place.fromHome;
export const WEATHER_AT_HOME = weatherText.place.atHome;

// The weather for a saved route starts where the route starts. Within 300 m of one of your
// places it takes that name, then the 10 km rule applies.
export function savedRouteWeatherPlace(points: readonly RoutePoint[], places: readonly Place[]): { name: string; point: RoutePoint } | undefined {
  const start = points.map((p) => validStartPoint(p)).find((p): p is RoutePoint => !!p);
  if (!start) return undefined;
  const near = nearestPlace(start, places);
  return near ? { name: near.name, point: { lat: near.lat, lon: near.lon } } : { name: '', point: start };
}

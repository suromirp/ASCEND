// Forecast, place search, past weather, air quality and rain from Open-Meteo, straight from the phone without a key.
// Only a search word, or coordinates rounded to two decimals (about a kilometre), go out; never an exact position. Only
// this file and openMeteoWarnings.ts know its field names. Weather data by Open-Meteo.com (https://open-meteo.com/),
// licence CC BY 4.0; free for non-commercial use.

import type { WeatherDay, WeatherForecast, WeatherHour, WeatherPlace } from '../models/weather';
import type { DetailConditions } from '../models/activityDetail';
import { weatherText } from '../text/weather';

export const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
export const OPEN_METEO_SITE = 'https://open-meteo.com/';
const FORECAST_DAYS = 7;

export type OpenMeteoErrorKind = 'input' | 'rate' | 'server' | 'network' | 'response';

/** The message is ready to show to the user. */
export class OpenMeteoError extends Error {
  kind: OpenMeteoErrorKind;
  constructor(kind: OpenMeteoErrorKind, message: string) {
    super(message);
    this.name = 'OpenMeteoError';
    this.kind = kind;
  }
}

const MESSAGES: Record<Exclude<OpenMeteoErrorKind, 'input'>, string> = weatherText.source;

/** Two decimals is about a kilometre: enough for the weather, not an address. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundedPlace(place: WeatherPlace): WeatherPlace {
  return { name: place.name, lat: roundCoordinate(place.lat), lon: roundCoordinate(place.lon) };
}

export function forecastUrl(place: WeatherPlace): string {
  const query = new URLSearchParams({
    latitude: String(roundCoordinate(place.lat)),
    longitude: String(roundCoordinate(place.lon)),
    hourly: 'temperature_2m,apparent_temperature,precipitation,precipitation_probability,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code,uv_index,dew_point_2m,relative_humidity_2m',
    daily: 'sunrise,sunset',
    timezone: 'auto',
    forecast_days: String(FORECAST_DAYS),
    wind_speed_unit: 'kmh',
  });
  // Commas stay readable in the address; URLSearchParams escapes them.
  return `${OPEN_METEO_FORECAST_URL}?${query.toString().replace(/%2C/g, ',')}`;
}

// Always Dutch, whatever the app speaks: the name of the chosen place is stored.
export function geocodingUrl(name: string, count = 8): string {
  const query = new URLSearchParams({ name: name.trim(), count: String(count), language: 'nl', format: 'json' });
  return `${OPEN_METEO_GEOCODING_URL}?${query.toString()}`;
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const isLocalTime = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v);

export function mapForecast(raw: unknown, place: WeatherPlace, fetchedAt: string): WeatherForecast {
  const body = raw as { hourly?: Record<string, unknown>; daily?: Record<string, unknown>; elevation?: unknown } | null;
  const h = body?.hourly;
  const d = body?.daily;
  if (!h || !d || !Array.isArray(h.time) || !Array.isArray(d.time)) throw new OpenMeteoError('response', MESSAGES.response);
  const col = (key: string): unknown[] => (Array.isArray(h[key]) ? (h[key] as unknown[]) : []);
  const temp = col('temperature_2m');
  const feels = col('apparent_temperature');
  const precip = col('precipitation');
  const prob = col('precipitation_probability');
  const wind = col('wind_speed_10m');
  const gust = col('wind_gusts_10m');
  const windDir = col('wind_direction_10m');
  const code = col('weather_code');
  const uv = col('uv_index');
  const dew = col('dew_point_2m');
  const humidity = col('relative_humidity_2m');

  const hours: WeatherHour[] = [];
  const seen = new Set<string>();
  (h.time as unknown[]).forEach((time, i) => {
    // An hour without its basic values is left out rather than guessed. On the night the clocks go back the same local
    // hour comes twice: the first one stays.
    const tempC = num(temp[i]);
    const windKmh = num(wind[i]);
    if (!isLocalTime(time) || tempC === undefined || windKmh === undefined || seen.has(time)) return;
    seen.add(time);
    hours.push({
      time,
      tempC,
      feelsC: num(feels[i]) ?? tempC,
      precipMm: Math.max(0, num(precip[i]) ?? 0),
      precipProb: num(prob[i]),
      windKmh,
      gustKmh: num(gust[i]) ?? windKmh,
      ...(num(windDir[i]) !== undefined ? { windDirDeg: ((num(windDir[i])! % 360) + 360) % 360 } : {}),
      code: num(code[i]) ?? 0,
      uvIndex: (() => { const u = num(uv[i]); return u === undefined ? undefined : Math.max(0, u); })(),
      ...(num(dew[i]) !== undefined ? { dewPointC: num(dew[i]) } : {}),
      ...(num(humidity[i]) !== undefined ? { humidityPct: Math.min(100, Math.max(0, num(humidity[i])!)) } : {}),
    });
  });
  if (hours.length === 0) throw new OpenMeteoError('response', MESSAGES.response);

  const sunrise = Array.isArray(d.sunrise) ? d.sunrise : [];
  const sunset = Array.isArray(d.sunset) ? d.sunset : [];
  const days: WeatherDay[] = [];
  (d.time as unknown[]).forEach((date, i) => {
    if (typeof date !== 'string' || !isLocalTime(sunrise[i]) || !isLocalTime(sunset[i])) return;
    days.push({ date, sunrise: sunrise[i] as string, sunset: sunset[i] as string });
  });

  // Metres above sea level; an odd value is left out.
  const elevation = num(body?.elevation);
  return { fetchedAt, place: roundedPlace(place), hours, days, ...(elevation !== undefined && elevation > -500 && elevation < 9000 ? { elevationM: Math.round(elevation) } : {}) };
}

const TIMEOUT_MS = 15_000;

export interface FetchOptions {
  fetchImpl?: typeof fetch;
  /** Stops the request from outside (a sheet that closes); the outcome is then a network error. */
  signal?: AbortSignal;
}

export async function getJson(url: string, options: FetchOptions): Promise<unknown> {
  const doFetch = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const stop = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener('abort', stop);
  // The timer runs until the body is read too: on a weak connection the headers can arrive and the body stall, which
  // would leave "Bezig…" forever.
  try {
    let response: Response;
    try {
      response = await doFetch(url, { method: 'GET', headers: { Accept: 'application/json' }, signal: controller.signal });
    } catch {
      // Offline, blocked, timed out: all the same to the user.
      throw new OpenMeteoError('network', MESSAGES.network);
    }
    if (response.status === 429) throw new OpenMeteoError('rate', MESSAGES.rate);
    if (response.status >= 500) throw new OpenMeteoError('server', MESSAGES.server);
    if (!response.ok) throw new OpenMeteoError('response', MESSAGES.response);
    try {
      return await response.json();
    } catch {
      throw new OpenMeteoError(controller.signal.aborted ? 'network' : 'response', controller.signal.aborted ? MESSAGES.network : MESSAGES.response);
    }
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', stop);
  }
}

export async function fetchForecast(place: WeatherPlace, options: FetchOptions & { now?: Date } = {}): Promise<WeatherForecast> {
  const body = await getJson(forecastUrl(place), options);
  return mapForecast(body, place, (options.now ?? new Date()).toISOString());
}

/** With enough to tell two places of the same name apart. */
export interface PlaceResult extends WeatherPlace {
  /** Province or state. */
  region?: string;
  country?: string;
}

export function mapPlaces(raw: unknown): PlaceResult[] {
  const results = (raw as { results?: unknown } | null)?.results;
  // Nothing found comes back without a `results` key at all.
  if (results === undefined) return [];
  if (!Array.isArray(results)) throw new OpenMeteoError('response', MESSAGES.response);
  const out: PlaceResult[] = [];
  for (const r of results as Record<string, unknown>[]) {
    const lat = num(r?.latitude);
    const lon = num(r?.longitude);
    if (typeof r?.name !== 'string' || !r.name || lat === undefined || lon === undefined) continue;
    out.push({
      name: r.name,
      lat: roundCoordinate(lat),
      lon: roundCoordinate(lon),
      region: typeof r.admin1 === 'string' && r.admin1 !== r.name ? r.admin1 : undefined,
      country: typeof r.country === 'string' ? r.country : undefined,
    });
  }
  return out;
}

export async function searchPlaces(name: string, options: FetchOptions = {}): Promise<PlaceResult[]> {
  const query = name.trim();
  if (query.length < 2) throw new OpenMeteoError('input', weatherText.source.twoLetters);
  return mapPlaces(await getJson(geocodingUrl(query), options));
}

export function openMeteoErrorMessage(err: unknown): string {
  return err instanceof OpenMeteoError ? err.message : MESSAGES.network;
}

// The weather of a training that is done: the forecast endpoint with `past_days`, up to 92 days back, at the rounded
// place. The track is never sent.

const MAX_PAST_DAYS = 92;

export function pastConditionsUrl(place: WeatherPlace, daysBack: number): string {
  const query = new URLSearchParams({
    latitude: String(roundCoordinate(place.lat)),
    longitude: String(roundCoordinate(place.lon)),
    hourly: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m,wind_direction_10m',
    timezone: 'auto',
    past_days: String(Math.min(MAX_PAST_DAYS, Math.max(0, Math.round(daysBack)))),
    forecast_days: '1',
    wind_speed_unit: 'kmh',
  });
  return `${OPEN_METEO_FORECAST_URL}?${query.toString().replace(/%2C/g, ',')}`;
}

/** Averaged from the hour the training started in to the hour it ended in. Undefined without a usable hour. */
export function mapPastConditions(raw: unknown, startLocal: string, durationSec: number): DetailConditions | undefined {
  const h = (raw as { hourly?: Record<string, unknown> } | null)?.hourly;
  if (!h || !Array.isArray(h.time)) throw new OpenMeteoError('response', MESSAGES.response);
  const startMs = Date.parse(`${startLocal.slice(0, 16)}:00Z`);
  if (!Number.isFinite(startMs)) return undefined;
  const firstHour = Math.floor(startMs / 3_600_000) * 3_600_000;
  const lastHour = Math.floor((startMs + Math.max(0, durationSec) * 1000) / 3_600_000) * 3_600_000;
  const col = (key: string): unknown[] => (Array.isArray(h[key]) ? (h[key] as unknown[]) : []);
  const temp = col('temperature_2m');
  const feels = col('apparent_temperature');
  const humidity = col('relative_humidity_2m');
  const rain = col('precipitation');
  const wind = col('wind_speed_10m');
  const gust = col('wind_gusts_10m');
  const picked: number[] = [];
  (h.time as unknown[]).forEach((time, i) => {
    if (!isLocalTime(time)) return;
    const ms = Date.parse(`${time}:00Z`);
    if (ms >= firstHour && ms <= lastHour && num(temp[i]) !== undefined) picked.push(i);
  });
  if (picked.length === 0) return undefined;
  const mean = (values: unknown[]): number | undefined => {
    const xs = picked.map((i) => num(values[i])).filter((v): v is number => v !== undefined);
    return xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined;
  };
  const gustMax = Math.max(...picked.map((i) => num(gust[i]) ?? -1));
  const r1 = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * 10) / 10);
  const out: DetailConditions = { source: 'lookup' };
  const entries: [keyof DetailConditions, number | undefined][] = [
    ['tempC', r1(mean(temp))],
    ['feelsC', r1(mean(feels))],
    ['windKmh', r1(mean(wind))],
    ['gustKmh', r1(gustMax >= 0 ? gustMax : undefined)],
    ['humidityPct', r1(mean(humidity))],
    ['rainMm', r1(picked.map((i) => Math.max(0, num(rain[i]) ?? 0)).reduce((a, b) => a + b, 0))],
  ];
  for (const [key, value] of entries) if (value !== undefined) (out as unknown as Record<string, number>)[key] = value;
  return out;
}

export interface HourlyWindPoint {
  /** Seconds from the start of the training to the hour mark; negative for the hour it began in. */
  atSec: number;
  speedKmh: number;
  /** The direction the wind comes from, degrees clockwise from north. */
  fromDeg: number;
}

/** For the wind against the runner per kilometre. Empty when the answer has no usable hour. */
export function mapPastWind(raw: unknown, startLocal: string, durationSec: number): HourlyWindPoint[] {
  const h = (raw as { hourly?: Record<string, unknown> } | null)?.hourly;
  if (!h || !Array.isArray(h.time)) return [];
  const startMs = Date.parse(`${startLocal.slice(0, 16)}:00Z`);
  if (!Number.isFinite(startMs)) return [];
  const speed = Array.isArray(h.wind_speed_10m) ? (h.wind_speed_10m as unknown[]) : [];
  const dir = Array.isArray(h.wind_direction_10m) ? (h.wind_direction_10m as unknown[]) : [];
  const out: HourlyWindPoint[] = [];
  (h.time as unknown[]).forEach((time, i) => {
    if (!isLocalTime(time)) return;
    const atSec = (Date.parse(`${time}:00Z`) - startMs) / 1000;
    const v = num(speed[i]);
    const d = num(dir[i]);
    // The hours the training touched, with some on both sides to read the nearest from.
    if (v === undefined || d === undefined || atSec < -7200 || atSec > durationSec + 7200) return;
    out.push({ atSec, speedKmh: v, fromDeg: d });
  });
  return out;
}

/** One request for both the conditions and the wind of each hour. Only the rounded place goes out, never the track. */
export async function fetchPastWeather(
  place: WeatherPlace,
  startLocal: string,
  durationSec: number,
  daysBack: number,
  options: FetchOptions = {},
): Promise<{ conditions?: DetailConditions; wind: HourlyWindPoint[] } | undefined> {
  if (daysBack > MAX_PAST_DAYS) return undefined;
  const raw = await getJson(pastConditionsUrl(place, daysBack), options);
  return { conditions: mapPastConditions(raw, startLocal, durationSec), wind: mapPastWind(raw, startLocal, durationSec) };
}

// Air quality at the same rounded place. Asked only on a day with a hard training outside, and kept as a cache that
// never goes into a backup (storage/weather/airQuality.ts).

const OPEN_METEO_AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
export const AIR_DAYS = 4;

export interface AirQualityHour {
  /** 'YYYY-MM-DDTHH:00', local time of the place. */
  time: string;
  /** European AQI. */
  aqi?: number;
  /** µg/m³. */
  ozone?: number;
  /** µg/m³. */
  pm25?: number;
}

export interface AirQualityForecast {
  fetchedAt: string;
  place: WeatherPlace;
  hours: AirQualityHour[];
}

export function airQualityUrl(place: WeatherPlace): string {
  const query = new URLSearchParams({
    latitude: String(roundCoordinate(place.lat)),
    longitude: String(roundCoordinate(place.lon)),
    hourly: 'european_aqi,ozone,pm2_5',
    timezone: 'auto',
    forecast_days: String(AIR_DAYS),
  });
  return `${OPEN_METEO_AIR_URL}?${query.toString().replace(/%2C/g, ',')}`;
}

export function mapAirQuality(raw: unknown, place: WeatherPlace, fetchedAt: string): AirQualityForecast {
  const h = (raw as { hourly?: Record<string, unknown> } | null)?.hourly;
  if (!h || !Array.isArray(h.time)) throw new OpenMeteoError('response', MESSAGES.response);
  const col = (key: string): unknown[] => (Array.isArray(h[key]) ? (h[key] as unknown[]) : []);
  const aqi = col('european_aqi');
  const ozone = col('ozone');
  const pm = col('pm2_5');
  const hours: AirQualityHour[] = [];
  (h.time as unknown[]).forEach((time, i) => {
    if (!isLocalTime(time)) return;
    const hour: AirQualityHour = { time };
    const a = num(aqi[i]);
    const o = num(ozone[i]);
    const p = num(pm[i]);
    if (a !== undefined && a >= 0) hour.aqi = a;
    if (o !== undefined && o >= 0) hour.ozone = o;
    if (p !== undefined && p >= 0) hour.pm25 = p;
    if (Object.keys(hour).length > 1) hours.push(hour);
  });
  return { fetchedAt, place: roundedPlace(place), hours };
}

export async function fetchAirQuality(place: WeatherPlace, options: FetchOptions & { now?: Date } = {}): Promise<AirQualityForecast> {
  const body = await getJson(airQualityUrl(place), options);
  return mapAirQuality(body, place, (options.now ?? new Date()).toISOString());
}

// Rain in the coming hours, at the same rounded place. A slot holds the rain of the 15 minutes before its time, and
// `utc_offset_seconds` tells what the clock is at the place. Asked only shortly before an outdoor training today, and
// kept in memory only (storage/weather/rainSoon.ts).

const RAIN_SLOTS = 16;

interface RainSlot {
  // 'YYYY-MM-DDTHH:MM', local time of the place, the END of the 15 minutes.
  time: string;
  mm: number;
}

export interface RainSoonForecast {
  fetchedAt: string;
  place: WeatherPlace;
  utcOffsetSec: number;
  slots: RainSlot[];
}

export function rainSoonUrl(place: WeatherPlace): string {
  const query = new URLSearchParams({
    latitude: String(roundCoordinate(place.lat)),
    longitude: String(roundCoordinate(place.lon)),
    minutely_15: 'precipitation',
    forecast_minutely_15: String(RAIN_SLOTS),
    timezone: 'auto',
  });
  return `${OPEN_METEO_FORECAST_URL}?${query.toString().replace(/%2C/g, ',')}`;
}

/**
 * A slot without a usable time or amount is left out. An answer without any slot is an error, so that nobody shows a
 * rain line on nothing.
 */
export function mapRainSoon(raw: unknown, place: WeatherPlace, fetchedAt: string): RainSoonForecast {
  const body = raw as { minutely_15?: Record<string, unknown>; utc_offset_seconds?: unknown } | null;
  const m = body?.minutely_15;
  const offset = num(body?.utc_offset_seconds);
  if (!m || !Array.isArray(m.time) || !Array.isArray(m.precipitation) || offset === undefined) throw new OpenMeteoError('response', MESSAGES.response);
  const slots: RainSlot[] = [];
  (m.time as unknown[]).forEach((time, i) => {
    const mm = num((m.precipitation as unknown[])[i]);
    if (isLocalTime(time) && mm !== undefined) slots.push({ time, mm: Math.max(0, mm) });
  });
  if (slots.length === 0) throw new OpenMeteoError('response', MESSAGES.response);
  return { fetchedAt, place: roundedPlace(place), utcOffsetSec: offset, slots };
}

export async function fetchRainSoon(place: WeatherPlace, options: FetchOptions & { now?: Date } = {}): Promise<RainSoonForecast> {
  const body = await getJson(rainSoonUrl(place), options);
  return mapRainSoon(body, place, (options.now ?? new Date()).toISOString());
}

// Mountain weather at a height. `elevation` makes Open-Meteo work out the temperature for that height instead of the
// height of its grid; wind, thunder and the freezing level stay those of the grid. Kept as a cache that never goes into
// a backup (storage/weather/mountainWeather.ts).

const MOUNTAIN_DAYS = 3;
export const MIN_ELEVATION_M = 200;
export const MAX_ELEVATION_M = 4800;

export interface MountainHour {
  /** 'YYYY-MM-DDTHH:00', local time of the place. */
  time: string;
  /** At the height asked for. */
  tempC: number;
  gustKmh?: number;
  /** Energy for thunderstorms, in J/kg. */
  capeJkg?: number;
  /** Freezing level, metres above sea level. */
  freezingM?: number;
  /** WMO weather code. */
  code?: number;
}

export interface MountainForecast {
  fetchedAt: string;
  place: WeatherPlace;
  elevationM: number;
  hours: MountainHour[];
}

export function mountainForecastUrl(place: WeatherPlace, elevationM: number): string {
  const query = new URLSearchParams({
    latitude: String(roundCoordinate(place.lat)),
    longitude: String(roundCoordinate(place.lon)),
    elevation: String(Math.round(elevationM)),
    hourly: 'temperature_2m,wind_gusts_10m,cape,freezing_level_height,weather_code',
    timezone: 'auto',
    forecast_days: String(MOUNTAIN_DAYS),
    wind_speed_unit: 'kmh',
  });
  return `${OPEN_METEO_FORECAST_URL}?${query.toString().replace(/%2C/g, ',')}`;
}

export function mapMountainForecast(raw: unknown, place: WeatherPlace, elevationM: number, fetchedAt: string): MountainForecast {
  const h = (raw as { hourly?: Record<string, unknown> } | null)?.hourly;
  if (!h || !Array.isArray(h.time)) throw new OpenMeteoError('response', MESSAGES.response);
  const col = (key: string): unknown[] => (Array.isArray(h[key]) ? (h[key] as unknown[]) : []);
  const temp = col('temperature_2m');
  const gust = col('wind_gusts_10m');
  const cape = col('cape');
  const freezing = col('freezing_level_height');
  const code = col('weather_code');
  const hours: MountainHour[] = [];
  (h.time as unknown[]).forEach((time, i) => {
    const tempC = num(temp[i]);
    if (!isLocalTime(time) || tempC === undefined) return;
    const hour: MountainHour = { time, tempC };
    const g = num(gust[i]);
    const c = num(cape[i]);
    const f = num(freezing[i]);
    const w = num(code[i]);
    if (g !== undefined && g >= 0) hour.gustKmh = g;
    if (c !== undefined && c >= 0) hour.capeJkg = c;
    if (f !== undefined) hour.freezingM = f;
    if (w !== undefined) hour.code = w;
    hours.push(hour);
  });
  if (hours.length === 0) throw new OpenMeteoError('response', MESSAGES.response);
  return { fetchedAt, place: roundedPlace(place), elevationM: Math.round(elevationM), hours };
}

export async function fetchMountainForecast(place: WeatherPlace, elevationM: number, options: FetchOptions & { now?: Date } = {}): Promise<MountainForecast> {
  const body = await getJson(mountainForecastUrl(place, elevationM), options);
  return mapMountainForecast(body, place, elevationM, (options.now ?? new Date()).toISOString());
}

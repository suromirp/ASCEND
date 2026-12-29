// Weather for one training: the hours you usually train, the weather in them and whether it is
// still light at the end.

import { SESSION_STYLE } from '../../data/sessionStyle';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { WeatherForecast, WeatherHour } from '../../models/weather';
import { isIndoorLog, logSport, templateSport } from '../history/sports';
import { addDays, daysBetween, isoWeekday, toISODate } from '../../utils/dates';
import { deriveSessionStatus } from '../history/sessionStatus';
import { pad } from '../../utils/pad';
import { formatClock } from '../../utils/clock';
import { joinNL } from '../../utils/joinNL';
import { median } from '../../utils/stats';
import { decimalSign } from '../../utils/number';
import { weatherText } from '../../text/weather';

// With at least MIN_LOGS outdoor trainings of the sport in the last 10 weeks: the median start
// of those, same kind of day first, where the start is the finish time minus the duration.
// Otherwise the fixed default.
export const DEFAULT_WEEKDAY_HOUR = 18;
export const DEFAULT_WEEKEND_HOUR = 10;
export const MIN_LOGS = 3;
const LOOKBACK_DAYS = 70;
const EARLIEST_HOUR = 5;
const LATEST_HOUR = 21;

export interface UsualStart {
  hour: number;
  // 'logs' comes from earlier trainings, 'standaard' is the fixed default.
  basis: 'logs' | 'standaard';
}

const isWeekend = (date: string) => isoWeekday(date) >= 6;

export function usualStartHour(template: SessionTemplate, logs: SessionLog[], date: string): UsualStart {
  const fallback: UsualStart = { hour: isWeekend(date) ? DEFAULT_WEEKEND_HOUR : DEFAULT_WEEKDAY_HOUR, basis: 'standaard' };
  const sport = templateSport(template);
  if (!sport) return fallback;
  const starts = logs
    .filter((l) => logSport(l) === sport && !isIndoorLog(l) && l.durationMinutes > 0)
    .filter((l) => { const ago = daysBetween(l.completedDate, date); return ago >= 0 && ago <= LOOKBACK_DAYS; })
    .map((l) => {
      const end = new Date(l.completedAt);
      if (Number.isNaN(end.getTime())) return undefined;
      const start = end.getHours() + end.getMinutes() / 60 - l.durationMinutes / 60;
      return start >= EARLIEST_HOUR && start <= LATEST_HOUR ? { date: l.completedDate, start } : undefined;
    })
    .filter((s): s is { date: string; start: number } => !!s);
  const sameKind = starts.filter((s) => isWeekend(s.date) === isWeekend(date));
  const pool = sameKind.length >= MIN_LOGS ? sameKind : starts;
  if (pool.length < MIN_LOGS) return fallback;
  const hour = Math.min(LATEST_HOUR, Math.max(EARLIEST_HOUR, Math.round(median(pool.map((s) => s.start)))));
  return { hour, basis: 'logs' };
}

export type WeatherVerdict = 'prima' | 'let_op' | 'slecht';

// Codes, not texts: the words stand in text/weather, and other files compare with these.
type BadReason = 'onweer' | 'ijzel' | 'zware sneeuw' | 'storm' | 'zware regen' | 'extreme hitte' | 'strenge kou';
type WatchReason = 'harde wind' | 'regen' | 'sneeuw' | 'mist' | 'warm' | 'koud';
export type WeatherReason = BadReason | WatchReason;

// Wind speeds are 10 m averages in km/h; Beaufort 6 starts at 39, 8 at 62, 9 at 75.
export const WEATHER_RULES = {
  // Strong wind (watch), storm (bad).
  windWatch: 38,
  gustWatch: 65,
  windBad: 62,
  gustBad: 90,
  // Rain (watch), heavy rain (bad), in millimetres of water.
  rainWatchTotal: 1,
  rainWatchHour: 0.5,
  rainBadTotal: 10,
  rainBadHour: 4,
  // Heat and cold on the felt temperature in degrees.
  heatWatch: 27,
  heatBad: 32,
  coldWatch: -5,
  coldBad: -15,
} as const;

const THUNDER = new Set([95, 96, 99]);
// Ice on the road and on the path.
const FREEZING = new Set([56, 57, 66, 67]);
const HEAVY_SNOW = new Set([75, 86]);
const SNOW = new Set([71, 73, 77, 85]);
const FOG = new Set([45, 48]);

interface Daylight {
  // 'HH:MM'
  sunrise: string;
  // 'HH:MM'
  sunset: string;
  // You finish after sunset or start before sunrise: take a light.
  endsAfterSunset: boolean;
  startsBeforeSunrise: boolean;
  lampNeeded: boolean;
}

export interface SessionWeather {
  date: string;
  startHour: number;
  // Exclusive.
  endHour: number;
  // Forecast hours the figures are taken from.
  hours: number;
  // Average over the window.
  tempC: number;
  // Average felt temperature.
  feelsC: number;
  // Total over the window.
  precipMm: number;
  // Highest chance of precipitation.
  precipProb?: number;
  // Highest.
  windKmh: number;
  // Highest.
  gustKmh: number;
  // Highest UV index in the window; absent when the forecast has none.
  uvIndex?: number;
  // Highest dew point in the window; absent when the forecast has none.
  dewPointC?: number;
  verdict: WeatherVerdict;
  // Everything behind the verdict.
  reasons: WeatherReason[];
  // The reasons that carry the verdict.
  watch: WatchReason[];
  bad: BadReason[];
  daylight?: Daylight;
  // The text of the one-line summary.
  line: string;
}

const hourKey = (date: string, hour: number) => `${date}T${pad(hour)}:00`;
const minutesOfClock = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));

export function clockNL(hhmm: string): string {
  return `${pad(Number(hhmm.slice(0, 2)))}:${hhmm.slice(3, 5)}`;
}

export interface SessionWeatherInput {
  forecast: WeatherForecast;
  date: string;
  startHour: number;
  durationMinutes: number;
  // Only used to cut off the part of today that is already over.
  now?: Date;
}

export function sessionWeather({ forecast, date, startHour, durationMinutes, now }: SessionWeatherInput): SessionWeather | undefined {
  let from = startHour;
  // Later today you can only train from now on.
  if (now && toISODate(now) === date) from = Math.max(from, now.getHours());
  const length = Math.max(1, Math.ceil(durationMinutes / 60));
  const to = Math.min(24, from + length);
  const byTime = new Map(forecast.hours.map((h) => [h.time, h]));
  const hours: WeatherHour[] = [];
  for (let h = from; h < to; h++) {
    const hour = byTime.get(hourKey(date, h));
    if (hour) hours.push(hour);
  }
  if (hours.length === 0) return undefined;

  const avg = (pick: (h: WeatherHour) => number) => hours.reduce((sum, h) => sum + pick(h), 0) / hours.length;
  const tempC = avg((h) => h.tempC);
  const feelsC = avg((h) => h.feelsC);
  const precipMm = hours.reduce((sum, h) => sum + h.precipMm, 0);
  const maxHourMm = Math.max(...hours.map((h) => h.precipMm));
  const probs = hours.map((h) => h.precipProb).filter((p): p is number => p !== undefined);
  const precipProb = probs.length ? Math.max(...probs) : undefined;
  const windKmh = Math.max(...hours.map((h) => h.windKmh));
  const gustKmh = Math.max(...hours.map((h) => h.gustKmh));
  const maxFeels = Math.max(...hours.map((h) => h.feelsC));
  const minFeels = Math.min(...hours.map((h) => h.feelsC));
  const uvs = hours.map((h) => h.uvIndex).filter((u): u is number => u !== undefined);
  const uvIndex = uvs.length ? Math.max(...uvs) : undefined;
  const dews = hours.map((h) => h.dewPointC).filter((u): u is number => u !== undefined);
  const dewPointC = dews.length ? Math.max(...dews) : undefined;
  const codes = hours.map((h) => h.code);
  const R = WEATHER_RULES;

  const bad: BadReason[] = [];
  const watch: WatchReason[] = [];
  if (codes.some((c) => THUNDER.has(c))) bad.push('onweer');
  if (codes.some((c) => FREEZING.has(c))) bad.push('ijzel');
  if (codes.some((c) => HEAVY_SNOW.has(c))) bad.push('zware sneeuw');
  if (windKmh >= R.windBad || gustKmh >= R.gustBad) bad.push('storm');
  if (precipMm >= R.rainBadTotal || maxHourMm >= R.rainBadHour) bad.push('zware regen');
  if (maxFeels >= R.heatBad) bad.push('extreme hitte');
  if (minFeels <= R.coldBad) bad.push('strenge kou');

  const heavyRain = bad.includes('zware regen');
  if (!bad.includes('storm') && (windKmh >= R.windWatch || gustKmh >= R.gustWatch)) watch.push('harde wind');
  if (!heavyRain && !bad.includes('ijzel') && (precipMm >= R.rainWatchTotal || maxHourMm >= R.rainWatchHour)) watch.push('regen');
  if (codes.some((c) => SNOW.has(c)) && !bad.includes('zware sneeuw')) watch.push('sneeuw');
  if (codes.some((c) => FOG.has(c))) watch.push('mist');
  if (maxFeels >= R.heatWatch && !bad.includes('extreme hitte')) watch.push('warm');
  if (minFeels <= R.coldWatch && !bad.includes('strenge kou')) watch.push('koud');

  const verdict: WeatherVerdict = bad.length ? 'slecht' : watch.length ? 'let_op' : 'prima';

  const day = forecast.days.find((d) => d.date === date);
  let daylight: Daylight | undefined;
  if (day) {
    const startMin = from * 60;
    const endMin = startMin + durationMinutes;
    const endsAfterSunset = endMin > minutesOfClock(day.sunset);
    const startsBeforeSunrise = startMin < minutesOfClock(day.sunrise);
    daylight = {
      sunrise: day.sunrise.slice(11, 16),
      sunset: day.sunset.slice(11, 16),
      endsAfterSunset,
      startsBeforeSunrise,
      lampNeeded: endsAfterSunset || startsBeforeSunrise,
    };
  }

  const result: SessionWeather = {
    date, startHour: from, endHour: to, hours: hours.length, tempC, feelsC, precipMm, precipProb, windKmh, gustKmh, uvIndex, ...(dewPointC !== undefined ? { dewPointC } : {}),
    verdict, reasons: [...bad, ...watch], watch, bad, daylight, line: '',
  };
  result.line = weatherLine(result);
  return result;
}

export interface WeatherRuleRow {
  label: string;
  text: string;
}

const mm = (n: number) => String(n).replace('.', decimalSign());

// The numbers of WEATHER_RULES as rows for the Weather page, so the page never says something
// else than the engine. The fine verdict has no thresholds: it is what is left.
export function weatherRuleRows(): { watch: WeatherRuleRow[]; bad: WeatherRuleRow[] } {
  const R = WEATHER_RULES;
  const T = weatherText.rules;
  return {
    watch: [
      { label: T.warm, text: T.feelsOrMore(R.heatWatch) },
      { label: T.cold, text: T.feelsOrColder(R.coldWatch) },
      { label: T.wind, text: T.windOrGusts(R.windWatch, R.gustWatch) },
      { label: T.rain, text: T.rainWatch(mm(R.rainWatchTotal), mm(R.rainWatchHour)) },
      { label: T.snow, text: T.someSnow },
      { label: T.fog, text: T.poorSight },
    ],
    bad: [
      { label: T.thunder, text: T.thunderToo },
      { label: T.storm, text: T.windOrGusts(R.windBad, R.gustBad) },
      { label: T.heavyRain, text: T.rainBad(mm(R.rainBadHour), mm(R.rainBadTotal)) },
      { label: T.heat, text: T.feelsOrMore(R.heatBad) },
      { label: T.frost, text: T.feelsOrColder(R.coldBad) },
    ],
  };
}

export function rainPhrase(w: SessionWeather): string {
  const said = (['onweer', 'ijzel', 'zware sneeuw', 'sneeuw', 'zware regen', 'regen', 'mist'] as const).find((r) => w.reasons.includes(r));
  if (said === 'regen' && w.precipMm < 2.5) return weatherText.lightRain;
  if (said) return weatherText.reason[said];
  return (w.precipProb ?? 0) >= 50 ? weatherText.maybeShower : weatherText.dry;
}

// The verdict says to mind the wind (a storm is its own, heavier reason).
export const strongWind = (w: Pick<SessionWeather, 'watch'>): boolean => w.watch.includes('harde wind');

export function windPhrase(w: SessionWeather): string | undefined {
  if (w.bad.includes('storm')) return weatherText.stormGusts(Math.round(w.gustKmh));
  if (strongWind(w)) return weatherText.strongGusts(Math.round(w.gustKmh));
  return undefined;
}

// `short`: the clothing advice already says what to take for the dark.
function daylightPhrase(d: Daylight, short = false): string {
  if (!d.lampNeeded) return weatherText.lightUntil(clockNL(d.sunset));
  const dark = d.endsAfterSunset ? weatherText.darkFrom(clockNL(d.sunset)) : weatherText.darkUntil(clockNL(d.sunrise));
  return short ? dark : weatherText.takeLamp(dark);
}

// From this wind (km/h, highest hour) the line names the wind. Our own choice.
const LINE_WIND_KMH = 15;

// Temperature, with felt temperature and a breeze under strong wind. Also the start of the
// weather row in the Briefing.
export function temperatureHead(w: SessionWeather): string {
  const { tempC, feelsC, breezeKmh } = temperatureFacts(w);
  const head = feelsC !== undefined ? weatherText.temperatureFeels(tempC, feelsC) : weatherText.temperature(tempC);
  return breezeKmh !== undefined ? `${head}, ${weatherText.windSpeed(breezeKmh)}` : head;
}

// The numbers of that head, for a sentence and for a picture. `feelsC` and `breezeKmh` only when they matter.
export function temperatureFacts(w: SessionWeather): { tempC: number; feelsC?: number; breezeKmh?: number } {
  const tempC = Math.round(w.tempC);
  const feelsC = Math.round(w.feelsC);
  const wind = !!windPhrase(w);
  // Wind below strong still cools: from LINE_WIND_KMH it is named, and then a felt temperature
  // two degrees colder too.
  const breeze = !wind && w.windKmh >= LINE_WIND_KMH;
  const showFeels = Math.abs(feelsC - tempC) >= 4 || ((breeze || wind) && tempC - feelsC >= 2);
  return { tempC, ...(showFeels ? { feelsC } : {}), ...(breeze ? { breezeKmh: Math.round(w.windKmh) } : {}) };
}

// The wind alone, for the clothing sentence when the weather line is off.
export function windOnlyPhrase(w: SessionWeather): string | undefined {
  return windPhrase(w) ?? (w.windKmh >= LINE_WIND_KMH ? weatherText.windSpeed(Math.round(w.windKmh)) : undefined);
}

export function weatherLine(w: SessionWeather, opts: { darkInClothing?: boolean } = {}): string {
  const wind = windPhrase(w);
  const parts = [temperatureHead(w)];
  parts.push(rainPhrase(w));
  if (wind) parts.push(wind);
  for (const r of ['warm', 'koud', 'extreme hitte', 'strenge kou'] as const) if (w.reasons.includes(r)) parts.push(weatherText.reason[r]);
  if (w.daylight) parts.push(daylightPhrase(w.daylight, opts.darkInClothing));
  return parts.join(', ');
}

export const reasonWords = (reasons: readonly WeatherReason[]): string[] => reasons.map((r) => weatherText.reason[r]);

// The verdict as a short sentence.
export function verdictLine(w: Pick<SessionWeather, 'verdict' | 'watch' | 'bad'>): string {
  if (w.verdict === 'slecht') return weatherText.badWeather(joinNL(reasonWords(w.bad)));
  if (w.verdict === 'let_op') return weatherText.watchOut(joinNL(reasonWords(w.watch)));
  return weatherText.fineWeather;
}

// A lower number is better.
export const VERDICT_RANK: Record<WeatherVerdict, number> = { prima: 0, let_op: 1, slecht: 2 };

// Running, rucksack walks, hikes and rides happen outside. A treadmill run still counts: the
// proposal offers a better day and never forces one.
export function isWeatherSensitive(template: SessionTemplate): boolean {
  // A training that can also be done indoors does not care about the weather.
  if (SESSION_STYLE[template.id]?.weather === false) return false;
  return template.type !== 'strength' && template.type !== 'recovery' && templateSport(template) !== undefined;
}

// The "updated at" label from the fetch time.
export function updatedLabel(fetchedAt: string): string {
  const d = new Date(fetchedAt);
  if (Number.isNaN(d.getTime())) return weatherText.updatedUnknown;
  return weatherText.updatedAt(formatClock(d));
}

// Older than this and the line says when it was last updated.
const STALE_AFTER_MINUTES = 120;

export function isForecastStale(fetchedAt: string, now: Date, maxMinutes = STALE_AFTER_MINUTES): boolean {
  const at = Date.parse(fetchedAt);
  return !Number.isFinite(at) || now.getTime() - at > maxMinutes * 60_000;
}

export function weatherForTraining(input: {
  forecast: WeatherForecast | undefined;
  template: SessionTemplate;
  logs: SessionLog[];
  date: string;
  durationMinutes: number;
  now?: Date;
}): SessionWeather | undefined {
  if (!input.forecast || !isWeatherSensitive(input.template)) return undefined;
  const { hour } = usualStartHour(input.template, input.logs, input.date);
  return sessionWeather({ forecast: input.forecast, date: input.date, startHour: hour, durationMinutes: input.durationMinutes, now: input.now });
}

// The first open outdoor training from today up to `days` days ahead, for the top of the Weather
// page.
export function nextOutdoorTraining(
  planned: PlannedSession[],
  logs: SessionLog[],
  templateById: Map<string, SessionTemplate>,
  today: string,
  days = 7,
): { session: PlannedSession; template: SessionTemplate; date: string } | undefined {
  for (let offset = 0; offset < days; offset++) {
    const date = addDays(today, offset);
    const onDay = planned.filter((s) => s.scheduledDate === date).sort((a, b) => a.order - b.order);
    for (const session of onDay) {
      const status = deriveSessionStatus(session, logs).status;
      if (status === 'completed' || status === 'skipped') continue;
      const template = templateById.get(session.templateId);
      if (template && isWeatherSensitive(template)) return { session, template, date };
    }
  }
  return undefined;
}

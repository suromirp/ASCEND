// The weather page in numbers: the course of a day per hour, the three facts beside the verdict, the verdict
// as a bare label and the outdoor trainings of the week. Everything comes from the forecast the app already has; the
// verdict itself stays with sessionWeather, so this page, Vandaag and the swap proposal agree.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { WeatherForecast } from '../../models/weather';
import { templateSport } from '../history/sports';
import { deriveSessionStatus } from '../history/sessionStatus';
import { BEST_MOMENT_RULES } from '../today/bestMoment';
import { windWord } from '../route/routeWind';
import { addDays, daysBetween, toISODate } from '../../utils/dates';
import { capitalize } from '../../utils/capitalize';
import { joinNL } from '../../utils/joinNL';
import { pad } from '../../utils/pad';
import { clockNL, isWeatherSensitive, reasonWords, sessionWeather, strongWind, usualStartHour, type SessionWeather } from './weather';
import { summarizeDay, type DaySky } from './dayWeather';
import { weatherPageText } from '../../text/weatherPage';

const COURSE_RULES = {
  // The part of the day the graph shows; the last hour is the right edge.
  fromHour: 6,
  toHour: 22,
  // Under this much water the page says no amount: the forecast is not that fine.
  dryBelowMm: 0.1,
  wholeFromMm: 1,
} as const;

interface CourseHour {
  hour: number;
  tempC: number;
  // Chance of rain or snow in that hour, 0 to 100; absent when the forecast gives none.
  precipProb?: number;
}

export interface DayCourse {
  date: string;
  fromHour: number;
  toHour: number;
  // One per hour mark from fromHour up to and including toHour, where the forecast has it.
  hours: CourseHour[];
  // Hours since midnight with a fraction, and the clock as text; absent without sunrise and sunset for that day.
  sunriseAt?: number;
  sunsetAt?: number;
  sunrise?: string;
  sunset?: string;
}

const clockHours = (iso: string) => Number(iso.slice(11, 13)) + Number(iso.slice(14, 16)) / 60;

// Undefined when the day has fewer than two hours in the forecast: a line needs two points.
export function dayCourse(forecast: WeatherForecast | undefined, date: string): DayCourse | undefined {
  if (!forecast) return undefined;
  const R = COURSE_RULES;
  const byTime = new Map(forecast.hours.map((h) => [h.time, h]));
  const hours: CourseHour[] = [];
  for (let hour = R.fromHour; hour <= R.toHour; hour++) {
    const at = byTime.get(`${date}T${pad(hour)}:00`);
    if (at) hours.push({ hour, tempC: Math.round(at.tempC), ...(at.precipProb !== undefined ? { precipProb: at.precipProb } : {}) });
  }
  if (hours.length < 2) return undefined;
  const day = forecast.days.find((d) => d.date === date);
  return {
    date,
    fromHour: R.fromHour,
    toHour: R.toHour,
    hours,
    ...(day ? { sunriseAt: clockHours(day.sunrise), sunsetAt: clockHours(day.sunset), sunrise: clockNL(day.sunrise.slice(11, 16)), sunset: clockNL(day.sunset.slice(11, 16)) } : {}),
  };
}

// The hours a training of this length can start in: inside the graph, in the forecast, and today not in the past.
export function startHours(course: DayCourse, durationMinutes: number, now: Date): number[] {
  const length = Math.max(1, Math.ceil(durationMinutes / 60));
  const known = new Set(course.hours.map((h) => h.hour));
  const first = toISODate(now) === course.date ? now.getHours() : 0;
  const out: number[] = [];
  for (let hour = course.fromHour; hour + length <= course.toHour; hour++) {
    if (hour >= first && known.has(hour)) out.push(hour);
  }
  return out;
}

// The weather of a training at its usual hour, or at the hour picked on the page. `usualHour` is the hour shown
// without a pick.
export function weatherAtHour(input: {
  forecast: WeatherForecast | undefined;
  template: SessionTemplate;
  logs: SessionLog[];
  date: string;
  durationMinutes: number;
  pickedHour?: number;
  now?: Date;
}): { weather: SessionWeather; usualHour: number } | undefined {
  const forecast = input.forecast;
  if (!forecast || !isWeatherSensitive(input.template)) return undefined;
  const at = (startHour: number) => sessionWeather({ forecast, date: input.date, startHour, durationMinutes: input.durationMinutes, now: input.now });
  // Later today than the usual hour, the weather counts from now on: that is the hour to go back to.
  const usual = at(usualStartHour(input.template, input.logs, input.date).hour);
  const weather = input.pickedHour === undefined ? usual : at(input.pickedHour);
  return weather ? { weather, usualHour: usual?.startHour ?? weather.startHour } : undefined;
}

export interface WeatherFact {
  value: string;
  note?: string;
  // Part of what the verdict warns about.
  warn: boolean;
}

export interface WeatherFacts {
  // `snow`: what falls is snow, so the tile is named after it.
  rain: WeatherFact & { snow: boolean };
  wind: WeatherFact;
  light?: WeatherFact & { dark: boolean };
}

// Rain, wind and light, each said once. The chance is the highest of the hours, the amount their sum in whole
// millimetres: finer than that the forecast is not.
export function weatherFacts(w: SessionWeather, forecast: WeatherForecast | undefined): WeatherFacts {
  const T = weatherPageText.facts;
  const R = COURSE_RULES;
  const wetReason = w.reasons.some((r) => r === 'regen' || r === 'zware regen' || r === 'ijzel' || r === 'sneeuw' || r === 'zware sneeuw' || r === 'onweer');
  const amount = w.precipMm < R.dryBelowMm ? undefined : w.precipMm < R.wholeFromMm ? T.upToOne : T.about(Math.round(w.precipMm));
  const snow = w.reasons.some((r) => r === 'sneeuw' || r === 'zware sneeuw');
  const rain = w.precipProb !== undefined
    ? { value: T.chance(Math.round(w.precipProb)), ...(amount ? { note: amount } : {}), warn: wetReason, snow }
    : { value: amount ?? T.dry, warn: wetReason, snow };

  const windy = strongWind(w) || w.bad.includes('storm');
  const first = forecast?.hours.find((h) => h.time === `${w.date}T${pad(w.startHour)}:00`);
  const from = first?.windDirDeg !== undefined ? windWord(first.windDirDeg) : undefined;
  const wind: WeatherFact = { value: T.kmh(Math.round(w.windKmh)), ...(windy ? { note: T.gusts(Math.round(w.gustKmh)) } : from ? { note: from } : {}), warn: windy };

  const d = w.daylight;
  if (!d) return { rain, wind };
  const light = d.lampNeeded
    ? { value: T.dark, note: d.endsAfterSunset ? T.after(clockNL(d.sunset)) : T.until(clockNL(d.sunrise)), warn: true, dark: true }
    : { value: T.light, note: T.until(clockNL(d.sunset)), warn: false, dark: false };
  return { rain, wind, light };
}

// The sky over the training as one picture: the heaviest of its hours. Codes are WMO weather codes.
const SKY_ORDER: DaySky[] = ['onweer', 'sneeuw', 'regen', 'mist', 'bewolkt', 'halfbewolkt', 'zon'];
function skyOfCode(code: number): DaySky {
  if (code >= 95) return 'onweer';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'sneeuw';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'regen';
  if (code === 45 || code === 48) return 'mist';
  if (code === 3) return 'bewolkt';
  return code === 2 ? 'halfbewolkt' : 'zon';
}
export function skyOver(forecast: WeatherForecast | undefined, w: Pick<SessionWeather, 'date' | 'startHour' | 'endHour'>): DaySky | undefined {
  const skies: DaySky[] = [];
  for (let hour = w.startHour; hour < w.endHour; hour++) {
    const at = forecast?.hours.find((h) => h.time === `${w.date}T${pad(hour)}:00`);
    if (at) skies.push(skyOfCode(at.code));
  }
  return SKY_ORDER.find((sky) => skies.includes(sky));
}

// The verdict without a sentence: what to mind, or that it is fine for this sport.
export function verdictLabel(w: Pick<SessionWeather, 'verdict' | 'watch' | 'bad'>, template: SessionTemplate): string {
  if (w.verdict === 'slecht') return capitalize(joinNL(reasonWords(w.bad)));
  if (w.verdict === 'let_op') return capitalize(joinNL(reasonWords(w.watch)));
  const sport = templateSport(template);
  const T = weatherPageText.good;
  return sport === 'running' ? T.run : sport === 'hiking' ? T.walk : sport === 'cycling' ? T.ride : T.other;
}

export interface WeekOutdoorRow {
  session: PlannedSession;
  template: SessionTemplate;
  date: string;
  // The weather of the usual hour, up to as many days ahead as an hour can be pointed at.
  weather?: SessionWeather;
  // The sky over those hours.
  sky?: DaySky;
  // Further ahead: only the lowest and highest temperature of the day.
  minC?: number;
  maxC?: number;
}

// Every open outdoor training from today on, in the order of the planning. A day without a forecast still gets its
// row, without numbers.
export function weekOutdoor(input: {
  forecast: WeatherForecast | undefined;
  planned: PlannedSession[];
  logs: SessionLog[];
  templateById: Map<string, SessionTemplate>;
  today: string;
  durationFor: (template: SessionTemplate, date: string, session: PlannedSession) => number;
  now: Date;
  days?: number;
}): WeekOutdoorRow[] {
  const rows: WeekOutdoorRow[] = [];
  for (let offset = 0; offset < (input.days ?? 7); offset++) {
    const date = addDays(input.today, offset);
    const onDay = input.planned.filter((s) => s.scheduledDate === date).sort((a, b) => a.order - b.order);
    for (const session of onDay) {
      const status = deriveSessionStatus(session, input.logs).status;
      if (status === 'completed' || status === 'skipped') continue;
      const template = input.templateById.get(session.templateId);
      if (!template || !isWeatherSensitive(template)) continue;
      const row: WeekOutdoorRow = { session, template, date };
      if (daysBetween(input.today, date) <= BEST_MOMENT_RULES.horizonDays) {
        const found = weatherAtHour({ forecast: input.forecast, template, logs: input.logs, date, durationMinutes: input.durationFor(template, date, session), now: input.now });
        if (found) { row.weather = found.weather; row.sky = skyOver(input.forecast, found.weather); }
      } else if (input.forecast) {
        const day = summarizeDay(input.forecast.hours, date);
        if (day) { row.minC = Math.round(day.minC); row.maxC = Math.round(day.maxC); }
      }
      rows.push(row);
    }
  }
  return rows;
}

// The word under a row of the week: what to mind, that it is fine, or that the day is too far off for an hour.
export function weekRowWord(row: WeekOutdoorRow): string | undefined {
  const T = weatherPageText.week;
  if (row.weather) return row.weather.verdict === 'prima' ? T.good : joinNL(reasonWords(row.weather.verdict === 'slecht' ? row.weather.bad : row.weather.watch));
  return row.minC !== undefined ? T.rough : undefined;
}

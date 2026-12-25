// Warnings for a trip or long outdoor training, today or the day before: thunder, storm and
// heat, the dry fact first. Fixed thresholds on the Open-Meteo model, because Meteoalarm cannot
// be read from a web app.

import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { WeatherPlace } from '../../models/weather';
import type { WarningForecast } from '../../integrations/openMeteoWarnings';
import { isWeatherSensitive } from './weather';
import { isMyLocation } from './weatherLocation';
import { addDays } from '../../utils/dates';
import { pad } from '../../utils/pad';
import { weatherText } from '../../text/weather';

// An outdoor training counts as long from an hour and a half.
const LONG_OUTDOOR_MIN = 90;
// WMO weather code 95 and up is thunder.
const THUNDER_CODE = 95;
// Gusts from 75 km/h, the Dutch inland threshold for code yellow.
export const GUST_KMH = 75;
// Heat from 30 degrees.
export const HEAT_C = 30;
// The hours you are outside: 6 up to and including 22.
const DAY_HOURS: readonly [number, number] = [6, 22];
// A forecast older than six hours says too little.
const WARNING_MAX_AGE_H = 6;

export interface WarningTarget {
  date: string;
  when: 'vandaag' | 'morgen';
  kind: 'trek' | 'training';
  place: WeatherPlace;
}

export interface WarningTargetsInput {
  periods: readonly LeavePeriod[] | undefined;
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templateById: ReadonlyMap<string, SessionTemplate>;
  today: string;
  // The place of the ordinary weather.
  weatherPlace: WeatherPlace | undefined;
  followsLocation: boolean;
}

function trekTarget(input: WarningTargetsInput, date: string, when: 'vandaag' | 'morgen'): WarningTarget | undefined {
  for (const p of input.periods ?? []) {
    if (p.kind !== 'trek' || !p.trek) continue;
    const own = p.trek.place;
    if (when === 'vandaag' && p.startDate <= date && date <= p.endDate) {
      const place = own ?? (input.followsLocation ? input.weatherPlace : undefined);
      if (place) return { date, when, kind: 'trek', place };
    }
    if (when === 'morgen' && p.startDate === date && own) return { date, when, kind: 'trek', place: own };
  }
  return undefined;
}

function trainingTarget(input: WarningTargetsInput, date: string, when: 'vandaag' | 'morgen'): WarningTarget | undefined {
  if (!input.weatherPlace) return undefined;
  const done = new Set(input.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const long = input.sessions.some((s) => {
    if (s.scheduledDate !== date || s.status === 'skipped' || done.has(s.id)) return false;
    const t = input.templateById.get(s.templateId);
    if (!t || !isWeatherSensitive(t)) return false;
    return (s.plannedMinutes ?? t.durationVariants.full) >= LONG_OUTDOOR_MIN;
  });
  return long ? { date, when, kind: 'training', place: input.weatherPlace } : undefined;
}

// At most one for today and one for tomorrow.
export function warningTargets(input: WarningTargetsInput): WarningTarget[] {
  const tomorrow = addDays(input.today, 1);
  const today = trekTarget(input, input.today, 'vandaag') ?? trainingTarget(input, input.today, 'vandaag');
  const next = trekTarget(input, tomorrow, 'morgen') ?? trainingTarget(input, tomorrow, 'morgen');
  return [today, next].filter((t): t is WarningTarget => !!t);
}

// The place by name, or "op je plek" when it is your location without a name.
export function placePhrase(place: WeatherPlace): string {
  const name = place.name.trim();
  return !name || isMyLocation(place) ? weatherText.warning.atYours : weatherText.warning.atPlace(name);
}

const hourOf = (time: string) => Number(time.slice(11, 13));

// Heaviest first: thunder, storm, heat. Empty when there is nothing to say, the data is old or
// it is about another day.
export function warningLines(forecast: WarningForecast | undefined, target: WarningTarget, now: Date): string[] {
  if (!forecast) return [];
  const age = now.getTime() - Date.parse(forecast.fetchedAt);
  if (!Number.isFinite(age) || age > WARNING_MAX_AGE_H * 3_600_000 || age < -5 * 60_000) return [];
  // "Now" on the clock of the place: today only the hours still to come count.
  const placeNow = new Date(now.getTime() + forecast.utcOffsetSec * 1000).toISOString();
  const nowDate = placeNow.slice(0, 10);
  const nowHour = Number(placeNow.slice(11, 13));
  if (target.when === 'vandaag' && nowDate !== target.date) return [];
  const fromHour = target.when === 'vandaag' ? Math.max(DAY_HOURS[0], nowHour) : DAY_HOURS[0];
  const hours = forecast.hours.filter((h) => h.time.startsWith(target.date) && hourOf(h.time) >= fromHour && hourOf(h.time) <= DAY_HOURS[1]);
  if (hours.length === 0) return [];

  const T = weatherText.warning;
  const tomorrow = target.when === 'morgen';
  const where = placePhrase(target.place);
  const at = (time: string) => `${pad(hourOf(time))}:00`;
  const lines: string[] = [];

  const thunder = hours.find((h) => (h.code ?? 0) >= THUNDER_CODE);
  if (thunder) lines.push((tomorrow ? T.thunderTomorrow : T.thunder)(at(thunder.time), where));

  const gusty = hours.find((h) => (h.gustKmh ?? 0) >= GUST_KMH);
  if (gusty) {
    const max = Math.round(Math.max(...hours.map((h) => h.gustKmh ?? 0)));
    lines.push((tomorrow ? T.gustsTomorrow : T.gusts)(at(gusty.time), where, max));
  }

  const hot = hours.find((h) => (h.tempC ?? -99) >= HEAT_C);
  if (hot) {
    const max = Math.round(Math.max(...hours.map((h) => h.tempC ?? -99)));
    lines.push((tomorrow ? T.heatTomorrow : T.heat)(at(hot.time), where, max));
  }
  return lines;
}

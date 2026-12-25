// From a fixed time in the evening Vandaag looks at tomorrow: the training with at most four short lines of what to
// lay ready. Only what the app really knows, and only text: it plans nothing. The clock is that of the device; after
// midnight "morgen" has become today and the card is gone.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import type { WeatherForecast } from '../../models/weather';
import type { SweatEntry } from '../../models/sweat';
import type { PaceRange } from '../running/racePaces';
import type { WatchStatusKind } from '../integrations/watchStatus';
import type { ScheduledNotice, NoticeChannel } from '../core/deviceNotices';
import { addDays, toISODate } from '../../utils/dates';
import { cleanClock, clockMinutes, type HourRange } from '../../utils/clock';
import { pad } from '../../utils/pad';
import { kgLabel } from '../../utils/kg';
import { deriveSessionStatus } from '../history/sessionStatus';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import { leaveDays } from '../week/leave';
import { activeIllness, isIllnessDay } from '../body/illness';
import { clockNL, isWeatherSensitive, usualStartHour, weatherForTraining, weatherLine } from '../weather/weather';
import { clothingForTraining, clothingLinesWithWind } from '../weather/clothing';
import { isNightAt, sunDay } from '../route/sun';
import { progressionTarget } from '../planning/programProgression';
import { templateSport } from '../history/sports';
import { sweatRateAt } from '../body/sweat';
import { litersText } from '../route/stageWater';
import type { AscentAsks } from '../running/ascentAsk';
import { climbLimit } from '../running/flatVersion';
import { routeTarget, runSizeText, walkShortText } from '../route/routeTarget';
import { routeShownFor } from '../route/trainingPlace';
import { placeWeatherFailed, placeWeatherLine } from '../weather/placeWeather';
import { fuelEveningLine, fuelForTraining, fuelForTrekDay, trekEveningLine } from '../running/fuelOnTheGo';
import { weatherText } from '../../text/weather';

// An "evening" before noon would show tomorrow all day.
export const EVENING_HOURS: HourRange = { fromHour: 12, toHour: 23 };
export const DEFAULT_EVENING_TIME = '20:00';

export interface EveningSettingsInput {
  eveningBefore?: boolean;
  eveningBeforeTime?: string;
  eveningNotice?: boolean;
}

export interface EveningSettings {
  on: boolean;
  time: string;
  // Only in the Android app. Off by default.
  notice: boolean;
}

export function cleanEveningTime(raw: unknown): string | undefined {
  return cleanClock(raw, EVENING_HOURS);
}

// Absent is the advice: the card on, the notice off.
export function resolveEveningBefore(s: EveningSettingsInput): EveningSettings {
  return {
    on: s.eveningBefore !== false,
    time: cleanEveningTime(s.eveningBeforeTime) ?? DEFAULT_EVENING_TIME,
    notice: s.eveningNotice === true,
  };
}

// From the chosen time until midnight, on the clock of the device.
export function isEveningNow(now: Date, time: string): boolean {
  return now.getHours() * 60 + now.getMinutes() >= (clockMinutes(time) as number);
}

// Minutes. An outdoor training of this length or longer gets a line about drinking.
const LONG_MINUTES = 90;
export const MAX_LINES = 4;

export const EVENING_TEXT = {
  eyebrow: 'De avond ervoor',
  watchSent: 'Staat op je horloge.',
  watchStale: 'Wijziging nog niet op je horloge.',
  watchPending: 'Nog niet op je horloge.',
  watchFailed: 'Versturen naar je horloge lukte niet.',
  noticeTitle: 'Morgen',
} as const;

export interface EveningInput {
  now: Date;
  settings: EveningSettings;
  planned: PlannedSession[];
  logs: SessionLog[];
  templateById: Map<string, SessionTemplate>;
  program: Program | null | undefined;
  leavePeriods?: LeavePeriod[];
  illnessEpisodes?: IllnessEpisode[];
  // Absent without a network or a place; the weather line then drops out.
  forecast?: WeatherForecast;
  weatherOn: boolean;
  clothingOn: boolean;
  // The user's own clothing correction per sport, in degrees Celsius.
  clothingAdjust?: (template: SessionTemplate) => number;
  // The place for sun and dark; works without a network.
  place: { lat: number; lon: number };
  sweatEntries?: SweatEntry[];
  // The state on the watch of a planned training; undefined while it loads.
  watchStatus?: (session: PlannedSession, template: SessionTemplate) => WatchStatusKind | undefined;
  // The setting "Laten zien of het gelukt is".
  showWatchStatus: boolean;
  routeOn: boolean;
  easyPace?: PaceRange;
  // For the pack of a hike at your own climbing pace.
  bodyKg?: number;
  // The setting "Lus mag langer zijn", unparsed; absent is the advice.
  runOver?: unknown;
  // The accepted reductions of the climb; absent means none.
  ascentAsks?: AscentAsks;
  // Absent means off here; the hook passes the setting on.
  fuelOn?: boolean;
  // The weather of the place chosen in the Briefing: 'failed' gives the weather of home with a line that says so.
  // Absent or still loading: the weather of home without a place name.
  placeWeather?: { sessionId: string; name: string; state: 'shown'; forecast: WeatherForecast } | { sessionId: string; name: string; state: 'failed' };
  // The stored choice where to train per planned training, unparsed. On a treadmill or indoors there is no route.
  trainingPlaces?: Record<string, unknown>;
}

export interface EveningTrainingView {
  kind: 'training' | 'trek';
  date: string;
  // "Morgen 07:00, Lange duurloop, 60 min"; with two trainings both.
  title: string;
  lines: string[];
}

// Nothing before the chosen time, with the setting off, on a rest day, on vacation, when ill, when tomorrow is
// already done, or when there is nothing to lay ready: never an empty card.
export function eveningBefore(input: EveningInput): EveningTrainingView | undefined {
  if (!input.settings.on || !isEveningNow(input.now, input.settings.time)) return undefined;
  return tomorrowPrep(input);
}

// Without the clock, for the notice that is scheduled ahead.
export function tomorrowPrep(input: EveningInput): EveningTrainingView | undefined {
  const today = toISODate(input.now);
  const date = addDays(today, 1);

  // Also when the illness still runs tomorrow.
  if (activeIllness(input.illnessEpisodes) || isIllnessDay(date, input.illnessEpisodes, date)) return undefined;

  const leave = leaveDays(input.leavePeriods).get(date);
  if (leave?.kind === 'off') return undefined;
  if (leave?.kind === 'trek') {
    const kg = leave.period.trek?.packKg;
    const fuel = input.fuelOn ? fuelForTrekDay() : undefined;
    const lines = [...(kg ? [packLine(kg)] : []), ...(fuel ? [trekEveningLine(fuel)] : [])];
    if (lines.length === 0) return undefined;
    const name = leave.period.trek?.name?.trim() || 'Tochtdag';
    return { kind: 'trek', date, title: `Morgen: ${name}`, lines };
  }

  const sessions = input.planned
    .filter((s) => s.scheduledDate === date && s.status !== 'skipped')
    .filter((s) => deriveSessionStatus(s, input.logs).status !== 'completed')
    .sort((a, b) => a.order - b.order)
    .map((s) => ({ session: s, template: input.templateById.get(s.templateId) }))
    .filter((x): x is { session: PlannedSession; template: SessionTemplate } => !!x.template && x.template.type !== 'recovery');
  if (sessions.length === 0) return undefined;

  const parts = sessions.map((x) => trainingPrep(input, x.session, x.template, date));
  const lines = dedupe(parts.flatMap((p) => p.lines)).slice(0, MAX_LINES);
  if (lines.length === 0) return undefined;
  const title = `Morgen ${parts.map((p) => p.label).join(' en ')}`;
  return { kind: 'training', date, title, lines };
}

interface Part {
  label: string;
  lines: string[];
}

function trainingPrep(input: EveningInput, session: PlannedSession, template: SessionTemplate, date: string): Part {
  const minutes = session.plannedMinutes ?? resolveEffectiveFullDuration(template, date, input.program);
  const outside = isWeatherSensitive(template);
  const startHour = usualStartHour(template, input.logs, date).hour;
  const clock = `${pad(startHour)}:00`;
  const label = outside ? `${clock}, ${template.name}, ${minutes} min` : `${template.name}, ${minutes} min`;
  // In order of importance; the card takes the first MAX_LINES.
  const lines: string[] = [];

  const at = input.placeWeather?.sessionId === session.id ? input.placeWeather : undefined;
  const forecast = at?.state === 'shown' ? at.forecast : input.forecast;

  if (outside && forecast && (input.weatherOn || input.clothingOn)) {
    const w = weatherForTraining({ forecast, template, logs: input.logs, date, durationMinutes: minutes, now: input.now });
    if (w) {
      const parts: string[] = [];
      if (input.weatherOn) parts.push(`${capital(weatherLine({ ...w, daylight: undefined }))}.`);
      if (input.clothingOn) {
        const advice = clothingForTraining({ forecast, template, logs: input.logs, date, durationMinutes: minutes, adjustC: input.clothingAdjust?.(template), now: input.now });
        if (advice?.lines[0]) parts.push(clothingLinesWithWind(advice, input.weatherOn)[0]);
      }
      const plain = parts.join(' ');
      if (parts.length > 0) {
        lines.push(at?.state === 'shown' ? placeWeatherLine(at.name, plain) : at?.state === 'failed' ? `${placeWeatherFailed(at.name)} ${weatherText.place.fromHome} ${lowerFirst(plain)}` : plain);
      }
    }
  }

  // Start before sunrise or end after sunset. With a forecast the same times as the weather line on the mission;
  // without one calculated, so it also works without a network.
  if (outside) {
    const daylight = forecast ? weatherForTraining({ forecast, template, logs: input.logs, date, durationMinutes: minutes, now: input.now })?.daylight : undefined;
    const lamp = daylight
      ? daylight.startsBeforeSunrise
        ? lampText('tot', daylight.sunrise)
        : daylight.endsAfterSunset
          ? lampText('vanaf', daylight.sunset)
          : undefined
      : lampLine(date, startHour * 60, minutes, input.place);
    if (lamp) lines.push(lamp);
  }

  // The pack ladder, else the training itself.
  const kg = progressionTarget(template, input.program, date)?.step.backpackKg ?? template.outdoorTarget?.backpackWeightKg;
  if (kg && kg > 0) lines.push(packLine(kg));

  // A problem with the watch stands here; "Staat op je horloge." only reassures and comes last but the route.
  const watchKind = input.showWatchStatus ? input.watchStatus?.(session, template) : undefined;
  const watch = watchLine(watchKind);
  if (watch && watchKind !== 'sent') lines.push(watch);

  const drink = drinkLine({ template, minutes, forecast, logs: input.logs, date, now: input.now, sweatEntries: input.sweatEntries });
  if (drink) lines.push(drink);

  if (input.fuelOn) {
    const fuel = fuelForTraining(template, minutes);
    if (fuel) lines.push(fuelEveningLine(fuel));
  }

  if (watch && watchKind === 'sent') lines.push(watch);

  // Without a button: the loop itself stands in the Briefing of tomorrow.
  if (input.routeOn && routeShownFor(template, input.trainingPlaces?.[session.id])) {
    const lowered = climbLimit({ asks: input.ascentAsks, templateId: template.id, place: input.trainingPlaces?.[session.id], sessionId: session.id, date, today: toISODate(input.now) });
    const target = routeTarget({ template, date, program: input.program, logs: input.logs, testPace: input.easyPace, bodyKg: input.bodyKg, runOver: input.runOver, ...(lowered !== undefined ? { loweredAscentM: lowered } : {}) });
    // A walk reads as in the Briefing ("3 uur, ongeveer 8 km"); the pack already has its own line.
    lines.push(`Route ${walkShortText(target) ?? runSizeText(target)}: je lus staat in de Briefing.`);
  }

  return { label, lines };
}

export interface DrinkInput {
  template: SessionTemplate;
  minutes: number;
  forecast?: WeatherForecast;
  logs: SessionLog[];
  date: string;
  now: Date;
  sweatEntries?: SweatEntry[];
}

// The one rule for drinking, also read by the Briefing: roughly what you lose by your own sweat rate at the weather
// of the start. `liters` is absent without weather: then only the need to take a drink is known.
export function drinkAmount(input: DrinkInput): { liters?: number } | undefined {
  const { template, minutes } = input;
  if (!isWeatherSensitive(template) || minutes < LONG_MINUTES) return undefined;
  const sport = templateSport(template);
  const activity = sport === 'running' ? 'run' : 'walk';
  const w = input.forecast ? weatherForTraining({ forecast: input.forecast, template, logs: input.logs, date: input.date, durationMinutes: minutes, now: input.now }) : undefined;
  if (!w) return {};
  const rate = sweatRateAt(input.sweatEntries, w.tempC, activity);
  return { liters: Math.max(0.5, Math.round(((rate.mlPerHour * minutes) / 60 / 1000) * 2) / 2) };
}

export function drinkLine(input: DrinkInput): string | undefined {
  const amount = drinkAmount(input);
  if (!amount) return undefined;
  return amount.liters === undefined ? `Drinken mee voor ${input.minutes} min.` : `Drinken mee: je zweet ongeveer ${litersText(amount.liters)}.`;
}

function packLine(kg: number): string {
  return `Rugzak ${kgLabel(kg, 1)}.`;
}

function watchLine(kind: WatchStatusKind | undefined): string | undefined {
  switch (kind) {
    case 'sent':
      return EVENING_TEXT.watchSent;
    case 'stale':
      return EVENING_TEXT.watchStale;
    case 'pending':
      return EVENING_TEXT.watchPending;
    case 'failed':
      return EVENING_TEXT.watchFailed;
    default:
      // Not connected, later or no workout: the sheet "Je horloge" says enough.
      return undefined;
  }
}

// Minutes east of UTC on that day, by the clock of the device (60 in Amsterdam in winter).
function utcOffsetOn(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return -new Date(y, m - 1, d, 12).getTimezoneOffset();
}

const lampText = (word: 'tot' | 'vanaf', hhmm: string) => `Donker ${word} ${clockNL(hhmm)}, neem een lampje mee.`;

const clockOf = (minute: number) => `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;

export function lampLine(date: string, startMinute: number, minutes: number, place: { lat: number; lon: number }): string | undefined {
  const day = sunDay(date, place.lat, place.lon, utcOffsetOn(date));
  const end = startMinute + minutes;
  if (typeof day === 'string') return day === 'always-night' ? 'Donker de hele dag, neem een lampje mee.' : undefined;
  const startDark = isNightAt(day, startMinute);
  // A start before sunrise is dark until then. Otherwise the evening falls during or before the training.
  if (startDark && startMinute < day.sunrise) return lampText('tot', clockOf(day.sunrise));
  if (startDark || end >= 1440 || isNightAt(day, end)) return lampText('vanaf', clockOf(day.sunset));
  return undefined;
}

function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function dedupe(lines: string[]): string[] {
  return [...new Set(lines)];
}

export const EVENING_NOTICE_ID = 4001;

// Undefined when that time has already passed today.
export function eveningNoticeAt(now: Date, time: string): Date | undefined {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, clockMinutes(time) as number, 0, 0);
  return at.getTime() > now.getTime() ? at : undefined;
}

export function eveningNotice(view: EveningTrainingView | undefined, at: Date | undefined, channel: NoticeChannel): ScheduledNotice | undefined {
  if (!view || !at || view.lines.length === 0) return undefined;
  return {
    id: EVENING_NOTICE_ID,
    at: at.getTime(),
    title: view.title,
    body: view.lines[0],
    largeBody: view.lines.join('\n'),
    channel,
    link: '#/',
  };
}

// The first day for a new placement. After the start of the evening there is nothing left to do today, and a training
// placed on today would count as missed at once, so it starts tomorrow. What is already planned stays. `todayIso` is
// the local date of `now`.
export function placementStartDate(todayIso: string, now: Date, time: string): string {
  return isEveningNow(now, time) ? addDays(todayIso, 1) : todayIso;
}

// From a fixed time in the evening Vandaag looks at tomorrow: per training the facts the card draws and the sentences
// behind a tap, and at most four short lines for the notice. Only what the app really knows; it plans nothing. The clock
// is that of the device; after midnight "morgen" has become today and the card is gone.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import type { WeatherForecast } from '../../models/weather';
import type { SweatEntry } from '../../models/sweat';
import type { PaceRange } from '../running/racePaces';
import type { WatchStatusKind } from '../integrations/watchStatus';
import type { SessionRoute } from '../../models/sessionRoute';
import type { RoutePoint } from '../../models/route';
import type { ScheduledNotice, NoticeChannel } from '../core/deviceNotices';
import { addDays, mondayOfWeek, toISODate } from '../../utils/dates';
import { cleanClock, clockMinutes, type HourRange } from '../../utils/clock';
import { pad } from '../../utils/pad';
import { kgLabel } from '../../utils/kg';
import { formatNumberNL } from '../../utils/number';
import { plannedRowMinutes } from '../week/weekRow';
import { weekPlan } from '../week/dayPlan';
import { roleOf, type DayOrderAdvice } from '../week/dayOrder';
import { leaveDays } from '../week/leave';
import { activeIllness, isIllnessDay } from '../body/illness';
import { clockNL, isWeatherSensitive, rainPhrase, reasonWords, temperatureFacts, usualStartHour, weatherForTraining, weatherLine, windPhrase, type SessionWeather } from '../weather/weather';
import { clothingForTraining, clothingLinesWithWind, type WearItem } from '../weather/clothing';
import { summarizeDay, type DaySky } from '../weather/dayWeather';
import { isNightAt, sunDay } from '../route/sun';
import { progressionTarget } from '../planning/programProgression';
import { templateSport } from '../history/sports';
import { sweatRateAt } from '../body/sweat';
import { litersText } from '../route/stageWater';
import type { AscentAsks } from '../running/ascentAsk';
import { climbLimit } from '../running/flatVersion';
import { askedAscent } from '../route/planner/planInput';
import { routeTarget, runSizeText, walkShortText } from '../route/routeTarget';
import { placeIsOutdoor, resolvePlace, routeShownFor } from '../route/trainingPlace';
import { placeWeatherFailed, placeWeatherLine } from '../weather/placeWeather';
import { fuelEveningLine, fuelForTraining, fuelShortText, fuelForTrekDay, trekEveningLine } from '../running/fuelOnTheGo';
import { weatherText } from '../../text/weather';
import { eveningText } from '../../text/evening';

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
  // The route you saved for a training; without one the card shows the length to look for.
  routeOf?: (session: PlannedSession) => Pick<SessionRoute, 'points' | 'distanceM' | 'ascentM'> | undefined;
}

// The place from the Briefing; `failed` means that its weather did not load and this is the weather of home.
export interface EveningPlace {
  name: string;
  failed: boolean;
}

// What the weather strip draws. `warn` marks what the forecast asks you to watch.
export interface EveningWeather {
  sky?: DaySky;
  // The sun is down for the whole training, so a sun would be wrong.
  night: boolean;
  tempC: number;
  feelsC?: number;
  wind?: { text: string; warn: boolean };
  rain: { text: string; warn: boolean };
  // Heat or cold in a word, only when it is a warning.
  heat?: string;
  place?: EveningPlace;
}

export interface EveningRoute {
  // Only of a route you saved.
  points?: readonly RoutePoint[];
  km: number;
  // Metres, absent when there is no climb to speak of.
  ascentM?: number;
}

export interface EveningPart {
  session: PlannedSession;
  template: SessionTemplate;
  minutes: number;
  // Your usual hour; absent indoors, where the app knows none.
  start?: string;
  // Your usual hour for it is not after the one of the training before it.
  later: boolean;
  // Absent when every training has the weather of the strip above them.
  weather?: EveningWeather;
  // Only with the weather off: the place the clothes are for, which otherwise stands with the weather.
  place?: EveningPlace;
  wear: WearItem[];
  // Cold enough to harm bare skin.
  coverSkin: boolean;
  lamp?: LampTime;
  packKg?: number;
  watch?: WatchStatusKind;
  drink?: { liters?: number };
  fuel?: string;
  route?: EveningRoute;
  // The whole story in sentences, behind a tap.
  lines: string[];
}

export interface EveningTrainingView {
  kind: 'training' | 'trek';
  date: string;
  // For the notice: "Morgen 07:00, Lange duurloop, 60 min"; with two trainings both.
  title: string;
  // For the notice, and for the card of a trek day.
  lines: string[];
  // For the card of a training day, in the order of the day.
  parts?: EveningPart[];
  // The weather all outdoor trainings share, so that it stands there once.
  weather?: EveningWeather;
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

  // The day plan of Vandaag and Week, so that every screen names the same trainings in the same order.
  const day = weekPlan({ weekStart: mondayOfWeek(date), sessions: input.planned, logs: input.logs, templateById: input.templateById, today }).day(date);
  const open = day.strip.filter((e) => !e.done);
  if (open.length === 0) return undefined;

  const preps = open.map((e) => trainingPrep(input, e.session, e.template, date));
  const several = preps.length > 1;
  let latest = '';
  for (const { part } of preps) {
    if (!part.start) continue;
    part.later = part.start <= latest;
    if (!part.later) latest = part.start;
  }
  // How long after the first one; the first training keeps its own story.
  if (several && day.order) preps[1].part.lines.unshift(orderSentence(day.order, open[0].template, open[1].template));

  const clothed = preps.filter((p): p is Prep & { clothingLine: string } => !!p.clothingLine);
  const lines = dedupe([
    ...preps.flatMap((p) => (p.weatherLine ? [p.weatherLine] : [])),
    // With two trainings the clothes can differ in the same weather, so each names its training.
    ...clothed.map((p) => (clothed.length > 1 ? `${p.part.template.name}${p.part.place?.failed === false ? ', ' : ': '}${lowerFirst(p.clothingLine)}` : p.clothingLine)),
    ...preps.flatMap((p) => p.rest),
  ]);
  // One weather and one set of clothes make one line, as the notice shows only the first when it is folded.
  const joined = clothed.length === 1 && preps.filter((p) => p.weatherLine).length === 1 ? [`${lines[0]} ${lines[1]}`, ...lines.slice(2)] : lines;
  if (joined.length === 0) return undefined;

  const outside = preps.filter((p) => p.part.weather);
  const shared = outside.length > 0 && outside.every((p) => JSON.stringify(p.part.weather) === JSON.stringify(outside[0].part.weather)) ? outside[0].part.weather : undefined;
  if (shared) for (const p of outside) delete p.part.weather;

  const title = `Morgen ${preps.map(({ part }) => `${part.later ? 'later ' : part.start ? `${part.start}, ` : ''}${part.template.name}, ${part.minutes} min`).join(' en ')}`;
  return { kind: 'training', date, title, lines: joined.slice(0, MAX_LINES), parts: preps.map((p) => p.part), ...(shared ? { weather: shared } : {}) };
}

interface Prep {
  part: EveningPart;
  // The sentences of the notice, apart so that two trainings share what is the same.
  weatherLine?: string;
  clothingLine?: string;
  // In order of importance; the notice takes the first MAX_LINES.
  rest: string[];
}

// The advice of the day plan is written for the day itself, where "morgen" is the day after, so the evening before says
// it in its own words. Which of the two should move is left open: the second one can be the race.
function orderSentence({ gapHours, avoid }: DayOrderAdvice, first: SessionTemplate, second: SessionTemplate): string {
  const short = templateSport(first) === 'running' && templateSport(second) === 'running' && roleOf(second) !== 'langeLoop';
  const gap = gapHours === undefined ? undefined : eveningText.gap(first.name, gapHours, short);
  if (avoid) return gap ? `${eveningText.tooMuch} ${eveningText.otherwise} ${lowerFirst(gap)}` : eveningText.tooMuch;
  return gap ?? eveningText.after(first.name);
}

function trainingPrep(input: EveningInput, session: PlannedSession, template: SessionTemplate, date: string): Prep {
  const minutes = plannedRowMinutes(session, template, input.program);
  // On a treadmill there is no weather, lamp or start in the dark.
  const outside = isWeatherSensitive(template) && placeIsOutdoor(template.id, resolvePlace(template, input.trainingPlaces?.[session.id]));
  const startHour = usualStartHour(template, input.logs, date).hour;
  const part: EveningPart = { session, template, minutes, ...(outside ? { start: `${pad(startHour)}:00` } : {}), later: false, wear: [], coverSkin: false, lines: [] };
  const prep: Prep = { part, rest: [] };

  const at = input.placeWeather?.sessionId === session.id ? input.placeWeather : undefined;
  const forecast = at?.state === 'shown' ? at.forecast : input.forecast;
  const w = outside && forecast ? weatherForTraining({ forecast, template, logs: input.logs, date, durationMinutes: minutes, now: input.now }) : undefined;

  if (w && forecast) {
    const place = (plain: string) => (at?.state === 'shown' ? placeWeatherLine(at.name, plain) : at?.state === 'failed' ? `${placeWeatherFailed(at.name)} ${weatherText.place.fromHome} ${lowerFirst(plain)}` : plain);
    if (input.weatherOn) {
      prep.weatherLine = place(`${capital(weatherLine({ ...w, daylight: undefined }))}.`);
      part.weather = eveningWeather(w, forecast, at);
      part.lines.push(prep.weatherLine);
    }
    if (input.clothingOn) {
      const advice = clothingForTraining({ forecast, template, logs: input.logs, date, durationMinutes: minutes, adjustC: input.clothingAdjust?.(template), now: input.now });
      if (advice?.lines[0]) {
        const all = clothingLinesWithWind(advice, input.weatherOn);
        prep.clothingLine = input.weatherOn ? all[0] : place(all[0]);
        part.wear = advice.wear;
        part.coverSkin = !!advice.coverSkin;
        if (at && !input.weatherOn) part.place = placeOf(at);
        // The lamp has its own line below.
        part.lines.push(prep.clothingLine, ...all.slice(1, advice.darkShown ? -1 : undefined), ...(advice.packLine ? [advice.packLine] : []));
      }
    }
  }

  // Start before sunrise or end after sunset. With a forecast the same times as the weather line on the mission;
  // without one calculated, so it also works without a network.
  if (outside) {
    part.lamp = w?.daylight
      ? w.daylight.startsBeforeSunrise
        ? { word: 'tot', time: clockNL(w.daylight.sunrise) }
        : w.daylight.endsAfterSunset
          ? { word: 'vanaf', time: clockNL(w.daylight.sunset) }
          : undefined
      : lampTime(date, startHour * 60, minutes, input.place);
    if (part.lamp) prep.rest.push(lampSentence(part.lamp));
  }

  // The pack ladder, else the training itself.
  const kg = progressionTarget(template, input.program, date)?.step.backpackKg ?? template.outdoorTarget?.backpackWeightKg;
  if (kg && kg > 0) {
    part.packKg = kg;
    prep.rest.push(packLine(kg));
  }

  // A problem with the watch stands here; "Staat op je horloge." only reassures and comes last but the route.
  const watchKind = input.showWatchStatus ? input.watchStatus?.(session, template) : undefined;
  const watch = watchLine(watchKind);
  if (watch) part.watch = watchKind;
  if (watch && watchKind !== 'sent') prep.rest.push(watch);

  // Indoors the weather outside says nothing about how much you sweat, as in the Briefing.
  const drinkInput = { template, minutes, forecast: outside ? forecast : undefined, logs: input.logs, date, now: input.now, sweatEntries: input.sweatEntries };
  const drink = drinkLine(drinkInput);
  if (drink) {
    part.drink = drinkAmount(drinkInput);
    prep.rest.push(drink);
  }

  if (input.fuelOn) {
    const fuel = fuelForTraining(template, minutes);
    if (fuel) {
      part.fuel = fuelShortText(fuel);
      prep.rest.push(fuelEveningLine(fuel));
    }
  }

  if (watch && watchKind === 'sent') prep.rest.push(watch);

  if (input.routeOn && routeShownFor(template, input.trainingPlaces?.[session.id])) {
    const saved = input.routeOf?.(session);
    if (saved) {
      const km = Math.round(saved.distanceM / 100) / 10;
      const ascentM = Math.round(saved.ascentM / 10) * 10;
      part.route = { points: saved.points, km, ...(ascentM >= SHOWN_ASCENT_M ? { ascentM } : {}) };
      prep.rest.push(eveningText.routeSaved(formatNumberNL(km, 1), part.route.ascentM === undefined ? undefined : formatNumberNL(part.route.ascentM, 0)));
    } else {
      const lowered = climbLimit({ asks: input.ascentAsks, templateId: template.id, place: input.trainingPlaces?.[session.id], sessionId: session.id, date, today: toISODate(input.now) });
      const target = routeTarget({ template, date, program: input.program, logs: input.logs, testPace: input.easyPace, bodyKg: input.bodyKg, runOver: input.runOver, ...(lowered !== undefined ? { loweredAscentM: lowered } : {}) });
      const ascentM = Math.round(askedAscent(target) / 10) * 10;
      part.route = { km: target.distanceKm, ...(ascentM >= SHOWN_ASCENT_M ? { ascentM } : {}) };
      // A walk reads as in the Briefing ("3 uur, ongeveer 8 km"); the pack already has its own line.
      prep.rest.push(`Route ${walkShortText(target) ?? runSizeText(target)}: kies je lus in de Briefing.`);
    }
  }

  part.lines.push(...prep.rest);
  return prep;
}

// From this climb on `runSizeText` names it too.
const SHOWN_ASCENT_M = 20;

const placeOf = (at: NonNullable<EveningInput['placeWeather']>): EveningPlace => ({ name: at.name, failed: at.state === 'failed' });

/** The weather of one training as pictures; the Briefing draws the same. */
export function eveningWeather(w: SessionWeather, forecast: WeatherForecast, at?: EveningInput['placeWeather']): EveningWeather {
  const { tempC, feelsC, breezeKmh } = temperatureFacts(w);
  const sky = summarizeDay(forecast.hours, w.date, undefined, { from: w.startHour, to: w.endHour - 1 })?.sky;
  const strong = windPhrase(w);
  const wind = strong ?? (breezeKmh !== undefined ? eveningText.wind(breezeKmh) : undefined);
  const heat = reasonWords(w.reasons.filter((r) => r === 'warm' || r === 'koud' || r === 'extreme hitte' || r === 'strenge kou'))[0];
  return {
    ...(sky ? { sky } : {}),
    night: !!w.daylight && (w.startHour * 60 >= (clockMinutes(w.daylight.sunset) ?? 1440) || w.endHour * 60 <= (clockMinutes(w.daylight.sunrise) ?? 0)),
    tempC,
    ...(feelsC !== undefined ? { feelsC } : {}),
    ...(wind ? { wind: { text: wind, warn: !!strong } } : {}),
    rain: { text: rainPhrase(w), warn: w.reasons.some((r) => WET_REASONS.has(r)) },
    ...(heat ? { heat } : {}),
    ...(at ? { place: placeOf(at) } : {}),
  };
}

const WET_REASONS = new Set<SessionWeather['reasons'][number]>(['onweer', 'ijzel', 'zware sneeuw', 'zware regen', 'regen', 'sneeuw', 'mist']);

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

// Dark until or from that time; without a time it is dark all day.
interface LampTime {
  word: 'tot' | 'vanaf' | 'dag';
  time?: string;
}

const lampSentence = (l: LampTime) => (l.time ? eveningText.lampSentence(l.word === 'tot', l.time) : eveningText.lampAllDay);

const clockOf = (minute: number) => `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;

export function lampLine(date: string, startMinute: number, minutes: number, place: { lat: number; lon: number }): string | undefined {
  const lamp = lampTime(date, startMinute, minutes, place);
  return lamp && lampSentence(lamp);
}

function lampTime(date: string, startMinute: number, minutes: number, place: { lat: number; lon: number }): LampTime | undefined {
  const day = sunDay(date, place.lat, place.lon, utcOffsetOn(date));
  const end = startMinute + minutes;
  if (typeof day === 'string') return day === 'always-night' ? { word: 'dag' } : undefined;
  const startDark = isNightAt(day, startMinute);
  // A start before sunrise is dark until then. Otherwise the evening falls during or before the training.
  if (startDark && startMinute < day.sunrise) return { word: 'tot', time: clockOf(day.sunrise) };
  if (startDark || end >= 1440 || isNightAt(day, end)) return { word: 'vanaf', time: clockOf(day.sunset) };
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

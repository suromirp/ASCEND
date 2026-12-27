// The rows of the Briefing: watch, weather, what to bring, before and after, and the place.

import type { SessionTemplate } from '../../../models/training';
import { watchSportFor, watchSportOf, type WatchSport } from '../../integrations/watchWorkout';
import { walkBpm, walkBpmBriefing } from '../../body/walkHeartRate';
import type { WatchStatus } from '../../integrations/watchStatus';
import { formatClockTime, goesOnWhen } from '../../integrations/watchStatus';
import { WATCH_SHEET_TEXT, watchSheet } from '../../integrations/watchSheet';
import { uvShort } from '../../route/outdoorSun';
import { temperatureHead, weatherForTraining, windPhrase } from '../../weather/weather';
import { PLACE_WEATHER_FROM_HOME, WEATHER_AT_HOME, placeWeatherFailed, placeWeatherLine } from '../../weather/placeWeather';
import { clothingForTraining } from '../../weather/clothing';
import { drinkAmount } from '../eveningBefore';
import { litersText } from '../../route/stageWater';
import { fuelForTraining, fuelShortText } from '../../running/fuelOnTheGo';
import type { WorkoutPlan } from '../../forge/session/workoutPlan';
import { buildWorkoutPlan } from '../../forge/session/workoutPlan';
import type { Sport } from '../../history/sports';
import { getModality, modalitySport } from '../../../data/modalities';
import { briefingText as text } from '../../../text/briefing';
import { formatDateNL, toISODate } from '../../../utils/dates';
import type { BriefingView, BriefingRowId, BriefingInput, BriefingState, BriefingRow } from './briefingModel';
import { BRIEFING_TEXT, upperFirst, lowerFirst, firstSentence } from './briefingText';

// At most three chips in a row, so that none falls off at 360 px. With more choices: the default, and a second chip
// that opens the sheet with all choices. That chip carries the name of the chosen one when it is not the default
// (`other`).
export const PLACE_ROW_MAX = 3;
export const OTHER_PLACE = 'Andere manier';

export function placeRow<P extends { key: string }>(places: readonly P[], chosen: string | undefined): { chips: P[]; more: boolean; other?: P } {
  if (places.length <= PLACE_ROW_MAX) return { chips: [...places], more: false };
  const first = places[0];
  const other = places.find((p) => p.key === chosen && p.key !== first.key);
  return { chips: [first], more: true, ...(other ? { other } : {}) };
}

// Names what is really in it: "Route, horloge, weer en eten".
export function briefingRowLine(view: BriefingView): string {
  const parts: string[] = [];
  if (view.map.kind === 'route') parts.push('route');
  if (view.map.kind === 'place') parts.push('loopband');
  const word: Partial<Record<BriefingRowId, string>> = { watch: 'horloge', weather: 'weer', fuel: 'eten' };
  for (const r of view.rows) if (word[r.id]) parts.push(word[r.id]!);
  if (parts.length === 0) return BRIEFING_TEXT.run;
  const text = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} en ${parts[parts.length - 1]}`;
  return upperFirst(text);
}

export function watchRow(input: BriefingInput, briefState: BriefingState, place: string | undefined): BriefingRow | undefined {
  const plan = buildWorkoutPlan(input.template, input.date, input.program);
  const status = input.watchStatus;
  const sheet = watchSheet({ ...input.watch, template: input.template, place, garmin: plan?.garmin, status: status?.kind });
  const ticks = briefState.kind === 'watch' ? BRIEFING_TEXT.watchTicks : undefined;
  if (!sheet.hasWatchSheet) return ticks ? { id: 'watch', label: BRIEFING_TEXT.watch, line: `${ticks}.`, opens: false } : undefined;
  // Another sport than the workout on the watch: say honestly that the old one is on it and what to start. The real
  // state counts, also with the setting for the watch state off, otherwise the line would hide a workout. Amber only
  // when the app put a workout there or will do so. A walking workout has no zones in intervals.icu, so the fixed bpm
  // from the running zones follows.
  const bpm = walkBpmLine(input, plan, place);
  const other = watchPlaceState(input.template, place, status, toISODate(input.now));
  if (other) return { id: 'watch', label: BRIEFING_TEXT.watch, line: [other.line, bpm, ticks ? `${ticks}.` : undefined].filter(Boolean).join(' '), opens: true, ...(other.warn ? { tone: 'warn' as const } : {}) };
  const state = watchState(input, status, plan?.garmin !== undefined);
  const line = ticks || bpm ? [`${state.line}.`, bpm, ticks ? `${ticks}.` : undefined].filter(Boolean).join(' ') : state.line;
  return { id: 'watch', label: BRIEFING_TEXT.watch, line, opens: true, ...(state.warn ? { tone: 'warn' as const } : {}) };
}

// Only for a walking workout with the setting "Hartslag bij wandelen" on and a threshold or maximum heart rate:
// "Hartslag onder 143 bpm, uit je hardloopzones."
function walkBpmLine(input: BriefingInput, plan: WorkoutPlan | undefined, place: string | undefined): string | undefined {
  if (!input.walkHr) return undefined;
  const sport = watchSportFor(input.template, place, input.placeWorkout);
  if (sport !== 'Walk' && sport !== 'Hike') return undefined;
  // The step names of the place do not change the effort, so the plan of the training is enough.
  const bpm = walkBpm(plan, input.walkHr);
  return bpm ? walkBpmBriefing(bpm) : undefined;
}

// Whether the app already put a workout on the watch or still will.
const WATCH_WHEN: Record<string, 'on' | 'coming' | undefined> = { sent: 'on', stale: 'on', pending: 'coming', later: 'coming' };

const WATCH_SPORT: Record<WatchSport, Sport> = { Run: 'running', Walk: 'hiking', Hike: 'hiking', Ride: 'cycling' };
const WORKOUT_NAME: Record<Sport, string> = { running: 'hardloopworkout', hiking: 'wandelworkout', cycling: 'fietsworkout' };
// The activity on the watch in which such a workout starts.
const WATCH_ACTIVITY: Record<Sport, string> = { running: 'Hardlopen', hiking: 'Wandelen', cycling: 'Fietsen' };

// The workout on the watch follows the training, so another sport needs a line that says what is on the watch and
// what to start.
// - The place gets a workout of its own (a run with the StairMaster chosen, and the setting on): "Er staat een
//   wandelworkout op. Start hem bij Wandelen.", or that the old one is still there.
// - No workout of its own (the setting off, or cycling instead of running): "Er staat een hardloopworkout op. Start
//   Stair Stepper zonder workout."
// The same sport (the treadmill) needs no line: that workout also works on the belt.
function watchPlaceState(
  template: SessionTemplate,
  place: string | undefined,
  status: Pick<WatchStatus, 'kind' | 'wants' | 'wrote' | 'goesOn'> | undefined,
  today?: string,
): { line: string; warn?: boolean } | undefined {
  const workout = watchSportOf(template);
  const chosen = place ? modalitySport(place) : undefined;
  if (!workout || !chosen) return undefined;
  if (WATCH_SPORT[workout] === chosen) {
    // Back to the sport of the training while the own workout of the other place is still there: say what is really
    // on it.
    const left = status?.wrote ? WATCH_SPORT[status.wrote] : chosen;
    if (left === chosen) return undefined;
    if (status?.kind === 'stale') return { line: `Er staat nog een ${WORKOUT_NAME[left]} op. De ${WORKOUT_NAME[chosen]} komt eraan.`, warn: true };
    if (status?.kind === 'failed') return { line: `Versturen lukte niet: er staat nog een ${WORKOUT_NAME[left]} op.`, warn: true };
    return undefined;
  }
  const profile = getModality(template.id, place!)?.garminProfile;
  const start = profile && !profile.includes('/') ? `Start ${profile} zonder workout.` : 'Start zonder workout.';
  const onWatch = WATCH_WHEN[status?.kind ?? ''];
  // Too far ahead to send yet, so the line names the day on which it goes.
  const later = status?.kind === 'later' && today ? `${goesOnWhen(status.goesOn, today)} ` : '';
  const wants = WATCH_SPORT[status?.wants ?? workout];
  const wrote = WATCH_SPORT[status?.wrote ?? workout];
  if (wants !== chosen) {
    // The workout of the training, or still the own workout because the setting was just switched off.
    if (onWatch === 'on') return { line: `Er staat een ${WORKOUT_NAME[wrote]} op. ${start}`, warn: true };
    if (onWatch === 'coming') return { line: `Er komt ${later}een ${WORKOUT_NAME[wants]} op je horloge. ${start}`, warn: true };
    return { line: start };
  }
  const own = WORKOUT_NAME[wants];
  switch (status?.kind) {
    case 'sent':
      return { line: `Er staat een ${own} op. Start hem bij ${WATCH_ACTIVITY[wants]}.` };
    case 'stale':
      // Another change to the same workout: the ordinary line covers it.
      return wrote === wants ? undefined : { line: `Er staat nog een ${WORKOUT_NAME[wrote]} op. De ${own} komt eraan.`, warn: true };
    case 'failed':
      // An older own workout is still there and can simply be started; only the change did not arrive.
      if (status.wrote && wrote === wants) return { line: `Er staat een ${own} op. Een wijziging versturen lukte niet. Start hem bij ${WATCH_ACTIVITY[wants]}.`, warn: true };
      return status.wrote
        ? { line: `Versturen lukte niet: er staat nog een ${WORKOUT_NAME[wrote]} op. ${start}`, warn: true }
        : { line: `Versturen lukte niet. ${start}`, warn: true };
    case 'pending':
    case 'later':
      return { line: `Er komt ${later}een ${own} op je horloge.` };
    default:
      // Not connected or sending is off: nothing comes, so only what to start.
      return { line: start };
  }
}

export function watchPlaceLine(template: SessionTemplate, place: string | undefined, onWatch: 'on' | 'coming' | undefined): string | undefined {
  return watchPlaceState(template, place, onWatch ? { kind: onWatch === 'on' ? 'sent' : 'pending' } : undefined)?.line;
}

function watchState(input: BriefingInput, status: WatchStatus | undefined, garmin: boolean): { line: string; warn?: boolean } {
  const today = toISODate(input.now);
  const shown = input.watch.showStatus ? status?.kind : undefined;
  switch (shown) {
    case 'sent': {
      const at = status?.sentAt ? new Date(status.sentAt) : undefined;
      if (!at || Number.isNaN(at.getTime())) return { line: BRIEFING_TEXT.watchSent };
      const day = toISODate(at);
      return { line: day === today ? `${BRIEFING_TEXT.watchSent}, ${formatClockTime(at)}` : text.sentSince(formatDateNL(day)) };
    }
    case 'stale':
      return { line: BRIEFING_TEXT.watchStale };
    case 'pending':
      return { line: BRIEFING_TEXT.watchPending };
    case 'later':
      return { line: BRIEFING_TEXT.watchLater };
    case 'failed':
      return { line: BRIEFING_TEXT.watchFailed, warn: true };
    default:
      // Not connected, no state, or the state hidden: what the sheet then offers.
      // An Apple Watch gets here only when it is not linked or sending is off.
      if (input.watch.brand !== 'garmin') return { line: WATCH_SHEET_TEXT.linkRow };
      return { line: garmin ? BRIEFING_TEXT.watchManual : BRIEFING_TEXT.watchFields };
  }
}

export function weatherRow(input: BriefingInput, minutes: number): BriefingRow | undefined {
  if (!input.weatherOn && !input.clothingOn) return undefined;
  const at = input.weatherPlace;
  const base = { forecast: input.forecast, template: input.template, logs: input.logs, date: input.date, durationMinutes: minutes, now: input.now };
  const w = weatherForTraining(base);
  if (!w) return { id: 'weather', label: BRIEFING_TEXT.weather, line: at?.state === 'failed' ? placeWeatherFailed(at.name) : BRIEFING_TEXT.noWeather, opens: true };
  const parts: string[] = [];
  // As the weather line starts it: with how it feels and the wind when they matter.
  if (input.weatherOn) parts.push([temperatureHead(w), windPhrase(w)].filter(Boolean).join(', '));
  if (input.clothingOn) {
    const advice = clothingForTraining({ ...base, adjustC: input.clothingAdjust });
    const first = advice?.lines[0];
    // With the weather off, the clothing sentence names the wind. Otherwise there is a windbreaker without a reason.
    if (first && !input.weatherOn && advice.wind) parts.push(advice.wind);
    // Only the first sentence: the rest stands on the weather page behind it.
    if (first) parts.push(lowerFirst(firstSentence(first)));
  }
  // Only the number, and only when there already is a weather line, so that the row stays short at 360 px. The page
  // behind it says what to do.
  const uv = input.uvAltitudeOn !== false ? uvShort(w.uvIndex) : undefined;
  if (parts.length > 0 && uv) parts.push(uv);
  if (parts.length === 0) return undefined;
  const tone = input.weatherOn && w.verdict !== 'prima' ? ('warn' as const) : undefined;
  const plain = upperFirst(parts.join(', '));
  // The place with its weather, or the weather of home with the honest line that the place did not load.
  const line = at?.state === 'shown' ? placeWeatherLine(at.name, plain)
    : at?.state === 'failed' ? `${placeWeatherFailed(at.name)} ${PLACE_WEATHER_FROM_HOME} ${lowerFirst(plain)}.`
    : at?.state === 'home' ? `${WEATHER_AT_HOME} ${lowerFirst(plain)}`
    : plain;
  return { id: 'weather', label: BRIEFING_TEXT.weather, line, opens: true, ...(tone ? { tone } : {}) };
}

export function fuelRow(input: BriefingInput, minutes: number, outdoor: boolean): BriefingRow | undefined {
  // Drinking by sweat rate belongs outdoors: indoors the weather at the start says nothing.
  const drink = outdoor
    ? drinkAmount({ template: input.template, minutes, forecast: input.forecast, logs: input.logs, date: input.date, now: input.now, sweatEntries: input.sweatEntries })
    : undefined;
  // Food does not depend on the weather, so it also counts on the treadmill.
  const fuel = input.fuelOn ? fuelForTraining(input.template, minutes) : undefined;
  if (!drink && !fuel) return undefined;
  const parts: string[] = [];
  if (drink) parts.push(drink.liters === undefined ? BRIEFING_TEXT.drink : litersText(drink.liters));
  if (fuel) parts.push(fuelShortText(fuel));
  return { id: 'fuel', label: BRIEFING_TEXT.fuel, line: upperFirst(parts.join(' en ')), title: drink && fuel ? BRIEFING_TEXT.fuelSheet : drink ? text.drink : text.eat, opens: true };
}

export function stretchRow(template: SessionTemplate): BriefingRow | undefined {
  const warm = template.warmup?.length ?? 0;
  const cool = template.cooldown?.length ?? 0;
  if (warm === 0 && cool === 0) return undefined;
  const line = warm > 0 && cool > 0 ? `${warm} opwarmen, ${cool} rekken` : warm > 0 ? `${text.exercises(warm)} opwarmen` : `${text.exercises(cool)} rekken`;
  return { id: 'stretch', label: BRIEFING_TEXT.stretch, line, title: warm > 0 ? text.warmup : text.stretch, sub: warm > 0 && cool > 0 ? text.andStretch : text.exercises(warm || cool), opens: true };
}

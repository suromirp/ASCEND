// The shape of your week: how many trainings, which ones and on which days. This is not a second planner. It only picks
// which fixed trainings of the week pattern stay and on which day they stand. `AppSettings.weekShape` is read by
// `weeklyPatternTemplates`, and without it the pattern stays as it was.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays } from '../../utils/dates';
import { PATTERN_SWAPS } from '../planning/programLayout';
import { respectsHeavySpacing } from '../planning/scheduler';
import type { RestWeekday } from './restDay';
import { WEEK_SHAPE_CARDIO, WEEK_SHAPE_STRENGTH, type WeekShape } from '../history/sports';


// 'fit' is Fit blijven. 'improve', 'stronger' and 'easy' are the other directions without a goal.
export type StartGoalKind = 'trek' | 'race' | 'fit' | 'improve' | 'stronger' | 'easy';

export interface WeekShapeInput {
  goal: StartGoalKind;
  // The number of trainings, and so of days, per week.
  daysPerWeek: number;
  // The days you can train, 1 (Monday) to 7.
  allowedDays: number[];
  strength: boolean;
  // How often strength, 2 to 4 for "Sterker worden". Without it, derived from the number of days.
  strengthSessions?: number;
  // Where one strength training stands beside three runs, it trains the whole body instead of only the legs.
  wholeBody?: boolean;
  /** A week that exists already (trainingDays.ts): these trainings, each as near as possible to its day of now. */
  keep?: { ids: string[]; now: Record<string, number>; restDay: number };
}

export interface WeekShapeResult {
  shape: WeekShape;
  restDay: RestWeekday;
  // Templates that stay in the pattern, in the order of the week.
  kept: string[];
  // The number of trainings it became, which can be lower than you asked.
  count: number;
  // Plain sentences about what turned out differently than you asked.
  notes: string[];
  // Two heavy trainings stand too close.
  tight: boolean;
}

const STRENGTH = WEEK_SHAPE_STRENGTH;
const CARDIO = WEEK_SHAPE_CARDIO;

// Which training stays first when there are fewer days than the pattern has.
const CARDIO_ORDER: Record<StartGoalKind, string[]> = {
  trek: ['tpl_long_run', 'tpl_hill_intervals', 'tpl_easy_run'],
  race: ['tpl_long_run', 'tpl_easy_run', 'tpl_hill_intervals'],
  fit: ['tpl_long_run', 'tpl_easy_run', 'tpl_hill_intervals'],
  improve: ['tpl_long_run', 'tpl_easy_run', 'tpl_hill_intervals'],
  // For "Sterker worden" and "Rustig aan" the easy run goes first, and the long training only comes with enough days.
  stronger: ['tpl_easy_run', 'tpl_long_run', 'tpl_hill_intervals'],
  easy: ['tpl_easy_run', 'tpl_long_run', 'tpl_hill_intervals'],
};
const STRENGTH_ORDER: Record<StartGoalKind, string[]> = {
  trek: ['tpl_lower_a', 'tpl_upper_a', 'tpl_upper_b', 'tpl_lower_b'],
  race: ['tpl_lower_a', 'tpl_upper_a', 'tpl_upper_b', 'tpl_lower_b'],
  fit: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'],
  improve: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'],
  stronger: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'],
  easy: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'],
};

// The day where a template without a fixed day belongs, only for the cost of moving it. The 48 hours between leg days
// pick the real day.
const HOME_DAY: Record<string, number> = { tpl_lower_b: 6, tpl_full_body: 3 };

export const MIN_DAYS = 2;
export const MAX_DAYS = 6;

/** The advice per goal, with the reason in one sentence. */
export function adviceDays(goal: StartGoalKind): { days: number; reason: string } {
  if (goal === 'trek') return { days: 5, reason: 'Een tocht met rugzak vraagt om vaak, rustig en lang lopen, naast wat kracht.' };
  if (goal === 'race') return { days: 4, reason: 'Vier dagen geeft je benen genoeg rust tussen de looptrainingen.' };
  if (goal === 'improve') return { days: 4, reason: 'Vier dagen geeft ruimte om elke golf een stapje meer te doen, met rust ertussen.' };
  if (goal === 'stronger') return { days: 4, reason: 'Vier dagen: drie keer kracht en een rustige duurtraining, met rust tussen de beendagen.' };
  if (goal === 'easy') return { days: 3, reason: 'Drie korte dagen is genoeg. Liever iets dan niets.' };
  return { days: 3, reason: 'Drie dagen is genoeg om sterk en fit te blijven, en het blijft goed vol te houden.' };
}

/** How many of these days can hold a training: one weekday stays free for rest, and six is the most. */
export function trainableDays(allowed: readonly number[]): number {
  const weekdays = allowed.filter((d) => d <= 5).length;
  return Math.min(MAX_DAYS, allowed.length - weekdays + Math.min(4, weekdays));
}

export function maxDaysWithoutStrength(): number {
  return CARDIO.length;
}

function strengthCount(total: number, available: number, asked?: number): number {
  const needed = Math.max(0, total - CARDIO.length);
  // What you asked for goes before the runs: as much strength as there are templates and days.
  if (asked !== undefined && asked > 0) return Math.min(available, Math.max(asked, needed), total);
  const wanted = total <= 3 ? 1 : 2;
  return Math.min(available, Math.max(wanted, needed), total);
}

interface Slot {
  t: SessionTemplate;
  day: number;
}

const BASE_MONDAY = '2026-01-05';

const EASY = 'tpl_easy_run';
const HILLS = 'tpl_hill_intervals';
const LONG = 'tpl_long_run';
const ORDINARY_WEEK = 10;

/**
 * How well three runs and one strength training stand in a week, lower is better. Weeks before a race the easy run becomes
 * the tempo run and the hills an easy run, so the week counts both ways: trainings that need more days in between, and a
 * hard run on the day before or after the long run. The ordinary week weighs most, because the planner moves a training
 * that stands too close, if need be to a day you did not choose.
 */
export function threeRunCost(templates: SessionTemplate[], days: Record<string, number>): number {
  const { [EASY]: easy, [HILLS]: hills, ...others } = days;
  const besideLong = (day: number) => Number(!!others[LONG] && [1, 6].includes(Math.abs(day - others[LONG])));
  return ORDINARY_WEEK * shapeSpacingConflicts(templates, days, false) + shapeSpacingConflicts(templates, { ...others, tpl_tempo_run: easy, tpl_strides_run: hills }, false) + besideLong(hills) + besideLong(easy);
}

/** How many conflicts a week with these days has. Toward a race the long run never becomes a mountain hike: `mountain` false. */
export function shapeSpacingConflicts(templates: SessionTemplate[], days: Record<string, number>, mountain = true): number {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const slots = Object.entries(days).filter(([id]) => byId.get(id)?.type !== 'recovery' && byId.has(id)).map(([id, day]) => ({ t: byId.get(id)!, day }));
  return spacingConflicts(slots, byId, mountain);
}

// How many trainings stand too close to a heavy one, over three weeks (last, this and next), with and without the
// mountain variant.
function spacingConflicts(slots: Slot[], byId: Map<string, SessionTemplate>, mountain = true): number {
  let conflicts = 0;
  for (const swapped of mountain ? [false, true] : [false]) {
    const resolve = (s: Slot): SessionTemplate => {
      if (!swapped) return s.t;
      const swap = PATTERN_SWAPS.find((p) => p.from === s.t.id);
      return (swap && byId.get(swap.to)) || s.t;
    };
    const rows: { t: SessionTemplate; date: string }[] = [];
    for (const week of [-1, 0, 1]) for (const s of slots) rows.push({ t: resolve(s), date: addDays(BASE_MONDAY, week * 7 + s.day - 1) });
    const planned: PlannedSession[] = rows.map((r, i) => ({ id: `w${i}`, templateId: r.t.id, scheduledDate: r.date, weekStartDate: BASE_MONDAY, status: 'planned', order: i }));
    const map = new Map([...byId, ...rows.map((r) => [r.t.id, r.t] as [string, SessionTemplate])]);
    // Only the middle week counts. Its neighbours are there for the spacing.
    planned.forEach((p, i) => {
      if (i < slots.length || i >= slots.length * 2) return;
      if (!respectsHeavySpacing(p.scheduledDate, rows[i].t, planned.filter((o) => o.id !== p.id), map)) conflicts++;
    });
  }
  return conflicts;
}

function* assignments(ids: string[], days: number[], used: number[] = []): Generator<number[]> {
  if (used.length === ids.length) {
    yield used;
    return;
  }
  for (const d of days) {
    if (used.includes(d)) continue;
    yield* assignments(ids, days, [...used, d]);
  }
}

export function keptFor(input: WeekShapeInput, count: number, has: (id: string) => boolean): string[] {
  const cardio = CARDIO_ORDER[input.goal].filter(has);
  const strength = input.strength ? STRENGTH_ORDER[input.goal].filter(has) : [];
  const s = input.strength ? strengthCount(count, strength.length, input.strengthSessions) : 0;
  const c = Math.min(cardio.length, count - s);
  return [...cardio.slice(0, c), ...(s === 1 && count > 3 && input.wholeBody && has('tpl_full_body') ? ['tpl_full_body'] : strength.slice(0, s))];
}

const WEEKDAYS = [1, 2, 3, 4, 5];

/**
 * First the number that fits, then the days: as little as possible away from the fixed day, the long training on
 * the weekend when that is possible, and nowhere two heavy things close together. The rest day is an empty weekday,
 * preferably one you cannot train on.
 */
export function chooseWeekShape(templates: SessionTemplate[], input: WeekShapeInput): WeekShapeResult {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const homeDay = (id: string): number | undefined => input.keep?.now[id] ?? byId.get(id)?.defaultDayOfWeek ?? (byId.has(id) ? HOME_DAY[id] : undefined);
  const has = (id: string) => !!homeDay(id);
  const allowed = [...new Set(input.allowedDays.filter((d) => d >= 1 && d <= 7))].sort((a, b) => a - b);
  const notes: string[] = [];
  let count = Math.max(MIN_DAYS, Math.min(MAX_DAYS, Math.round(input.daysPerWeek)));

  const possible = input.keep?.ids.length ?? keptFor(input, MAX_DAYS, has).length;
  if (!input.strength && count > possible) {
    // Days and not trainings: a walk is one of them, and Week shows it as a rest day.
    notes.push(`Zonder krachttraining train je hoogstens ${possible} dagen per week.`);
  }
  count = Math.min(count, possible);
  if (allowed.length < count) {
    notes.push(`Je koos ${allowed.length} ${allowed.length === 1 ? 'dag' : 'dagen'}, dus ${allowed.length === 1 ? 'is' : 'zijn'} het er ${allowed.length} geworden.`);
    count = allowed.length;
  }
  // One weekday must stay free for rest, so of all five at most four can be used.
  const fits = trainableDays(allowed);
  if (count > fits) {
    notes.push(`Eén doordeweekse dag blijft vrij voor rust, dus het ${fits === 1 ? 'is' : 'zijn'} ${fits} ${fits === 1 ? 'dag' : 'dagen'} geworden.`);
    count = fits;
  }

  if (count < 1) return { shape: { days: {} }, restDay: 1, kept: [], count: 0, tight: false, notes: [...notes, 'Met deze dagen past er geen vaste week. Kies er een paar meer.'] };
  const ids = input.keep ? input.keep.ids.slice(0, count) : keptFor(input, count, has);
  const placedStrength = ids.filter((id) => STRENGTH.includes(id)).length;
  if (input.goal === 'stronger' && input.strength && input.strengthSessions !== undefined && input.strengthSessions > placedStrength) {
    notes.push(`Je koos ${input.strengthSessions} keer kracht; met ${count} ${count === 1 ? 'dag' : 'dagen'} ${placedStrength === 1 ? 'is' : 'zijn'} het er ${placedStrength}.`);
  }
  const slotsOf = (days: number[]): Slot[] => ids.map((id, i) => ({ t: byId.get(id)!, day: days[i] }));
  const usable: { days: number[]; moved: number }[] = [];
  for (const days of assignments(ids, allowed)) {
    // One weekday must stay free.
    if (!WEEKDAYS.some((d) => !days.includes(d))) continue;
    const moved = ids.reduce((n, id, i) => n + Math.abs(days[i] - (homeDay(id) as number)), 0)
      // The long training belongs on the weekend when that is possible.
      + (ids.includes('tpl_long_run') && allowed.some((d) => d >= 6) && days[ids.indexOf('tpl_long_run')] < 6 ? 6 : 0);
    usable.push({ days: [...days], moved });
  }
  usable.sort((a, b) => a.moved - b.moved);
  let best: { days: number[]; conflicts: number } | undefined;
  // The cheapest first. The first one without a conflict wins, otherwise the best of the first four hundred.
  const threeRuns = [EASY, HILLS, LONG, 'tpl_full_body'].every((id) => ids.includes(id));
  let bestCost = Infinity;
  // Hills the day after the long run do not survive the planning run: it puts them on a day that is taken.
  const costOf = (days: Record<string, number>, conflicts: number) => (threeRuns ? threeRunCost(templates, days) : conflicts) + (input.keep && days[HILLS] === days[LONG] + 1 ? 5 : 0);
  // A week that exists already is not made better unasked: as good as it is now is good enough.
  const nowConflicts = input.keep ? shapeSpacingConflicts(templates, input.keep.now) : 0;
  // Only for the same trainings: a cramped week of a few days sets no bar for a full one.
  const sameOnes = !!input.keep && ids.length === Object.keys(input.keep.now).length && ids.every((id) => input.keep?.now[id] !== undefined);
  const enough = input.keep && sameOnes ? costOf(input.keep.now, nowConflicts) : 0;
  for (const cand of usable.slice(0, 400)) {
    const conflicts = spacingConflicts(slotsOf(cand.days), byId);
    // The long run leaves the weekend only when that saves more than one hard run beside it.
    const weekday = threeRuns && (input.keep?.now[LONG] ?? 7) >= 6 && allowed.some((d) => d >= 6) && cand.days[ids.indexOf(LONG)] < 6;
    const cost = costOf(Object.fromEntries(ids.map((id, i) => [id, cand.days[i]])), conflicts) + (threeRuns && weekday ? 3 : 0);
    if (cost < bestCost) {
      best = { days: cand.days, conflicts };
      bestCost = cost;
    }
    if (cost <= enough) break;
  }
  if (!best) {
    // No place anywhere, in practice only when everything is excluded: the normal pattern.
    return { shape: { days: {} }, restDay: 1, kept: [], count: 0, tight: false, notes: [...notes, 'Met deze dagen past er geen vaste week. Kies er een paar meer.'] };
  }

  const used = new Set(best.days);
  const freeWeekdays = WEEKDAYS.filter((d) => !used.has(d));
  const sameRest = freeWeekdays.find((d) => d === input.keep?.restDay);
  const restDay = (sameRest ?? freeWeekdays.find((d) => !allowed.includes(d)) ?? freeWeekdays[0]) as RestWeekday;
  const days: Record<string, number> = {};
  ids.forEach((id, i) => { days[id] = best!.days[i]; });
  // The rest walk only on a day you can: on another day the planning would keep moving it as not available.
  if (has('tpl_herstel') && allowed.includes(restDay)) days['tpl_herstel'] = restDay;
  const order = [...ids].sort((a, b) => days[a] - days[b]);
  if (best.conflicts > 0) notes.push('Twee zware trainingen komen op deze dagen dicht bij elkaar. Bij het plannen telt dat mee, maar met meer dagen of een andere indeling gaat het soepeler.');
  return { shape: { days, allowed }, restDay, kept: order, count, notes, tight: best.conflicts > (sameOnes ? nowConflicts : 0) };
}

export function isStrengthTemplateId(id: string): boolean {
  return STRENGTH.includes(id);
}

// The light week: one week with about half of the sets, the same weight, and two more reps in reserve on every set.
// It is a mark on a week (`forgePlan[block].lightWeeks`) and no other training: the planner puts the same trainings
// on the same days, and only Forge reads the mark when it builds the training of that day. Logs are never changed.

import type { ExercisePrescription, SessionLog } from '../../../models/training';
import type { LeavePeriod } from '../../../models/leave';
import type { Program } from '../../../models/program';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { StrengthLevel } from '../../../data/goalGrowth';
import type { WorkoutRow } from '../session/forgeWorkout/workoutRow';
import type { EasedRange } from '../../week/dayRules';
import { addDays, daysBetween, isoWeekday, mondayOfWeek, resolveProgramWeek } from '../../../utils/dates';
import { currentChoices, isBuildUpWeek, isRestWeekAt } from '../../week/weekLoadChange';
import { strengthFreeWeek } from '../../week/strengthFreeWeek';
import type { StrengthPart } from '../../../data/strengthMilestones';
import { levelNow, resolveLevelMode } from './strengthLevel';
import { LIGHT_PLAN_OFF, LIGHT_WEEK_MAX_ADVICE, LIGHT_WEEK_SETS_ADVICE, intactLightWeek, type ForgePlanEntry, type LightWeekRow, type LightWeekSource } from './strengthSettings/forgePlan';
import { isoMoment } from './strengthSettings/storedValues';
import { normalizeStrengthSettings, resolveStrengthSettings } from './strengthSettings/strengthSettings';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

/** Two more reps in reserve on every set. */
export const LIGHT_RIR_EXTRA = 2;
// The end of a block offers the light week only from this many weeks on.
const LIGHT_MIN_BLOCK_WEEKS = 6;
// How far back a past light week still says anything about the next one.
const LIGHT_LOOK_BACK_WEEKS = 26;
// After Liever niet the separate proposal comes back only after this many days.
const LIGHT_ASK_PAUSE_DAYS = 28;

export const LIGHT_WORD = 'lichte week';
/** At the top of the training. */
export const LIGHT_WORKOUT_LINE = 'Lichte week. Zelfde gewicht, minder sets, houd 2 herhalingen meer over.';
/** Week per spier in a light week. */
export const LIGHT_MUSCLE_LINE = 'Lichte week. De doelen zijn deze week lager.';
/** The promise says nothing about growth. */
export const LIGHT_PROMISE = 'Een week met minder sets om te herstellen.';

const SHARE_WORD: Record<string, string> = { '0.33': 'een derde', '0.5': 'de helft', '0.67': 'twee derde', '0.75': 'driekwart' };
/** A factor without a word becomes a percentage. */
export const shareWord = (factor: number): string => SHARE_WORD[String(factor)] ?? `${Math.round(factor * 100)} procent`;

/** `lead` is "Week 1" or "De week van 14 december". */
export const lightMeaningLine = (factor: number, lead = 'Week 1'): string =>
  `${lead}: ${shareWord(factor)} van je sets, zelfde gewicht. Houd bij elke set ${LIGHT_RIR_EXTRA} herhalingen meer over.`;

/** The share of the sets, rounded up, never fewer than 1. */
export function lightSets(sets: number, factor: number): number {
  if (!Number.isFinite(sets) || sets <= 0) return sets;
  return Math.max(1, Math.ceil(sets * factor - 1e-9));
}

export interface LightPlan {
  setsFactor: number;
  rirExtra: number;
  /** Starting again gently after a pause: only fewer sets, no extra reserve (rirExtra 0). */
  restart?: true;
}

/**
 * Starting again gently, at the top of the training. It is not called a light week, because the weight stays that of
 * Forge.
 */
export const restartWorkoutLine = (factor: number): string => `Rustig terug: ${shareWord(factor)} van je sets.`;
export const RESTART_MUSCLE_LINE = 'Rustig terug. De doelen zijn deze week lager.';

/**
 * The rows of one exercise in a light week: the warm-up sets stay, of the working sets the first `lightSets`. Every
 * working set keeps its weight; target and filled-in reps go down by two (at least 1), and to failure becomes two in
 * reserve. A hold or a timed set has no reserve, so only the number of sets goes down.
 */
export function lightRows(rows: readonly WorkoutRow[], light: LightPlan): WorkoutRow[] {
  const work = rows.filter((r) => r.kind === 'work');
  const keep = new Set(work.slice(0, lightSets(work.length, light.setsFactor)).map((r) => r.id));
  const extra = light.rirExtra;
  return rows.flatMap((r) => {
    if (r.kind !== 'work') return [r];
    if (!keep.has(r.id)) return [];
    // Without extra reserve the set stays exactly as Forge gave it.
    if (extra <= 0) return [r];
    const t = r.target;
    if (t.rir === undefined && !t.failure) return [r];
    const low = Math.max(1, t.repsLow - extra);
    const high = Math.max(low, t.repsHigh - extra);
    const rir = t.failure ? extra : (t.rir ?? 0) + extra;
    const target = { ...t, repsLow: low, repsHigh: high, rir };
    delete target.failure;
    delete target.open;
    const reps = r.reps !== undefined ? Math.max(1, r.reps - extra) : undefined;
    const forgeReps = r.forgeReps !== undefined ? Math.max(1, r.forgeReps - extra) : undefined;
    return [{
      ...r,
      target,
      ...(reps !== undefined ? { reps } : {}),
      ...(forgeReps !== undefined ? { forgeReps } : {}),
      ...(r.rir !== undefined && r.rirAssumed ? { rir } : {}),
    }];
  });
}

/** The prescription of a planned training in a light week, for Week per spier: the same sets as Forge gives. */
export function lightSlot(slot: ExercisePrescription, factor: number): ExercisePrescription {
  if (slot.setTargets && slot.setTargets.length > 0) {
    const setTargets = slot.setTargets.slice(0, lightSets(slot.setTargets.length, factor));
    return { ...slot, setTargets, sets: setTargets.length };
  }
  return { ...slot, sets: lightSets(slot.sets, factor) };
}

const entriesOf = (model: unknown): [string, ForgePlanEntry][] => Object.entries(normalizeStrengthSettings(model)?.forgePlan ?? {});

type HoldingRow = LightWeekRow & { blockId: string };

/** A rest week of the plan that you do not train through. A growing week of a beginner's build-up is none. */
export function openRestWeek(program: Program | null | undefined, date: string): boolean {
  if (!program) return false;
  const monday = mondayOfWeek(date);
  const position = resolveProgramWeek(currentChoices(program), monday);
  return isRestWeekAt(program, monday) && !position?.restSkipped && !isBuildUpWeek(position, monday);
}

// A rest week of the plan as a light week, with the setting on. Only an undone row of the plan itself means that you
// train through it; a calm restart or a block that was undone says nothing about the plan. It carries the moment 0, because nothing was written for it.
function planLightWeek(model: unknown, date: string, program: Program | null | undefined): HoldingRow | undefined {
  const s = resolveStrengthSettings(normalizeStrengthSettings(model));
  const monday = mondayOfWeek(date);
  if (!s.lightWeek || !s.lightWithPlan || s.lightWithPlan === LIGHT_PLAN_OFF || monday < mondayOfWeek(s.lightWithPlan) || !openRestWeek(program, monday)) return undefined;
  if (entriesOf(model).some(([, e]) => (e.lightWeeks ?? []).some((r) => r.from === 'plan' && r.undoneAt && mondayOfWeek(r.weekStart) === monday))) return undefined;
  return { weekStart: monday, setsFactor: s.lightWeekSets, from: 'plan', at: new Date(0).toISOString(), blockId: '' };
}

/**
 * The light week that holds on `date`: a row that was not undone and whose week contains `date`, of two rows for the
 * same week the last written one. Without a row, a rest week of the plan when you chose that. `program` is required so
 * that no caller forgets it; a caller without a plan passes undefined.
 */
export function lightWeekOn(model: unknown, date: string, program: Program | null | undefined): HoldingRow | undefined {
  const monday = mondayOfWeek(date);
  let best: HoldingRow | undefined;
  for (const [blockId, entry] of entriesOf(model)) {
    for (const row of entry.lightWeeks ?? []) {
      if (row.undoneAt || mondayOfWeek(row.weekStart) !== monday) continue;
      if (!best || row.at > best.at) best = { ...row, blockId };
    }
  }
  return best ?? planLightWeek(model, monday, program);
}

/** The light week as a quiet week for the calibration set, which then asks no set close to failure. */
export function lightQuietWeeks(model: unknown, date: string, program: Program | null | undefined): EasedRange[] {
  return lightWeekOn(model, date, program) ? [lightQuietWeek(date)] : [];
}

/**
 * The week of `date` as a quiet week. Forge uses it with the mark that was fixed when the training was opened
 * (`PlanContext.light`), so the calibration set and the rows follow the same state.
 */
export function lightQuietWeek(date: string): EasedRange {
  const from = mondayOfWeek(date);
  return { from, until: addDays(from, 6) };
}

export function lightPlanOn(model: unknown, date: string, program: Program | null | undefined): LightPlan | undefined {
  const row = lightWeekOn(model, date, program);
  if (!row) return undefined;
  return row.from === 'pauze' ? { setsFactor: row.setsFactor, rirExtra: 0, restart: true } : { setsFactor: row.setsFactor, rirExtra: LIGHT_RIR_EXTRA };
}

/**
 * The Monday of the light week a block starts with today: this week up to and including Wednesday, else the next,
 * because a week of three days is no week.
 */
export function lightWeekStartFrom(today: string): string {
  const monday = mondayOfWeek(today);
  return isoWeekday(today) <= 3 ? monday : addDays(monday, 7);
}

export interface LightLevels {
  mode: 'een' | 'onderdeel';
  boven: StrengthLevel;
  benen: StrengthLevel;
}

export function lightLevels(model: StrengthSettings | undefined, logs: readonly SessionLog[], today: string): LightLevels {
  const mode = resolveLevelMode(model?.levelMode);
  // An unknown level counts as Beginner for a new block, but it is no reason to leave out the light week.
  const levelOf = (part: StrengthPart) => {
    const now = levelNow(model, logs, today, mode === 'onderdeel' ? part : undefined);
    return now.entry || now.level !== 'beginner' ? now.level : 'gevorderd';
  };
  return { mode, boven: levelOf('boven'), benen: levelOf('benen') };
}

/**
 * Whether the switch is on by default: off for Beginner, and with a level per part on as soon as one part is
 * Gevorderd or higher.
 */
export function lightDefaultOn(levels: LightLevels, settingOn = true): boolean {
  if (!settingOn) return false;
  if (levels.mode === 'onderdeel') return levels.boven !== 'beginner' || levels.benen !== 'beginner';
  return levels.boven !== 'beginner';
}

/** The end of the block offers the switch only for a block of 6 weeks or longer. */
export const lightOffered = (blockWeeks: number | undefined, settingOn = true): boolean =>
  settingOn && typeof blockWeeks === 'number' && blockWeeks >= LIGHT_MIN_BLOCK_WEEKS;

/**
 * The day after the last light week that was not undone, over all blocks. With `at` the rest weeks of the plan before
 * `at.today` count too, and so does a week in which you did no strength on purpose.
 */
export function lastLightEnd(model: unknown, at?: LightPlanAt): string | undefined {
  let last: string | undefined;
  for (const [, entry] of entriesOf(model)) {
    for (const row of entry.lightWeeks ?? []) {
      if (row.undoneAt) continue;
      const end = addDays(mondayOfWeek(row.weekStart), 7);
      if (!last || end > last) last = end;
    }
  }
  if (!at) return last;
  const thisMonday = mondayOfWeek(at.today);
  for (let k = 1; k <= LIGHT_LOOK_BACK_WEEKS; k++) {
    const monday = addDays(thisMonday, -7 * k);
    const end = addDays(monday, 7);
    if (last && end <= last) return last;
    if (planLightWeek(model, monday, at.program) || strengthFreeWeek(at.leave, monday)) return end;
  }
  return last;
}

export interface LightPlanAt {
  today: string;
  program: Program | null | undefined;
  leave: readonly LeavePeriod[] | undefined;
}

const latestAsked = (model: unknown): string | undefined =>
  entriesOf(model).map(([, e]) => e.lightAsked).filter((d): d is string => !!d).sort().at(-1);

function lightAskedRecently(model: unknown, today: string): boolean {
  const asked = latestAsked(model);
  return !!asked && daysBetween(asked, today) < LIGHT_ASK_PAUSE_DAYS;
}

/**
 * Whether to ask once to let the rest weeks of the plan count in Forge too: the coming light week falls in one, you
 * never answered this, and nothing else was asked in the last four weeks.
 */
export function lightWithPlanDue(args: { model: unknown; levels: LightLevels; today: string; program: Program | null | undefined; leave?: readonly LeavePeriod[] }): boolean {
  const { model, levels, today, program, leave } = args;
  const s = resolveStrengthSettings(normalizeStrengthSettings(model));
  if (s.lightWithPlan || !lightDefaultOn(levels, s.lightWeek) || lightAskedRecently(model, today)) return false;
  const week = lightWeekStartFrom(today);
  return openRestWeek(program, week) && !lightWeekOn(model, week, program) && !strengthFreeWeek(leave, week);
}

/**
 * The maximum: the block still runs and the set number of weeks has passed since the last light week, or since the
 * first day of your first block. Not when a light week is already set for this week or later, not within four weeks
 * after Liever niet, and not for Beginner.
 */
export function lightWeekDue(args: {
  model: unknown;
  strategies: readonly StrengthProgramStrategy[];
  running: StrengthProgramStrategy | undefined;
  over: boolean;
  levels: LightLevels;
  today: string;
  program: Program | null | undefined;
  leave?: readonly LeavePeriod[];
}): boolean {
  const { model, strategies, running, over, levels, today, program, leave } = args;
  const s = resolveStrengthSettings(normalizeStrengthSettings(model));
  if (!running || over || !lightDefaultOn(levels, s.lightWeek)) return false;
  const thisMonday = mondayOfWeek(today);
  for (const [, entry] of entriesOf(model)) {
    if ((entry.lightWeeks ?? []).some((r) => !r.undoneAt && mondayOfWeek(r.weekStart) >= thisMonday)) return false;
  }
  // A rest week of the plan that already is a light week, or a week without strength, this week or next.
  if ([thisMonday, addDays(thisMonday, 7)].some((w) => planLightWeek(model, w, program) || strengthFreeWeek(leave, w))) return false;
  if (lightAskedRecently(model, today)) return false;
  const firstStart = strategies.map((x) => x.startDate).filter((d) => typeof d === 'string').sort()[0];
  const ref = lastLightEnd(model, { today, program, leave }) ?? firstStart;
  if (!ref) return false;
  return daysBetween(ref, today) >= (s.lightWeekMax || LIGHT_WEEK_MAX_ADVICE) * 7;
}

export function lightRow(args: { weekStart: string; setsFactor?: number; from: LightWeekSource; at: string; weightFactor?: number }): LightWeekRow | undefined {
  return intactLightWeek({
    weekStart: mondayOfWeek(args.weekStart),
    setsFactor: args.setsFactor ?? LIGHT_WEEK_SETS_ADVICE,
    ...(args.weightFactor !== undefined ? { weightFactor: args.weightFactor } : {}),
    from: args.from,
    at: args.at,
  });
}

const entryOf = (model: StrengthSettings | undefined, blockId: string): ForgePlanEntry => ({ ...(model?.forgePlan?.[blockId] ?? {}) });
const withEntry = (model: StrengthSettings | undefined, blockId: string, entry: ForgePlanEntry): StrengthSettings => ({
  ...(model ?? {}),
  forgePlan: { ...(model?.forgePlan ?? {}), [blockId]: entry },
});

/** Adds at the end; an invalid row changes nothing. */
export function withLightWeek(model: StrengthSettings | undefined, blockId: string, row: LightWeekRow): StrengthSettings {
  const clean = intactLightWeek(row);
  if (!clean || !blockId) return { ...(model ?? {}) };
  const entry = entryOf(model, blockId);
  return withEntry(model, blockId, { ...entry, lightWeeks: [...(entry.lightWeeks ?? []), clean] });
}

/** Undo sets `undoneAt` on the row of that week that still holds. No other row or field changes. */
export function withLightUndone(model: StrengthSettings | undefined, blockId: string, weekStart: string, at: string): StrengthSettings {
  const when = isoMoment(at);
  const entry = entryOf(model, blockId);
  const monday = mondayOfWeek(weekStart);
  if (!when || !entry.lightWeeks?.some((r) => !r.undoneAt && r.weekStart === monday)) return { ...(model ?? {}) };
  return withEntry(model, blockId, { ...entry, lightWeeks: entry.lightWeeks.map((r) => (!r.undoneAt && r.weekStart === monday ? { ...r, undoneAt: when } : r)) });
}

/** Every rest week of the plan from `monday` on is a light week too. Only this setting changes. */
export const withLightPlan = (model: StrengthSettings | undefined, monday: string): StrengthSettings => ({ ...(model ?? {}), lightWithPlan: mondayOfWeek(monday) });

/**
 * Training through a light week: the row of that week is undone. A rest week of the plan has no row, so then one is
 * added that is undone at once. Nothing is taken away.
 */
export function withLightOff(model: StrengthSettings | undefined, blockId: string, date: string, at: string, program: Program | null | undefined): StrengthSettings {
  const row = lightWeekOn(model, date, program);
  if (!row) return { ...(model ?? {}) };
  const next = row.from === 'plan' ? { ...(model ?? {}) } : withLightUndone(model, row.blockId, row.weekStart, at);
  return withPlanWeekOff(next, blockId, date, at, program);
}

/** A rest week of the plan in which you do all your sets, also when another reason for fewer sets just went. */
export function withPlanWeekOff(model: StrengthSettings, blockId: string, date: string, at: string, program: Program | null | undefined): StrengthSettings {
  const row = lightWeekOn(model, date, program);
  if (row?.from !== 'plan') return model;
  return withLightWeek(model, blockId, { weekStart: row.weekStart, setsFactor: row.setsFactor, from: 'plan', at, undoneAt: at });
}

/** Liever niet on the separate proposal: the day, so it stays away for four weeks. */
export function withLightAsked(model: StrengthSettings | undefined, blockId: string, day: string): StrengthSettings {
  if (!blockId || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ...(model ?? {}) };
  return withEntry(model, blockId, { ...entryOf(model, blockId), lightAsked: day });
}

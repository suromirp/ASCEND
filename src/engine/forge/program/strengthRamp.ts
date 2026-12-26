// The build-up of a new Krachtblok. The block is stored with the full volume; with a build-up week 1 starts at your
// real volume, and the target grows per week from what you really did the week before. The floor of 4 per muscle does
// not hold meanwhile. The target per muscle and the sets in Forge come from the same rule (`rampWeek`), and with
// `perTraining` a training has a limit too: the strictest wins (`rampSlots`). `rampEntryOf` and `activeRampRow` are
// the only readers of the rows in `rampRows`.

import { MUSCLE_GROUPS, type MuscleGroup } from '../../../models/exercise';
import type { Program } from '../../../models/program';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../../../utils/dates';
import { currentLevel, slotValue, workSetsOfLog, type Budget } from '../muscles/muscleBudget';
import { muscleVolumeByWeek, type WeekVolume } from '../muscles/muscleVolume';
import { lightSlot, lightWeekOn, lightWeekStartFrom } from './lightWeek';
import { prescribedSets, setsOf, withoutLastSet } from './prescribedSets';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';
import type { ForgePlanEntry, LightWeekRow, RampEntry, RampRow, RampRowKind } from './strengthSettings/forgePlan';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

const EPS = 1e-9;
// The build-up is not calculated further than a year: by then it is done or the block is over.
const MAX_WEEKS = 52;

const mapBudget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const musclesOf = (entry: RampEntry): MuscleGroup[] => MUSCLE_GROUPS.filter((m) => (entry.full[m] ?? 0) > 0);

/**
 * One week further: at most `step` (0.1 to 0.2) or 1 set more, rounded down to whole sets, so the step is never
 * bigger than asked (5.4 plus 20 percent is 6 and not 7).
 */
export function rampGrow(level: number, step: number): number {
  const now = Math.max(0, level);
  return Math.floor(now + Math.max(1, now * step) + EPS);
}

/**
 * The build-up at Akkoord, with your real volume of today and the full volume of the trainings of the block. It counts
 * from the week of `start`, or the trainings of the old block before it would lose sets. None when every muscle is already at or above the full volume. `trainingStart` is the median of the
 * working sets per strength training; the build-up made here then also has a limit per training.
 */
export function rampEntryFor(args: { weeks: readonly WeekVolume[]; today: string; start?: string; full: Budget; at: string; trainingStart?: number }): RampEntry | undefined {
  const level = currentLevel(args.weeks, args.today);
  const muscles = MUSCLE_GROUPS.filter((m) => args.full[m] > EPS);
  if (muscles.length === 0 || muscles.every((m) => level[m] >= args.full[m] - EPS)) return undefined;
  const start: Partial<Record<MuscleGroup, number>> = {};
  const full: Partial<Record<MuscleGroup, number>> = {};
  for (const m of muscles) {
    start[m] = round2(level[m]);
    full[m] = round2(args.full[m]);
  }
  const per = args.trainingStart !== undefined && args.trainingStart > 0 ? { start: round2(args.trainingStart) } : {};
  return { from: mondayOfWeek(args.start ?? args.today), start, full, at: args.at, perTraining: per };
}

/** What waits in the plan of a block for its start, and begins earlier with "Nu al laten ingaan". */
export type PlanStart = Pick<ForgePlanEntry, 'ramp' | 'rampKept' | 'lightWeeks'>;

/**
 * "Nu al laten ingaan": the build-up and the light week that waited for the start of the block begin now. `today` is
 * the first day its trainings can stand, which is next week when this week stays as it is. `from` is the start the block
 * had, absent when it already ran. Undefined when nothing waited.
 */
export function planStartedNow(entry: ForgePlanEntry | undefined, from: string | undefined, today: string): { before: PlanStart; after: PlanStart } | undefined {
  const monday = mondayOfWeek(today);
  const [before, after]: PlanStart[] = [{}, {}];
  if (entry?.ramp && entry.ramp.from > monday) {
    before.ramp = entry.ramp;
    after.ramp = { ...entry.ramp, from: monday };
  }
  if (entry?.rampKept && entry.rampKept.until > monday) {
    before.rampKept = entry.rampKept;
    after.rampKept = { ...entry.rampKept, until: monday };
  }
  // A week of the return after a pause, or one you chose yourself, stays where it is.
  const waits = (w: LightWeekRow) => w.from === 'blokeinde' && !w.undoneAt && from !== undefined && from > today && w.weekStart === lightWeekStartFrom(from);
  if (entry?.lightWeeks?.some(waits)) {
    before.lightWeeks = entry.lightWeeks;
    after.lightWeeks = entry.lightWeeks.map((w) => (waits(w) ? { ...w, weekStart: lightWeekStartFrom(today) } : w));
  }
  return Object.keys(after).length > 0 ? { before, after } : undefined;
}

// A training grows per week by at most 2 sets or the set percentage, whichever is more, rounded down to whole sets.
const TRAINING_STEP_SETS = 2;
export function trainingGrow(level: number, step: number): number {
  const now = Math.max(0, level);
  return Math.floor(now + Math.max(TRAINING_STEP_SETS, now * step) + EPS);
}

/**
 * The limit in sets for one training in the week of `date`, or undefined (no limit). Week 1: the median of your last
 * four weeks with logs (`perTraining.start`) plus the step. After that: what you did the last time in this same
 * training since the start of the build-up, else the start again. Without a base there is no limit.
 */
export function rampTrainingCap(args: { entry: RampEntry; week: number; templateId?: string; logs: readonly SessionLog[]; date: string; step: number }): number | undefined {
  const per = args.entry.perTraining;
  if (!per) return undefined;
  let base = per.start;
  if (args.week > 1 && args.templateId) {
    const last = args.logs
      .filter((l) => l.type === 'strength' && l.templateId === args.templateId && l.completedDate >= args.entry.from && l.completedDate < args.date && workSetsOfLog(l) > 0)
      .sort((a, b) => a.completedAt.localeCompare(b.completedAt))
      .at(-1);
    if (last) base = workSetsOfLog(last);
  }
  return base === undefined ? undefined : trainingGrow(base, args.step);
}

export interface RampWeek {
  /** Week 1 is the week of `from`. */
  week: number;
  /**
   * The target per muscle this week, only for the muscles of the block; the others are 0 and do not count (`ratio`
   * 1).
   */
  targets: Budget;
  /** This week divided by the full volume, at most 1. A muscle outside the block: 1. */
  ratio: Budget;
  /**
   * At most this many working sets in this training, only from `rampOn` with a `templateId` and a build-up with
   * `perTraining`. Absent: no limit per training.
   */
  cap?: number;
}

/**
 * The target per muscle in the week of `date`. Week 1: the real volume, at most the full one. Every week after that:
 * a step on what you really did the week before, never lower than the week before and never above the full volume. A
 * week without a strength log keeps the target. Undefined when it is done or before the start.
 */
export function rampWeek(args: { entry: RampEntry; weeks: readonly WeekVolume[]; date: string; step: number }): RampWeek | undefined {
  const { entry, step } = args;
  const monday = mondayOfWeek(args.date);
  if (monday < entry.from) return undefined;
  const muscles = musclesOf(entry);
  if (muscles.length === 0) return undefined;
  const byWeek = new Map(args.weeks.map((w) => [w.weekStart, w]));
  const full = (m: MuscleGroup) => entry.full[m] ?? 0;
  let target = new Map(muscles.map((m) => [m, Math.min(full(m), Math.max(0, entry.start[m] ?? 0))]));
  let week = 1;
  for (let at = entry.from; at < monday; at = addDays(at, 7)) {
    if (week >= MAX_WEEKS) return undefined;
    const done = byWeek.get(at);
    if (done) {
      const prev = target;
      target = new Map(muscles.map((m) => [m, Math.min(full(m), Math.max(prev.get(m) ?? 0, rampGrow(done.sets[m] ?? 0, step)))]));
    }
    week++;
  }
  if (muscles.every((m) => (target.get(m) ?? 0) >= full(m) - EPS)) return undefined;
  return {
    week,
    targets: mapBudget((m) => target.get(m) ?? 0),
    ratio: mapBudget((m) => (target.has(m) ? Math.min(1, (target.get(m) ?? 0) / full(m)) : 1)),
  };
}

/**
 * For the overview of the wizard: which part of the full volume week 1 is, and after how many weeks you are there
 * when you do every week what it says. With `perTraining.start` the number of weeks also counts with the limit per
 * training over `trainingSets`, the full sets per training.
 */
export function rampPreview(entry: RampEntry, step: number, trainingSets: readonly number[] = []): { share: number; weeks: number } {
  const muscles = musclesOf(entry);
  const full = muscles.reduce((n, m) => n + (entry.full[m] ?? 0), 0);
  let level = new Map(muscles.map((m) => [m, Math.min(entry.full[m] ?? 0, entry.start[m] ?? 0)]));
  const share = full > 0 ? [...level.values()].reduce((a, b) => a + b, 0) / full : 1;
  let weeks = 0;
  while (weeks < MAX_WEEKS && muscles.some((m) => (level.get(m) ?? 0) < (entry.full[m] ?? 0) - EPS)) {
    level = new Map(muscles.map((m) => [m, Math.min(entry.full[m] ?? 0, rampGrow(level.get(m) ?? 0, step))]));
    weeks++;
  }
  const start = entry.perTraining?.start;
  const biggest = Math.max(0, ...trainingSets);
  if (start !== undefined && biggest > 0) {
    let n = 0;
    for (let sets = start; n < MAX_WEEKS && sets < biggest - EPS; n++) sets = trainingGrow(sets, step);
    weeks = Math.max(weeks, n);
  }
  return { share, weeks };
}

// The moment of the last Akkoord on the block: `acceptedAt`, and for older blocks the moment of the build-up.
// Undefined: no known Akkoord, and then all rows hold.
function lastAccept(plan: ForgePlanEntry | undefined): string | undefined {
  const times = [plan?.acceptedAt, plan?.ramp?.at].filter((t): t is string => !!t).map((t) => Date.parse(t));
  return times.length > 0 ? new Date(Math.max(...times)).toISOString() : undefined;
}

// A row from before the last Akkoord on this block steers nothing any more. It stays, because it is history. One of the
// same moment came along with that Akkoord.
function currentRampRows(plan: ForgePlanEntry | undefined): RampRow[] {
  const since = lastAccept(plan);
  const from = since !== undefined ? Date.parse(since) : -Infinity;
  return (plan?.rampRows ?? []).filter((r) => Date.parse(r.at) >= from);
}

/** The last row of this kind within the running Akkoord that was not undone. */
export function activeRampRow(plan: ForgePlanEntry | undefined, kind: RampRowKind): RampRow | undefined {
  return currentRampRows(plan).filter((r) => r.kind === kind && !r.undoneAt).at(-1);
}

/**
 * Whether an Akkoord on the running block leaves its fixed number of sets alone: you fixed it yourself, and with the
 * same trainings nothing about it was asked. Then the build-up and the moment of the Akkoord stay as they are, because
 * a later moment would end the row.
 */
export function fixedSetsStay(plan: ForgePlanEntry | undefined, choice: { asNew: boolean; sameTrainings: boolean }): boolean {
  return !choice.asNew && choice.sameTrainings && activeRampRow(plan, 'vast') !== undefined && rampEntryOf(plan) !== undefined;
}

/** The build-up of the Akkoord, else that of an accepted proposal to start one that was not stopped. */
export function rampEntryOf(plan: ForgePlanEntry | undefined): RampEntry | undefined {
  return plan?.ramp ?? activeRampRow(plan, 'start')?.ramp;
}

// The build-up of a week, with the week and the number of sets it was fixed at. Before the new trainings start that is
// the one of the block before.
function rampOfWeek(plan: ForgePlanEntry | undefined, monday: string): { entry?: RampEntry; fixed?: { weekStart: string; sets: number }; full: boolean } {
  const own = plan?.rampFull?.includes(monday) ?? false;
  const kept = plan?.rampKept;
  if (kept && monday < kept.until) return { entry: kept.ramp, ...(kept.fixed ? { fixed: kept.fixed } : {}), full: own || (kept.full?.includes(monday) ?? false) };
  const [entry, fixed] = [rampEntryOf(plan), activeRampRow(plan, 'vast')];
  return { ...(entry ? { entry } : {}), ...(fixed?.sets !== undefined ? { fixed: { weekStart: fixed.weekStart, sets: fixed.sets } } : {}), full: own };
}

/**
 * After an Akkoord: a build-up that still ran in the block before (`from`, in `before`) does not stop at once. With
 * the same trainings (`same`) the new block (`to`) goes on with it. New trainings have their own, and until their
 * `start` the old one keeps holding for the trainings that are still planned; another Akkoord meanwhile does not end
 * that earlier. A build-up from a proposal stays one, so you can still stop it.
 */
export function withRampKept(args: { model: StrengthSettings; before: StrengthSettings | undefined; from: string | undefined; to: string; same: boolean; start: string; weeks: readonly WeekVolume[]; today: string; now: string }): StrengthSettings {
  const { model, before, from, to, same, start, today, now } = args;
  const { rampKept: _old, ...entry } = model.forgePlan?.[to] ?? {};
  const old = from ? before?.forgePlan?.[from] : undefined;
  const monday = mondayOfWeek(today);
  const { entry: ramp, fixed, full } = rampOfWeek(old, monday);
  const until = [mondayOfWeek(start), entry.ramp ? '' : old?.rampKept?.until ?? ''].sort().at(-1) as string;
  const begun = activeRampRow(old, 'start');
  const runs = !!ramp && rampWeek({ entry: ramp, weeks: args.weeks, date: fixed && monday >= fixed.weekStart ? fixed.weekStart : today, step: resolveStrengthSettings(before).rampStep }) !== undefined;
  let next: ForgePlanEntry = entry;
  const rows: RampRow[] = [...(begun?.ramp === ramp && begun ? [{ ...begun, at: now }] : []), ...(fixed ? [{ kind: 'vast' as const, ...fixed, at: now }] : [])];
  if (runs && same) next = { ...entry, ...(begun?.ramp === ramp ? {} : { ramp }), ...(rows.length > 0 ? { rampRows: [...(entry.rampRows ?? []), ...rows] } : {}), ...(full ? { rampFull: [...new Set([...(entry.rampFull ?? []), monday])] } : {}) };
  else if (runs && until > monday) next = { ...entry, rampKept: { until, ramp, ...(fixed ? { fixed } : {}), ...(full ? { full: [monday] } : {}) } };
  if (Object.keys(next).length === 0 && !model.forgePlan?.[to]) return model;
  return { ...model, forgePlan: { ...model.forgePlan, [to]: next } };
}

/**
 * The build-up that holds on `date`, or undefined: not with the setting off, not in a week in which you tapped "Deze
 * week volle volume", and not in a light week or a week of starting again gently, because those go first.
 */
export function rampOn(args: { model: StrengthSettings | undefined; strategyId: string | undefined; logs: readonly SessionLog[]; date: string; program: Program | null | undefined; weeks?: readonly WeekVolume[]; templateId?: string }): RampWeek | undefined {
  if (!args.strategyId) return undefined;
  const plan: ForgePlanEntry | undefined = args.model?.forgePlan?.[args.strategyId];
  const monday = mondayOfWeek(args.date);
  const { entry, fixed, full } = rampOfWeek(plan, monday);
  if (!plan || !entry) return undefined;
  const s = resolveStrengthSettings(args.model);
  if (!s.rampOn) return undefined;
  if (full) return undefined;
  if (lightWeekOn(args.model, args.date, args.program)) return undefined;
  const weeks = args.weeks ?? muscleVolumeByWeek([...args.logs]);
  // Fixed: the target per muscle of the week of fixing, and every training at most `sets`.
  if (fixed && monday >= fixed.weekStart) {
    const frozen = rampWeek({ entry, weeks, date: fixed.weekStart, step: s.rampStep });
    if (!frozen) return undefined;
    return { ...frozen, week: Math.floor(daysBetween(entry.from, monday) / 7) + 1, cap: fixed.sets };
  }
  const week = rampWeek({ entry, weeks, date: args.date, step: s.rampStep });
  if (!week || !entry.perTraining) return week;
  const cap = rampTrainingCap({ entry, week: week.week, ...(args.templateId ? { templateId: args.templateId } : {}), logs: args.logs, date: args.date, step: s.rampStep });
  return cap === undefined ? week : { ...week, cap };
}

/**
 * The share of the working sets of an exercise this week: that of the main muscle that needs the most; without a main
 * muscle in the block that of a muscle of the block it touches; else everything.
 */
export function rampSlotFactor(slot: ExercisePrescription, ratio: Budget): number {
  const sets = prescribedSets(slot);
  if (!(sets > 0)) return 1;
  const value = slotValue(slot);
  const touched = MUSCLE_GROUPS.filter((m) => value[m] > EPS && ratio[m] < 1 - EPS);
  const all = MUSCLE_GROUPS.filter((m) => value[m] > EPS);
  if (touched.length === 0) return 1;
  const drivers = all.filter((m) => value[m] / sets >= 1 - EPS);
  const pick = drivers.length > 0 ? drivers : all;
  return Math.max(...pick.map((m) => ratio[m]));
}

/**
 * The prescription of an exercise during the build-up: the first sets, at least 1. `max` is the most sets it may have
 * (from `rampSets`), never below 1.
 */
export function rampSlot(slot: ExercisePrescription, ratio: Budget, max?: number): ExercisePrescription {
  const factor = rampSlotFactor(slot, ratio);
  const lighter = factor >= 1 - EPS ? slot : lightSlot(slot, factor);
  let out = lighter;
  while (max !== undefined && prescribedSets(out) > Math.max(1, max)) out = withoutLastSet(out);
  return out;
}

/**
 * The limit per training, after every exercise got its share of the build-up. When the training does not fit, one set
 * goes at a time in the usual order (extra, accessory, core; the exercise with the most sets first, and the last one
 * when equal), never below 1 per exercise. Gives the number of sets per prescription id, or undefined when nothing
 * goes.
 */
export function rampSets(slots: readonly ExercisePrescription[], ratio: Budget, cap: number | undefined): Record<string, number> | undefined {
  if (cap === undefined) return undefined;
  const list = slots.map((s) => rampSlot(s, ratio));
  if (setsOf(list) <= cap) return undefined;
  const trim = (priorities: readonly string[], floor: number): boolean => {
    let best = -1;
    list.forEach((s, i) => {
      if (!priorities.includes(s.priority) || prescribedSets(s) <= floor) return;
      if (best < 0 || prescribedSets(s) >= prescribedSets(list[best])) best = i;
    });
    if (best < 0) return false;
    list[best] = withoutLastSet(list[best]);
    return true;
  };
  const steps: [readonly string[], number][] = [[['optional'], 1], [['accessory'], 2], [['core'], 2], [['optional', 'accessory', 'core'], 1]];
  for (const [priorities, floor] of steps) while (setsOf(list) > cap && trim(priorities, floor));
  return Object.fromEntries(list.map((s) => [s.id, prescribedSets(s)]));
}

/** The prescriptions of a training during the build-up: the share per muscle, then the limit per training. */
export function rampSlots(slots: readonly ExercisePrescription[], ratio: Budget, cap?: number): ExercisePrescription[] {
  const sets = rampSets(slots, ratio, cap);
  return slots.map((s) => rampSlot(s, ratio, sets?.[s.id]));
}

/** "Deze week volle volume": adds the Monday, once. Only added, never taken away. */
export function withRampFull(model: StrengthSettings | undefined, blockId: string, day: string): StrengthSettings {
  const entry = { ...(model?.forgePlan?.[blockId] ?? {}) };
  const monday = mondayOfWeek(day);
  if (!blockId || (entry.rampFull ?? []).includes(monday)) return { ...(model ?? {}) };
  entry.rampFull = [...(entry.rampFull ?? []), monday];
  return { ...(model ?? {}), forgePlan: { ...(model?.forgePlan ?? {}), [blockId]: entry } };
}

/** The line above the training during the build-up: "Opbouw, week 3. 13 sets, het volle blok is 23." */
const setsWord = (n: number): string => (n === 1 ? '1 set' : `${n} sets`);
export const rampWorkoutLine = (week: number, sets?: number, fullSets?: number): string =>
  sets !== undefined && fullSets !== undefined ? `Opbouw, week ${week}. ${setsWord(sets)}, het volle blok is ${fullSets}.` : `Opbouw, week ${week}. Minder sets dan je volle blok; elke week komt er iets bij.`;
const RAMP_FULL_BUTTON = 'Deze week volle volume';
export const rampFullLabel = (fullSets?: number): string => (fullSets !== undefined ? `${RAMP_FULL_BUTTON}: ${setsWord(fullSets)}` : RAMP_FULL_BUTTON);
/**
 * `share`: week 1 as part of the full volume; `weeks`: after this many weeks the full volume, when you do every week
 * what it says; `blockWeeks`: the length of the block.
 */
export function rampOverviewLine(args: { choice: 'opbouw' | 'vol'; share: number; weeks: number; step: number; blockWeeks: number }): string {
  if (args.choice === 'vol') return 'Week 1 is meteen het volle volume van dit blok.';
  // No strength that counts only when it is really 0; a small start is never "0 procent".
  const pct = Math.max(5, Math.round(args.share * 20) * 5);
  const start = args.share <= 0
    ? 'De laatste vier weken telden geen sets voor de spieren van dit blok. Week 1 begint met 1 set per oefening.'
    : `Week 1 begint bij wat je de laatste weken echt deed, ongeveer ${pct} procent van dit blok.`;
  const step = `Daarna per week hooguit ${Math.round(args.step * 100)} procent of 1 set erbij, op wat je echt deed.`;
  const end = args.weeks > args.blockWeeks
    ? `Het volle volume haal je na ongeveer ${args.weeks} weken, na dit blok. Een volgend blok begint waar je dan staat.`
    : `Na ongeveer ${args.weeks} ${args.weeks === 1 ? 'week' : 'weken'} zit je op het volle volume.`;
  return `${start} ${step} ${end}`;
}

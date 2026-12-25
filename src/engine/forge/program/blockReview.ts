// What a strength block brought, read from the logs: done against planned per week, and per muscle group whether your
// exercises went up. A pure read model, nothing is stored. It claims strength on exercises and never muscle growth, and
// it says so when there is too little to tell.

import type { Exercise, MuscleGroup } from '../../../models/exercise';
import type { Program } from '../../../models/program';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { exerciseById } from '../../../data/exercises';
import { addDays, daysBetween } from '../../../utils/dates';
import { workSetsOfLog } from '../muscles/muscleBudget';
import { countsAsHardSet } from '../muscles/muscleVolume';
import type { ExerciseSwaps } from '../session/exerciseSwaps';
import { FOCUS_ORDER, groupOfFocus, type FocusGroupId } from './focusAdvice';
import { exerciseHistories, onOneBasis, type ExerciseHistory } from './strengthHistory';
import { lightPlanOn, lightSlot } from './lightWeek';
import { setsOf } from './prescribedSets';
import { plannedSlotsFor } from './rampProposal';
import { blockEndDate } from './strengthBlock';
import { parseMilestoneId } from './strengthMilestones';
import { dumbbellTotalFor, onReadBasis } from './strengthModel/readBasis';
import { analyseSessions, type SessionPoint } from './strengthModel/sessionAnalysis';
import { EPLEY_DIVISOR, setLoad, type LoadContext } from './strengthModel/setEstimate';
import type { ForgePlanEntry } from './strengthSettings/forgePlan';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';
import type { ResolvedStrengthSettings, StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { isStrengthTemplate } from './strengthTraining';

/** From this many trainings, this far apart, an exercise says something about the block. */
export const REVIEW_MIN_SESSIONS = 3;
const REVIEW_MIN_DAYS = 21;
// A guess of the reps in reserve is off by about one rep, roughly 3 percent.
const REVIEW_SAME_SHARE = 0.03;
// With this many trainings the start and the end are the middle one of three; with fewer they are one training, or
// both would be nearly the same three.
const REVIEW_WINDOW_FROM = 5;
const REVIEW_WINDOW = 3;

export type ReviewVerdict = 'up' | 'same' | 'down';
/**
 * `few`: too few trainings. `gym`: another gym in between, so a machine cannot be compared. `load`: done, but the app
 * does not know the weight. `new`: swapped in.
 */
export type ReviewState = ReviewVerdict | 'few' | 'gym' | 'load' | 'new';
export type ReviewGroupId = FocusGroupId | 'romp';
const GROUP_ORDER: readonly ReviewGroupId[] = [...FOCUS_ORDER, 'romp'];

/** As logged; for an assisted machine the help, without a sign. */
interface ReviewSet { kg: number; reps: number }

export interface ReviewExercise {
  key: string;
  name: string;
  group: ReviewGroupId;
  state: ReviewState;
  /** The trainings in the block that count. */
  sessions: number;
  /** `help`: less help is stronger. `body`: no weight on it, so only the reps count. */
  kind: 'weight' | 'help' | 'body';
  /** A real set at the start and at the end: the heaviest one of that training. */
  from?: ReviewSet;
  to?: ReviewSet;
  /** What really changed between those two sets; absent when nothing did. */
  change?: { unit: 'kg' | 'reps'; by: number };
  /** Real sets per training, for the line. `fromAt` and `toAt` are the places of `from` and `to`. */
  points?: { date: string; value: number; kg: number }[];
  fromAt?: number;
  toAt?: number;
  /** A heavier set with fewer reps than this is not in `points`. */
  leftOutBelow?: number;
  /** With `gym`: the first training in the gym of now. */
  gymSince?: string;
  /** With `load`: only your own weight is missing. */
  noBodyKg?: boolean;
  /** With `new`: what stood there before. */
  insteadOf?: string;
}

export interface ReviewGroup {
  group: ReviewGroupId;
  state: ReviewState;
  up: number;
  down: number;
  measured: number;
  /** Done, but without a result: too little, not comparable, or new in this block. */
  unmeasured: { few: number; apart: number; fresh: number };
  /** The exercise that shows the state. Absent when the group is level because one rose and another fell. */
  row?: ReviewExercise;
}

/** `done` and `planned` are sets. */
interface ReviewWeek { start: string; trainings: number; done: number; planned: number }

export interface BlockReview {
  from: string;
  to: string;
  weeks: ReviewWeek[];
  /** `noSets`: done, but logged without a single set. */
  trainings: { done: number; planned: number; noSets: number };
  /** Trainings planned per week, only when every week had the same number. */
  perWeek?: number;
  sets: { done: number; planned: number };
  /** Weeks with something planned and no training. */
  silentWeeks: number;
  /** Under three weeks, or without a set: only what was done. */
  short: boolean;
  /** Absent without a focus, or when none of its exercises is in the logs. */
  focus?: ReviewGroup & { groups: ReviewGroupId[]; ownMuscles: boolean };
  others: ReviewGroup[];
  /** The best one first. */
  milestones: StrengthMilestoneRow[];
  /** Weeks in which a leg training came on tired legs; only when a leg group did not go up. */
  tiredWeeks: number;
  /** Hard sets per week per group, for the advice on the next focus. */
  hardSets: Partial<Record<ReviewGroupId, number>>;
}

const GROUP_OF: Record<MuscleGroup, ReviewGroupId> = {
  lats: 'rug', upper_back: 'rug', traps: 'rug',
  chest: 'borst',
  front_delts: 'schouders', side_delts: 'schouders', rear_delts: 'schouders',
  biceps: 'armen', triceps: 'armen', forearms: 'armen',
  quadriceps: 'benen', hamstrings: 'benen', hip_adductors: 'benen', lower_back: 'benen',
  glutes: 'bil', hip_abductors: 'bil',
  calves: 'kuit', tibialis: 'kuit',
  core: 'romp',
};
const LEG_GROUPS = new Set<ReviewGroupId>(['benen', 'bil', 'kuit']);

/** The group of the first primary muscle. */
const reviewGroupOf = (exercise: Pick<Exercise, 'primary'> | undefined): ReviewGroupId | undefined => (exercise?.primary[0] ? GROUP_OF[exercise.primary[0]] : undefined);

/** The groups of the focus; none for muscles of your own choice. The glutes are part of a focus on the legs. */
export function focusGroupsOf(focus: ForgePlanEntry['focus']): ReviewGroupId[] {
  if (!focus) return [];
  if (focus.levels) return GROUP_ORDER.filter((g) => focus.levels?.[g] === 'meer');
  const group = groupOfFocus(focus.muscles);
  return group ? [group] : [];
}

const isMachine = (e: Exercise): boolean => e.resistance === 'cable' || e.resistance === 'machine_stack' || e.resistance === 'machine_plates' || e.resistance === 'assisted_bodyweight';

interface BlockReviewInput {
  strategy: StrengthProgramStrategy;
  entry: ForgePlanEntry | undefined;
  settings: ResolvedStrengthSettings;
  swaps: ExerciseSwaps | undefined;
  /** Every strength training ever, from `exerciseHistories`, so that the estimate does not start from nothing. */
  histories: readonly ExerciseHistory[];
  logs: readonly SessionLog[];
  planned: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  milestones: readonly StrengthMilestoneRow[];
  bodyKg?: number;
  /** What the plan itself took away is no missed training. */
  leftOut: (id: string) => boolean;
  plannedSetsOf: (session: PlannedSession) => number;
  /** Trainings with lighter legs on purpose, so no measure of your legs. */
  easedLogs: ReadonlySet<string>;
  /** A light week or an easy restart: fewer reps on purpose, so no measure of your strength. */
  easyOn: (date: string) => boolean;
  today: string;
}

// The weeks count from the first day of the block and not from Monday, so a block has no half weeks at both ends. The
// end date is the day after the last week and falls in it.
function weeksOf(from: string, to: string): string[] {
  const n = Math.max(1, Math.ceil(daysBetween(from, to) / 7));
  return Array.from({ length: n }, (_, i) => addDays(from, i * 7));
}

function blockReview(input: BlockReviewInput): BlockReview {
  const { strategy, today } = input;
  const from = strategy.startDate;
  const end = blockEndDate(strategy);
  const to = end && end < today ? end : today;
  const inBlock = (date: string) => date >= from && date <= to;
  const starts = weeksOf(from, to);
  const weekOf = (date: string) => Math.min(starts.length - 1, Math.floor(daysBetween(from, date) / 7));

  // A log is what makes a training done, also without sets.
  const done = input.logs.filter((l) => l.type === 'strength' && inBlock(l.completedDate));
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const strengthIds = new Set(input.templates.filter(isStrengthTemplate).map((t) => t.id));
  const planned = input.planned.filter((s) => strengthIds.has(s.templateId) && inBlock(s.scheduledDate) && (s.scheduledDate < today || logged.has(s.id)) && !input.leftOut(s.id));
  const weeks: ReviewWeek[] = starts.map((start) => ({ start, trainings: 0, done: 0, planned: 0 }));
  for (const l of done) {
    const week = weeks[weekOf(l.completedDate)];
    week.trainings += 1;
    week.done += workSetsOfLog(l);
  }
  for (const s of planned) weeks[weekOf(s.scheduledDate)].planned += input.plannedSetsOf(s);
  const each = new Set(starts.map((_, i) => planned.filter((s) => weekOf(s.scheduledDate) === i).length));
  const [perWeek] = each;
  const sum = (pick: (w: ReviewWeek) => number) => weeks.reduce((n, w) => n + pick(w), 0);

  const short = sum((w) => w.done) === 0 || daysBetween(from, to) < REVIEW_MIN_DAYS;
  const swapped = swappedIn(input.swaps, from, to);
  const exercises = short ? [] : input.histories.flatMap((h) => reviewExercise(h, input, inBlock, swapped) ?? []);

  const focus = focusOf(input.entry, exercises);
  const rest = exercises.filter((e) => !focus?.keys.has(e.key));
  const others = GROUP_ORDER.flatMap((g) => {
    const own = rest.filter((e) => e.group === g);
    const group = own.length > 0 ? groupOf(g, own) : undefined;
    // Trunk work is mostly holding, so without a measured exercise it is no row that says "too little".
    return group && (g !== 'romp' || group.measured > 0) ? [group] : [];
  });
  const legsStuck = [...others, ...(focus ? [focus.view] : [])].some((g) => LEG_GROUPS.has(g.group) && (g.state === 'same' || g.state === 'down'));
  const tired = new Set(input.histories.filter((h) => h.exercise?.loadsLegs).flatMap((h) => h.sessions.filter((s) => s.legsTired && inBlock(s.date)).map((s) => weekOf(s.date))));

  return {
    from,
    to,
    weeks,
    trainings: { done: done.length, planned: planned.length, noSets: done.filter((l) => workSetsOfLog(l) === 0).length },
    ...(each.size === 1 && perWeek > 0 ? { perWeek } : {}),
    sets: { done: sum((w) => w.done), planned: sum((w) => w.planned) },
    silentWeeks: weeks.filter((w) => w.planned > 0 && w.trainings === 0).length,
    short,
    ...(focus ? { focus: focus.view } : {}),
    others,
    milestones: bestFirst(input.milestones.filter((m) => inBlock(m.clearedDate))),
    tiredWeeks: legsStuck ? tired.size : 0,
    hardSets: hardSetsPerWeek(input.histories, inBlock, weeks.length),
  };
}

// The exercises that came in another one's place in this block, with the name of the one that left.
function swappedIn(swaps: ExerciseSwaps | undefined, from: string, to: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const slots of Object.values(swaps ?? {})) {
    for (const list of Object.values(slots)) {
      list.forEach((s, i) => {
        // A block that starts later than its Akkoord already has its swaps from the first training on.
        if (s.since < from || s.since > to || s.to === s.from) return;
        const before = exerciseById(list[i - 1]?.to ?? s.from);
        if (before) out.set(s.to, before.name);
      });
    }
  }
  return out;
}

function reviewExercise(logged: ExerciseHistory, input: BlockReviewInput, inBlock: (date: string) => boolean, swapped: ReadonlyMap<string, string>): ReviewExercise | undefined {
  const { exercise } = logged;
  const raw = exercise?.loadsLegs && input.easedLogs.size > 0 ? { ...logged, sessions: logged.sessions.filter((s) => !input.easedLogs.has(s.logId)) } : logged;
  const group = reviewGroupOf(exercise);
  if (!exercise || !group || exercise.measure === 'hold' || !raw.sessions.some((s) => inBlock(s.date))) return undefined;
  const history = onOneBasis(raw, input.settings);
  const counts = (date: string) => inBlock(date) && !input.easyOn(date);
  const base = { key: raw.key, name: raw.name, group };
  const all = history.sessions.filter((s) => counts(s.date));

  // Another gym has another machine: only the gym with the most trainings counts. A training without a gym counts
  // for every gym, as everywhere in Forge.
  const gyms = new Map<string, number>();
  if (isMachine(exercise)) for (const s of all) if (s.gymProfileId) gyms.set(s.gymProfileId, (gyms.get(s.gymProfileId) ?? 0) + 1);
  // Also with one gym in the block: the estimate reads the trainings before it, and those can be of another machine.
  const gym = [...gyms].sort((a, b) => b[1] - a[1])[0]?.[0];
  const sameGym = <T extends { gymProfileId?: string }>(list: T[]) => (gym ? list.filter((s) => !s.gymProfileId || s.gymProfileId === gym) : list);

  // Without your weight pure body weight still compares in reps, as long as no set has weight added.
  const repsOnly = exercise.resistance === 'bodyweight' && input.bodyKg === undefined && history.sessions.every((s) => s.sets.every((x) => !x.weightKg));
  const bodyKg = repsOnly ? 1 : input.bodyKg;
  const ctx: LoadContext = {
    exercise, bodyKg, maxToFailure: input.settings.estimateUpTo,
    dumbbellTotal: dumbbellTotalFor({ exercise, sessions: history.sessions, date: '9999-12-31', settings: input.settings }),
    ...(input.settings.assumedCounts ? { confirm: {} } : {}),
  };
  const kind = exercise.resistance === 'assisted_bodyweight' ? 'help' as const : 'weight' as const;
  const points = analyseSessions(onReadBasis(exercise, input.settings, sameGym(history.sessions)), ctx).flatMap((p) => {
    const sets = counts(p.date) ? plainSets(p, ctx) : [];
    return sets.length > 0 ? [{ point: p, sets }] : [];
  });
  const measurable = longEnough(points.map((p) => p.point.date));
  const before = swapped.get(raw.key);
  if (before && !raw.sessions.some((s) => !inBlock(s.date) && s.date < input.strategy.startDate)) {
    return { ...base, kind, state: 'new', sessions: all.length, insteadOf: before };
  }
  if (!measurable) {
    const days = all.map((s) => s.date).sort();
    if (gyms.size > 1 && longEnough(days)) {
      const last = [...all].sort((a, b) => a.date.localeCompare(b.date));
      const now = last.findLast((s) => s.gymProfileId)?.gymProfileId;
      const since = last[last.findLastIndex((s) => s.gymProfileId && s.gymProfileId !== now) + 1]?.date;
      return { ...base, kind, state: 'gym', sessions: all.length, ...(since ? { gymSince: since } : {}) };
    }
    if (points.length < all.length && longEnough(days)) return { ...base, kind, state: 'load', sessions: all.length, ...(kind === 'help' && input.bodyKg === undefined ? { noBodyKg: true } : {}) };
    return { ...base, kind, state: 'few', sessions: points.length };
  }
  return { ...base, ...compared(points, kind) };
}

const longEnough = (dates: readonly string[]): boolean => dates.length >= REVIEW_MIN_SESSIONS && daysBetween(dates[0], dates[dates.length - 1]) >= REVIEW_MIN_DAYS;

interface LoadedSet extends ReviewSet { loadKg: number }
interface Training { point: SessionPoint; sets: LoadedSet[] }

const setStrength = (s: LoadedSet): number => s.loadKg * (1 + s.reps / EPLEY_DIVISOR);
const heaviest = (sets: readonly LoadedSet[]): LoadedSet => [...sets].sort((a, b) => b.loadKg - a.loadKg || b.reps - a.reps)[0];

// The working sets with a known load. A hold and a set with a band have none.
function plainSets(p: SessionPoint, ctx: LoadContext): LoadedSet[] {
  return p.workSets.flatMap((s) => {
    const loadKg = s.reps > 0 && s.seconds === undefined && s.band === undefined ? setLoad(s, ctx) : undefined;
    return loadKg === undefined ? [] : [{ kg: ctx.exercise?.resistance === 'assisted_bodyweight' ? Math.abs(s.weightKg ?? 0) : s.weightKg ?? 0, reps: s.reps, loadKg }];
  });
}

// The verdict comes from the smoothed estimate, the numbers from real sets. When the two do not agree on the
// direction it is level: the screen never says stronger beside a set that shows nothing of it.
function compared(trainings: readonly Training[], kind: 'weight' | 'help'): Omit<ReviewExercise, 'key' | 'name' | 'group'> {
  // Without reps in reserve there is no estimate; then the heaviest set stands for the training.
  const estimated = trainings.every((t) => t.point.value !== undefined && t.point.smoothed !== undefined);
  const ofSet = ({ sets }: Training) => setStrength(heaviest(sets));
  const levels = trainings.map((t) => (estimated ? t.point.smoothed ?? 0 : ofSet(t)));
  // The training that is shown is the ordinary one of its window and not a peak.
  const days = trainings.map((t) => (estimated ? t.point.value ?? 0 : ofSet(t)));
  const size = trainings.length >= REVIEW_WINDOW_FROM ? REVIEW_WINDOW : 1;
  const middle = (at: number[], by: readonly number[]): number => [...at].sort((a, b) => by[a] - by[b])[Math.floor(at.length / 2)];
  const order = trainings.map((_, i) => i);
  const [start, end] = [order.slice(0, size), order.slice(-size)];
  const [first, last] = [middle(start, days), middle(end, days)];
  const share = levels[middle(end, levels)] / levels[middle(start, levels)] - 1;
  const wanted: ReviewVerdict = share > REVIEW_SAME_SHARE ? 'up' : share < -REVIEW_SAME_SHARE ? 'down' : 'same';

  // Only sets of at least so many reps, or one heavy single would make a peak in the line.
  const forReps = Math.min(heaviest(trainings[first].sets).reps, heaviest(trainings[last].sets).reps);
  const series = trainings.flatMap(({ point, sets }, at) => {
    const enough = sets.filter((s) => s.reps >= forReps);
    return enough.length > 0 ? [{ at, date: point.date, set: heaviest(enough) }] : [];
  });
  const fromAt = series.findIndex((s) => s.at === first);
  const toAt = series.findIndex((s) => s.at === last);
  const [a, b] = [series[fromAt].set, series[toAt].set];
  const sign = wanted === 'up' ? 1 : -1;
  const kg = (kind === 'help' ? a.kg - b.kg : b.kg - a.kg) * sign;
  const reps = (b.reps - a.reps) * sign;
  // Together the kilos and the reps have to point the same way: more weight for far fewer reps is no progress.
  const agrees = (setStrength(b) - setStrength(a)) * sign > 0;
  const change = wanted === 'same' || !agrees ? undefined : kg > 0 ? { unit: 'kg' as const, by: kg * sign } : kg === 0 && reps > 0 ? { unit: 'reps' as const, by: reps * sign } : undefined;
  const kindShown = kind === 'weight' && series.every((s) => s.set.kg === 0) ? 'body' as const : kind;
  return {
    state: change ? wanted : 'same',
    sessions: trainings.length,
    kind: kindShown,
    from: { kg: a.kg, reps: a.reps },
    to: { kg: b.kg, reps: b.reps },
    ...(change ? { change } : {}),
    points: series.map((s) => ({ date: s.date, value: change?.unit === 'reps' || kindShown === 'body' ? s.set.reps : s.set.kg, kg: s.set.kg })),
    fromAt,
    toAt,
    ...(trainings.some((t) => heaviest(t.sets).reps < forReps) ? { leftOutBelow: forReps } : {}),
  };
}

function groupOf(group: ReviewGroupId, own: readonly ReviewExercise[]): ReviewGroup {
  const most = (list: readonly ReviewExercise[]) => [...list].sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name, 'nl'))[0];
  const of = (state: ReviewState) => own.filter((e) => e.state === state);
  const [up, same, down] = [of('up'), of('same'), of('down')];
  const measured = up.length + same.length + down.length;
  const counts = { group, up: up.length, down: down.length, measured, unmeasured: { few: of('few').length, apart: of('gym').length + of('load').length, fresh: of('new').length } };
  if (measured === 0) {
    const state = (['gym', 'load', 'new', 'few'] as const).find((s) => of(s).length > 0) ?? 'few';
    return { ...counts, state, row: most(of(state)) };
  }
  const state: ReviewVerdict = up.length * 2 > measured ? 'up' : down.length * 2 > measured ? 'down' : 'same';
  const row = most(of(state));
  return { ...counts, state, ...(row ? { row } : {}) };
}

function focusOf(entry: ForgePlanEntry | undefined, exercises: readonly ReviewExercise[]): { view: NonNullable<BlockReview['focus']>; keys: Set<string> } | undefined {
  const groups = focusGroupsOf(entry?.focus);
  const muscles = entry?.focus?.muscles ?? [];
  const inFocus = (e: ReviewExercise) => (groups.length > 0
    ? groups.includes(e.group) || (e.group === 'bil' && groups.includes('benen'))
    : muscles.length > 0 && !!exerciseById(e.key)?.primary.some((m) => muscles.includes(m)));
  const own = exercises.filter(inFocus);
  if (own.length === 0) return undefined;
  return { view: { ...groupOf(groups[0] ?? own[0].group, own), groups, ownMuscles: groups.length === 0 }, keys: new Set(own.map((e) => e.key)) };
}

function hardSetsPerWeek(histories: readonly ExerciseHistory[], inBlock: (date: string) => boolean, weeks: number): Partial<Record<ReviewGroupId, number>> {
  const out: Partial<Record<ReviewGroupId, number>> = {};
  for (const h of histories) {
    const group = reviewGroupOf(h.exercise);
    if (!group) continue;
    const sets = h.sessions.filter((s) => inBlock(s.date)).reduce((n, s) => n + s.sets.filter(countsAsHardSet).length, 0);
    if (sets > 0) out[group] = (out[group] ?? 0) + sets / weeks;
  }
  return out;
}

// A lift step says the most, then your own progress, then the first block; the counts of trainings come last.
const MILESTONE_RANK = { lift: 0, vooruitgang: 1, blok: 2, volhouden: 3 } as const;
function bestFirst(rows: StrengthMilestoneRow[]): StrengthMilestoneRow[] {
  const rank = (r: StrengthMilestoneRow) => { const p = parseMilestoneId(r.milestoneId); return p ? MILESTONE_RANK[p.kind] : 9; };
  const step = (r: StrengthMilestoneRow) => parseMilestoneId(r.milestoneId)?.step ?? 0;
  return [...rows].sort((a, b) => rank(a) - rank(b) || step(b) - step(a) || b.clearedDate.localeCompare(a.clearedDate) || a.id.localeCompare(b.id));
}

/** How the groups went, for the title: "3 omhoog, 1 gelijk". */
export function reviewCounts(groups: readonly ReviewGroup[]): Record<ReviewVerdict, number> {
  const n = (state: ReviewVerdict) => groups.filter((g) => g.state === state).length;
  return { up: n('up'), same: n('same'), down: n('down') };
}

/** Everything together for the screen: the trainings read as Forge reads them, and the sets it planned per day. */
export function blockReviewFor(args: {
  strategy: StrengthProgramStrategy;
  model: StrengthSettings | undefined;
  logs: SessionLog[];
  planned: readonly PlannedSession[];
  templates: SessionTemplate[];
  milestones: readonly StrengthMilestoneRow[];
  program: Program | null | undefined;
  bodyKg?: number;
  leftOut: (id: string) => boolean;
  easedLogs: ReadonlySet<string>;
  today: string;
}): BlockReview {
  const { strategy, model, logs, templates, program, bodyKg } = args;
  const slotsOf = plannedSlotsFor({ model, strategyId: strategy.id, logs, templates, program });
  const light = (date: string) => lightPlanOn(model, date, program);
  return blockReview({
    strategy,
    entry: model?.forgePlan?.[strategy.id],
    settings: resolveStrengthSettings(model),
    swaps: model?.exerciseSwaps,
    histories: exerciseHistories(logs.filter((l) => l.type === 'strength'), templates, { logs, templates, program, ...(bodyKg !== undefined ? { bodyKg } : {}) }),
    logs,
    planned: args.planned,
    templates,
    milestones: args.milestones,
    ...(bodyKg !== undefined ? { bodyKg } : {}),
    leftOut: args.leftOut,
    easedLogs: args.easedLogs,
    plannedSetsOf: (session) => {
      const plan = light(session.scheduledDate);
      const slots = slotsOf(session);
      return setsOf(plan ? slots.map((s) => lightSlot(s, plan.setsFactor)) : slots);
    },
    easyOn: (date) => !!light(date),
    today: args.today,
  });
}

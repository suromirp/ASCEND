// Shadow mode of the muscle budget. Per session it runs the old way of shortening (capSlots, by label) next to the
// new one (trimByBudget, by share of the target) with the same limit, and gives per muscle what the week is after
// each. The week always comes from forgeSlotsFor and never straight from `template.exercises`, because a stored
// program with cycles fills the session. Only for the tests and one developer line in the console
// (useBudgetShadowLog.ts).

import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { MUSCLE_GROUPS, type MuscleGroup } from '../../../models/exercise';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { forgeSlotsFor } from '../session/forgeSlots';
import { leftOutHoldsFor, mergedGuestIds, topUpLapsedFor } from '../../history/sessionMerge';
import { capSlots, prescribedSets, setsOf } from '../session/forgeTimeCap';
import { BUDGET_ADVICE, fillByBudget, referenceTargets, sessionValue, stepTargets, trimByBudget, weekValue, type Budget, type FillResult, type TrimReason, type WhenStuck } from '../muscles/muscleBudget';
import { muscleVolumeByWeek } from '../muscles/muscleVolume';

const EPS = 1e-9;

// The reasons that can hold per muscle. `onder_minimum` and `tekort`: the new way leaves the muscle more than the old
// one, because it would come below its minimum or is further below its target.
type ShadowReason = TrimReason | 'onder_minimum' | 'tekort';

interface MuscleDiff {
  muscle: MuscleGroup;
  /** The week (the rest plus this session) after the old and after the new shortening, in fractional hard sets. */
  old: number;
  new: number;
  target: number;
  reason: ShadowReason;
}

export interface SessionShadow {
  templateId: string;
  date: string;
  /** The limit in working sets; Infinity is no limit. */
  maxSets: number;
  before: number;
  oldSets: number;
  newSets: number;
  oldSlots: ExercisePrescription[];
  newSlots: ExercisePrescription[];
  /** Only target muscles where old and new differ, in the order of MUSCLE_GROUPS. */
  diffs: MuscleDiff[];
  /** From trimByBudget. `grens_niet_haalbaar` when the new way stays above the limit even after its last step. */
  broken: MuscleGroup[];
  over: number;
  limit?: 'grens_niet_haalbaar';
}

export interface ShadowSessionArgs {
  templateId: string;
  date: string;
  /** The prescriptions as capSlots gets them (after the variant and the beginner ladder), and the full training. */
  slots: ExercisePrescription[];
  fullSlots?: ExercisePrescription[];
  fullMinutes: number;
  minutesPerSet?: number;
  /** The time limit in minutes (0 is none). */
  cap: number;
  /**
   * A trial limit in working sets for the comparison, which goes before `cap`. The old way then gets as many minutes
   * as those sets cost.
   */
  maxSets?: number;
  keep?: (slot: ExercisePrescription) => boolean;
  /** The target to shorten against; by default the advice. */
  targets?: Budget;
  /** The rest of the week without this session: done and planned. */
  weekSoFar: Budget;
  whenStuck?: WhenStuck;
}

const perSetOf = (a: Pick<ShadowSessionArgs, 'slots' | 'fullSlots' | 'fullMinutes' | 'minutesPerSet'>): number => {
  if (a.minutesPerSet !== undefined && a.minutesPerSet > 0) return a.minutesPerSet;
  const sets = setsOf(a.fullSlots ?? a.slots);
  return sets > 0 && a.fullMinutes > 0 ? a.fullMinutes / sets : 0;
};

function reasonFor(m: MuscleGroup, oldWeek: Budget, newWeek: Budget, targets: Budget, trim: ReturnType<typeof trimByBudget>): ShadowReason {
  if (trim.broken.includes(m)) return 'rand_gebroken';
  if (newWeek[m] > oldWeek[m]) return oldWeek[m] < Math.min(BUDGET_ADVICE.minimum, targets[m]) - EPS ? 'onder_minimum' : 'tekort';
  const named = [...trim.steps].reverse().find((s) => s.muscle === m);
  if (named) return named.reason;
  return newWeek[m] >= targets[m] - EPS ? 'overschot' : 'volst';
}

/**
 * The old way is exactly capSlots; the new one is trimByBudget with the same limit, converted to the working sets
 * that fit in the minutes.
 */
export function shadowSession(a: ShadowSessionArgs): SessionShadow {
  const targets = a.targets ?? referenceTargets();
  const perSet = perSetOf(a);
  const trial = a.maxSets !== undefined && Number.isFinite(a.maxSets);
  const cap = trial ? (perSet > 0 ? perSet : 1) * a.maxSets! : a.cap;
  const minutesPerSet = trial && !(perSet > 0) ? 1 : a.minutesPerSet;
  const maxSets = trial ? a.maxSets! : cap > 0 && perSet > 0 ? Math.floor(cap / perSet + EPS) : Infinity;
  const old = capSlots({ slots: a.slots, fullSlots: a.fullSlots, fullMinutes: a.fullMinutes, minutesPerSet, cap, keep: a.keep });
  const trim = trimByBudget({ slots: a.slots, maxSets, targets, weekSoFar: a.weekSoFar, whenStuck: a.whenStuck });
  const oldWeek = Object.fromEntries(Object.entries(sessionValue(old.slots)).map(([m, v]) => [m, v + a.weekSoFar[m as MuscleGroup]])) as Budget;
  const newWeek = Object.fromEntries(Object.entries(sessionValue(trim.slots)).map(([m, v]) => [m, v + a.weekSoFar[m as MuscleGroup]])) as Budget;
  const diffs = MUSCLE_GROUPS.filter((m) => targets[m] > 0 && Math.abs(oldWeek[m] - newWeek[m]) > EPS).map((m) => ({
    muscle: m,
    old: oldWeek[m],
    new: newWeek[m],
    target: targets[m],
    reason: reasonFor(m, oldWeek, newWeek, targets, trim),
  }));
  return {
    templateId: a.templateId,
    date: a.date,
    maxSets,
    before: setsOf(a.slots),
    oldSets: setsOf(old.slots),
    newSets: setsOf(trim.slots),
    oldSlots: old.slots,
    newSlots: trim.slots,
    diffs,
    broken: trim.broken,
    over: trim.over,
    ...(trim.over > 0 ? { limit: 'grens_niet_haalbaar' as const } : {}),
  };
}

type Model = Parameters<typeof forgeSlotsFor>[1];

export interface ShadowDay {
  template: Pick<SessionTemplate, 'id' | 'exercises'>;
  date: string;
  cap?: number;
  fullMinutes?: number;
  minutesPerSet?: number;
  maxSets?: number;
}

/** The strength trainings of a week, each through forgeSlotsFor (program with cycles, steps, additions). */
export function weekSlots(days: readonly ShadowDay[], model: Model): ExercisePrescription[][] {
  return days.map((d) => forgeSlotsFor(d.template, model, d.date));
}

export interface WeekShadow {
  /** The full week as planned, per muscle. */
  planned: Budget;
  sessions: SessionShadow[];
  /**
   * Filling up on the same week, only to compare: day by day up to the work target, from the planned week, within the
   * limit of that day.
   */
  fill: FillResult[];
}

/**
 * Per session the old and new shortening with the rest of the week as `weekSoFar` (the other days as planned), and
 * filling up from day to day.
 */
export function shadowWeek(args: { days: readonly ShadowDay[]; model: Model; targets?: Budget; keep?: (slot: ExercisePrescription) => boolean; whenStuck?: WhenStuck }): WeekShadow {
  const targets = args.targets ?? referenceTargets();
  const slots = weekSlots(args.days, args.model);
  const values = slots.map(sessionValue);
  const planned = weekValue(slots);
  const sessions = args.days.map((d, k) =>
    shadowSession({
      templateId: d.template.id,
      date: d.date,
      slots: slots[k],
      fullMinutes: d.fullMinutes ?? 0,
      minutesPerSet: d.minutesPerSet,
      cap: d.cap ?? 0,
      maxSets: d.maxSets,
      keep: args.keep,
      targets,
      weekSoFar: Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, planned[m] - values[k][m]])) as Budget,
      whenStuck: args.whenStuck,
    }),
  );
  const work = stepTargets(planned, targets);
  const filled = slots.map((s) => [...s]);
  const fill: FillResult[] = [];
  for (let k = 0; k < args.days.length; k++) {
    const d = args.days[k];
    const rest = weekValue(filled.filter((_, j) => j !== k));
    const perSet = perSetOf({ slots: slots[k], fullMinutes: d.fullMinutes ?? 0, minutesPerSet: d.minutesPerSet });
    const maxSets = d.maxSets ?? ((d.cap ?? 0) > 0 && perSet > 0 ? Math.floor(d.cap! / perSet + EPS) : Infinity);
    const r = fillByBudget({ slots: filled[k], maxSets, targets: work, reference: targets, weekSoFar: rest });
    filled[k] = r.slots;
    fill.push(r);
  }
  return { planned, sessions, fill };
}

/** Done: the strength logs of this week up to and including `date`, without the log of this session itself. */
export function doneThisWeek(logs: readonly SessionLog[], date: string, plannedSessionId?: string): Budget {
  const monday = mondayOfWeek(date);
  const mine = (l: SessionLog) => plannedSessionId !== undefined && l.plannedSessionId === plannedSessionId;
  const week = muscleVolumeByWeek(logs.filter((l) => l.completedDate >= monday && l.completedDate <= date && !mine(l))).find((w) => w.weekStart === monday);
  return Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, week?.sets[m] ?? 0])) as Budget;
}

/**
 * Planned: the open strength rows of this week except this session, each through forgeSlotsFor on its own day. Open
 * is planned or moved, without a log and not before today, because a missed row no longer counts.
 */
export function plannedThisWeek(args: {
  planned: readonly (Pick<PlannedSession, 'id' | 'templateId' | 'scheduledDate' | 'status'> & Partial<Pick<PlannedSession, 'forgeAdd' | 'mergedInto' | 'catchUp'>>)[];
  templates: readonly Pick<SessionTemplate, 'id' | 'type' | 'exercises'>[];
  model: Model;
  date: string;
  today: string;
  logs: readonly SessionLog[];
  plannedSessionId?: string;
}): Budget {
  const monday = mondayOfWeek(args.date);
  const sunday = addDays(monday, 6);
  const logged = new Set(args.logs.map((l) => l.plannedSessionId).filter((x): x is string => !!x));
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  const open = args.planned.filter((s) => {
    const t = byId.get(s.templateId);
    return t?.type === 'strength' && (s.status === 'planned' || s.status === 'moved') && s.id !== args.plannedSessionId && !logged.has(s.id) && s.scheduledDate >= monday && s.scheduledDate <= sunday && s.scheduledDate >= args.today;
  });
  // A host with a merged training counts with its merged list, so Forge, Vandaag and Week count the same.
  const merged = mergedGuestIds(args.planned, logged, args.today);
  const topUpLapsed = topUpLapsedFor(args.planned, logged, args.today);
  return weekValue(open.map((s) => forgeSlotsFor(byId.get(s.templateId)!, args.model, s.scheduledDate, { row: s, templateOf: (id) => byId.get(id), merged, topUpLapsed, leftOutHolds: leftOutHoldsFor(args.planned, args.logs) })));
}

/** Done plus planned: the `weekSoFar` for this session. */
export function weekSoFarFor(args: Parameters<typeof plannedThisWeek>[0]): Budget {
  const done = doneThisWeek(args.logs, args.date, args.plannedSessionId);
  const planned = plannedThisWeek(args);
  return Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, done[m] + planned[m]])) as Budget;
}

const num = (n: number) => (Math.round(n * 100) / 100).toString();

/** The developer line, only in the console and never a text for the user. */
export function shadowLine(s: SessionShadow): string {
  const head = `Schaduw ${s.templateId} ${s.date}: grens ${Number.isFinite(s.maxSets) ? `${s.maxSets} sets` : 'geen'}, van ${s.before} naar oud ${s.oldSets}, nieuw ${s.newSets}`;
  const diffs = s.diffs.map((d) => `${d.muscle} ${num(d.old)} > ${num(d.new)} van ${num(d.target)} (${d.reason})`);
  const tail = [...(s.broken.length > 0 ? [`rand gebroken: ${s.broken.join(', ')}`] : []), ...(s.limit ? [`${s.limit}, ${s.over} erboven`] : [])];
  return [head, ...(diffs.length > 0 ? diffs : ['geen verschil per spier']), ...tail].join('; ');
}

/** Sets per exercise, in short: "mf-bench-press 3, ex6 2". */
export const slotsLine = (slots: readonly ExercisePrescription[]): string => slots.map((s) => `${s.id} ${prescribedSets(s)}`).join(', ');

import { GOAL_KIND_IDS, GOAL_PRIORITIES, type GoalDetails, type GoalKindId, type GoalPriority, type GoalRequirement, type TrainingGoal } from '../../models/goals';
import { goalPlanRole, isRaceGoal } from '../../engine/running/raceBlock';
import { mainGoal } from '../../engine/goals/mainGoal';
import { variantOf } from '../../data/goalKinds';
import type { RoutePlan } from '../../models/routePlan';

// `kind`, `details` and `priority` are optional and are added when an older goal is read, from a backup or at the
// opening; the old `planRole` stays as it is. The main goal with a ladder becomes `trek_tent` or `trek_hut`, by the
// nights chosen in the stage plan, with its own numbers as details and priority `top`. Its days in a row stay 2, so
// that the meter and the planning give the same outcome. A running goal becomes `run_race` with a priority from
// `planRole`, in which `track` becomes `verkenning`.

const DETAIL_NUMBERS = ['distanceKm', 'gainM', 'lossM', 'days', 'packKg', 'highestPointM', 'sleepingPointM', 'expectedMinutes', 'targetMinutes', 'baggageKg', 'homeDaysInRow', 'weeklyMinutes', 'strengthDays', 'timeLimitMinutes', 'cutoffMinutes'] as const;

// A field that is no number above zero, or a text that does not belong to the field, is dropped; the rest stays.
export function readGoalDetails(raw: unknown): GoalDetails | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  // Always in the same order, so that reading does not change a stored goal.
  const out: GoalDetails = {};
  if (typeof r.variant === 'string' && r.variant.length > 0 && r.variant.length <= 40) out.variant = r.variant;
  if (r.shelter === 'hut' || r.shelter === 'tent' || r.shelter === 'both') out.shelter = r.shelter;
  if (r.shelterChosen === true) out.shelterChosen = true;
  for (const key of DETAIL_NUMBERS) {
    const x = r[key];
    if (typeof x === 'number' && Number.isFinite(x) && x > 0) out[key] = x;
  }
  // Only a trail has a cutoff. The kind is not known here, but only a trail knows the variants `kort` and `ultra`, so
  // any other variant drops it.
  if (out.variant !== undefined && out.variant !== 'ultra') delete out.cutoffMinutes;
  if (Array.isArray(r.strengthTargets)) {
    const list = r.strengthTargets.flatMap((t) => {
      if (!t || typeof t !== 'object') return [];
      const { exercise, kg, reps } = t as Record<string, unknown>;
      // A name of normal length, a finite weight and whole reps; anything else is dropped.
      return typeof exercise === 'string' && exercise.trim().length > 0 && exercise.length <= 80
        && typeof kg === 'number' && Number.isFinite(kg) && kg > 0 && kg <= 500
        && typeof reps === 'number' && Number.isInteger(reps) && reps > 0 && reps <= 30
        ? [{ exercise, kg, reps }] : [];
    }).slice(0, 8);
    if (list.length > 0) out.strengthTargets = list;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function readGoalKind(raw: unknown): GoalKindId | undefined {
  return typeof raw === 'string' && (GOAL_KIND_IDS as readonly string[]).includes(raw) ? (raw as GoalKindId) : undefined;
}

export function readGoalPriority(raw: unknown): GoalPriority | undefined {
  return typeof raw === 'string' && (GOAL_PRIORITIES as readonly string[]).includes(raw) ? (raw as GoalPriority) : undefined;
}

// From the old role to the priority. Undefined when the role is unknown or absent.
export function priorityFromPlanRole(role: unknown): GoalPriority | undefined {
  if (role === 'main') return 'top';
  if (role === 'secondary') return 'voortop';
  if (role === 'track') return 'verkenning';
  return undefined;
}

// A night in a tent or bivouac in the stage plan makes the trek one with a tent.
export function routePlanUsesTent(plan: Pick<RoutePlan, 'choices'> | null | undefined): boolean {
  if (!plan || typeof plan.choices !== 'object' || plan.choices === null) return false;
  return Object.values(plan.choices).some((c) => c?.sleep === 'tent' || c?.sleep === 'bivak');
}

export interface GoalKindContext {
  // This goal is the one `mainGoal` points at. A second goal with a ladder, or an archived one, is not.
  isMain: boolean;
  tent: boolean;
  // A backup without the list of milestones. A goal without a role then gets no priority here; the step at the
  // opening sets it later.
  ladderUnknown?: boolean;
}

function amountOf(reqs: GoalRequirement[], kind: GoalRequirement['kind'], unit?: string): number | undefined {
  const found = reqs.filter((r) => r.kind === kind && r.target && (!unit || r.target.unit === unit));
  // A demand per day is no total, so it is not taken over as one.
  const pick = found.find((r) => r.scope === 'TOTAL_EVENT' || r.scope === 'SINGLE_EVENT') ?? found.find((r) => r.scope !== 'PER_DAY');
  const n = pick?.target?.amount;
  return typeof n === 'number' && n > 0 ? n : undefined;
}

function trekDetails(reqs: GoalRequirement[], shelter: 'hut' | 'tent'): GoalDetails {
  const d: GoalDetails = { shelter, homeDaysInRow: 2 };
  const set = <K extends keyof GoalDetails>(k: K, v: GoalDetails[K] | undefined) => { if (v !== undefined) d[k] = v; };
  set('distanceKm', amountOf(reqs, 'distance', 'km'));
  set('gainM', amountOf(reqs, 'elevationGain', 'm'));
  set('lossM', amountOf(reqs, 'elevationLoss', 'm'));
  set('days', amountOf(reqs, 'eventDays') ?? amountOf(reqs, 'consecutiveDays'));
  set('packKg', amountOf(reqs, 'packWeight', 'kg'));
  return d;
}

function runDetails(reqs: GoalRequirement[]): GoalDetails {
  const d: GoalDetails = {};
  const km = amountOf(reqs, 'distance', 'km');
  const min = amountOf(reqs, 'targetTime', 'min');
  if (km !== undefined) d.distanceKm = km;
  if (min !== undefined) d.targetMinutes = min;
  const variant = variantOf('run_race', d);
  if (variant) d.variant = variant;
  return d;
}

// Sets the kind, details and priority on a goal that does not have them; what is there is only cleaned. Idempotent.
export function migrateTrainingGoal(goal: TrainingGoal, ctx: GoalKindContext): TrainingGoal {
  const reqs = Array.isArray(goal.requirements) ? goal.requirements : [];
  // A kind, priority or field from a newer version stays as it is.
  const rawKind: unknown = goal.kind;
  const rawPriority: unknown = goal.priority;
  const unknownKind = rawKind !== undefined && rawKind !== null && readGoalKind(rawKind) === undefined;
  const unknownPriority = rawPriority !== undefined && rawPriority !== null && readGoalPriority(rawPriority) === undefined;
  let kind = readGoalKind(goal.kind);
  let details = readGoalDetails(goal.details);
  let priority = readGoalPriority(goal.priority);

  if (!kind && !unknownKind) {
    if (ctx.isMain) {
      kind = ctx.tent ? 'trek_tent' : 'trek_hut';
      details = details ?? readGoalDetails(trekDetails(reqs, ctx.tent ? 'tent' : 'hut'));
    } else if (isRaceGoal({ ...goal, requirements: reqs })) {
      kind = 'run_race';
      details = details ?? readGoalDetails(runDetails(reqs));
    }
  }
  if (!priority && !unknownPriority) {
    // The role as the planning reads it: the main goal is `top`, another race `voortop`, the rest `verkenning`.
    // Without known milestones and without a role nobody can say, so nothing is set.
    const fromRole = priorityFromPlanRole(goal.planRole);
    if (ctx.isMain) priority = 'top';
    else if (fromRole) priority = fromRole;
    else if (!ctx.ladderUnknown) priority = priorityFromPlanRole(goalPlanRole({ ...goal, requirements: reqs }, undefined));
  }

  const next: TrainingGoal = { ...goal };
  // The race goal of the quick choice is found by its field and not by its name: this reads the old name "Marathon",
  // writes `marathonSlot`, and gives a half marathon its own name. Only true stays.
  const slot: unknown = goal.marathonSlot;
  if (slot === true || goal.name === 'Marathon') next.marathonSlot = true; else delete next.marathonSlot;
  if (goal.name === 'Marathon') {
    const km = amountOf(reqs, 'distance', 'km');
    if (km !== undefined && Math.abs(km - 21.1) < 0.5) next.name = 'Halve marathon';
  }
  if (kind) next.kind = kind; else if (!unknownKind) delete next.kind;
  const extras = unknownDetailFields(goal.details);
  if (details || extras) next.details = { ...(details ?? {}), ...(extras ?? {}) }; else delete next.details;
  if (priority) next.priority = priority; else if (!unknownPriority) delete next.priority;
  // Your own taper and the conflicts you accepted. What does not fit goes.
  const taper: unknown = goal.taperDays;
  if (typeof taper === 'number' && Number.isFinite(taper) && taper >= 0) next.taperDays = Math.round(taper); else delete next.taperDays;
  // Only a real true stays. This step never sets it: it is your choice in the app.
  const chosen: unknown = goal.priorityChosen;
  if (chosen === true) next.priorityChosen = true; else delete next.priorityChosen;
  // The day your plan goes on past; it only counts while it is the day of the goal.
  const passed: unknown = goal.passedDate;
  if (typeof passed !== 'string' || passed !== goal.targetDate) delete next.passedDate;
  const accepted = readAcceptedConflicts(goal.conflictAccepted);
  if (accepted) next.conflictAccepted = accepted; else delete next.conflictAccepted;
  // The place in the list on the Ascend tab, a whole number from 0.
  const order: unknown = goal.order;
  if (typeof order === 'number' && Number.isFinite(order) && order >= 0) next.order = Math.round(order); else delete next.order;
  return next;
}

// Reads `conflictAccepted`: pairs of dates as "from|to", or one date as an earlier version wrote. Real dates only,
// without doubles.
export function readAcceptedConflicts(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const dates = [...new Set(raw.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}(\|\d{4}-\d{2}-\d{2})?$/.test(d)))];
  return dates.length > 0 ? dates : undefined;
}

// Fields that this version does not know, from a newer backup, stay untouched.
function unknownDetailFields(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const known = new Set<string>(['variant', 'shelter', 'shelterChosen', 'strengthTargets', ...DETAIL_NUMBERS]);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) if (!known.has(k)) out[k] = v;
  return Object.keys(out).length > 0 ? out : undefined;
}

// Only the main goal becomes a trek with priority `top`; the others get their priority from their role. `ladderKnown:
// false` is for a backup without the list of milestones.
export function migrateTrainingGoals(
  goals: readonly TrainingGoal[],
  ladderGoalIds: ReadonlySet<string>,
  plan: Pick<RoutePlan, 'choices'> | null | undefined,
  opts: { ladderKnown?: boolean } = {},
): TrainingGoal[] {
  const tent = routePlanUsesTent(plan);
  const main = mainGoal(goals, ladderGoalIds, 'activeFirst');
  const ladderUnknown = opts.ladderKnown === false && ladderGoalIds.size === 0;
  return goals.map((g) => migrateTrainingGoal(g, { isMain: main?.id === g.id, tent, ...(ladderUnknown ? { ladderUnknown } : {}) }));
}

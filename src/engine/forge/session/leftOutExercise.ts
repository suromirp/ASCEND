// An exercise you left out of a finished strength training comes back by itself in a later training of the same week,
// with a notice and a way back. Only the choice is made here; nothing is stored.
// The limits are those of topping up: a share of extra sets, the time limit, no muscle that already works on a day
// next to it, no leg sets close to a hard run or a race. Never across weeks, never for a spot with pain.

import type { ForgeAdd, ForgeAddItem, ExercisePrescription, PlannedSession, SessionTemplate } from '../../../models/training';
import type { Exercise, MuscleGroup } from '../../../models/exercise';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { isPausedFor, type PauseContext } from '../../history/sessionStatus';
import { learnedMinutesPerSet, predictDuration, withoutReturnWeeks } from '../../history/durationLearning';
import { validForgeAdd } from '../../history/sessionMerge';
import { isGymStrengthTemplate } from '../../planning/templateRoles';
import { BUDGET_ADVICE, sessionValue, TARGET_MUSCLES, type Budget } from '../muscles/muscleBudget';
import { LEG_MUSCLES, topMuscles, weightOf } from '../muscles/muscleVolume';
import { doneThisWeek } from '../program/budgetShadow';
import { prescribedSets, setsOf } from '../program/prescribedSets';
import { exerciseKey } from '../program/strengthHistory';
import { rampOn } from '../program/strengthRamp';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { dayValue, legsFreshWith, NEIGHBOUR_SETS, shownSlots, type TopUpContext } from './forgeShortfall';
import { forgeSlotsFor, LEFT_OUT_PREFIX } from './forgeSlots';
import { weekAimTargets } from './forgeSlim';
import { painLoads } from './leftOutPain';
import { capForTemplate, resolveTimeCap } from './forgeTimeCap';

const EPS = 1e-9;
// One loose set is not worth setting up for.
const MIN_SETS = 2;
// A training broken off halfway gives back its most important exercises, not the whole training.
const MAX_BACK = 2;
const ROLE_ORDER = { core: 0, accessory: 1, optional: 2 } as const;

export interface LeftOutInput {
  /** The finished training. */
  source: PlannedSession;
  /** Its log, which must be in `ctx.logs`. */
  logId: string;
  /** The slots Forge showed without one ticked work set. What the time limit or Lichter took away is not in here. */
  slots: readonly string[];
  /** Every spot with pain: reported at Afronden or an open complaint. */
  painSpots: readonly string[];
  /** The keys (`exerciseKey`) of the exercises left out earlier this week. They do not come back a second time. */
  earlier: ReadonlySet<string>;
  pause?: PauseContext;
}

export interface LeftOutPlan {
  host: PlannedSession;
  hostTemplate: SessionTemplate;
  item: ForgeAddItem & { slot: string; fromId: string };
  sets: number;
  /** How much longer the training gets. */
  minutes: number;
}

/**
 * `back`: comes back in `plan`. `enough`: the week reaches its goal without it; `plan` is there when it still fits,
 * for whoever wants it anyway. `no_room`: no later training of this week fits. `pain` and `not_again` never come back.
 */
export type LeftOutResult = { slot: string; name: string } & (
  | { kind: 'back'; plan: LeftOutPlan }
  | { kind: 'enough'; muscle: MuscleGroup; week: number; aim: number; plan?: LeftOutPlan }
  | { kind: 'no_room' }
  | { kind: 'pain' }
  | { kind: 'not_again' }
);

/** What "Gedaan" tells: with `auto` every `back` is already on its row, with `ask` nothing is. */
export interface LeftOutMoment {
  mode: 'auto' | 'ask';
  results: LeftOutResult[];
}

const keyOf = (s: Pick<ExercisePrescription, 'id' | 'exerciseName'>) => exerciseKey(s.id, s.exerciseName).key;

// The muscles this exercise is for, as far as the week has a goal for them. A press for the front of the shoulder has
// no goal of its own, so then the muscles that work along decide.
function aimedMuscles(exercise: Exercise, aim: Budget): MuscleGroup[] {
  const main = topMuscles(exercise).filter((m) => aim[m] > 0);
  return main.length > 0 ? main : TARGET_MUSCLES.filter((m) => aim[m] > 0 && weightOf(exercise, m) > 0);
}

// What the week gives per muscle: done, and what Forge will show on the days still to come.
function weekTotal(date: string, ctx: TopUpContext): Budget {
  const total = doneThisWeek(ctx.logs, ctx.today > date ? ctx.today : date);
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId));
  const byId = new Map(ctx.templates.map((t) => [t.id, t]));
  for (const s of ctx.sessions) {
    const t = byId.get(s.templateId);
    if (t?.type !== 'strength' || logged.has(s.id) || (s.status !== 'planned' && s.status !== 'moved') || s.scheduledDate < ctx.today || mondayOfWeek(s.scheduledDate) !== mondayOfWeek(date)) continue;
    const v = sessionValue(shownSlots(t, s, ctx));
    for (const m of TARGET_MUSCLES) total[m] += v[m];
  }
  return total;
}

const limitOf = (t: SessionTemplate, date: string, ctx: TopUpContext) => capForTemplate(t, resolveTimeCap({ forgeCapStrength: ctx.settings.forgeCapStrength, forgeCapLegs: ctx.settings.forgeCapLegs }), undefined, date);

// The minutes of one set in this training: from your own logs, else the length of the template over its sets.
function minutesPerSet(t: SessionTemplate, date: string, ctx: TopUpContext): number {
  const all = setsOf(forgeSlotsFor(t, ctx.settings.strengthModel, date));
  return learnedMinutesPerSet(t, [...ctx.logs]) ?? (all > 0 ? t.durationVariants.full / all : 3);
}

// While a new block builds up its volume, Forge gives fewer sets on purpose, so nothing comes on top.
const buildingUp = (s: PlannedSession, ctx: TopUpContext): boolean => {
  const slim = ctx.slimOf?.(s.scheduledDate);
  return !!rampOn({ model: ctx.settings.strengthModel, strategyId: slim?.strategyId, logs: ctx.logs, date: s.scheduledDate, program: slim?.program, templateId: s.templateId });
};

function openHost(host: PlannedSession, input: LeftOutInput, ctx: TopUpContext, logged: ReadonlySet<string | undefined>): SessionTemplate | undefined {
  const t = ctx.templates.find((x) => x.id === host.templateId);
  if (!t || !isGymStrengthTemplate(t) || host.id === input.source.id) return undefined;
  if (mondayOfWeek(host.scheduledDate) !== mondayOfWeek(input.source.scheduledDate) || host.scheduledDate < ctx.today) return undefined;
  if ((host.status !== 'planned' && host.status !== 'moved') || logged.has(host.id) || host.mergedInto !== undefined || ctx.openDraft === host.id) return undefined;
  // A length you or a proposal fixed stays that length.
  if (host.plannedMinutes !== undefined) return undefined;
  // A training that already gets something through another road stays as you accepted it.
  if (host.forgeAdd !== undefined && host.forgeAdd.kind !== 'catchup') return undefined;
  if (isPausedFor(host, input.pause, ctx.today) || buildingUp(host, ctx)) return undefined;
  return t;
}

/**
 * The row with one more exercise. What another training left out stays. The row gets no
 * lock: you gave no Akkoord, so the planning may still move or drop this training as before, and the exercise goes along.
 */
export function withLeftOutItem(host: PlannedSession, item: ForgeAddItem, change: { id: string; at: string }): PlannedSession {
  const old = host.forgeAdd?.kind === 'catchup' && validForgeAdd(host.forgeAdd) ? host.forgeAdd : undefined;
  const fromId = 'fromId' in item ? item.fromId : undefined;
  if (!fromId) return host;
  const id = old?.proposalId ?? change.id;
  const forgeAdd: ForgeAdd = {
    kind: 'catchup',
    proposalId: id,
    at: change.at,
    from: [...new Set([...(old?.from ?? []), fromId])],
    add: [...(old?.add ?? []), item],
  };
  return { ...host, forgeAdd };
}

// The row without the items that `gone` names.
function withoutItems(host: PlannedSession, gone: (item: ForgeAddItem) => boolean): PlannedSession {
  const old = host.forgeAdd;
  if (old?.kind !== 'catchup') return host;
  const add = old.add.filter((i) => !gone(i));
  if (add.length === old.add.length) return host;
  const { forgeAdd: _gone, ...rest } = host;
  void _gone;
  if (add.length === 0) return rest;
  const from = old.from.filter((id) => add.some((i) => 'fromId' in i && i.fromId === id));
  return { ...rest, forgeAdd: { ...old, from, add } };
}

/** Ongedaan maken: the row without this exercise. What came from elsewhere stays. */
export const withoutLeftOutItem = (host: PlannedSession, item: { slot: string; fromId: string }): PlannedSession =>
  withoutItems(host, (i) => 'slot' in i && i.slot === item.slot && i.fromId === item.fromId);

/** The row without anything one log left out, for when that log is undone. */
export const withoutLeftOutOf = (host: PlannedSession, logId: string): PlannedSession =>
  withoutItems(host, (i) => 'fromId' in i && i.fromId === logId);

// The most sets that fit in this training, or nothing.
function planIn(host: PlannedSession, hostTemplate: SessionTemplate, slot: ExercisePrescription, exercise: Exercise, most: number, input: LeftOutInput, ctx: TopUpContext): LeftOutPlan | undefined {
  const date = host.scheduledDate;
  const main = topMuscles(exercise);
  const skip = new Set([host.id]);
  const near = [addDays(date, -1), date, addDays(date, 1)].map((d) => dayValue(d, skip, ctx));
  if (main.some((m) => near.some((v) => v[m] >= NEIGHBOUR_SETS - EPS))) return undefined;
  if (main.some((m) => LEG_MUSCLES.has(m)) && !legsFreshWith(host, hostTemplate, ctx.sessions, ctx)) return undefined;

  const shown = shownSlots(hostTemplate, host, ctx);
  const already = host.forgeAdd?.kind === 'catchup' ? setsOf(shown) - setsOf(shownSlots(hostTemplate, { id: host.id, scheduledDate: date }, ctx)) : 0;
  // Rounded down, so that "hoogstens 20 procent" is never more than 20, also with a second exercise.
  const room = Math.floor(((setsOf(shown) - already) * resolveStrengthSettings(ctx.settings.strengthModel).topUpExtra) / 100 + EPS) - already;
  const limit = limitOf(hostTemplate, date, ctx);
  const perSet = minutesPerSet(hostTemplate, date, ctx);
  const length = predictDuration(hostTemplate, withoutReturnWeeks(ctx.logs, ctx.settings.reentryWeeks), ctx.settings.sessionDurationEstimates?.[hostTemplate.id]).minutes;
  const soFar = host.forgeAdd?.kind === 'catchup' ? host.forgeAdd.add.reduce((n, i) => n + ('slot' in i ? i.minutes ?? 0 : 0), 0) : 0;
  const same = shown.find((s) => keyOf(s) === keyOf(slot));
  for (let sets = Math.min(most, room); sets >= MIN_SETS; sets--) {
    const item: LeftOutPlan['item'] = same
      ? { slot: same.id, plus: sets, fromId: input.logId }
      : { slot: slot.id, templateId: input.source.templateId, sets, fromId: input.logId };
    const after = shownSlots(hostTemplate, withLeftOutItem(host, item, { id: 'check', at: ctx.today }), ctx);
    // Everything that stood there and everything added must survive the time limit, as Forge calculates it.
    const target = same ? same.id : `${LEFT_OUT_PREFIX}${slot.id}`;
    const got = after.find((s) => s.id === target);
    if (!got || prescribedSets(got) < (same ? prescribedSets(same) : 0) + sets) continue;
    if (!shown.every((s) => prescribedSets(after.find((x) => x.id === s.id) ?? { sets: 0 }) >= prescribedSets(s))) continue;
    // `forgeShown` spreads the length of the template over more sets when sets are added, so the limit is also checked
    // with the minutes one set takes now.
    if (limit > 0 && setsOf(after) * perSet > limit + EPS) continue;
    const value = sessionValue(after);
    if (TARGET_MUSCLES.some((m) => weightOf(exercise, m) > 0 && value[m] > BUDGET_ADVICE.sessionCap + EPS)) continue;
    const minutes = Math.max(1, Math.round(sets * perSet));
    // Week shows the length learned from your logs or your own estimate, so that counts against the limit as well.
    if (limit > 0 && Math.min(limit, length) + soFar + minutes > limit) continue;
    return { host, hostTemplate, item: { ...item, minutes }, sets, minutes };
  }
  return undefined;
}

/**
 * What happens with every exercise that was left out, the main lifts first. At most two come back, and each choice
 * sees the one before it. An exercise without a goal in the week is not in the answer.
 */
export function planLeftOut(input: LeftOutInput, ctx: TopUpContext): LeftOutResult[] {
  const template = ctx.templates.find((t) => t.id === input.source.templateId);
  if (!template || !isGymStrengthTemplate(template) || buildingUp(input.source, ctx)) return [];
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId));
  const log = ctx.logs.find((l) => l.id === input.logId && l.plannedSessionId === input.source.id);
  if (!log) return [];
  // This very log can move the light start with strength a step on, and then its place holds another exercise, one you
  // never left out.
  const sameAsLogged = (s: ExercisePrescription) => { const fact = log.leftOut?.find((f) => f.slot === s.id); return !fact || exerciseKey(fact.slot, fact.name).key === keyOf(s); };
  const model = ctx.settings.strengthModel;
  const onlyCore = resolveStrengthSettings(model).strengthAim === 'kracht';
  const own = forgeSlotsFor(template, model, input.source.scheduledDate);
  const aim = weekAimTargets({ model, logs: ctx.logs, date: input.source.scheduledDate, week: { plannedSessionId: input.source.id, planned: ctx.sessions, templates: ctx.templates, today: ctx.today, ...(ctx.slimOf?.(input.source.scheduledDate) ?? {}) } }) as Budget;
  const left = own
    .filter((s) => input.slots.includes(s.id) && sameAsLogged(s) && (!onlyCore || s.priority === 'core'))
    .sort((a, b) => ROLE_ORDER[a.priority] - ROLE_ORDER[b.priority]);

  const out: LeftOutResult[] = [];
  let sessions = ctx.sessions;
  let back = 0;
  for (const slot of left) {
    const { key, exercise } = exerciseKey(slot.id, slot.exerciseName);
    if (!exercise) continue;
    const name = { slot: slot.id, name: exercise.name };
    if (input.earlier.has(key)) { out.push({ ...name, kind: 'not_again' }); continue; }
    if (input.painSpots.some((p) => painLoads(exercise, p))) { out.push({ ...name, kind: 'pain' }); continue; }
    const now: TopUpContext = { ...ctx, sessions };
    const muscles = aimedMuscles(exercise, aim);
    if (muscles.length === 0) continue;
    const week = weekTotal(input.source.scheduledDate, now);
    const short = muscles.map((m) => ({ muscle: m, sets: aim[m] - week[m], need: Math.ceil((aim[m] - week[m]) / weightOf(exercise, m) - EPS) })).sort((a, b) => b.sets - a.sets)[0];
    // Less than one whole set under the goal is on the goal.
    const enough = short.sets < 1 - EPS;
    const most = Math.min(prescribedSets(slot), enough ? prescribedSets(slot) : Math.max(MIN_SETS, short.need));

    const hosts = sessions
      .flatMap((host) => { const t = openHost(host, input, now, logged); return t ? [{ host, t }] : []; })
      .sort((a, b) => a.host.scheduledDate.localeCompare(b.host.scheduledDate) || a.host.order - b.host.order);
    // A bench press belongs with the upper body: first the trainings that already work one of its muscles, and only
    // when none of those fits another one.
    const kin = hosts.filter(({ host, t }) => { const v = sessionValue(shownSlots(t, host, now)); return topMuscles(exercise).some((m) => v[m] >= NEIGHBOUR_SETS - EPS); });
    const best = (rows: typeof hosts) => rows.reduce<LeftOutPlan | undefined>((so, { host, t }) => {
      const p = planIn(host, t, slot, exercise, most, input, now);
      return p && (!so || p.sets > so.sets) ? p : so;
    }, undefined);
    const plan = back < MAX_BACK ? best(kin) ?? best(hosts.filter((h) => !kin.includes(h))) : undefined;
    if (enough) { out.push({ ...name, kind: 'enough', muscle: short.muscle, week: week[short.muscle], aim: aim[short.muscle], ...(plan ? { plan } : {}) }); continue; }
    if (!plan) { out.push({ ...name, kind: 'no_room' }); continue; }
    out.push({ ...name, kind: 'back', plan });
    back++;
    const changed = withLeftOutItem(plan.host, plan.item, { id: 'check', at: ctx.today });
    sessions = sessions.map((s) => (s.id === changed.id ? changed : s));
  }
  return out;
}

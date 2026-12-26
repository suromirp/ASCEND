// Topping up: a later strength training of the same week can get back part of the sets of a missed one, only with
// "Akkoord".
// Limits: a share of extra sets, the time limit of Forge, no muscle that already works on the same day or a day next
// to it, and no leg sets close to a hard run, a trip or a race. Never with the aim "Kracht" and never across weeks.

import type { Program } from '../../../models/program';
import type { ForgeAdd, ForgeAddItem, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { MUSCLE_GROUPS, type MuscleGroup } from '../../../models/exercise';
import type { AppSettings } from '../../../storage/core/database';
import { addDays, daysBetween, mondayOfWeek } from '../../../utils/dates';
import { leavesNextHardFresh, type AdviceInputs } from '../../today/adviceShared';
import { weekSoFarFor } from '../program/budgetShadow';
import { forgeShown } from './forgeShown';
import { forgeSlotsFor } from './forgeSlots';
import { capForTemplate, resolveTimeCap } from './forgeTimeCap';
import { weekAimTargets, type SlimWeek } from './forgeSlim';
import { FILL_SLOT_PREFIX, fillByBudget, sessionValue, TARGET_MUSCLES, VOLUME_PROFILE, type Budget } from '../muscles/muscleBudget';
import { LEG_MUSCLES, muscleVolumeOfLog } from '../muscles/muscleVolume';
import { prescribedSets, setsOf } from '../program/prescribedSets';
import { RACE_GUARD_DAYS, raceDatesOf } from '../../goals/raceWindow';
import { leftOutHoldsFor, occupiedByForgeAdd, mergedGuestIds, topUpLapsedFor, toppedUpIds } from '../../history/sessionMerge';
import { resolveEffectiveStressProfile } from '../../body/stressProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { TOP_UP_ABOVE_SHARE } from '../program/strengthSettings/strengthChoices';
import { isGymStrengthTemplate } from '../../planning/templateRoles';

const EPS = 1e-9;
// About 48 hours: a muscle that gets at least this many hard sets on a day next to it gets nothing extra.
export const NEIGHBOUR_SETS = 1;

type ShownSettings = Partial<Pick<AppSettings, 'strengthModel' | 'sessionDurationEstimates' | 'reentryWeeks' | 'forgeCapStrength' | 'forgeCapLegs' | 'beginnerBuild' | 'beginnerLadder'>>;

export interface TopUpContext {
  sessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  logs: readonly SessionLog[];
  settings: ShownSettings;
  program: Program | null | undefined;
  today: string;
  openDraft?: string;
  // The strategy and the shape of the block on a day (`slimStrategy`), so that the week target equals that of Forge
  // and "Week per spier".
  slimOf?: (date: string) => Pick<SlimWeek, 'strategyId' | 'block' | 'program'>;
}

export type TopUpRefusal = 'uit' | 'kracht' | 'geen_kracht' | 'al_samengevoegd' | 'al_bijgevuld' | 'andere_week' | 'niet_open' | 'geen_tekort' | 'geen_ruimte';

export interface TopUpPlan {
  missed: PlannedSession;
  host: PlannedSession;
  missedTemplate: SessionTemplate;
  hostTemplate: SessionTemplate;
  // What the receiving session gets after "Akkoord".
  items: ForgeAddItem[];
  // Sets added per muscle, most first.
  muscles: { muscle: MuscleGroup; sets: number }[];
  // The work sets of the receiving training.
  sets: { before: number; after: number };
  // The time limit for that training in minutes; 0 is no limit, and then only the percentage holds.
  limit: number;
}

const templateMap = (ctx: Pick<TopUpContext, 'templates'>) => new Map(ctx.templates.map((t) => [t.id, t]));
const isOpenRow = (s: PlannedSession) => s.status === 'planned' || s.status === 'moved';

function weekOf(ctx: TopUpContext, date: string, plannedSessionId: string): SlimWeek {
  return { plannedSessionId, planned: ctx.sessions, templates: ctx.templates, today: ctx.today, ...(ctx.slimOf?.(date) ?? {}) };
}

export function shownSlots(t: SessionTemplate, row: Pick<PlannedSession, 'id' | 'scheduledDate'> & Partial<Pick<PlannedSession, 'forgeAdd'>>, ctx: TopUpContext) {
  return forgeShown({ template: t, date: row.scheduledDate, program: ctx.program, settings: ctx.settings, logs: [...ctx.logs], week: weekOf(ctx, row.scheduledDate, row.id), row }).capped.slots;
}

/** What Forge would have shown on that day. */
export function lossOf(missed: PlannedSession, ctx: TopUpContext): Budget {
  const t = templateMap(ctx).get(missed.templateId);
  return t ? sessionValue(shownSlots(t, missed, ctx)) : sessionValue([]);
}

/**
 * Sets to give back for one muscle. Below the core all of the shortage counts, above it only `share`, rounded down.
 * The core is the one of `VOLUME_PROFILE.groei`, or the target when that is lower.
 */
export function setsBack(args: { loss: number; aim: number; week: number; share: number }): number {
  const short = Math.max(0, Math.min(args.loss, args.aim - args.week));
  if (short < EPS) return 0;
  const core = Math.min(VOLUME_PROFILE.groei.kern, args.aim);
  const below = Math.max(0, Math.min(short, core - args.week));
  const above = short - below;
  return Math.floor(below + Math.floor(above * args.share + EPS) + EPS);
}

// What a muscle already gets on a day, logged and planned, without the sessions in `skip`.
export function dayValue(date: string, skip: ReadonlySet<string>, ctx: TopUpContext): Budget {
  const out = sessionValue([]);
  for (const log of ctx.logs) {
    if (log.completedDate !== date || (log.plannedSessionId && skip.has(log.plannedSessionId))) continue;
    const v = muscleVolumeOfLog(log).sets;
    for (const m of MUSCLE_GROUPS) out[m] += v[m] ?? 0;
  }
  const byId = templateMap(ctx);
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId));
  const merged = mergedGuestIds(ctx.sessions, logged, ctx.today);
  const topUpLapsed = topUpLapsedFor(ctx.sessions, logged, ctx.today);
  for (const s of ctx.sessions) {
    const t = byId.get(s.templateId);
    if (s.scheduledDate !== date || skip.has(s.id) || !t || t.type !== 'strength' || !isOpenRow(s) || logged.has(s.id) || merged.has(s.id)) continue;
    // With the row, so that a merged or topped up day next to it counts with what Forge shows there.
    const v = sessionValue(forgeSlotsFor(t, ctx.settings.strengthModel, date, { row: s, templateOf: (id) => byId.get(id), merged, topUpLapsed, leftOutHolds: leftOutHoldsFor(ctx.sessions, ctx.logs) }));
    for (const m of MUSCLE_GROUPS) out[m] += v[m];
  }
  return out;
}

// Whether this session can receive sets: another open gym strength session of the same week, today or later, without
// a log, a running draft or an earlier addition.
function openHost(host: PlannedSession, missed: PlannedSession, ctx: TopUpContext, logged: ReadonlySet<string | undefined>): TopUpRefusal | null {
  const t = templateMap(ctx).get(host.templateId);
  if (!t || !isGymStrengthTemplate(t)) return 'geen_kracht';
  if (host.id === missed.id || mondayOfWeek(host.scheduledDate) !== mondayOfWeek(missed.scheduledDate)) return 'andere_week';
  if (!isOpenRow(host) || host.scheduledDate < ctx.today || logged.has(host.id) || occupiedByForgeAdd(host, ctx.sessions, ctx.logs) || host.mergedInto !== undefined || ctx.openDraft === host.id) return 'niet_open';
  return null;
}

// The checks that hold for every receiver. Whether the training was really missed is for the caller to check.
function topUpRefusal(missed: PlannedSession, ctx: TopUpContext): TopUpRefusal | null {
  const s = resolveStrengthSettings(ctx.settings.strengthModel);
  if (!s.topUpMissed) return 'uit';
  if (s.strengthAim === 'kracht') return 'kracht';
  const t = templateMap(ctx).get(missed.templateId);
  if (!t || !isGymStrengthTemplate(t)) return 'geen_kracht';
  if (missed.mergedInto !== undefined || mergedGuestIds(ctx.sessions, new Set(ctx.logs.map((l) => l.plannedSessionId)), ctx.today).has(missed.id)) return 'al_samengevoegd';
  // Only while the addition holds. When it lapses (the receiver skipped, or past without a log) it may be done again.
  if (toppedUpIds(ctx.sessions, new Set(ctx.logs.map((l) => l.plannedSessionId)), ctx.today).has(missed.id)) return 'al_bijgevuld';
  return null;
}

/**
 * The legs only get sets when the next hard run or trip stays fresh, with this day counted as a heavy leg day, and
 * when no race is near.
 */
export function legsFreshWith(host: PlannedSession, hostTemplate: SessionTemplate, others: readonly PlannedSession[], ctx: Pick<TopUpContext, 'sessions' | 'templates' | 'logs'>): boolean {
  const byId = templateMap(ctx);
  // The same loads as the leg trainings have; without the eccentric part an upper body day would weigh next to nothing.
  const legTemplate: SessionTemplate = { ...hostTemplate, baseStressProfile: { ...resolveEffectiveStressProfile(hostTemplate), lowerBodyLoad: 'heavy', eccentricLoad: 'moderate' } };
  const legMap = new Map(byId);
  legMap.set(hostTemplate.id, legTemplate);
  const legInputs = { logs: [...ctx.logs] } as Pick<AdviceInputs, 'logs'> as AdviceInputs;
  const date = host.scheduledDate;
  const raceNear = raceDatesOf(ctx.sessions, byId as Map<string, SessionTemplate>).some((r) => date <= r && daysBetween(date, r) <= RACE_GUARD_DAYS);
  // `leavesNextHardFresh` looks only at the first hard session it finds, so that must be the nearest one still planned.
  const rows = others.filter((r) => r.id !== host.id && r.status !== 'skipped').sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  return !raceNear && leavesNextHardFresh(legInputs, legMap, date, host, rows);
}

/** The plan for one missed training and one receiver, or the reason why not. */
export function planTopUp(missed: PlannedSession, host: PlannedSession, ctx: TopUpContext, loss: Budget = lossOf(missed, ctx)): TopUpPlan | TopUpRefusal {
  const first = topUpRefusal(missed, ctx);
  if (first) return first;
  const byId = templateMap(ctx);
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId));
  const open = openHost(host, missed, ctx, logged);
  if (open) return open;
  const missedTemplate = byId.get(missed.templateId)!;
  const hostTemplate = byId.get(host.templateId)!;
  const s = resolveStrengthSettings(ctx.settings.strengthModel);
  const model = ctx.settings.strengthModel;
  const date = host.scheduledDate;

  const slots = shownSlots(hostTemplate, host, ctx);
  const others = ctx.sessions.filter((r) => r.id !== missed.id);
  const weekSoFar = weekSoFarFor({ planned: others, templates: ctx.templates, model: model ?? {}, date, today: ctx.today, logs: ctx.logs, plannedSessionId: host.id });
  const own = sessionValue(slots);
  const aim = weekAimTargets({ model, logs: ctx.logs, date, week: weekOf(ctx, date, host.id) });
  const skip = new Set([missed.id, host.id]);
  const before = dayValue(addDays(date, -1), skip, ctx);
  const after = dayValue(addDays(date, 1), skip, ctx);
  // A second strength training on the same day counts too, because the muscle then already works.
  const same = dayValue(date, skip, ctx);
  const share = TOP_UP_ABOVE_SHARE[s.topUpAbove];

  const legsOk = legsFreshWith(host, hostTemplate, others, ctx);

  const back = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
  for (const m of TARGET_MUSCLES) {
    if (before[m] >= NEIGHBOUR_SETS - EPS || after[m] >= NEIGHBOUR_SETS - EPS || same[m] >= NEIGHBOUR_SETS - EPS) continue;
    if (LEG_MUSCLES.has(m) && !legsOk) continue;
    const n = setsBack({ loss: loss[m] ?? 0, aim: aim[m] ?? 0, week: (weekSoFar[m] ?? 0) + own[m], share });
    if (n >= 1) back[m] = n;
  }
  if (!MUSCLE_GROUPS.some((m) => back[m] > 0)) return 'geen_tekort';
  const targets = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, back[m] > 0 ? (weekSoFar[m] ?? 0) + own[m] + back[m] : 0])) as Budget;

  const base = setsOf(slots);
  // Rounded down, so that "hoogstens 20 procent" is never more than 20.
  const extra = Math.floor((base * s.topUpExtra) / 100 + EPS);
  for (let maxSets = base + extra; maxSets > base; maxSets--) {
    const r = fillByBudget({ slots, maxSets, targets, weekSoFar });
    // Topping up never takes sets away elsewhere.
    if (r.added.length === 0) break;
    if (r.removed.length > 0) continue;
    const present = new Set(slots.map((x) => x.id));
    const items: ForgeAddItem[] = r.added.map((a) => (present.has(a.id) ? { slot: a.id, plus: a.sets } : { exerciseId: a.id.slice(FILL_SLOT_PREFIX.length), sets: a.sets }));
    if (!survives(r.slots, hostTemplate, host, items, missed, ctx)) continue;
    const perMuscle = new Map<MuscleGroup, number>();
    for (const step of r.steps) perMuscle.set(step.muscle, (perMuscle.get(step.muscle) ?? 0) + step.sets);
    const muscles = [...perMuscle].map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets - a.sets || MUSCLE_GROUPS.indexOf(a.muscle) - MUSCLE_GROUPS.indexOf(b.muscle));
    const limit = capForTemplate(hostTemplate, resolveTimeCap({ forgeCapStrength: ctx.settings.forgeCapStrength, forgeCapLegs: ctx.settings.forgeCapLegs }), undefined, date);
    return { missed, host, missedTemplate, hostTemplate, items, muscles, sets: { before: base, after: setsOf(r.slots) }, limit };
  }
  return 'geen_ruimte';
}

// Everything that is added must survive the time limit of Forge, checked with the same calculation as Forge and
// "Vandaag".
function survives(expected: ReturnType<typeof fillByBudget>['slots'], t: SessionTemplate, host: PlannedSession, items: ForgeAddItem[], missed: PlannedSession, ctx: TopUpContext): boolean {
  const forgeAdd: ForgeAdd = { kind: 'topup', proposalId: 'toets', at: ctx.today, from: [missed.id], add: items };
  const shown = shownSlots(t, { ...host, forgeAdd }, ctx);
  return expected.every((e) => {
    const got = shown.find((x) => x.id === e.id);
    return !!got && prescribedSets(got) >= prescribedSets(e);
  });
}

/** The receiver that gets the most sets back, and with equal numbers the earliest. */
export function bestTopUp(missed: PlannedSession, ctx: TopUpContext): TopUpPlan | undefined {
  if (topUpRefusal(missed, ctx)) return undefined;
  const loss = lossOf(missed, ctx);
  if (!TARGET_MUSCLES.some((m) => loss[m] >= 1 - EPS)) return undefined;
  const candidates = ctx.sessions
    .filter((s) => s.id !== missed.id && mondayOfWeek(s.scheduledDate) === mondayOfWeek(missed.scheduledDate) && s.scheduledDate >= ctx.today)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
  let best: TopUpPlan | undefined;
  for (const host of candidates) {
    const plan = planTopUp(missed, host, ctx, loss);
    if (typeof plan === 'string') continue;
    const gain = plan.sets.after - plan.sets.before;
    if (!best || gain > best.sets.after - best.sets.before) best = plan;
  }
  return best;
}

export function topUpForgeAdd(plan: TopUpPlan, proposalId: string, at: string): ForgeAdd {
  return { kind: 'topup', proposalId, at, from: [plan.missed.id], add: plan.items };
}


/** The offer in "Week". `eligible` is the same check as for catching up, and the day must be past. */
export function topUpOfferFor(session: PlannedSession, eligible: boolean, strengthOn: boolean, ctx: TopUpContext): TopUpPlan | undefined {
  if (!eligible || !strengthOn || session.scheduledDate >= ctx.today) return undefined;
  return bestTopUp(session, ctx);
}

// Merges a missed strength training into another one of the same week. Only the compound exercises of both stay, the
// host's first. When that exceeds the time limit, sets go by how full each muscle already is, and a core exercise keeps
// two. When a muscle would get more than 10 sets, the missed training gives them up. The result is a `forgeAdd` for the host, fixed at the moment of Akkoord. No log and no template changes.

import type { ExercisePrescription, ForgeAdd, PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { MUSCLE_GROUPS, type MuscleGroup } from '../../models/exercise';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { weekSoFarFor } from '../forge/program/budgetShadow';
import { occupiedByForgeAdd, toppedUpIds } from './sessionMerge';
import { learnedMinutesPerSet } from './durationLearning';
import { forgeSlotsFor } from '../forge/session/forgeSlots';
import { capForTemplate, type TimeCap } from '../forge/session/forgeTimeCap';
import { weekAimTargets } from '../forge/session/forgeSlim';
import { BUDGET_ADVICE, budgetLine, sessionValue, TARGET_MUSCLES, trimByBudget, type Budget } from '../forge/muscles/muscleBudget';
import { prescribedSets, setsOf } from '../forge/program/prescribedSets';
import { respectsHeavySpacing } from '../planning/scheduler';
import { leavesNextHardFresh, type AdviceInputs } from '../today/adviceShared';
import { RACE_GUARD_DAYS, raceDatesOf } from '../goals/raceWindow';
import { resolveEffectiveStressProfile } from '../body/stressProfile';
import { exerciseKey } from '../forge/program/strengthHistory';
import { isGymStrengthTemplate } from '../planning/templateRoles';
import { isCompound } from '../forge/session/warmup';
import { MERGE_CAP_ADVICE, type MergeCap } from '../forge/program/strengthSettings/strengthChoices';
import { resolveStrengthSettings } from '../forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../forge/program/strengthSettings/strengthSettingsShape';

// You warm up once per training, so merging saves the second one.
export const MERGE_WARMUP_MINUTES = 8;
// Without a learned duration: the template's duration divided by its sets, never less than this per set.
const MIN_MINUTES_PER_SET = 2;
// Merging needs an upper limit even when your time limit is off: the highest choice of that setting.
export const MERGE_CAP_FALLBACK = 90;

export { type MergeCap } from '../forge/program/strengthSettings/strengthChoices';

export interface MergeContext {
  sessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  logs: readonly SessionLog[];
  model: StrengthSettings | undefined;
  // Your own estimate of the duration per template.
  durations?: Partial<Record<string, number>>;
  timeCap: { strength: TimeCap; legs: TimeCap };
  today: string;
  openDraft?: string;
}

export type MergeRefusal = 'geen_kracht' | 'al_samengevoegd' | 'al_bijgevuld' | 'andere_week' | 'gastheer_niet_open' | 'geen_lifts' | 'te_lang' | 'rust_48' | 'afbouw' | 'uit';

export interface MergePlan {
  guest: PlannedSession;
  host: PlannedSession;
  guestTemplate: SessionTemplate;
  hostTemplate: SessionTemplate;
  // In order, with the sets Forge shows.
  slots: (ExercisePrescription & { from: string })[];
  // In minutes: both trainings in full, and merged.
  minutes: { before: number; after: number };
  // The limit used, in minutes.
  limit: number;
  // Target muscles that end the week below their minimum, with the sets they are short of their target.
  short: { muscle: MuscleGroup; sets: number }[];
}

const templateMap = (ctx: Pick<MergeContext, 'templates'>) => new Map(ctx.templates.map((t) => [t.id, t]));

const fullMinutesOf = (t: SessionTemplate, durations: MergeContext['durations']) => {
  const own = durations?.[t.id];
  return own && own > 0 ? own : t.durationVariants.full;
};

// Decided by the movement pattern, not by the label core.
export function isCompoundSlot(slot: Pick<ExercisePrescription, 'id' | 'exerciseName'>): boolean {
  const exercise = exerciseKey(slot.id, slot.exerciseName).exercise;
  return !!exercise && isCompound(exercise);
}

// Learned from your logs of the host, otherwise the template's duration without the warm-up divided by its sets.
function minutesPerSet(template: SessionTemplate, slots: readonly ExercisePrescription[], ctx: MergeContext): number {
  const learned = learnedMinutesPerSet(template, [...ctx.logs]);
  if (learned && learned > 0) return learned;
  const sets = setsOf(slots);
  const full = fullMinutesOf(template, ctx.durations);
  return sets > 0 ? Math.max(MIN_MINUTES_PER_SET, (full - MERGE_WARMUP_MINUTES) / sets) : 3;
}

// Your time limit for a leg day, because a merged training usually has a leg lift, or the separate choice for merging.
export function mergeLimit(host: SessionTemplate, guest: SessionTemplate, ctx: Pick<MergeContext, 'timeCap'>, date: string, choice: MergeCap): number {
  if (choice !== 'grens') return choice;
  const legs = resolveEffectiveStressProfile(guest).lowerBodyLoad === 'heavy' ? guest : host;
  const own = capForTemplate(legs, ctx.timeCap, undefined, date);
  return own > 0 ? own : MERGE_CAP_FALLBACK;
}

// Carries the heavy axes of both templates, for the 48 hour rule.
export function combinedTemplate(host: SessionTemplate, guest: SessionTemplate): SessionTemplate {
  const a = resolveEffectiveStressProfile(host);
  const b = resolveEffectiveStressProfile(guest);
  const heavier = <K extends keyof typeof a>(k: K) => (a[k] === 'heavy' || b[k] === 'heavy' ? 'heavy' : a[k]) as (typeof a)[K];
  return { ...host, baseStressProfile: { ...a, upperBodyLoad: heavier('upperBodyLoad'), lowerBodyLoad: heavier('lowerBodyLoad') } };
}

// Another open gym strength row of the same week, today or later. With a draft open in Forge you are already doing it,
// so that one cannot be a host.
function isOpenHost(host: PlannedSession, guest: PlannedSession, ctx: MergeContext, loggedIds: ReadonlySet<string | undefined>): MergeRefusal | null {
  const t = templateMap(ctx).get(host.templateId);
  if (!t || !isGymStrengthTemplate(t)) return 'geen_kracht';
  if (host.id === guest.id || mondayOfWeek(host.scheduledDate) !== mondayOfWeek(guest.scheduledDate)) return 'andere_week';
  if ((host.status !== 'planned' && host.status !== 'moved') || host.scheduledDate < ctx.today || loggedIds.has(host.id)
    || occupiedByForgeAdd(host, ctx.sessions, ctx.logs) || host.mergedInto !== undefined || ctx.openDraft === host.id) return 'gastheer_niet_open';
  return null;
}

// Returns the plan, or the reason why not. Whether the guest was missed is up to the caller, with catchUpEligibility.
export function planMerge(guest: PlannedSession, host: PlannedSession, ctx: MergeContext, choice: MergeCap = MERGE_CAP_ADVICE): MergePlan | MergeRefusal {
  const byId = templateMap(ctx);
  const guestTemplate = byId.get(guest.templateId);
  const hostTemplate = byId.get(host.templateId);
  if (!guestTemplate || !hostTemplate || !isGymStrengthTemplate(guestTemplate)) return 'geen_kracht';
  // A guest merges only once, otherwise two hosts could carry the same lifts. When that merge lapses the guest reads
  // as missed again and can still be caught up.
  if (guest.mergedInto !== undefined) return 'al_samengevoegd';
  // A guest whose sets are already topped up would count twice. Once the top-up lapses, merging is allowed again.
  const loggedIds = new Set(ctx.logs.map((l) => l.plannedSessionId));
  if (toppedUpIds(ctx.sessions, loggedIds, ctx.today).has(guest.id)) return 'al_bijgevuld';
  const open = isOpenHost(host, guest, ctx, loggedIds);
  if (open) return open;

  const date = host.scheduledDate;
  const hostAll = forgeSlotsFor(hostTemplate, ctx.model, date);
  const guestAll = forgeSlotsFor(guestTemplate, ctx.model, date);
  const keys = new Set<string>();
  const ids = new Set<string>();
  const pick = (slots: readonly ExercisePrescription[], from: string) => slots.filter(isCompoundSlot).flatMap((s) => {
    const key = exerciseKey(s.id, s.exerciseName).key;
    // The same exercise in both appears once, the host's. One training cannot hold the same slot id with two
    // exercises, so the guest's goes.
    if (keys.has(key) || ids.has(s.id)) return [];
    keys.add(key);
    ids.add(s.id);
    return [{ ...s, from }];
  });
  const kept = [...pick(hostAll, hostTemplate.id), ...pick(guestAll, guestTemplate.id)];
  if (!kept.some((s) => s.from === guestTemplate.id)) return 'geen_lifts';

  const perSet = minutesPerSet(hostTemplate, hostAll, ctx);
  const limit = mergeLimit(hostTemplate, guestTemplate, ctx, date, choice);
  const maxSets = Math.max(0, Math.floor((limit - MERGE_WARMUP_MINUTES) / perSet));
  const weekArgs = { planned: ctx.sessions.filter((s) => s.id !== guest.id), templates: ctx.templates, model: ctx.model ?? {}, date, today: ctx.today, logs: ctx.logs, plannedSessionId: host.id };
  const weekSoFar = weekSoFarFor(weekArgs);
  const targets = weekAimTargets({ model: ctx.model, logs: ctx.logs, date });
  // Two trainings for the same muscles together easily pass the most one muscle gets in a training, also within the time.
  // The guest gives up those sets, so the training that stays never loses its own for them.
  const isHost = (s: { id: string }) => kept.some((k) => k.id === s.id && k.from === hostTemplate.id);
  const hostOnly = sessionValue(kept.filter(isHost));
  const muscleCap = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, Math.max(BUDGET_ADVICE.sessionCap, hostOnly[m])])) as Budget;
  const trim = { targets, weekSoFar, whenStuck: resolveStrengthSettings(ctx.model).forgeWhenStuck };
  const capped = trimByBudget({ ...trim, slots: kept, maxSets: Infinity, muscleCap, keep: isHost });
  const trimmed = trimByBudget({ ...trim, slots: capped.slots, maxSets });
  if (trimmed.over > 0) return 'te_lang';
  const slots = kept.flatMap((k) => trimmed.slots.filter((s) => s.id === k.id).map((s) => ({ ...s, from: k.from })));
  if (!slots.some((s) => s.from === guestTemplate.id)) return 'geen_lifts';
  // Two trainings for the same muscles, where the guest had to give up sets: together they must still bring more than the
  // host alone, because merging drops the small exercises of the host. A muscle the host does not train is always worth it.
  if (capped.removed.length > 0) {
    const alone = sessionValue(hostAll);
    const merged = sessionValue(slots);
    const newMuscle = TARGET_MUSCLES.some((m) => alone[m] < 1 && merged[m] >= 1);
    if (!newMuscle && TARGET_MUSCLES.reduce((sum, m) => sum + merged[m] - alone[m], 0) <= 0) return 'geen_lifts';
  }

  const others = ctx.sessions.filter((s) => s.id !== guest.id) as PlannedSession[];
  const recent = ctx.logs.filter((l) => l.completedDate >= addDays(date, -3) && l.completedDate <= addDays(date, 3)) as SessionLog[];
  // Each template is checked on its own as well as merged: a leg day the planner refuses there by itself (a test or
  // race the next day) stays refused when merged.
  const map = byId as Map<string, SessionTemplate>;
  if (![combinedTemplate(hostTemplate, guestTemplate), hostTemplate, guestTemplate].every((t) => respectsHeavySpacing(date, t, others, map, recent, host.id))) return 'rust_48';
  // The leg rule around a hard run or trek shortly after, for each leg template.
  const legInputs = { logs: [...ctx.logs] } as Pick<AdviceInputs, 'logs'> as AdviceInputs;
  if (![hostTemplate, guestTemplate].every((t) => leavesNextHardFresh(legInputs, map, date, { ...host, templateId: t.id }, others))) return 'rust_48';
  // In the taper before a race and on race day no training gets heavier than planned.
  if (raceDatesOf(ctx.sessions, map).some((r) => date <= r && daysBetween(date, r) <= RACE_GUARD_DAYS)) return 'afbouw';

  const before = Math.round(fullMinutesOf(hostTemplate, ctx.durations) + fullMinutesOf(guestTemplate, ctx.durations));
  const after = Math.round(MERGE_WARMUP_MINUTES + setsOf(slots) * perSet);
  const week = sessionValue(slots);
  const total = Object.fromEntries(TARGET_MUSCLES.map((m) => [m, (weekSoFar[m] ?? 0) + (week[m] ?? 0)])) as Budget;
  const short = TARGET_MUSCLES.flatMap((m) => {
    const line = budgetLine(total, targets, m);
    return line.belowMin ? [{ muscle: m, sets: Math.round(line.target - line.done) }] : [];
  }).filter((s) => s.sets > 0).sort((a, b) => b.sets - a.sets);
  return { guest, host, guestTemplate, hostTemplate, slots, minutes: { before, after }, limit, short };
}

// The first row in the week, by date, for which the plan works.
export function bestMerge(guest: PlannedSession, ctx: MergeContext, choice: MergeCap = MERGE_CAP_ADVICE): MergePlan | undefined {
  const candidates = ctx.sessions
    .filter((s) => s.id !== guest.id && mondayOfWeek(s.scheduledDate) === mondayOfWeek(guest.scheduledDate) && s.scheduledDate >= ctx.today)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
  for (const host of candidates) {
    const plan = planMerge(guest, host, ctx, choice);
    if (typeof plan !== 'string') return plan;
  }
  return undefined;
}

// The whole list of the merged training, per slot the template it comes from and the sets, fixed.
export function forgeAddFor(plan: MergePlan, proposalId: string, at: string): ForgeAdd {
  return {
    kind: 'merge',
    proposalId,
    at,
    from: [plan.guest.id],
    keepOnly: 'compound',
    add: plan.slots.map((s) => ({ slot: s.id, templateId: s.from, sets: prescribedSets(s) })),
    minutes: plan.minutes,
  };
}

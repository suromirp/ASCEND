// The last steps of every planning run, in one place: fixed sports, the amount per kind, the race block, the
// periods and the week check. The daily sync runs them over the stored plan and a proposal over the week it would
// give, so that what you see before "Akkoord" is what you get.

import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import { fixedRaceDays } from '../running/fixedRaceRows';
import { applyRaceBlocks, blockDays, type RaceBlock } from '../running/raceBlock';
import type { AfterGoalWindow } from '../running/afterGoalWindows';
import { applyLeaveBlocks } from '../week/leaveBlock';
import { planAroundLeave } from '../week/leaveAround';
import type { Finding } from '../week/weekValidator';
import { EASY_TEMPLATE_ID } from '../running/runKinds';
import { tooEarlyFor } from '../week/openDays';
import { lockLevel } from '../week/weekValidator';
import { findingsLeft, repairWeeks, type Repair } from '../week/weekRepair';
import { idHasRole } from './templateRoles';
import { ownLength, settleShort } from '../week/madeShort';
import { arrangeWeekForRestDay, type RestWeekday } from '../week/restDay';
import { DEFAULT_ENABLED_SPORTS, parseWeekShape, templateSport, weeklyPatternTemplates, type PatternSettings } from '../history/sports';
import { withFreshnessProgram, withHillsAsPlanned } from './scheduler';
import { withFixedMinutesOf } from './substitutions';
import { PATTERN_SWAPS } from './programLayout';
import { addDays } from '../../utils/dates';
import { reconcileFixedSessions } from '../week/fixedSports';
import { applyKindAmounts } from '../history/kindAmount';
import { floorWeeks, lapsedByFloor } from '../week/floorWeeks';
import type { PlanChangeProposal } from '../../models/planChange';
import type { KindAmountMap } from '../../data/trainingKinds';
import { changedByYou, keepingYourChanges, withoutYourChanges } from './yourMoves';
import type { SportHandlingMap } from '../history/sportRole';

export interface PlanPassContext {
  today: string;
  // A proposal names what this run changes, so it plans around what you changed by hand too.
  named?: boolean;
  // The rows as they are stored. What only got too tight there by what you did is asked in Week and never moved by an
  // opening (`weekRepair.ts#cameByItself`).
  stood?: ReadonlyMap<string, PlannedSession>;
  // The first day the week check may move something to (engine/today/eveningBefore.ts). Absent: today.
  placeFrom?: string;
  // The accepted proposals, to know the weeks with only what matters most. Meer fills nothing there.
  planChangeLog?: readonly PlanChangeProposal[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  program: Program | null;
  blocks: RaceBlock[];
  // The recovery after goals, which outlives the race block. Without it the recovery follows the blocks.
  afterGoals?: AfterGoalWindow[];
  restDay: number;
  goalDay?: string;
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>;
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'];
  slotDays?: Map<string, number>;
  minutesOf?: (session: PlannedSession, template: SessionTemplate) => number;
  newId: () => string;
  until?: string;
  // Free days, holidays and treks.
  leave?: LeavePeriod[];
  // Off means no extra walk on a free day.
  hikingEnabled?: boolean;
  // Rest after a trek. The default is soft.
  trekRest?: 'soft' | 'strict';
  // When a holiday pushes a training into a full week: let it go (the default) or shift it.
  leaveCrowding?: 'drop' | 'shift';
  // 'wide' looks for the best arrangement over all workable days around the holiday, also across the border of the
  // week. 'little' leaves it to the week check, which only looks for the nearest day in the same week. Absent is
  // 'little', so the app must pass its setting.
  leaveAround?: 'wide' | 'little';
  // For a proposal that adds a holiday without training: the whole stretch is arranged again, also what an earlier
  // "Akkoord" placed.
  leaveReshuffle?: boolean;
  // Set only by a proposal, when a complaint of the knee or leg is open: the hill training of a period without a
  // gym then becomes the easy hill run.
  noGymLegComplaint?: boolean;
  // For a proposal whose moved rows are fixed at "Akkoord": the day each row stood on. One on another day keeps its kind.
  stoodOn?: ReadonlyMap<string, string>;
  // The same, only for what was on the plan or let go by a period: how full your weeks usually are.
  ownDays?: ReadonlyMap<string, string>;
  // The last day the arrangement may touch.
  leaveLimit?: string;
  // Absent leaves the fixed rows as they are.
  fixedSports?: SportHandlingMap | null;
  // An extra training for "Meer", one fewer for "Minder". Absent changes nothing.
  kindAmounts?: KindAmountMap | null;
  // Absent or 'propose' leaves a length or kind that changes because of a sport to a proposal with "Akkoord".
  sportChange?: 'propose' | 'auto';
}

export interface PlanPassResult {
  sessions: PlannedSession[];
  repairs: Repair[];
  // What the week check left: to tell, and to decide on (`weekRepair.ts#RepairResult`).
  remaining: Finding[];
  toDecide: Finding[];
  // The plan before the week check changed anything, for undoing its repairs.
  beforeCheck: PlannedSession[];
  // What the week check leaves in another outcome of the same run.
  leftIn: (sessions: PlannedSession[]) => Pick<PlanPassResult, 'remaining' | 'toDecide'>;
}

// The steps take turns until none changes anything, because each may act on what another did, and a second run of
// the whole pass must change nothing.
const MAX_TURNS = 4;

/** The whole pass. A training that moved after a race made it short or easier may stand far from that race now, and
 * another one close to it, so then the pass runs again and decides that on the new days. */
function wholePass(all: PlannedSession[], ctx: PlanPassContext): PlanPassResult {
  const result = withHillsAsPlanned(() => turnsUntilStill(all, ctx));
  return { ...result, sessions: nothingHeavierWhileIll(result.sessions, ctx.stood ?? new Map(all.map((s) => [s.id, s])), ctx) };
}

/** While you are ill and just after it, the run makes no training heavier than it stood and brings nothing heavy to those
 * days (`openDays.ts#tooEarlyFor`): a row stays as it was, a new run is an easy one and other new heavy work is left
 * out. What stood there heavy already only gets shorter; the rest is for the report of the illness. */
function nothingHeavierWhileIll(sessions: PlannedSession[], stood: ReadonlyMap<string, PlannedSession>, ctx: PlanPassContext): PlannedSession[] {
  const byId = new Map(ctx.templates.map((t) => [t.id, t]));
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId));
  const early = (s: PlannedSession) => tooEarlyFor(s.scheduledDate, byId.get(s.templateId));
  const minutes = (s: PlannedSession) => {
    const template = byId.get(s.templateId);
    return s.plannedMinutes ?? (template ? ctx.minutesOf?.(s, template) ?? template.durationVariants.full ?? 0 : 0);
  };
  if (!sessions.some(early)) return sessions;
  return sessions.flatMap((s) => {
    if (s.status === 'skipped' || !early(s) || lockLevel(s, logged, ctx.today) < 2 || idHasRole(s.templateId, 'race', byId)) return [s];
    const was = stood.get(s.id);
    const wasRace = !!was && idHasRole(was.templateId, 'race', byId);
    if (was && !wasRace && was.templateId === s.templateId && early(was) && minutes(s) <= minutes(was)) return [s];
    if (was && !wasRace && was.scheduledDate >= ctx.today) return [was];
    const template = byId.get(s.templateId);
    if (!template || templateSport(template) !== 'running' || !byId.has(EASY_TEMPLATE_ID)) return [];
    const { plannedMinutes: _minutes, raceBlock: _block, ...plain } = s;
    void _minutes; void _block;
    return [{ ...plain, templateId: EASY_TEMPLATE_ID }];
  });
}

/** The pass of every opening and its preview: a training you changed by hand takes no other one along
 * (engine/planning/yourMoves.ts), unless a proposal names it. */
export function planPass(all: PlannedSession[], ctx: PlanPassContext): PlanPassResult {
  const result = wholePass(all, ctx);
  const yours = changedByYou(all, ctx.logs, ctx.today, ctx.planChangeLog);
  if (ctx.named || yours.size === 0) return result;
  const rows = withoutYourChanges(all, yours);
  return keepingYourChanges(all, yours, result, withFixedMinutesOf(rows, () => wholePass(rows, ctx)));
}

function turnsUntilStill(all: PlannedSession[], ctx: PlanPassContext): PlanPassResult {
  const dayOf = (rows: readonly PlannedSession[]) => new Map(rows.map((s) => [s.id, s.scheduledDate]));
  let days = dayOf(all);
  let result = withOwnLengths(all, ctx);
  for (let again = 1; again < MAX_TURNS; again++) {
    if (!result.sessions.some((s) => (s.madeShort || s.raceEase) && days.has(s.id) && days.get(s.id) !== s.scheduledDate)) break;
    days = dayOf(result.sessions);
    const next = withOwnLengths(result.sessions, { ...ctx, leaveReshuffle: undefined });
    result = { ...next, repairs: [...result.repairs, ...next.repairs], beforeCheck: result.beforeCheck };
  }
  return result;
}

// The proposal for a period or a rest day shows and stores the end state, so that the opening after "Akkoord" finds
// nothing left to do: with the lengths of its own rows, and until a run changes nothing.
const ROUNDS = 3;
// The day a row stood on, when this proposal puts it on another one.
const movedFrom = (s: PlannedSession, stoodOn: PlanPassContext['stoodOn']): string | undefined => {
  const day = stoodOn?.get(s.id);
  return day === s.scheduledDate ? undefined : day;
};
// As "Akkoord" stores it, so that a next round judges a moved row with its lock.
const asFixed = (rows: PlannedSession[], stoodOn: PlanPassContext['stoodOn']) => rows.map((s) => (!s.lock && movedFrom(s, stoodOn) ? { ...s, lock: { by: 'proposal' as const, at: '' } } : s));
export function settledPass(all: PlannedSession[], ctx: PlanPassContext): PlanPassResult {
  const { program, minutesOf } = ctx;
  const run = (rows: PlannedSession[], c: PlanPassContext) => withFixedMinutesOf(rows, () => (program && minutesOf ? withFreshnessProgram(program, minutesOf, () => wholePass(rows, c)) : wholePass(rows, c)));
  let result = run(all, ctx);
  for (let round = 1; round < ROUNDS; round++) {
    const stored = asFixed(result.sessions, ctx.stoodOn);
    const next = run(stored, { ...ctx, leaveReshuffle: undefined });
    if (JSON.stringify(next.sessions) === JSON.stringify(stored)) break;
    result = { ...next, repairs: [...result.repairs, ...next.repairs], beforeCheck: result.beforeCheck };
  }
  return result;
}

// The rows start at their own length, and the lengths the week check reads must be those too.
function withOwnLengths(all: PlannedSession[], ctx: PlanPassContext): PlanPassResult {
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const past = (s: PlannedSession) => s.scheduledDate < ctx.today || logged.has(s.id) || (!!ctx.until && s.scheduledDate > ctx.until);
  const byId = new Map(ctx.templates.map((t) => [t.id, t]));
  // The row of a race whose goal is gone still stands here, so a race counts by its goal or by a lock of yours.
  const stands = (date: string) => date === ctx.goalDay || ctx.blocks.some((b) => b.raceDate === date)
    || all.some((s) => s.scheduledDate === date && s.status !== 'skipped' && (idHasRole(s.templateId, 'test', byId) || (idHasRole(s.templateId, 'race', byId) && !!s.lock)));
  const own = all.map((s) => (past(s) ? s : ownLength(s, ctx.today, stands)));
  return own.some((s, i) => s !== all[i]) ? withFixedMinutesOf(own, () => onePass(all, own, ctx)) : onePass(all, all, ctx);
}

function onePass(all: PlannedSession[], own: PlannedSession[], ctx: PlanPassContext): PlanPassResult {
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId).filter(Boolean));
  // A race you fixed without a goal has no block. Nothing new comes on its day, and what stood there stays.
  const raceDays = [...ctx.blocks.flatMap(blockDays), ...fixedRaceDays(all.filter((s) => !logged.has(s.id)), ctx.today)];
  let current = own;
  let beforeCheck: PlannedSession[] | undefined;
  const repairs: Repair[] = [];
  // These steps run to the goal day or their own horizon and never to `until`, which is only the window of the week
  // check in a preview. Otherwise the preview shows later fixed rows as "vervalt" while the next opening keeps
  // them.
  const rowsUntil = ctx.goalDay ? addDays(ctx.goalDay, -1) : undefined;
  // Fixed appointments go first: the race block, the periods and the week check plan around them.
  if (ctx.fixedSports !== undefined) {
    const fixed = reconcileFixedSessions(current, ctx.fixedSports ?? undefined, { today: ctx.today, until: rowsUntil, leave: ctx.leave, logs: ctx.logs, newId: ctx.newId });
    if (fixed.added.length + fixed.removed.length + fixed.changed.length > 0) {
      const before = new Map(all.map((s) => [s.id, s]));
      const after = new Map(fixed.sessions.map((s) => [s.id, s]));
      for (const id of fixed.added) repairs.push({ sessionId: id, rule: 'FIXED-SPORT', from: after.get(id)!.scheduledDate, to: after.get(id)!.scheduledDate, added: true });
      for (const id of fixed.removed) repairs.push({ sessionId: id, rule: 'FIXED-SPORT', from: before.get(id)!.scheduledDate, to: before.get(id)!.scheduledDate, removed: true });
      for (const id of fixed.changed) repairs.push({ sessionId: id, rule: 'FIXED-SPORT', from: after.get(id)!.scheduledDate, to: after.get(id)!.scheduledDate, plannedMinutes: after.get(id)!.plannedMinutes });
      current = fixed.sessions;
    }
  }
  // After the fixed rows, because an extra training only comes where the week check finds nothing new.
  if (ctx.kindAmounts !== undefined) {
    const amount = applyKindAmounts(current, ctx.kindAmounts ?? undefined, {
      today: ctx.today, until: rowsUntil, leave: ctx.leave, newId: ctx.newId, floorWeeks: floorWeeks(ctx.planChangeLog ?? [], current),
      check: {
        logs: ctx.logs, templates: ctx.templates, today: ctx.today, placeFrom: ctx.placeFrom, restDay: ctx.restDay, goalDay: ctx.goalDay, raceDays,
        program: ctx.program, dailyTimeBudget: ctx.dailyTimeBudget, sameDayPairingPreference: ctx.sameDayPairingPreference, slotDays: ctx.slotDays,
        minutesOf: ctx.minutesOf, leave: ctx.leave, trekRest: ctx.trekRest, leaveCrowding: ctx.leaveCrowding,
      },
    });
    repairs.push(...amount.repairs);
    current = amount.sessions;
  }
  const lapsed = new Set(lapsedByFloor(ctx.planChangeLog ?? [], current).map((s) => s.id));
  let leftIn: PlanPassResult['leftIn'] = () => ({ remaining: [], toDecide: [] });
  let left: Pick<PlanPassResult, 'remaining' | 'toDecide'> = { remaining: [], toDecide: [] };
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const open = current.filter((s) => s.scheduledDate >= ctx.today && !logged.has(s.id) && s.status !== 'skipped');
    const kept = new Map(open.flatMap((s) => { const from = movedFrom(s, ctx.stoodOn); return from ? [[s.id, from] as const] : []; }));
    const race = applyRaceBlocks(open, ctx.blocks, ctx.templates, ctx.newId, ctx.program, current, ctx.afterGoals, ctx.today, lapsed, kept, logged, ctx.restDay);
    const updated = new Map(race.update.map((u) => [u.id, u]));
    const gone = new Set(race.remove.map((r) => r.id));
    const afterRace = [...current.filter((s) => !gone.has(s.id)).map((s) => updated.get(s.id) ?? s), ...race.add];
    const checkInput = {
      logs: ctx.logs, templates: ctx.templates, today: ctx.today, placeFrom: ctx.placeFrom, restDay: ctx.restDay, goalDay: ctx.goalDay,
      raceDays,
      afterGoals: ctx.afterGoals ?? ctx.blocks.filter((b) => (b.recoveryDays ?? 0) > 0).map((b) => ({ date: b.raceDate, days: b.recoveryDays! })),
      program: ctx.program, dailyTimeBudget: ctx.dailyTimeBudget,
      sameDayPairingPreference: ctx.sameDayPairingPreference, slotDays: ctx.slotDays, minutesOf: ctx.minutesOf, until: ctx.until,
      leave: ctx.leave, trekRest: ctx.trekRest, leaveCrowding: ctx.leaveCrowding, sportChange: ctx.sportChange, stood: ctx.named ? undefined : ctx.stood,
    };
    leftIn = (sessions) => findingsLeft({ ...checkInput, sessions });
    const placed = applyLeaveBlocks(afterRace, { check: checkInput, newId: ctx.newId, hikingEnabled: ctx.hikingEnabled, legComplaint: ctx.noGymLegComplaint });
    beforeCheck ??= placed.sessions;
    // Before the week check, which then repairs what is left.
    const around = ctx.leaveAround === 'wide' && turn === 0 ? planAroundLeave(placed.sessions, { check: checkInput, reshuffle: ctx.leaveReshuffle, limit: ctx.leaveLimit, ownDays: ctx.ownDays }) : { sessions: placed.sessions, repairs: [] };
    const check = repairWeeks({ ...checkInput, sessions: around.sessions });
    repairs.push(...placed.repairs, ...around.repairs, ...check.repairs);
    left = { remaining: check.remaining, toDecide: check.toDecide };
    current = check.sessions;
    // The race block is stable on its own result, so only a repair or a placement gives it something new to act on.
    if (check.repairs.length === 0 && placed.repairs.length === 0 && around.repairs.length === 0) break;
  }
  // Shortened again as it was: nothing happened to it.
  const { sessions, same } = settleShort(all, current);
  return { sessions, repairs: repairs.filter((r) => !same.has(r.sessionId)), ...left, beforeCheck: settleShort(all, beforeCheck ?? all).sessions, leftIn };
}

/**
 * The pass as a preview runs it. Without a program the sync does nothing, so the preview may not show a repair
 * either. It looks as far ahead as the sync: with half a week in sight a training lands on another day than after
 * "Akkoord".
 */
export function previewPlanPass(all: PlannedSession[], ctx: PlanPassContext): PlannedSession[] {
  if (!ctx.program) return all;
  // The opening after Akkoord finds these rows stored, so what it leaves to Week is left here too.
  return planPass(all, { ...ctx, until: undefined, stood: ctx.stood ?? new Map(all.map((s) => [s.id, s])) }).sessions;
}

/**
 * The weekday of each training in the pattern for this rest day. A variant of a phase stands on the day of the
 * training it replaces.
 */
export function patternDays(templates: SessionTemplate[], settings: PatternSettings, restDay: number): Map<string, number> {
  const pattern = arrangeWeekForRestDay(weeklyPatternTemplates(templates, { ...settings, enabledSports: { ...DEFAULT_ENABLED_SPORTS, ...settings.enabledSports } }), templates, restDay as RestWeekday, parseWeekShape(settings.weekShape)?.allowed);
  const map = new Map(pattern.map((t) => [t.id, t.defaultDayOfWeek as number]));
  for (const sw of PATTERN_SWAPS) if (map.has(sw.from)) map.set(sw.to, map.get(sw.from)!);
  return map;
}

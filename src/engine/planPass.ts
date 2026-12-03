// ASCEND — the last two steps of every planning run, in one place: the race
// block (engine/raceBlock.ts) and then the week check (engine/weekValidator.ts).
// The daily sync runs them over the stored plan (storage/database.ts
// #syncProgramHorizon), and a proposal runs them over the week it would give
// before you see it (engine/proposalPreview.ts): what "Zo ziet je week
// eruit" shows is what you get (docs/onderzoek/Planning op een lijn.md,
// step 7).
//
// Pure: no React, no IndexedDB.

import type { Program } from '../models/program';
import type { LeavePeriod } from '../models/leave';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../models/goalEngineConfig';
import { applyRaceBlocks, type AfterGoalWindow, type RaceBlock } from './raceBlock';
import { applyLeaveBlocks } from './leaveBlock';
import { planAroundLeave } from './leaveAround';
import { repairWeeks, type Finding, type Repair } from './weekValidator';
import { arrangeWeekForRestDay, type RestWeekday } from './restDay';
import { DEFAULT_ENABLED_SPORTS, parseWeekShape, weeklyPatternTemplates, type PatternSettings } from './sports';
import { PATTERN_SWAPS } from './programLayout';
import { addDays } from '../utils/dates';
import { reconcileFixedSessions } from './fixedSports';
import { applyKindAmounts } from './kindAmount';
import type { KindAmountMap } from '../data/trainingKinds';
import type { SportHandlingMap } from './sportRole';

export interface PlanPassContext {
  today: string;
  logs: SessionLog[];
  templates: SessionTemplate[];
  program: Program | null;
  blocks: RaceBlock[];
  // The recovery after goals (engine/raceBlock.ts#afterGoalWindows): it runs on after the block is
  // gone. Without it the recovery follows the blocks (tests).
  afterGoals?: AfterGoalWindow[];
  restDay: number;
  goalDay?: string;
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>;
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'];
  slotDays?: Map<string, number>;
  minutesOf?: (session: PlannedSession, template: SessionTemplate) => number;
  newId: () => string;
  until?: string;
  // Periods of free days, holidays and treks (engine/leave.ts). Taken into
  // account by the leave step and the week check, like the race block.
  leave?: LeavePeriod[];
  // Hiking switched off: no extra walk on a free day.
  hikingEnabled?: boolean;
  // Rest after a tocht: soft (default) or strict (engine/weekValidator.ts).
  trekRest?: 'soft' | 'strict';
  // A training that moves for a holiday: let go rather than crowd its own next time (default), or shift.
  leaveCrowding?: 'drop' | 'shift';
  // Around a holiday: 'wide' (the advice in the app) looks for the best arrangement over all workable days of the weeks
  // around it, also over the week border (engine/leaveAround.ts); 'little' leaves it to the week check, which moves a
  // training to the nearest day of its own week. Absent: 'little' (the engine tests), the app passes its setting.
  leaveAround?: 'wide' | 'little';
  // Adding a holiday without training (a proposal with Akkoord): the whole stretch is arranged again with the new one, also what an earlier holiday's Akkoord placed.
  leaveReshuffle?: boolean;
  // A complaint of a knee or leg at Matig or worse is open (a proposal for a period without a gym asks for it): the hill
  // training of that period is then the easy hill run (engine/noGym.ts). Only a proposal sets it; what is placed stays.
  noGymLegComplaint?: boolean;
  // The last day that arrangement may touch (the window of a proposal).
  leaveLimit?: string;
  // The roles of the sports (AppSettings.sportHandling): a fixed appointment becomes a fixed row first
  // (engine/fixedSports.ts). Absent: fixed rows are left as they are.
  fixedSports?: SportHandlingMap | null;
  // Hoeveel per soort (engine/kindAmount.ts): an extra training for Meer, one fewer for Minder. Absent: left as
  // it is.
  kindAmounts?: KindAmountMap | null;
  // Duur aanpassen na een sport (engine/weekValidator.ts#CheckInput.sportChange): absent or 'propose' (the advice)
  // leaves a duration or kind that would change because of a sport to a proposal with Akkoord in Week.
  sportChange?: 'propose' | 'auto';
}

export interface PlanPassResult {
  sessions: PlannedSession[];
  repairs: Repair[];
  remaining: Finding[];
  // The plan after the race block, before the week check changed anything:
  // what undoing the check's repairs puts back.
  beforeCheck: PlannedSession[];
}

// Race block, leave step and week check take turns until none changes
// anything: each may act on what the other did, and a second run of the whole
// pass must change nothing. Bounded; in practice the second round is quiet.
const MAX_TURNS = 4;

export function planPass(all: PlannedSession[], ctx: PlanPassContext): PlanPassResult {
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId).filter(Boolean));
  let current = all;
  let beforeCheck: PlannedSession[] | undefined;
  const repairs: Repair[] = [];
  // De vaste rijen en Hoeveel per soort gaan tot de doeldag of hun eigen weken vooruit, nooit tot `until`: dat is het
  // venster van de weekcontrole in een voorbeeld (state/bodyAndLeave.ts#planPreviewPass). Met `until` haalde het
  // voorbeeld de vaste rijen erna weg en stonden ze als "vervalt" in het voorstel, terwijl de opening (zonder `until`)
  // ze laat staan (I-156).
  const rowsUntil = ctx.goalDay ? addDays(ctx.goalDay, -1) : undefined;
  // Fixed appointments first: the race block, the periods and the week check plan around them.
  if (ctx.fixedSports !== undefined) {
    const fixed = reconcileFixedSessions(all, ctx.fixedSports ?? undefined, { today: ctx.today, until: rowsUntil, leave: ctx.leave, logs: ctx.logs, newId: ctx.newId });
    if (fixed.added.length + fixed.removed.length + fixed.changed.length > 0) {
      const before = new Map(all.map((s) => [s.id, s]));
      const after = new Map(fixed.sessions.map((s) => [s.id, s]));
      for (const id of fixed.added) repairs.push({ sessionId: id, rule: 'FIXED-SPORT', from: after.get(id)!.scheduledDate, to: after.get(id)!.scheduledDate, added: true });
      for (const id of fixed.removed) repairs.push({ sessionId: id, rule: 'FIXED-SPORT', from: before.get(id)!.scheduledDate, to: before.get(id)!.scheduledDate, removed: true });
      for (const id of fixed.changed) repairs.push({ sessionId: id, rule: 'FIXED-SPORT', from: after.get(id)!.scheduledDate, to: after.get(id)!.scheduledDate, plannedMinutes: after.get(id)!.plannedMinutes });
      current = fixed.sessions;
    }
  }
  // Hoeveel per soort, after the fixed rows: an extra training only where the week check finds nothing new.
  if (ctx.kindAmounts !== undefined) {
    const amount = applyKindAmounts(current, ctx.kindAmounts ?? undefined, {
      today: ctx.today, until: rowsUntil, leave: ctx.leave, newId: ctx.newId,
      check: {
        logs: ctx.logs, templates: ctx.templates, today: ctx.today, restDay: ctx.restDay, goalDay: ctx.goalDay, raceDays: ctx.blocks.map((b) => b.raceDate),
        program: ctx.program, dailyTimeBudget: ctx.dailyTimeBudget, sameDayPairingPreference: ctx.sameDayPairingPreference, slotDays: ctx.slotDays,
        minutesOf: ctx.minutesOf, leave: ctx.leave, trekRest: ctx.trekRest, leaveCrowding: ctx.leaveCrowding,
      },
    });
    repairs.push(...amount.repairs);
    current = amount.sessions;
  }
  let remaining: Finding[] = [];
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const open = current.filter((s) => s.scheduledDate >= ctx.today && !logged.has(s.id) && s.status !== 'skipped');
    const race = applyRaceBlocks(open, ctx.blocks, ctx.templates, ctx.newId, ctx.program, current, ctx.afterGoals);
    const updated = new Map(race.update.map((u) => [u.id, u]));
    const gone = new Set(race.remove.map((r) => r.id));
    const afterRace = [...current.filter((s) => !gone.has(s.id)).map((s) => updated.get(s.id) ?? s), ...race.add];
    const checkInput = {
      logs: ctx.logs, templates: ctx.templates, today: ctx.today, restDay: ctx.restDay, goalDay: ctx.goalDay,
      raceDays: ctx.blocks.map((b) => b.raceDate),
      afterGoals: ctx.afterGoals ?? ctx.blocks.filter((b) => (b.recoveryDays ?? 0) > 0).map((b) => ({ date: b.raceDate, days: b.recoveryDays! })),
      program: ctx.program, dailyTimeBudget: ctx.dailyTimeBudget,
      sameDayPairingPreference: ctx.sameDayPairingPreference, slotDays: ctx.slotDays, minutesOf: ctx.minutesOf, until: ctx.until,
      leave: ctx.leave, trekRest: ctx.trekRest, leaveCrowding: ctx.leaveCrowding, sportChange: ctx.sportChange,
    };
    // Walks on a trek, a long walk on a free day: what the periods put in.
    const placed = applyLeaveBlocks(afterRace, { check: checkInput, newId: ctx.newId, hikingEnabled: ctx.hikingEnabled, legComplaint: ctx.noGymLegComplaint });
    beforeCheck ??= placed.sessions;
    // The best arrangement around a holiday, before the week check repairs what is left.
    const around = ctx.leaveAround === 'wide' && turn === 0 ? planAroundLeave(placed.sessions, { check: checkInput, reshuffle: ctx.leaveReshuffle, limit: ctx.leaveLimit }) : { sessions: placed.sessions, repairs: [] };
    const check = repairWeeks({ ...checkInput, sessions: around.sessions });
    repairs.push(...placed.repairs, ...around.repairs, ...check.repairs);
    remaining = check.remaining;
    current = check.sessions;
    // The race block is stable on its own result; only a repair or a placement
    // can give it something new to act on.
    if (check.repairs.length === 0 && placed.repairs.length === 0 && around.repairs.length === 0) break;
  }
  return { sessions: current, repairs, remaining, beforeCheck: beforeCheck ?? all };
}

// The pass as a proposal's preview runs it. The sync (storage/database.ts#syncProgramHorizon) does
// nothing without a program (a fresh install plans nothing until you ask), so neither does the
// preview: what "Zo ziet je week eruit" shows is what the sync leaves after Akkoord, never a
// repair the sync would not do (docs/beslissingen/2026-10-28-voorstel-eindstand.md).
export function previewPlanPass(all: PlannedSession[], ctx: PlanPassContext): PlannedSession[] {
  if (!ctx.program) return all;
  return planPass(all, ctx).sessions;
}

// The weekday of each pattern session for a rest day; the phase variants
// (mountain hike, first hike day) on the day of the session they replace.
export function patternDays(templates: SessionTemplate[], settings: PatternSettings, restDay: number): Map<string, number> {
  const pattern = arrangeWeekForRestDay(weeklyPatternTemplates(templates, { ...settings, enabledSports: { ...DEFAULT_ENABLED_SPORTS, ...settings.enabledSports } }), templates, restDay as RestWeekday, parseWeekShape(settings.weekShape)?.allowed);
  const map = new Map(pattern.map((t) => [t.id, t.defaultDayOfWeek as number]));
  for (const sw of PATTERN_SWAPS) if (map.has(sw.from)) map.set(sw.to, map.get(sw.from)!);
  return map;
}

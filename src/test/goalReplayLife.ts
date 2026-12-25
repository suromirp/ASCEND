// What comes in between on the way to a goal: weeks that are missed without a word, a holiday, an illness, and the calmer
// return after it. Every report is a proposal with Akkoord and is undone once, the way `state/bodyAndLeave.ts` does it.

import type { IllnessKind } from '../models/illness';
import type { LeaveKind, LeavePeriod } from '../models/leave';
import type { PlanChangeProposal, RecentPlanChange } from '../models/planChange';
import { REENTRY_ADVICE, REENTRY_TITLE, REENTRY_WHY, proposeReentry, reentryCatchUpItems, reentryFirstDayItems, reentryNote } from '../engine/body/reentry';
import { planIllnessChange } from '../engine/body/illness';
import { mainGoal } from '../engine/goals/mainGoal';
import { mainGoalIsMountain } from '../engine/forge/muscles/mountainMuscles';
import { effectiveTimeBudget } from '../engine/week/timeBudget';
import { patternDays, type PlanPassContext } from '../engine/planning/planPass';
import { planEndDay } from '../engine/planning/programLayout';
import { previewProposal } from '../engine/planning/proposalPreview';
import { resolveVariantDuration } from '../engine/planning/substitutions';
import { afterGoalWindows } from '../engine/running/afterGoalWindows';
import { raceBlocks } from '../engine/running/raceBlock';
import { planLeaveChange } from '../engine/week/leaveProposal';
import { primePlanningRegisters } from '../state/planningSync';
import { GoalEngineConfigRepo, PlannedSessionsRepo, SettingsRepo } from '../storage/core/database';
import { snapshotWritten, undoPlanChangeNow } from '../storage/history/undoPlanChange';
import type { HorizonChangeInput } from '../storage/planning/horizonPlan';
import { writePlanChange, writePlanSettings, type PlanChangeExtra } from '../storage/week/planChangeWrite';
import { addDays } from '../utils/dates';
import type { Added, Sheet } from './goalReplayKit';
import { compareRows, facts, weekRows } from './goalReplayRows';

/** Days count from the first day of the replay. */
interface Stretch { from: number; days: number }
/** A break of a replay in dates: `off` when nothing at all is trained. */
export interface Break { what: 'silent' | 'ill' | 'away'; kind?: string; start: string; end: string; off: boolean }
export interface Life {
  /** Nothing is trained, nothing is said and the app stays closed. */
  missed?: readonly Stretch[];
  ill?: readonly (Stretch & { kind: IllnessKind })[];
  /** `said`: the day it is entered, a week ahead unless given. */
  away?: readonly (Stretch & { kind: LeaveKind; said?: number })[];
  /** Says yes to the calmer return. */
  calm?: boolean;
}

const within = (s: Stretch, n: number) => n >= s.from && n < s.from + s.days;
export const silentDay = (life: Life | undefined, n: number): boolean => (life?.missed ?? []).some((s) => within(s, n));
/** Not trained on this day: ill in bed or away without training. */
export const missesDay = (life: Life | undefined, n: number): boolean =>
  !!life && [...(life.ill ?? []).filter((i) => i.kind !== 'above_neck'), ...(life.away ?? []).filter((a) => a.kind === 'no_training')].some((s) => within(s, n));

export const breaksOf = (life: Life | undefined, start: string): Break[] => {
  const dates = (s: Stretch) => ({ start: addDays(start, s.from), end: addDays(start, s.from + s.days - 1) });
  return [
    ...(life?.missed ?? []).map((s): Break => ({ what: 'silent', ...dates(s), off: true })),
    ...(life?.ill ?? []).map((s): Break => ({ what: 'ill', kind: s.kind, ...dates(s), off: s.kind !== 'above_neck' })),
    ...(life?.away ?? []).map((s): Break => ({ what: 'away', kind: s.kind, ...dates(s), off: s.kind === 'no_training' })),
  ].sort((a, b) => a.start.localeCompare(b.start));
};

const plan = async () => JSON.stringify((await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id)));

/** Shows the proposal, says Akkoord, undoes it and says Akkoord again. */
async function agree(day: string, proposal: PlanChangeProposal, notes: string[], settings: NonNullable<PlanChangeExtra['settings']>): Promise<Added> {
  await primePlanningRegisters();
  const [before, f, was] = [await weekRows(day), await facts(), await plan()];
  const { moves } = previewProposal(proposal.changes, f.planned, f.templates, undefined, settings.leavePeriods ?? f.settings.leavePeriods, f.program);
  const sheet: Sheet = { notes, lengths: [], near: moves, later: [], counts: '', issue: proposal.issue, consequences: proposal.consequences, conflicts: 0, explanation: proposal.explanation };
  const real = proposal.changes.some((c) => c.action !== 'keep' || c.leave === null || c.plannedMinutes !== undefined);
  const undone: string[] = [];
  let status = 'unchanged';
  if (real) {
    const first = await writePlanChange(proposal, { settings });
    if (first === 'stale') return { before, after: before, sheet, status: 'stale', undone, cards: [] };
    await undoPlanChangeNow({
      id: proposal.id, trigger: proposal.trigger, title: proposal.issue, lines: [], why: '', before: first.before, addedIds: first.addedIds, written: await snapshotWritten(first.before, first.addedIds),
      settingsBefore: { ...('leavePeriods' in settings ? { leavePeriods: f.settings.leavePeriods ?? [] } : { illnessEpisodes: f.settings.illnessEpisodes ?? [] }) }, createdAt: new Date().toISOString(),
    } as RecentPlanChange);
    if (await plan() !== was) undone.push('planned');
    const rows = compareRows(day, before, await weekRows(day));
    if (rows.length > 0) undone.push(`${rows.length} rows differ`);
    status = await writePlanChange(proposal, { settings }) === 'stale' ? 'stale' : 'applied';
  } else await writePlanSettings(settings);
  return { before, after: await weekRows(day), sheet, status, undone, cards: [] };
}

export async function goAway(a: NonNullable<Life['away']>[number], start: string): Promise<Added> {
  const f = await facts();
  await primePlanningRegisters();
  const { settings, goals, milestones, templates, program } = f;
  const today = new Date().toLocaleDateString('sv');
  const config = await GoalEngineConfigRepo.get();
  const period: LeavePeriod = { id: `away-${a.from}`, kind: a.kind, startDate: addDays(start, a.from), endDate: addDays(start, a.from + a.days - 1) };
  const anchor = planEndDay(goals, milestones, today, settings.afterMainGoal, settings);
  const ladder = new Set(milestones.map((m) => m.goalId));
  const mainId = mainGoal(goals, ladder)?.id;
  const restDay = settings.restDay ?? 1;
  let n = 0;
  const change = planLeaveChange({
    mode: 'add', period, existing: settings.leavePeriods ?? [], sessions: f.planned, logs: f.logs, templates, today, goals, mountainGoal: mainGoalIsMountain(goals, ladder),
    context: (periods): PlanPassContext => ({
      today, placeFrom: today, logs: f.logs, templates, program: program ?? null, restDay, goalDay: anchor, leave: periods, newId: () => `away-${a.from}-${n++}`, until: addDays(period.endDate, 21),
      blocks: raceBlocks(goals, mainId, anchor, today, settings), afterGoals: afterGoalWindows(goals, mainId, anchor, today, settings),
      dailyTimeBudget: effectiveTimeBudget(config.availability, settings.restDay), sameDayPairingPreference: config.strategy.sameDayPairingPreference,
      slotDays: patternDays(templates, settings, restDay), minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program ?? null),
      hikingEnabled: true, trekRest: settings.trekLegRest, leaveCrowding: settings.leaveCrowding, leaveAround: settings.leaveAround ?? 'wide', fixedSports: settings.sportHandling ?? null, kindAmounts: null,
    }),
  });
  return agree(today, change.proposal, change.notes, { leavePeriods: change.periodsAfter });
}

export async function reportIll(i: NonNullable<Life['ill']>[number], better: boolean): Promise<Added> {
  const f = await facts();
  const today = new Date().toLocaleDateString('sv');
  const change = planIllnessChange(better ? { action: 'recover' } : { action: 'report', kind: i.kind }, f.settings.illnessEpisodes ?? [], f.planned, f.templates, f.logs, today)!;
  return agree(today, change.proposal, [change.preview], { illnessEpisodes: change.episodesAfter });
}

/** The proposal for a calmer first week, when Vandaag offers it on this day. */
export async function returnOffer(today: string, answered: ReadonlySet<string>): Promise<{ id: string; input: HorizonChangeInput } | undefined> {
  const { settings, goals, milestones, program, planned, logs, templates } = await facts();
  const anchor = planEndDay(goals, milestones, today, settings.afterMainGoal, settings);
  const offer = proposeReentry({
    program, plannedSessions: planned, logs, templates, today, illnessEpisodes: settings.illnessEpisodes, leavePeriods: settings.leavePeriods, choice: REENTRY_ADVICE, weeks: settings.reentryWeeks,
    respondedIds: answered, raceGoals: raceBlocks(goals, mainGoal(goals, new Set(milestones.map((m) => m.goalId)))?.id, anchor, today, settings), forgeLighter: true,
  });
  if (!offer) return undefined;
  const { week, forgeDays, firstDay, catchUp } = offer;
  return {
    id: offer.id,
    input: {
      title: REENTRY_TITLE, why: 'Rustiger instap na een pauze.', explanation: REENTRY_WHY, trigger: 'reentry_planned',
      settings: { reentryWeeks: [...((await SettingsRepo.get()).reentryWeeks ?? []).filter((w) => w.from !== week.from), week] },
      notes: [reentryNote(week, forgeDays, firstDay, catchUp)],
      ...(firstDay || catchUp ? { startItems: [...(firstDay ? reentryFirstDayItems(firstDay) : []), ...(catchUp ? reentryCatchUpItems(catchUp) : [])] } : {}),
    },
  };
}

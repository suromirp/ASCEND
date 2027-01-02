// Moving, dragging and skipping a training, and back to the plan.

import { useCallback } from 'react';
import type { Program } from '../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { TrainingGoal, GoalMilestone } from '../models/goals';
import type { GoalEngineConfig } from '../models/goalEngineConfig';
import { SessionTemplatesRepo, PlannedSessionsRepo, SessionLogsRepo, type AppSettings } from '../storage/core/database';
import {
  proposeMove,
  proposeSkip as proposeSkipEngine,
  proposeBackOnPlan as proposeBackOnPlanEngine,
  skipSession as skipSessionEngine,
  type ScheduleProposal,
} from '../engine/planning/scheduleProposals';
import { catchUpPause, caughtUpMap, qualifiesForCatchUp } from '../engine/week/catchUp';
import { newWeekName } from '../engine/week/weekName';
import { writeCatchUp } from '../storage/week/catchUpApply';
import { weekText } from '../text/week';
import { PlanStoredFollowUpFailed } from '../storage/core/storageError';
import { writeRows } from '../storage/week/planRows';
import { writeSwap } from '../storage/week/weekSwap';
import { writeKindChange } from '../storage/history/kindChange';
import { snapshotWritten } from '../storage/history/undoPlanChange';
import { resolveDropOnTraining } from '../engine/week/dropOnTraining';
import { suggestMoveDates, type MoveContext, type MoveSuggestion } from '../engine/week/moveSuggestions';
import { isHeavySession } from '../engine/body/illness';
import { needsYourLock } from '../engine/week/leave';
import { dayVerdicts, namesClosedDays, type DayVerdict, type DragContext } from '../engine/week/weekDrag';
import { withSwapVerdicts } from '../engine/week/weekSwap';
import { armFlip, disarmFlip } from '../utils/flipDom';
import type { PlanChangeProposal, RecentPlanChange } from '../models/planChange';
import { backOnOwnDayRow, carryYours, movedRow, restoredRow, withTestRestores } from '../engine/running/testMoveRestore';
import { patternDays } from '../engine/planning/planPass';
import { mondayOfWeek, todayISO, addDays, weekdayInTextNL, formatDateNL, formatWeekdayDayMonthNL } from '../utils/dates';
import { makeId } from '../utils/id';
import { planEndDay } from '../engine/planning/programLayout';
import { bumpPlanRevision, planSettled } from './planningSync';
import type { Dispatch, SetStateAction } from 'react';
import { effectiveTimeBudget } from '../engine/week/timeBudget';

export function useMoveActions(deps: {
  program: Program | null;
  plannedSessions: PlannedSession[];
  sessionLogs: SessionLog[];
  trainingGoals: TrainingGoal[];
  goalMilestones: GoalMilestone[];
  goalEngineConfig: GoalEngineConfig;
  settings: AppSettings;
  templates: SessionTemplate[];
  setRecentChange: Dispatch<SetStateAction<RecentPlanChange | null>>;
  refresh: (fromOtherWindow?: boolean) => Promise<void>;
  sessionsForWeek: (weekStartDate: string) => PlannedSession[];
  // The change log: which test was a new attempt (engine/running/testMoveRestore.ts).
  planChangeLog?: PlanChangeProposal[];
  reportStorageError: (err: unknown) => void;
}) {
  const { program, plannedSessions, sessionLogs, trainingGoals, goalMilestones, goalEngineConfig, settings, templates, setRecentChange, refresh, sessionsForWeek, planChangeLog, reportStorageError } = deps;
  const moveSession = useCallback(
    (sessionId: string, targetDate: string): ScheduleProposal => {
      const targetMonday = mondayOfWeek(targetDate);
      // Load across days looks up to 2 days back and ahead, which can cross the calendar week (Monday against the
      // previous Sunday). So the neighbouring weeks are included to keep searchWeeklyPlacement's context complete, even
      // though the candidate dates stay within the week of targetDate.
      const week = sessionsForWeek(targetMonday);
      const previousWeek = sessionsForWeek(addDays(targetMonday, -7));
      const nextWeek = sessionsForWeek(addDays(targetMonday, 7));
      const nearby = [...previousWeek, ...week, ...nextWeek];
      const combined = nearby.some((s) => s.id === sessionId) ? nearby : [...nearby, ...plannedSessions.filter((s) => s.id === sessionId)];
      const proposal = proposeMove(combined, templates, sessionId, targetDate, sessionLogs, program, effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), goalEngineConfig.strategy.sameDayPairingPreference);
      // A new test attempt that moves: what was dropped only for that test comes back in the same proposal, only if the
      // week check finds nothing new by it.
      const today = todayISO();
      const restDay = settings.restDay ?? 1;
      return withTestRestores(proposal, sessionId, {
        sessions: plannedSessions, proposals: planChangeLog ?? [], logs: sessionLogs, templates, today,
        check: {
          logs: sessionLogs, templates, today, restDay, goalDay: planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, { directionStart: settings.directionStart, goalWithoutDate: settings.goalWithoutDate }), program,
          dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
          slotDays: patternDays(templates, settings, restDay), leave: settings.leavePeriods, trekRest: settings.trekLegRest, leaveCrowding: settings.leaveCrowding,
        },
      });
    },
    [sessionsForWeek, plannedSessions, templates, sessionLogs, program, goalEngineConfig, planChangeLog, settings, trainingGoals, goalMilestones],
  );

  // What keeps a day closed or makes it ask, built once for dragging, swapping, suggested days and the date picker.
  // A path that leaves out a field silently leaves that day open.
  const moveContext = useCallback((): MoveContext => {
    const today = todayISO();
    return { leave: settings.leavePeriods, restDay: settings.restDay ?? 1, goalDay: planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, { directionStart: settings.directionStart, goalWithoutDate: settings.goalWithoutDate }), illness: settings.illnessEpisodes };
  }, [settings.leavePeriods, settings.restDay, settings.afterMainGoal, settings.directionStart, settings.goalWithoutDate, settings.illnessEpisodes, trainingGoals, goalMilestones]);

  const suggestMoves = useCallback(
    (sessionId: string, max?: number): MoveSuggestion[] => {
      const session = plannedSessions.find((s) => s.id === sessionId);
      if (!session) return [];
      const monday = mondayOfWeek(session.scheduledDate);
      const nearby = [-7, 0, 7, 14].flatMap((offset) => sessionsForWeek(addDays(monday, offset)));
      const today = todayISO();
      // Never a day the planning keeps free.
      return suggestMoveDates(
        nearby, templates, sessionId, sessionLogs, program,
        effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), goalEngineConfig.strategy.sameDayPairingPreference, today, max,
        moveContext(),
      );
    },
    [plannedSessions, sessionsForWeek, templates, sessionLogs, program, goalEngineConfig, settings.restDay, moveContext],
  );

  // The week of `weekStart` and the weeks around it, with what keeps a day free: for dragging and swapping.
  const dragContextFor = useCallback(
    (weekStart: string): DragContext => {
      const today = todayISO();
      const monday = mondayOfWeek(weekStart);
      const nearby = [-7, 0, 7].flatMap((offset) => sessionsForWeek(addDays(monday, offset)));
      return {
        sessions: nearby, templates, logs: sessionLogs, program,
        dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference, asOf: today,
        move: moveContext(),
      };
    },
    [sessionsForWeek, templates, sessionLogs, program, goalEngineConfig, settings.restDay, moveContext],
  );

  // A day with exactly one training that may move becomes swap (engine/week/weekSwap.ts#withSwapVerdicts), unless
  // "Loslaten op een training" says Samen.
  const dropOnTraining = resolveDropOnTraining(settings);
  const dragVerdicts = useCallback(
    (sessionId: string, weekStart: string): DayVerdict[] => {
      const ctx = dragContextFor(weekStart);
      const verdicts = dayVerdicts(ctx, sessionId, mondayOfWeek(weekStart));
      return namesClosedDays(dropOnTraining === 'swap' ? withSwapVerdicts(ctx, sessionId, verdicts) : verdicts);
    },
    [dragContextFor, dropOnTraining],
  );

  // proposeSkipEngine represents a skip as a same-date change: applied as a skip, never as a no-op move. Every move
  // or skip you confirm can be undone at once: the touched rows are snapshotted into recentChange. Moving a session
  // back to its own day makes it plainly planned again.
  // A step that fails after a finished write is no failed move: the notice says it is saved.
  const savedBut = useCallback((err: unknown) => reportStorageError(new PlanStoredFollowUpFailed(err)), [reportStorageError]);
  const reread = useCallback(() => refresh().catch(savedBut), [refresh, savedBut]);

  const applyProposal = useCallback(
    async (proposal: ScheduleProposal) => {
      armFlip();
      await planSettled();
      const stored = await PlannedSessionsRepo.getAll();
      const before: PlannedSession[] = [];
      const lines: string[] = [];
      const day = (iso: string) => `${weekdayInTextNL(iso)} ${formatDateNL(iso)}`;
      const movedLine = (c: ScheduleProposal['changes'][number]) => weekText.moved.line(formatWeekdayDayMonthNL(c.fromDate), formatWeekdayDayMonthNL(c.toDate), newWeekName(c.fromDate, c.toDate, todayISO()), proposal.changes.length > 1 ? c.templateName : undefined);
      // Your own move or skip is yours and the automatic planning leaves it; back on its own day it is the plan's again.
      const lock = { by: 'user' as const, at: new Date().toISOString() };
      const catchUpTemplates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
      const heavy = (id: string) => { const t = catchUpTemplates.get(id); return !!t && isHeavySession(t); };
      // Swap: both rows at once, or neither (storage/week/weekSwap.ts).
      if (proposal.swap && proposal.changes.length === 2) {
        const [ca, cb] = proposal.changes;
        let written: Awaited<ReturnType<typeof writeSwap>>;
        try {
          written = await writeSwap({ aId: ca.sessionId, aFrom: ca.fromDate, bId: cb.sessionId, bFrom: cb.fromDate }, lock, heavy);
        } catch (err) {
          // Nothing written, so nothing may animate; the caller reports it. The screen rereads storage to show what is there.
          disarmFlip();
          await refresh();
          throw err;
        }
        setRecentChange({
          id: makeId('usermove'),
          trigger: 'session_moved',
          title: `${ca.templateName} en ${cb.templateName} geruild`,
          lines: proposal.changes.map((c) => `${c.templateName}: ${day(c.fromDate)} → ${day(c.toDate)}`),
          why: '',
          before: written.before,
          swapAfter: written.after,
          addedIds: [],
          createdAt: new Date().toISOString(),
        });
        bumpPlanRevision();
        await reread();
        return;
      }
      // Catch-up: a missed training moving to today or later. The old row stays on its day, skipped, and a new row
      // appears on the chosen day.
      const loggedIds = new Set((await SessionLogsRepo.getAll()).map((l) => l.plannedSessionId));
      const caughtUp = caughtUpMap(stored);
      // The same pause as Week and the sheet: what lapsed through illness, a period or the taper is not caught up, not
      // even through a proposal that passes here.
      const pause = catchUpPause({ leave: settings.leavePeriods, illness: settings.illnessEpisodes, sessions: stored, templates: catchUpTemplates, programStart: program?.startDate, merge: { loggedIds, today: todayISO() } });
      const addedIds: string[] = [];
      let caughtUpCount = 0;
      // Collected and written at once, so a write that fails halfway leaves no half plan.
      const writes: PlannedSession[] = [];
      for (const change of proposal.changes) {
        const session = stored.find((s) => s.id === change.sessionId);
        // A row that is gone since the proposal was made: say so and write nothing.
        if (!session) throw new Error(weekText.gone);
        before.push(session);
        const template = catchUpTemplates.get(session.templateId);
        if (template && qualifiesForCatchUp(session, template, change, { logged: loggedIds.has(session.id), today: todayISO(), caughtUp: caughtUp.has(session.id), pause })) {
          const added = await writeCatchUp(session, change.toDate, lock, makeId('planned'), (rows) => writes.push(...rows));
          addedIds.push(added.id);
          caughtUpCount++;
          lines.push(movedLine(change));
          continue;
        }
        if (change.restore) {
          // "Toch doen": your own choice, so it stays yours against the automatic planning.
          writes.push(restoredRow(session, change.toDate, lock));
          lines.push(`${change.templateName} op ${day(change.toDate)} staat weer op de planning`);
        } else if (change.toDate === change.fromDate) {
          writes.push({ ...skipSessionEngine(session), lock: carryYours(session, lock) });
          lines.push(`${change.templateName} op ${day(change.fromDate)} overgeslagen`);
        } else if (change.toDate === session.movedFromDate) {
          writes.push(backOnOwnDayRow(session, change.toDate, needsYourLock(change.toDate, heavy(session.templateId)) ? lock : undefined));
          lines.push(`${change.templateName}: terug naar ${day(change.toDate)}`);
        } else {
          writes.push(movedRow(session, change.toDate, lock, change.fromDate));
          lines.push(movedLine(change));
        }
      }
      await writeRows(writes);
      if (before.length > 0) {
        const restored = proposal.changes[0]?.restore === true;
        const skipped = !restored && caughtUpCount === 0 && proposal.changes.every((c) => c.toDate === c.fromDate);
        const first = proposal.changes[0]?.templateName ?? 'Sessie';
        // Without the snapshot there is no safe undo, so then no change notice either.
        try {
          const written = await snapshotWritten(before, addedIds);
          setRecentChange({
            id: makeId('usermove'),
            trigger: skipped ? 'session_skipped' : 'session_moved',
            title: restored ? `${first} staat weer op de planning` : caughtUpCount > 0 ? weekText.moved.title(first) : skipped ? `${first} overgeslagen` : proposal.changes.length === 1 ? `${first} verplaatst` : 'Sessies verplaatst',
            lines,
            why: proposal.changes.length > 1 ? proposal.reason : '',
            before,
            addedIds,
            written,
            createdAt: new Date().toISOString(),
          });
        } catch (err) {
          savedBut(err);
        }
      }
      bumpPlanRevision();
      await reread();
    },
    [refresh, reread, savedBut, setRecentChange, settings.leavePeriods, settings.illnessEpisodes, program?.startDate],
  );

  const proposeSkip = useCallback(
    (sessionId: string): ScheduleProposal => {
      const session = plannedSessions.find((s) => s.id === sessionId);
      if (!session) return { changes: [], reason: 'Sessie niet gevonden.', resolved: false };
      return proposeSkipEngine(session, templates);
    },
    [plannedSessions, templates],
  );

  // Change of kind: your choice, so at once, with "Ongedaan maken" in the notice; the sheet asks about a clash
  // first. `to` 'plan' is back to the plan. If it fails nothing else changed and the caller says so.
  const changeKind = useCallback(
    async (sessionId: string, to: string | 'plan'): Promise<void> => {
      const session = plannedSessions.find((s) => s.id === sessionId);
      if (!session) throw new Error('Sessie niet gevonden.');
      armFlip();
      await planSettled();
      const name = (id: string) => templates.find((t) => t.id === id)?.name ?? 'Training';
      let written: Awaited<ReturnType<typeof writeKindChange>>;
      try {
        written = await writeKindChange({ id: session.id, fromTemplateId: session.templateId, date: session.scheduledDate, to }, { by: 'user', at: new Date().toISOString() });
      } catch (err) {
        disarmFlip();
        await refresh();
        throw err;
      }
      const day = `${weekdayInTextNL(session.scheduledDate)} ${formatDateNL(session.scheduledDate)}`;
      const toName = name(written.after.templateId);
      setRecentChange({
        id: makeId('userkind'),
        trigger: 'session_moved',
        title: to === 'plan' ? `${toName} staat weer op het plan` : `${toName} in plaats van ${name(session.templateId).toLowerCase()}`,
        lines: [`${day}: ${name(session.templateId)} → ${toName}`],
        why: '',
        before: [written.before],
        kindAfter: written.after,
        addedIds: [],
        createdAt: new Date().toISOString(),
      });
      bumpPlanRevision();
      await reread();
    },
    [plannedSessions, templates, refresh, reread, setRecentChange],
  );

  const proposeBackOnPlan = useCallback(
    (sessionId: string): ScheduleProposal => {
      const session = plannedSessions.find((s) => s.id === sessionId);
      if (!session) return { changes: [], reason: 'Sessie niet gevonden.', resolved: false };
      const monday = mondayOfWeek(session.scheduledDate);
      // The neighbouring weeks too, as for a move: the 48 hours cross the week's edge.
      const nearby = [-7, 0, 7].flatMap((offset) => sessionsForWeek(addDays(monday, offset)));
      const combined = nearby.some((s) => s.id === sessionId) ? nearby : [...nearby, session];
      return proposeBackOnPlanEngine(combined, templates, sessionId, sessionLogs, program, effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), goalEngineConfig.strategy.sameDayPairingPreference, todayISO());
    },
    [plannedSessions, sessionsForWeek, templates, sessionLogs, program, goalEngineConfig, settings.restDay],
  );

  return { moveSession, suggestMoves, moveContext, dragContextFor, dragVerdicts, applyProposal, proposeSkip, proposeBackOnPlan, changeKind };
}

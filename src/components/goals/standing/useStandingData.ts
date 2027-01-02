import { useCallback, useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { useEasyPace } from '../../../state/useEasyPace';
import { useKeyFocus } from '../../core/useKeyFocus';
import { useLegFatigueInputs } from '../../body/useLegFatigueInputs';
import { heartRateByDay } from '../../../engine/body/heartAnchors';
import type { HikeDay } from '../../../engine/running/climbPace';
import { indexChecks } from '../../../engine/planning/learning';
import { resolveIntensityCounting } from '../../../engine/settings/intensitySettings';
import { resolveEasyJudge } from '../../../engine/running/easyRunVerdict';
import { freshnessCurve, intensityMix, legCalendar, loadVersusBefore, weeklyDescent, weeklyLoad } from '../../../engine/goals/standing';
import { recentAdherence } from '../../../engine/route/onCourse';
import { buildRhythm, loadVerdict } from '../../../engine/goals/standingRhythm';
import { buildWeekReview } from '../../../engine/week/weekReview';
import { plannedByIdOf } from '../../../engine/history/logDay';
import { fatigueWord, legFatigueOn } from '../../../engine/body/legFatigue';
import { restWeekState } from '../../../engine/week/restWeek';
import { withoutReturnWeeks } from '../../../engine/history/durationLearning';
import { computeCurrentStreak } from '../../../engine/history/streak';
import { leftOutOfCount } from '../../../engine/week/weekLogs';
import { raceDatesOf } from '../../../engine/goals/raceWindow';
import { goalTiming, typicalDayValue } from '../../../engine/goals/goalRoute';
import { mainGoal, planPassed } from '../../../engine/goals/mainGoal';
import { mondayOfWeek } from '../../../utils/dates';
import { calibrationView } from '../../../engine/route/calibrationTrek';

/**
 * Everything "Je stand" and its screens read, in one place, so that a line and the screen behind it always show the
 * same number.
 */
export function useStandingData() {
  const { program, plannedSessions, sessionLogs, templates, templateById, settings, planChangeLog, trainingGoals, goalMilestones, openDraftId, injuryNotes } = useAppData();
  const keyFocus = useKeyFocus();
  // "Je stand" shows your own leg factor (legIndexLearning.ts).
  const inputs = useLegFatigueInputs({ shown: true });
  const today = inputs.today;
  const easyPace = useEasyPace();

  const curve = useMemo(() => freshnessCurve(inputs), [inputs]);
  const calendar = useMemo(() => legCalendar(inputs), [inputs]);
  const legNow = useMemo(() => legFatigueOn(today, inputs), [today, inputs]);
  const namedRestWeek = useCallback((monday: string) => {
    if (!program) return false;
    const state = restWeekState(program, monday, sessionLogs, today);
    return state.isRestWeek && !state.skipped;
  }, [program, sessionLogs, today]);
  const weeks = useMemo(
    () => weeklyLoad({
      logs: sessionLogs, plannedSessions, templates, today, minutesOf: inputs.minutesOf, easyPace,
      usualLogs: withoutReturnWeeks(sessionLogs, settings.reentryWeeks),
      isRestWeek: (monday) => namedRestWeek(monday),
    }),
    [sessionLogs, plannedSessions, templates, today, inputs.minutesOf, easyPace, namedRestWeek, settings.reentryWeeks],
  );
  const counting = resolveIntensityCounting(settings);
  const { easyJudgeMargin, easyJudgeFeel, easyJudgeDrift } = settings;
  const judge = useMemo(() => resolveEasyJudge({ easyJudgeMargin, easyJudgeFeel, easyJudgeDrift }), [easyJudgeMargin, easyJudgeFeel, easyJudgeDrift]);
  const { heartRate, heartRateHistory, zoneAnswers } = settings;
  const hrByDay = useMemo(() => heartRateByDay({ heartRate, heartRateHistory, zoneAnswers }), [heartRate, heartRateHistory, zoneAnswers]);
  const mix = useMemo(() => intensityMix(sessionLogs, templates, today, hrByDay, 28, counting, judge), [sessionLogs, templates, today, hrByDay, counting, judge]);
  const descent = useMemo(() => weeklyDescent(sessionLogs, today), [sessionLogs, today]);
  const calibration = useMemo(() => calibrationView(sessionLogs, settings.morningCheckIns, today), [sessionLogs, settings.morningCheckIns, today]);
  const checks = useMemo(() => indexChecks(sessionLogs, templates, inputs.bodyKg), [sessionLogs, templates, inputs.bodyKg]);

  // Not an archived goal, as on Ascend.
  const primaryGoal = mainGoal(trainingGoals, goalMilestones, 'live');
  const routeDescent = primaryGoal ? typicalDayValue(primaryGoal.requirements, 'elevationLoss')?.value.amount : undefined;
  // An ordinary day of your main goal, for the time range at your own climbing pace.
  const goalDay = useMemo((): HikeDay | undefined => {
    const dist = primaryGoal ? typicalDayValue(primaryGoal.requirements, 'distance')?.value : undefined;
    const up = primaryGoal ? typicalDayValue(primaryGoal.requirements, 'elevationGain')?.value.amount : undefined;
    // Without up and down a climbing pace says nothing about that day.
    if (!primaryGoal || dist?.unit !== 'km' || up === undefined || routeDescent === undefined) return undefined;
    return { km: dist.amount, up, down: routeDescent };
  }, [primaryGoal, routeDescent]);
  const goalPack = primaryGoal?.requirements.find((r) => r.kind === 'packWeight')?.target?.amount;

  // The same count as the coach on Ascend: the last four finished weeks, in which a skipped session counts as not
  // done.
  const adherence = useMemo(
    () => recentAdherence({ today, program, plannedSessions, logs: sessionLogs, templates, planChangeLog, illnessEpisodes: settings.illnessEpisodes, leavePeriods: settings.leavePeriods, openDraft: openDraftId, keyFocus }),
    [today, program, plannedSessions, sessionLogs, templates, planChangeLog, settings.illnessEpisodes, settings.leavePeriods, openDraftId, keyFocus],
  );
  const thisWeek = useMemo(() => {
    const planned = plannedSessions.filter((s) => !s.fixed);
    return buildWeekReview({ plannedById: plannedByIdOf(planned), weekStart: mondayOfWeek(today), plannedSessions: planned, logs: sessionLogs, templates, program, planChangeLog, asOf: today, illnessEpisodes: settings.illnessEpisodes, leavePeriods: settings.leavePeriods, openDraft: openDraftId, heartRate: hrByDay, intensityCounting: counting, keyFocus, injuries: injuryNotes });
  }, [today, program, plannedSessions, sessionLogs, templates, planChangeLog, settings.illnessEpisodes, settings.leavePeriods, hrByDay, counting, keyFocus, openDraftId, injuryNotes]);
  const streak = useMemo(
    () => computeCurrentStreak(plannedSessions, sessionLogs, { templateById, programStart: program?.startDate, illnessEpisodes: settings.illnessEpisodes, leftOut: leftOutOfCount(plannedSessions, planChangeLog, settings.illnessEpisodes, today, program?.startDate, { periods: settings.leavePeriods, templates: templateById, loggedIds: new Set(sessionLogs.map((l) => l.plannedSessionId)), races: raceDatesOf(plannedSessions, templateById), openDraft: openDraftId }) }),
    [plannedSessions, sessionLogs, templateById, program?.startDate, settings.illnessEpisodes, settings.leavePeriods, planChangeLog, today, openDraftId],
  );
  const rhythm = useMemo(() => buildRhythm({ adherence, thisWeek, streak }), [adherence, thisWeek, streak]);
  // The main goal is behind you, so nothing is planned any more (programLayout.ts#planEndDay).
  const mainState = primaryGoal?.status === 'active' && !planPassed(primaryGoal) ? goalTiming(primaryGoal, today).state : undefined;
  const mainPast = mainState === 'past' && settings.afterMainGoal !== 'maintain';
  const restWeek = program ? restWeekState(program, mondayOfWeek(today), sessionLogs, today) : undefined;

  const load = useMemo(() => loadVerdict(weeks), [weeks]);
  // For the amber dot: the same ratio as "Stand en morgen" on Vandaag (standingPage.ts#standingWarnings).
  const jump = useMemo(() => loadVersusBefore(weeks), [weeks]);
  const leg = fatigueWord(legNow.index);

  return {
    today, inputs, program, curve, calendar, legNow, leg, weeks, mix, descent, checks, routeDescent, goalDay, goalPack, calibration,
    adherence, rhythm, mainPast, restWeek, load, jump, empty: sessionLogs.length === 0,
  };
}

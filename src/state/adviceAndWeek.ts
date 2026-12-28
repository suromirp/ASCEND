// Advice, weather, widget, week notice, drag and swap, and the proposal after what influenced you.

import { judgmentOptions, pacesFromLogs } from '../engine/running/testJudgment';
import { kindAsks } from '../engine/week/kindAsks';
import { mergeInputsOf } from '../engine/history/mergeProposal';
import { mayPropose } from '../engine/week/dayRules';
import { resolveReentry } from '../engine/body/reentry';
import { strengthTrainingOn } from '../engine/forge/program/strengthTraining';
import { resolveStrengthSettings } from '../engine/forge/program/strengthSettings/strengthSettings';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getTrainingPlaces, onTrainingPlaceChange, peekTrainingPlaces } from '../storage/route/trainingPlace';
import { resolveGrowthChoice } from '../data/goalGrowth';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { Program } from '../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { TrainingGoal, GoalMilestone } from '../models/goals';
import type { InjuryNote } from '../models/injury';
import type { GoalEngineConfig } from '../models/goalEngineConfig';
import type { AppSettings } from '../storage/core/database';
import { tentPackProposal } from '../engine/goals/gr5Profile';
import type { ResolvedMissedMemory } from '../engine/week/missedTraining';
import { legsCloseAfterMove, newConcernLines, type DragContext, type MoveDecision } from '../engine/week/weekDrag';
import { checkSwap, decideSwap, legsCloseAfterSwap, swapOptions, type SwapOption } from '../engine/week/weekSwap';
import { computeAdvice, retryTestRows, type Advice } from '../engine/today/adviceEngine';
import { resolveLegEase } from '../engine/settings/legEaseSettings';
import { influenceMove, influenceMoveCause } from '../engine/planning/influenceProposal';
import { useWeatherForecast } from './useWeather';
import { useFollowLocation } from './useFollowLocation';
import { widgetSummary } from '../engine/today/widgetSummary';
import { writeWidgetSummary } from '../integrations/widgetBridge';
import type { PlanChangeProposal } from '../models/planChange';
import type { GoalOverview } from '../engine/goals/goalOverview';
import { mondayOfWeek, todayISO } from '../utils/dates';
import { resolveVariantDuration } from '../engine/planning/substitutions';
import { patternDays } from '../engine/planning/planPass';
import { markKept, resolveWeekAfterChoice } from '../engine/week/weekKept';
import { adviceSessionIds, weekNotice, weekNoticeConcerns, type WeekNotice } from '../engine/week/weekFixProposal';
import { declinedRules, learnFromDeclines, type StoredResponse } from '../engine/planning/learning';
import { oneAnswerPerDay } from '../engine/today/oneAnswerPerDay';
import { restDayRhythmAdvice } from '../engine/week/restDayAdvice';
import type { RestDayPlan } from '../engine/week/restDayProposal';
import { planEndDay } from '../engine/planning/programLayout';
import { planDirection } from '../engine/goals/direction';
import { asksWavesAgain, mountainStillPlanned, noGoalWavesAdvice } from '../engine/goals/noGoalWaves';
import { closingSilencesWaves, openGoalName } from '../engine/goals/goalClosing';
import { closingRecoveries } from '../engine/goals/goalClosingState';
import { planUpdateAdvice, raceCard } from '../engine/planning/planUpdateOffer';
import { beginnerLadderAdvice } from '../engine/forge/program/beginnerLadderOffer';
import { acceptedLeadIn, resolveRaceLeadInMode } from '../engine/running/raceLeadIn';
import { raceForTest } from '../engine/today/adviceTestDue';
import { racesAhead } from '../engine/running/raceBuildUpOffer';
import { oneRaceQuestion, raceLeadInAdvice } from '../engine/running/raceLeadInOffer';
import { steadyDays } from '../engine/running/steadyRuns';
import { rankFocusGaps } from '../engine/history/extraRun';
import { fixedRaceDays } from '../engine/running/fixedRaceRows';
import { raceBlocks, blockDays } from '../engine/running/raceBlock';
import { afterGoalWindows } from '../engine/running/afterGoalWindows';
import { needsWeather, showWeatherSwap } from '../engine/settings/overviewSettings';
import { mainGoal } from '../engine/goals/mainGoal';
import { plansHikes } from '../engine/forge/muscles/mountainMuscles';
import { keyFocusOf } from '../engine/planning/keySession';
import { answeredDays, descentClockContext } from '../engine/route/descentClock';
import { calibrationContext } from '../engine/route/calibrationTrek';
import { fullWeekConcern, fullWeekFollowed, fullWeekId, resolveFullWeekAsk } from '../engine/week/fullWeek';
import { withPlainConcern } from '../engine/week/weekConcerns';
import { effectiveTimeBudget } from '../engine/week/timeBudget';
import { ignoredNightDates, judgmentsInUse } from '../engine/body/shortNight';
import { resolveSleepNeed, sleepPattern, sleepPatternOn, sleepProposalsOn } from '../engine/body/sleepPattern';
import { sleepAdviceQuiet } from '../engine/today/adviceSleep';
import { placementStartDate, resolveEveningBefore } from '../engine/today/eveningBefore';
import { planWeekFloor, resolveWeekFloor } from '../engine/week/weekFloor';
import { useRecoveryMetrics } from './useRecoveryMetrics';

export function useAdviceAndWeek(deps: {
  loading: boolean;
  program: Program | null;
  plannedSessions: PlannedSession[];
  sessionLogs: SessionLog[];
  trainingGoals: TrainingGoal[];
  goalMilestones: GoalMilestone[];
  injuryNotes: InjuryNote[];
  goalEngineConfig: GoalEngineConfig;
  settings: AppSettings;
  templates: SessionTemplate[];
  strengthProgramStrategies: StrengthProgramStrategy[];
  planChangeLog: PlanChangeProposal[];
  adviceResponses: Record<string, StoredResponse>;
  missedMemory: ResolvedMissedMemory | null;
  openDraftId: string | undefined;
  plannerAdvice: Advice | null;
  templateById: Map<string, SessionTemplate>;
  goalOverviews: GoalOverview[];
  dragContextFor: (weekStart: string) => DragContext;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  // The proposal for another rest day (state/bodyAndLeave.ts#planRestDay), for the advice from your rhythm.
  planRestDay: (restDay: number) => RestDayPlan;
}) {
  const { loading, program, plannedSessions, sessionLogs, trainingGoals, goalMilestones, injuryNotes, goalEngineConfig, settings, templates, strengthProgramStrategies, planChangeLog, adviceResponses, missedMemory, openDraftId, plannerAdvice, templateById, goalOverviews, dragContextFor, updateSettings, planRestDay } = deps;
  // What the extra training of the week is chosen from.
  const extraSessionContext = useMemo(() => {
    const today = todayISO();
    const anchor = planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, { directionStart: settings.directionStart, goalWithoutDate: settings.goalWithoutDate });
    const ladder = new Set(goalMilestones.map((m) => m.goalId));
    const mainGoalId = mainGoal(trainingGoals, ladder)?.id;
    return {
      gaps: rankFocusGaps(goalOverviews),
      races: raceBlocks(trainingGoals, mainGoalId, anchor, today),
      ambition: settings.ambition,
      anchor,
      restDay: settings.restDay,
      planChangeLog,
      leave: settings.leavePeriods,
      mountain: plansHikes(trainingGoals, ladder, { goalWithoutDate: settings.goalWithoutDate }),
    };
  }, [trainingGoals, goalMilestones, goalOverviews, settings.ambition, settings.restDay, settings.leavePeriods, settings.afterMainGoal, settings.directionStart, settings.goalWithoutDate, planChangeLog]);

  const weather = useWeatherForecast(settings.homeLocation, !loading && needsWeather(settings.overviews));
  useFollowLocation(settings, updateSettings, !loading);

  // The Android home screen widget: refreshed after every planning change and on return to the app.
  // Does nothing on the web.
  useEffect(() => {
    if (loading) return;
    const write = () =>
      writeWidgetSummary(widgetSummary({ today: todayISO(), sessions: plannedSessions, logs: sessionLogs, templateById, program, leavePeriods: settings.leavePeriods, illnessEpisodes: settings.illnessEpisodes }));
    write();
    const onVisible = () => {
      if (document.visibilityState === 'visible') write();
    };
    document.addEventListener('visibilitychange', onVisible);
    // If the app stays open past midnight, the day of the summary is stale.
    let timer: number | undefined;
    const arm = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
      timer = window.setTimeout(() => {
        write();
        arm();
      }, Math.max(1000, next.getTime() - now.getTime()));
    };
    arm();
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearTimeout(timer);
    };
  }, [loading, plannedSessions, sessionLogs, templateById, program, settings.leavePeriods, settings.illnessEpisodes]);

  // An existing plan without a goal gets neutral waves only after Akkoord.
  const wavesOffer = useMemo(
    () => noGoalWavesAdvice(planDirection(
      { direction: settings.direction, directionStart: settings.directionStart, noGoalWaves: settings.noGoalWaves, goalWithoutDate: settings.goalWithoutDate },
      trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), todayISO(),
      planEndDay(trainingGoals, goalMilestones, todayISO(), settings.afterMainGoal, { directionStart: settings.directionStart, goalWithoutDate: settings.goalWithoutDate }), program,
    ), {
      // The text follows what is really in the plan, and stays silent while a goal waits to be closed or recovery runs
      // (engine/goals/goalClosing.ts#closingSilencesWaves).
      mountain: mountainStillPlanned(plannedSessions, templateById, todayISO()),
      quiet: closingSilencesWaves(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), todayISO()),
      openGoal: openGoalName(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), todayISO()),
    }),
    [settings.direction, settings.directionStart, settings.noGoalWaves, settings.goalWithoutDate, settings.afterMainGoal, trainingGoals, goalMilestones, program, plannedSessions, templateById],
  );
  // The "Waar train je?" choice per training. Linking comes first; catch-up reads it too.
  const [places, setPlaces] = useState(peekTrainingPlaces);
  useEffect(() => {
    let live = true;
    void getTrainingPlaces().then((found) => {
      if (live) setPlaces(peekTrainingPlaces() ?? found);
    });
    const off = onTrainingPlaceChange(() => setPlaces(peekTrainingPlaces()));
    return () => {
      live = false;
      off();
    };
  }, []);
  // A rest day from your own rhythm of eight weeks: the rest day proposal, with Akkoord.
  const rhythmOffer = useMemo(() => {
    const today = todayISO();
    return restDayRhythmAdvice({
      on: settings.restDayRhythm !== false, today, restDay: settings.restDay ?? 1, logs: sessionLogs, sessions: plannedSessions, templates,
      leave: settings.leavePeriods, illnessEpisodes: settings.illnessEpisodes, weekendBlock: settings.weekendBlock !== false,
      quiet: (settings.reentryWeeks ?? []).some((w) => w.from <= today && today <= w.until),
      responded: (id) => !!adviceResponses[id],
      plan: planRestDay,
    });
    // The week check behind the proposal reads the chosen way of training itself (scheduler.ts#freshnessAt).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.restDayRhythm, settings.restDay, settings.leavePeriods, settings.illnessEpisodes, settings.weekendBlock, settings.reentryWeeks, sessionLogs, plannedSessions, templates, adviceResponses, planRestDay, places]);
  // A running beginner start gets the very light ladder only after Akkoord.
  const ladderOffer = useMemo(
    () => beginnerLadderAdvice({ settings: { beginnerBuild: settings.beginnerBuild, beginnerLadder: settings.beginnerLadder, directionStart: settings.directionStart }, program, today: todayISO(), responded: (id) => !!adviceResponses[id] }),
    [settings.beginnerBuild, settings.beginnerLadder, settings.directionStart, program, adviceResponses],
  );
  // A plan from before a rule of the planning gets it only after Akkoord.
  const updateFacts = useMemo(
    () => ({ settings, goals: trainingGoals, milestones: goalMilestones, logs: sessionLogs, templates, program, planned: plannedSessions, strategies: strengthProgramStrategies, today: todayISO(), responded: (id: string) => !!adviceResponses[id] }),
    [settings, trainingGoals, goalMilestones, sessionLogs, templates, program, plannedSessions, strengthProgramStrategies, adviceResponses],
  );
  const planUpdates = useMemo(() => planUpdateAdvice(updateFacts), [updateFacts]);
  // A running race with a target time that steers the plan gets the lead-in to the block only after Akkoord.
  const addsRun = planUpdates.some((a) => a.planUpdate === 'run');
  const preparation = useMemo(() => {
    // Nothing to build on while you are ill: it comes once you are better.
    const today = todayISO();
    if (!mayPropose(today, settings.illnessEpisodes)) return [];
    // First the days you run, then the preparation that is laid over them.
    if (addsRun) return [];
    const anchor = planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, { directionStart: settings.directionStart, goalWithoutDate: settings.goalWithoutDate });
    const mainGoalId = mainGoal(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)))?.id;
    return raceLeadInAdvice({
      blocks: raceBlocks(trainingGoals, mainGoalId, anchor, today, { raceBuildUp: settings.raceBuildUp, calmGoalDays: settings.calmGoalDays }), anchor, today, mode: resolveRaceLeadInMode(settings.raceLeadInMode),
      register: acceptedLeadIn(settings.raceLeadIn, trainingGoals, today), planned: plannedSessions, templates, after: afterGoalWindows(trainingGoals, mainGoalId, anchor, today, settings), responded: (id) => adviceResponses[id]?.response === 'declined',
      days: steadyDays({ settings, logs: sessionLogs, program, config: goalEngineConfig }),
    });
  }, [trainingGoals, goalMilestones, settings, sessionLogs, program, goalEngineConfig, plannedSessions, templates, adviceResponses, addsRun]);
  // One question per race: the build-up around your races goes into the preparation.
  const { updates: updateOffer, leadIn: leadInOffer } = useMemo(() => oneRaceQuestion({
    updates: planUpdates, leadIn: preparation, ill: !mayPropose(todayISO(), settings.illnessEpisodes), races: racesAhead(updateFacts).length,
    buildUp: () => raceCard(updateFacts).find((a) => !updateFacts.responded(a.id)),
  }), [planUpdates, preparation, updateFacts, settings.illnessEpisodes]);
  const easyPace = useMemo(() => pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces?.easy, [sessionLogs, settings, templates]);
  const answeredAdviceIds = useMemo(() => new Set(Object.keys(adviceResponses)), [adviceResponses]);
  // Without the ones another card asked in the same question.
  const answeredApartIds = useMemo(() => new Set(Object.keys(adviceResponses).filter((id) => !adviceResponses[id].with)), [adviceResponses]);
  const declinedAdviceIds = useMemo(() => new Set(Object.keys(adviceResponses).filter((id) => adviceResponses[id].response === 'declined')), [adviceResponses]);
  const adviceSlotDays = useMemo(
    () => patternDays(templates, { enabledSports: settings.enabledSports, sportFrequency: settings.sportFrequency, weekShape: settings.weekShape }, settings.restDay ?? 1),
    [templates, settings.enabledSports, settings.sportFrequency, settings.weekShape, settings.restDay],
  );
  // From this time on nothing new is placed on today.
  const eveningTime = resolveEveningBefore(settings).time;
  // Two weeks of sleep, for the proposal after a short stretch (engine/today/adviceSleep.ts).
  const metrics = useRecoveryMetrics();
  const sleepNow = useMemo(() => {
    if (!sleepPatternOn(settings) || !sleepProposalsOn(settings) || metrics.length === 0) return undefined;
    const today = todayISO();
    const pattern = sleepPattern({ metrics, today, ignored: ignoredNightDates(judgmentsInUse(settings), metrics), needMinutes: resolveSleepNeed(settings.sleepNeedMinutes) });
    return { pattern, quiet: sleepAdviceQuiet(adviceResponses, today) };
  }, [metrics, settings, adviceResponses]);
  const advice = useMemo(
    // Proposals you kept turning down come last. Two proposals for the same day or training: one stays, the other
    // waits on it (engine/today/oneAnswerPerDay.ts).
    () => oneAnswerPerDay(learnFromDeclines([
      ...(plannerAdvice && !adviceResponses[plannerAdvice.id] ? [plannerAdvice] : []),
      // An existing plan without a goal gets neutral waves only after Akkoord.
      ...wavesOffer.filter((a) => asksWavesAgain(adviceResponses[a.id])),
      // A running beginner start gets the ladder only after Akkoord; "Liever niet" does not come back.
      ...ladderOffer,
      ...updateOffer,
      ...leadInOffer,
      ...rhythmOffer,
      ...computeAdvice({
        logs: sessionLogs,
        plannedSessions,
        templates,
        injuries: injuryNotes,
        program,
        dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay),
        sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
        enabledSports: settings.enabledSports,
        respondedIds: new Set(Object.keys(adviceResponses)),
        asOf: todayISO(),
        illnessEpisodes: settings.illnessEpisodes,
        checkIns: settings.morningCheckIns,
        legEase: resolveLegEase({ legEase: settings.legEase }),
        testJudgments: settings.testJudgments,
        askDoubtTest: settings.askDoubtTest !== false,
        proposeTargetTime: settings.proposeTargetTime === true,
        goalGrowth: resolveGrowthChoice(settings.goalGrowth),
        newTestOnStops: settings.newTestOnStops !== false,
        // First the answer on the preparation or the build-up, because both change the same runs.
        testRace: settings.testWhenOld !== false && leadInOffer.length === 0 && !addsRun && ladderOffer.length === 0 ? raceForTest(trainingGoals, todayISO()) : undefined,
        testThreshold: settings.testWhenOld !== false && leadInOffer.length === 0 && !addsRun && ladderOffer.length === 0
          ? { heartRate: settings.heartRate, heartRateHistory: settings.heartRateHistory, zoneAnswers: settings.zoneAnswers, illnessEpisodes: settings.illnessEpisodes, lthrFactor: settings.lthrFactor, noStrapTest: settings.noStrapTest, strapWorn: settings.strapWorn }
          : undefined,
        restDay: settings.restDay ?? 1,
        // The days of your week pattern as the week check in Week reads them: catch-up needs the same check.
        slotDays: adviceSlotDays,
        restDayBack: settings.restDayBack !== false,
        weekFixProposal: settings.weekFixProposal !== false,
        fullWeekAsk: resolveFullWeekAsk(settings.fullWeekAsk),
        descentClock: descentClockContext(settings.descentClock, trainingGoals, goalMilestones, settings.leavePeriods, todayISO()),
        places,
        calibration: calibrationContext(settings.calibrationHike, trainingGoals, goalMilestones, settings.leavePeriods, todayISO()),
        answeredOn: answeredDays(adviceResponses),
        // Linking comes before catching up (engine/week/missedTraining.ts#linkCandidates).
        missedLink: { on: settings.missedLink !== false, declined: missedMemory?.declined ?? [], declinedOn: missedMemory?.declinedOn, places, easyPace },
        // A training still running (a draft in Forge) is not caught up.
        openDraft: openDraftId,
        // Merging: a missed strength training that lapses, together with another one of the same week.
        merge: mergeInputsOf({ strengthModel: settings.strengthModel, sessionDurationEstimates: settings.sessionDurationEstimates, forgeCapStrength: settings.forgeCapStrength, forgeCapLegs: settings.forgeCapLegs, strengthTraining: settings.strengthTraining }),
        leave: settings.leavePeriods,
        // Easier restart after a break (engine/body/reentry.ts).
        reentry: { choice: resolveReentry(settings.reentry), weeks: settings.reentryWeeks, forgeLighter: strengthTrainingOn({ strengthTraining: settings.strengthTraining }) && resolveStrengthSettings(settings.strengthModel).lighterAfterBreak, catchUp: settings.reentryCatchUp !== false },
        removedByPlanIds: new Set(planChangeLog.filter((p) => p.resolution === 'accepted').flatMap((p) => p.changes.filter((c) => c.action === 'remove' && c.plannedSessionId).map((c) => c.plannedSessionId!))),
        // The retries TEST-RETRY added: if one did not happen, it asks once more.
        retryRows: retryTestRows(planChangeLog),
        extraSession: extraSessionContext,
        tentPack: tentPackProposal(trainingGoals, new Set(goalMilestones.map((m) => m.goalId))),
        raceGoals: extraSessionContext.races,
        closingRecoveries: closingRecoveries(trainingGoals),
        // The same key session as the line on Ascend (engine/planning/keySession.ts).
        keyFocus: keyFocusOf(trainingGoals, goalMilestones, todayISO(), { direction: settings.direction, goalWithoutDate: settings.goalWithoutDate }),
        sleep: sleepNow,
        placeFrom: placementStartDate(todayISO(), new Date(), eveningTime),
        weather: weather.forecast && showWeatherSwap(settings.overviews) ? { forecast: weather.forecast, now: new Date(), leave: settings.leavePeriods } : undefined,
      }),
    ].sort((a, b) => b.priority - a.priority), declinedRules(adviceResponses, todayISO()))),
    [plannerAdvice, sleepNow, eveningTime, settings.sessionDurationEstimates, settings.forgeCapStrength, settings.forgeCapLegs, wavesOffer, ladderOffer, updateOffer, addsRun, leadInOffer, rhythmOffer, sessionLogs, plannedSessions, templates, injuryNotes, program, goalEngineConfig, settings.enabledSports, settings.goalWithoutDate, settings.illnessEpisodes, settings.morningCheckIns, settings.legEase, settings.testJudgments, settings.askDoubtTest, settings.proposeTargetTime, settings.goalGrowth, settings.newTestOnStops, settings.testWhenOld, settings.heartRate, settings.heartRateHistory, settings.zoneAnswers, settings.lthrFactor, settings.noStrapTest, settings.strapWorn, settings.restDay, settings.restDayBack, settings.weekFixProposal, settings.fullWeekAsk, settings.descentClock, settings.calibrationHike, settings.missedLink, missedMemory, openDraftId, places, easyPace, adviceResponses, adviceSlotDays, planChangeLog, extraSessionContext, trainingGoals, goalMilestones, weather.forecast, settings.leavePeriods, settings.overviews, settings.direction, settings.reentry, settings.reentryWeeks, settings.reentryCatchUp, settings.strengthTraining, settings.strengthModel],
  );

  // "Alleen het belangrijkste" for the running week: what would stay and what would lapse, or undefined.
  const weekFloor = useMemo(() => planWeekFloor({
    floor: resolveWeekFloor(settings), today: todayISO(), sessions: plannedSessions, logs: sessionLogs, templates, leave: settings.leavePeriods, illness: settings.illnessEpisodes,
    raceGoals: extraSessionContext.races, closingRecoveries: closingRecoveries(trainingGoals), openDraft: openDraftId,
    keyFocus: keyFocusOf(trainingGoals, goalMilestones, todayISO(), { direction: settings.direction, goalWithoutDate: settings.goalWithoutDate }), planChangeLog, program, programStart: program?.startDate,
  }), [settings, plannedSessions, sessionLogs, templates, extraSessionContext, trainingGoals, goalMilestones, openDraftId, planChangeLog, program]);

  // The week check over the shown week, with what is yours reported too (rule WEEK-CHECK). Two steps, so drawing
  // never waits: `weekNoticeFor` gives the concerns at once (about 10 ms), `weekFixesFor` computes the proposals
  // (a few hundred ms) only when you ask in Week ("Bekijk voorstel"). Never throws: a failure leaves the plain list.
  const weekNoticeCache = useRef<{ key: unknown[]; quick: Map<string, WeekNotice>; full: Map<string, WeekNotice> } | null>(null);
  const weekCheckInput = useCallback(() => {
    const today = todayISO();
    const anchor = planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, { directionStart: settings.directionStart, goalWithoutDate: settings.goalWithoutDate });
    const ladder = new Set(goalMilestones.map((m) => m.goalId));
    const mainGoalId = mainGoal(trainingGoals, ladder)?.id;
    const restDay = settings.restDay ?? 1;
    const blocks = raceBlocks(trainingGoals, mainGoalId, anchor, today, settings);
    return {
      sessions: plannedSessions, logs: sessionLogs, templates, today, placeFrom: placementStartDate(today, new Date(), eveningTime), restDay, goalDay: anchor,
      raceDays: [...blocks.flatMap(blockDays), ...fixedRaceDays(plannedSessions, today)], afterGoals: afterGoalWindows(trainingGoals, mainGoalId, anchor, today, settings), program,
      dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
      slotDays: patternDays(templates, settings, restDay),
      minutesOf: (s: PlannedSession, t: SessionTemplate) => resolveVariantDuration(t, 'full', s.scheduledDate, program),
      leave: settings.leavePeriods, illness: settings.illnessEpisodes, trekRest: settings.trekLegRest, leaveCrowding: settings.leaveCrowding,
    };
  }, [trainingGoals, goalMilestones, settings, eveningTime, plannedSessions, sessionLogs, templates, program, goalEngineConfig]);
  // If you chose "Benen fris" today, the notice in Week says that you chose. Text only.
  const keptNotice = useCallback((n: WeekNotice): WeekNotice => ({
    ...n,
    concerns: markKept(n.concerns, { today: todayISO(), checkIns: settings.morningCheckIns, sessions: plannedSessions, templates, setting: resolveWeekAfterChoice(settings), answeredAdviceIds,
      inputs: {
        logs: sessionLogs, plannedSessions, templates, injuries: injuryNotes, program,
        dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay),
        sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
        respondedIds: answeredAdviceIds, asOf: todayISO(), legEase: resolveLegEase({ legEase: settings.legEase }),
        checkIns: settings.morningCheckIns,
      },
    }),
  }), [settings, plannedSessions, templates, sessionLogs, injuryNotes, program, goalEngineConfig, answeredAdviceIds]);
  // A full week after dropped days (engine/week/fullWeek.ts) is a point in "Let op" without a proposal in Week.
  // After "Liever niet" it says you left everything; while the proposal is open it points to Vandaag.
  const withFullWeek = useCallback((n: WeekNotice, weekStart: string): WeekNotice => {
    const today = todayISO();
    const id = fullWeekId(today);
    const status = adviceResponses[id]?.response === 'declined' ? 'declined' as const : fullWeekFollowed(planChangeLog, plannedSessions, today) ? 'accepted' as const : advice.some((a) => a.id === id && !!a.proposal) ? 'open' as const : undefined;
    const full = fullWeekConcern({
      today, sessions: plannedSessions, logs: sessionLogs, templates, leave: settings.leavePeriods, illnessEpisodes: settings.illnessEpisodes, openDraft: openDraftId,
      removedByPlanIds: new Set(planChangeLog.filter((p) => p.resolution === 'accepted').flatMap((p) => p.changes.filter((c) => c.action === 'remove' && c.plannedSessionId).map((c) => c.plannedSessionId!))),
      keyFocus: keyFocusOf(trainingGoals, goalMilestones, today, { direction: settings.direction, goalWithoutDate: settings.goalWithoutDate }),
      check: { restDay: settings.restDay ?? 1, program, dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference },
    }, weekStart, status);
    return withPlainConcern(n, full);
  }, [adviceResponses, advice, plannedSessions, sessionLogs, templates, planChangeLog, openDraftId, settings.illnessEpisodes, settings.leavePeriods, settings.direction, settings.goalWithoutDate, settings.restDay, trainingGoals, goalMilestones, program, goalEngineConfig]);
  const weekNoticeState = useCallback((): NonNullable<typeof weekNoticeCache.current> => {
    const key = [weekCheckInput, advice, keptNotice, withFullWeek];
    if (!weekNoticeCache.current || weekNoticeCache.current.key.some((v, i) => v !== key[i])) weekNoticeCache.current = { key, quick: new Map(), full: new Map() };
    return weekNoticeCache.current;
  }, [weekCheckInput, advice, keptNotice, withFullWeek]);
  const weekNoticeFor = useCallback((weekStart: string): WeekNotice => {
    const state = weekNoticeState();
    const cached = state.quick.get(weekStart);
    if (cached) return cached;
    try {
      const result = withFullWeek(keptNotice(weekNoticeConcerns(weekCheckInput(), weekStart, adviceSessionIds(advice))), weekStart);
      state.quick.set(weekStart, result);
      return result;
    } catch (err) {
      console.error('De weekmelding kon niet worden berekend:', err);
      return { concerns: [], fixes: {}, covered: [] };
    }
  }, [weekNoticeState, weekCheckInput, advice, keptNotice, withFullWeek]);
  const weekFixesFor = useCallback((weekStart: string): WeekNotice => {
    const state = weekNoticeState();
    const cached = state.full.get(weekStart);
    if (cached) return cached;
    const result = withFullWeek(keptNotice(weekNotice(weekCheckInput(), weekStart, settings.weekFixProposal !== false, adviceSessionIds(advice))), weekStart);
    state.full.set(weekStart, result);
    return result;
  }, [weekNoticeState, weekCheckInput, advice, settings.weekFixProposal, keptNotice, withFullWeek]);

  // The new week-check concerns when a training lands on a day, for the line while dragging.
  // Never throws: a failure leaves only what the day itself says.
  const previewDrop = useCallback((sessionId: string, date: string, skipRules: string[] = []): string[] => {
    try {
      return newConcernLines(weekCheckInput(), mondayOfWeek(date), sessionId, date, skipRules);
    } catch (err) {
      console.error('De weekmelding bij het slepen kon niet worden berekend:', err);
      return [];
    }
  }, [weekCheckInput]);

  // Two heavy leg days in a row on the new spot: the question before letting go. A failure lets the move proceed.
  const legsCloseAt = useCallback((sessionId: string, date: string): boolean => {
    try {
      return legsCloseAfterMove(weekCheckInput(), sessionId, date);
    } catch (err) {
      console.error('De controle op zware beendagen bij het verplaatsen kon niet worden berekend:', err);
      return false;
    }
  }, [weekCheckInput]);

  // Swapping runs the same checks as moving, in both directions.
  const proposeSwap = useCallback((sessionId: string, otherId: string): MoveDecision => {
    const session = plannedSessions.find((s) => s.id === sessionId);
    if (!session) return { action: 'none', proposal: { changes: [], reason: 'Sessie niet gevonden.', resolved: false } };
    const check = checkSwap(dragContextFor(session.scheduledDate), sessionId, otherId);
    let legsClose = false;
    try {
      legsClose = check.ok && legsCloseAfterSwap(weekCheckInput(), sessionId, otherId);
    } catch (err) {
      console.error('De controle op zware beendagen bij het ruilen kon niet worden berekend:', err);
    }
    return decideSwap(check, { legsClose });
  }, [plannedSessions, dragContextFor, weekCheckInput]);

  // Change of kind (engine/week/kindAsks.ts): what clashes with the new kind. A failure lets the choice through
  // without a question, like the check on moving.
  const kindAsksFor = useCallback((sessionId: string, toTemplateId: string): string[] => {
    try {
      return kindAsks(weekCheckInput(), sessionId, toTemplateId);
    } catch (err) {
      console.error('De controle bij Andere soort kon niet worden berekend:', err);
      return [];
    }
  }, [weekCheckInput]);

  const swapOptionsFor = useCallback((sessionId: string): SwapOption[] => {
    const session = plannedSessions.find((s) => s.id === sessionId);
    if (!session) return [];
    try {
      return swapOptions(dragContextFor(session.scheduledDate), sessionId);
    } catch (err) {
      console.error('De trainingen om mee te ruilen konden niet worden berekend:', err);
      return [];
    }
  }, [plannedSessions, dragContextFor]);

  // The proposal to move a test after what you noted about the evening before. Its own memo, so the coach advice
  // above stays as it was; the answer is kept like any advice response.
  const influenceMoveNow = useMemo(() => {
    const today = todayISO();
    const cause = influenceMoveCause({ today, plannedSessions, logs: sessionLogs, entries: settings.influences ?? [], enabled: settings.influenceTestMove !== false });
    return influenceMove({
      logs: sessionLogs,
      plannedSessions,
      templates,
      injuries: injuryNotes,
      program,
      dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay),
      sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
      enabledSports: settings.enabledSports,
      respondedIds: new Set(Object.keys(adviceResponses)),
      asOf: today,
      illnessEpisodes: settings.illnessEpisodes,
    }, cause);
    // The leg index reads the chosen way of training itself (scheduler.ts#freshnessAt).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [plannedSessions, sessionLogs, templates, injuryNotes, program, goalEngineConfig, settings.restDay, settings.influences, settings.influenceTestMove, settings.enabledSports, settings.illnessEpisodes, adviceResponses, places]);

  return { weather, answeredAdviceIds, answeredApartIds, declinedAdviceIds, advice, weekFloor, weekNoticeFor, weekFixesFor, previewDrop, legsCloseAt, proposeSwap, swapOptionsFor, kindAsksFor, influenceMoveNow };
}

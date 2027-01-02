import { activeReentry, pauseRestDayLine } from '../engine/body/reentry';
import { afterMainText } from '../engine/planning/planUpdateOffer';
import { isPlainWalk } from '../engine/history/sports';
import { weekText } from '../text/week';
import { mergeHostLine } from '../engine/history/mergeProposal';
import { useMergedGuests } from '../components/history/useMergedGuests';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { checkInFor } from '../engine/body/wellbeing';
import { useAppData } from '../state/AppDataContext';
import { tickOff } from '../state/logSave';
import { resolveProgramWeek, addDays, formatDateNL, isoWeekday, mondayOfWeek, todayISO, weekdayShortNL } from '../utils/dates';
import { weekPositionLabel } from '../engine/week/weekLabel';
import { waveHeader } from '../engine/planning/programLayout';
import { deriveSessionStatus, loggedMinutes } from '../engine/history/sessionStatus';
import { plannedRowMinutes, weekRowMinutes } from '../engine/week/weekRow';
import { activeIllness, recoveryRamp } from '../engine/body/illness';
import { QUIET_TODAY_LINES, capAboveMission, isSafetyCard, placeTodayCards, resolveAboveMission, todayCardKind, type TodayCardId } from '../engine/today/todayCards';
import { hasRole } from '../engine/planning/templateRoles';
import { hillIntervalsDegradingLongRun } from '../engine/body/recoveryCheck';
import { suggestSameDayOrder } from '../engine/planning/concurrentTraining';
import { weekPlan } from '../engine/week/dayPlan';
import { DayOrderCard } from '../components/week/DayOrderCard';
import { weeklyProgressionNote } from '../engine/planning/substitutions';
import type { PlannedSession, SessionLog, SessionTemplate, SessionVariant } from '../models/training';
import { TodayMissionCard } from '../components/today/TodayMissionCard';
import { EveningBeforeCard } from '../components/today/EveningBeforeCard';
import { NextTrekLine } from '../components/goals/NextTrekLine';
import { MountainWeatherCard } from '../components/weather/MountainWeatherCard';
import { StagePositionLine } from '../components/route/StagePositionLine';
import { TestPendingLine } from '../components/running/TestPendingLine';
import { SportAskLine } from '../components/history/sports/SportAskLine';
import { SportRestLine } from '../components/history/sports/SportRestLine';
import { SportRestOfferCard } from '../components/history/sports/SportRestOfferCard';
import { IllnessStatusCard, NotFitLink } from '../components/body/IllnessCard';
import { WeightReminder } from '../components/body/WeightCard';
import { useBlockEndRows, useCheckInRow, useJourneyRow, useCreatineRow, useWeightRow } from '../components/today/yourDay/yourDayRows';
import { WatchActivityCard } from '../components/integrations/WatchActivityCard';
import { useWatchQuestion } from '../components/today/yourDay/useWatchQuestion';
import { afterRunRowLabel, afterRunTitle, withoutAskedTraining } from '../engine/running/afterRun';
import { WatchAlignCard } from '../components/integrations/WatchAlignCard';
import { HeartAnchorNotice } from '../components/body/HeartAnchorNotice';
import { MissedTrainingCard } from '../components/week/MissedTrainingCard';
import { useMissedTraining } from '../components/week/useMissedTraining';
import { SourceSilenceLine } from '../components/integrations/SourceSilenceLine';
import { IllnessSignCard } from '../components/body/IllnessSignCard';
import { useIllnessSign } from '../components/body/useIllnessSign';
import { WeatherWarningCard } from '../components/weather/WeatherWarningCard';
import { useWeatherWarnings } from '../components/weather/useWeatherWarnings';
import { useBriefingReturn } from '../utils/briefingReturn';
import { DailyStretchCard } from '../components/forge/session/DailyStretchCard';
import { StandingSummaryCard } from '../components/goals/StandingSummaryCard';
import { MorningCheckInCard } from '../components/body/MorningCheckInCard';
import { MorningCard, MorningDeepLink } from '../components/body/MorningCard';
import { useSleepRefetch } from '../components/integrations/useSleepRefetch';
import { useMorningCardVisible } from '../components/body/useMorningCardVisible';
import { ExportReminderBanner } from '../components/integrations/ExportReminderBanner';
import { autoBackupFailureText } from '../engine/integrations/autoBackup';
import { FreshStartCard } from '../components/planning/FreshStartCard';
import { useFreshStart } from '../components/planning/useFreshStart';
import { StartWelcome } from '../components/planning/start/StartWelcome';
import { needsFirstPlan, notStartedYet } from '../engine/planning/freshStart';
import { asPlannedLog } from '../engine/today/asPlanned';
import { REST_DAY_COPY } from '../data/restDayCopy';
import { ScheduleAnomalyCard } from '../components/planning/ScheduleAnomalyCard';
import { QuoteCard } from '../components/today/QuoteCard';
import { WeekReviewCard } from '../components/week/WeekReview';
import { BodyCheckCard } from '../components/body/BodyCheckCard';
import { JourneyWeekCard } from '../components/goals/JourneyWeekCard';
import { reviewWeekToShow, morningCheckInMode } from '../engine/settings/overviewSettings';
import { leaveLabelOn } from '../engine/week/leave';
import { coachLineForToday } from '../engine/today/coach';
import { CoachCard, PlanWaitingRow } from '../components/today/CoachCard';
import { LegEaseCard } from '../components/body/LegEaseCard';
import { InfluenceMoveCard } from '../components/planning/influence/InfluenceMoveCard';
import { MorningProposalCard } from '../components/body/MorningProposalCard';
import { LogOrPlan } from '../components/history/LogOrPlan';
import { MORNING_ROUTINE, EVENING_ROUTINE } from '../data/stretches';
import { Card, Eyebrow } from '../components/core/ui';
import { DayRow, CreatineRow, YourDay, type YourDayEntry } from '../components/today/yourDay/DayRow';
import { DoneTodayCard, QuietDayCard } from '../components/today/yourDay/QuietDayCard';
import { useDayTaps } from '../components/today/yourDay/useDayTaps';
import { todayMission } from '../engine/today/todayMission';
import { looseTrainingDone, standingTomorrow, trainingRowState, trainingRowsForYourDay } from '../engine/today/yourDay';
import { climbLimit } from '../engine/running/flatVersion';
import { useTrainingPlaces } from '../components/route/useTrainingPlaces';
import { useAscentAsks } from '../components/running/useAscentAsks';
import { forgeShownCount } from '../engine/forge/session/forgeShown';
import { slimStrategy } from '../engine/forge/session/forgeSlim';
import { activeStrengthStrategy } from '../engine/forge/program/strengthProgram';
import { resolveStrengthSettings } from '../engine/forge/program/strengthSettings/strengthSettings';
import { hasMountainGoal } from '../engine/forge/muscles/mountainMuscles';
import { judgmentOptions, pacesFromLogs } from '../engine/running/testJudgment';
import { useLocation, useNavigate } from 'react-router-dom';
import { wantsLogShortcut, withoutShortcut } from '../engine/core/shortcutAction';
import { resolveQuoteLanguage } from '../engine/settings/quoteSettings';
import { dailyQuote } from '../utils/quotes';
import type { ScheduleProposal } from '../engine/planning/scheduleProposals';
import { goalTiming } from '../engine/goals/goalRoute';
import { SkyBand } from '../components/core/SkyBand';
import { StretchMenuButton } from '../components/forge/session/StretchMenuButton';
import { WeekStrip } from '../components/today/yourDay/WeekStrip';
import { useEmptyDays } from '../state/usePublicHolidays';
import { DayWeatherStrip } from '../components/weather/DayWeatherStrip';
import { zoneOfTemplate } from '../components/today/yourDay/zone';
import { logDay, plannedByIdOf } from '../engine/history/logDay';
import { mainGoal as findMainGoal } from '../engine/goals/mainGoal';
import { planProposal } from '../engine/today/adviceFirst';
import { planShorter, resolveShorterToday, shorterAdvice } from '../engine/today/shorterToday';
import type { Advice } from '../engine/today/adviceEngine';
import { RaceDayLine } from '../components/goals/RaceDay';
import { GoalClosingLine } from '../components/goals/GoalClosingLine';
import { skipWord } from '../engine/history/skipReason';
import { useSkipReason } from '../components/history/useSkipReason';
import { useTodayBackup } from '../components/today/useTodayBackup';
import { useTodayActions } from '../components/today/useTodayActions';
import { TodaySheets } from './TodaySheets';
import { applyOrTeller } from '../components/core/scheduleOrTell';

function TodayContent() {
  const { advice, suggestMoves, program, plannedSessions, sessionLogs, settings, strengthExternal, stretchCompletion, templateById, moveSession, applyProposal, proposeSkip, proposeBackOnPlan, logSession, reportStorageError, withdrawStorageNotice, refresh, undoLog, toggleStretchRoutine, exportData, updateSettings, templates, leavePeriods, trainingGoals, goalMilestones, showFailure, moveContext, strengthProgramStrategies } = useAppData();
  const applyOrTell = applyOrTeller(applyProposal, showFailure, refresh);
  // Merged with a missed training: the mission card names it.
  const mergedGuests = useMergedGuests();
  // The word of a skipped training follows the sheet: a sick report reads "Vervallen".
  const skipReasonOf = useSkipReason();
  // One-tap tick-off: time limit and top notice (state/logSave.ts#tickOff).
  const tickNotice = { report: reportStorageError, withdraw: withdrawStorageNotice, refresh };
  const today = todayISO();
  const ascentAsks = useAscentAsks();
  const trainingPlaces = useTrainingPlaces();
  // Before 12:00 the morning routine, after it the evening one; only one shows.
  const isMorning = new Date().getHours() < 12;
  const morningCardVisible = useMorningCardVisible();
  // Whether the rows of "Je dag" exist, by the same rules as the rows.
  const checkInRow = useCheckInRow({ painOnly: morningCheckInMode(settings.overviews, today, sessionLogs, settings.morningCheckIns) === 'pain_only', hideTodo: morningCardVisible });
  const weightRow = useWeightRow(), creatineRow = useCreatineRow(), blockEndRows = useBlockEndRows();
  const journeyRow = useJourneyRow();
  // "Hoe ging het?" after a watch-ticked training: a row on top of "Je dag".
  const watchQuestion = useWatchQuestion();
  const [watchAskOpen, setWatchAskOpen] = useState(false);
  // The question is gone (answered, "Klopt niet" or over 72 hours old): close the sheet too, so a next question does
  // not open by itself.
  if (watchAskOpen && !watchQuestion) setWatchAskOpen(false);
  useSleepRefetch();
  const illnessSignState = useIllnessSign();
  const weatherWarnings = useWeatherWarnings();
  const freshStart = useFreshStart();
  const missed = useMissedTraining();
  const [loggingSession, setLoggingSession] = useState<PlannedSession | null>(null);
  const [loggingVariant, setLoggingVariant] = useState<SessionVariant>('full');
  // "Gedaan" opens the logger right at the how-did-it-go form.
  const [loggingAtForm, setLoggingAtForm] = useState(false);
  const [loggingShort, setLoggingShort] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [actionSheetSession, setActionSheetSession] = useState<PlannedSession | null>(null);
  // "Training bekijken" of a done training: opens the same as in Week.
  const [openLog, setOpenLog] = useState<SessionLog | null>(null);
  // Back from a page opened from a sheet's Briefing: the sheet reopens with the Briefing over it, for that sheet
  // only.
  const [briefingFor, setBriefingFor] = useState<string | null>(null);
  useBriefingReturn('sheet', (m) => {
    const back = plannedSessions.find((s) => s.id === m.sessionId);
    if (!back) return;
    setBriefingFor(back.id);
    setActionSheetSession(back);
  });
  // Once the sheet closes it is used up: a later tap opens no Briefing.
  if (briefingFor && actionSheetSession?.id !== briefingFor) setBriefingFor(null);
  const [pendingProposal, setPendingProposal] = useState<ScheduleProposal | null>(null);
  // "Minder tijd vandaag": the proposal with what changes.
  const [shorter, setShorter] = useState<{ advice: Advice; lines: string[] } | null>(null);

  const position = program ? resolveProgramWeek(program, today) : null;
  const weekStart = mondayOfWeek(today);
  // What is on today comes from the day plan (engine/week/dayPlan.ts), as Week and the week bar use: rows in day
  // order, a rest day ASCEND gave up is gone, and the mission follows a running illness (engine/week/dayRules.ts:
  // fever or stomach bug nothing, a cold nothing heavy). No fallback to todaySessions[0]: a done or skipped
  // training never returns as mission.
  const emptyKind = useEmptyDays(settings, today);
  const plan = useMemo(() => weekPlan({ weekStart, sessions: plannedSessions, logs: sessionLogs, templateById, today, illness: settings.illnessEpisodes }), [weekStart, plannedSessions, sessionLogs, templateById, today, settings.illnessEpisodes]);
  const { sessions: todaySessions, order: dayOrderAdvice, primary, rest: restToday, illHeld } = plan.day(today);
  const illness = activeIllness(settings.illnessEpisodes);
  // A rest day is not a training to start or tick off: its own quiet card, never counted in the week numbers.
  const isRestSession = (s: PlannedSession) => templateById.get(s.templateId)?.type === 'recovery';
  // What was done today counts on the day it was done, like the bar.
  const { allDone: allTodayDone, anyDone: anyDoneToday } = plan.day(today);
  const notStarted = notStartedYet(program, today, plannedSessions, sessionLogs);

  // The look-back only at the week boundary, not on every day.
  const reviewWeek = reviewWeekToShow(today, isoWeekday(today), settings.overviews);

  const { autoBackup, backupCard, makeBackup, backupResultProps, showExportReminder, logsSinceBackup } = useTodayBackup({ today, settings, sessionLogs, plannedSessions, exportData });

  const quoteLanguage = resolveQuoteLanguage(settings);
  const quote = dailyQuote(today, quoteLanguage === 'off' ? undefined : quoteLanguage);
  // On a holiday the empty day says so.
  const onHoliday = leaveLabelOn(today, leavePeriods)?.kind === 'off';
  // During and after the main goal nothing is planned: say why.
  const mainGoal = findMainGoal(trainingGoals, goalMilestones);
  const timingNow = mainGoal ? goalTiming(mainGoal, today) : undefined;
  // With maintenance weeks after the goal the days after it are ordinary days.
  const mainTiming = timingNow?.state === 'past' && settings.afterMainGoal === 'maintain' ? undefined : timingNow;

  const primaryTemplate = primary ? templateById.get(primary.templateId) : undefined;
  // Two 'worse' long runs in a row after hill or incline intervals is a pattern: nudge only on the day it can be
  // acted on (Saturday).
  const longRunDegrading = useMemo(() => hillIntervalsDegradingLongRun(sessionLogs), [sessionLogs]);
  const showRecoveryWarning = longRunDegrading && !!primaryTemplate && hasRole(primaryTemplate, 'hills');
  // A soft, never blocking suggestion when today combines strength with cardio or hiking. Only where the order card
  // says nothing.
  const concurrentTrainingTip = dayOrderAdvice ? null : suggestSameDayOrder(todaySessions, templateById);
  // The mission's three key numbers; the pace comes from the latest test run.
  const paces = useMemo(() => pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces, [sessionLogs, settings, templates]);
  // The exercise count on the card is what Forge shows after the time limit.
  const exerciseCount = useMemo(() => {
    if (!primary || !primaryTemplate || primaryTemplate.type !== 'strength') return undefined;
    const mountainGoal = resolveStrengthSettings(settings.strengthModel).mountainMuscles && hasMountainGoal(trainingGoals, goalMilestones);
    // The same week as Forge: done plus planned, without this session.
    return forgeShownCount({ template: primaryTemplate, date: primary.scheduledDate, program, settings, logs: sessionLogs, mountainGoal, week: { plannedSessionId: primary.id, planned: plannedSessions, templates, today, ...slimStrategy(activeStrengthStrategy(strengthProgramStrategies), templates, { program, date: primary.scheduledDate }) }, row: primary });
  }, [primary, primaryTemplate, program, settings, sessionLogs, trainingGoals, goalMilestones, plannedSessions, templates, today, strengthProgramStrategies]);
  const loweredAscentM = primary ? climbLimit({ asks: ascentAsks, templateId: primary.templateId, place: trainingPlaces?.[primary.id], sessionId: primary.id, date: primary.scheduledDate, today }) : undefined;
  const mission = primary && primaryTemplate
    ? todayMission({ template: primaryTemplate, date: primary.scheduledDate, today, program, templates, logs: sessionLogs, paces, minutes: plannedRowMinutes(primary, primaryTemplate, program), exerciseCount, loweredAscentM, place: trainingPlaces?.[primary.id] })
    : undefined;
  // Tomorrow from the day plan, like the bar: what you already did today is gone, past Sunday too.
  const { tomorrow, tomorrowLine, stripTap } = useDayTaps(plan, today, program, setActionSheetSession);
  const doneAsPlanned = (s: PlannedSession, t: SessionTemplate) => void tickOff(logSession, asPlannedLog(s, t, program, today), tickNotice);
  // A quiet day already says there is nothing; "Morgen: Niets gepland" would repeat it.
  const quietTomorrow = tomorrow.kind === 'none' ? undefined : tomorrowLine;
  // Done today: a log that counts today (a MacroFactor training that began yesterday carries the file date but
  // counts on the day of its planned training).
  const plannedById = plannedByIdOf(plannedSessions);
  const doneToday = sessionLogs.filter((l) => logDay(l, plannedById) === today);
  // Only minutes from logs with a usable duration; without any, no number.
  const doneMinutes = doneToday.reduce((sum, l) => sum + (loggedMinutes(l) ?? 0), 0);
  const restMode = settings.restDayMode ?? 'rest';
  const loggingTemplate = loggingSession ? templateById.get(loggingSession.templateId) : undefined;
  const actionSheetTemplate = actionSheetSession ? templateById.get(actionSheetSession.templateId) : undefined;
  const actionSheetLog = actionSheetSession ? sessionLogs.find((l) => l.plannedSessionId === actionSheetSession.id) : undefined;

  const { handleMove, handleSuggestion, handleSkip, isQuickComplete, startSession } = useTodayActions({ settings, sessionLogs, plannedSessions, templateById, program, strengthExternal, moveContext, moveSession, applyProposal: applyOrTell, proposeSkip, logSession, showFailure, tickNotice, setPendingProposal, setLoggingVariant, setLoggingAtForm, setLoggingSession });

  // Shortcut "Training afvinken": read once, then remove from the address. Without a training to tick off today it
  // is just Vandaag.
  const [shortcutPending, setShortcutPending] = useState(() => wantsLogShortcut(location.search));
  if (shortcutPending) {
    setShortcutPending(false);
    if (primary) {
      setLoggingVariant('full');
      setLoggingAtForm(true);
      setLoggingSession(primary);
    }
  }
  useEffect(() => {
    if (wantsLogShortcut(location.search)) navigate({ pathname: location.pathname, search: withoutShortcut(location.search) }, { replace: true });
    // Only on opening the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const restTemplate = restToday ? templateById.get(restToday.templateId) : undefined;
  const walk = restTemplate && isPlainWalk(restTemplate) ? restTemplate : undefined;
  const restHeader = !!restToday && !primary && !walk;
  // The training the "Hoe ging het?" row already names is not listed again as done.
  const askedPlannedId = watchQuestion?.question.log.plannedSessionId;
  const trainingRows = trainingRowsForYourDay(
    withoutAskedTraining(todaySessions.filter((s) => !(restToday && s.id === restToday.id && !(walk && allTodayDone))), askedPlannedId),
    primary?.id,
    (s) => deriveSessionStatus(s, sessionLogs).status,
    illHeld,
  );
  const stretchRow = isMorning ? (
    <DailyStretchCard label="Ochtend" title="Rekken" stretches={MORNING_ROUTINE} completed={stretchCompletion.morning === today} onToggleComplete={() => toggleStretchRoutine('morning')} />
  ) : (
    <DailyStretchCard label="Avond" title="Rekken" stretches={EVENING_ROUTINE} completed={stretchCompletion.evening === today} onToggleComplete={() => toggleStretchRoutine('evening')} />
  );

  // The rows of "Je dag", each with done or not; order and limit of four are in engine/today/yourDay.ts.
  const checkInMode = morningCheckInMode(settings.overviews, today, sessionLogs, settings.morningCheckIns);
  const yourDayItems: YourDayEntry[] = [...blockEndRows];
  if (watchQuestion) {
    const t = watchQuestion.template;
    yourDayItems.push({
      key: 'watch',
      kind: 'watch',
      done: false,
      word: 'hoe ging het',
      node: (
        <DayRow label={afterRunRowLabel(watchQuestion.question.log)} template={t} onClick={() => setWatchAskOpen(true)} sheetFrom>
          {afterRunTitle(t?.name)}
        </DayRow>
      ),
    });
  }
  if (checkInMode !== 'none' && checkInRow.shown) {
    yourDayItems.push({ key: 'checkin', kind: 'checkin', done: checkInRow.done, pain: checkInRow.pain, word: checkInRow.pain ? 'pijnplek' : 'gevoel', node: <MorningCheckInCard painOnly={checkInMode === 'pain_only'} hideTodo={morningCardVisible} /> });
  }
  for (const s of trainingRows) {
    const t = templateById.get(s.templateId);
    if (!t) continue;
    const { status, wasMoved, log } = deriveSessionStatus(s, sessionLogs);
    const rest = isRestSession(s) && !isPlainWalk(t);
    const minutes = weekRowMinutes(s, t, program, log);
    const done = status === 'completed';
    const skipped = status === 'skipped';
    yourDayItems.push({
      key: `training-${s.id}`,
      kind: 'training',
      done: done || skipped,
      word: rest ? REST_DAY_COPY[restMode].title : t.name,
      node: (
        <DayRow
          label={done ? 'Gedaan' : skipped ? skipWord(skipReasonOf(s, t)) : wasMoved ? 'Verplaatst' : 'Training'}
          template={t}
          state={trainingRowState(status, false)}
          onClick={() => setActionSheetSession(s)}
          sheetFrom
          trailing={rest ? REST_DAY_COPY[restMode].badge : minutes !== undefined ? `${minutes} min` : undefined}
        >
          {rest ? REST_DAY_COPY[restMode].title : t.name}
        </DayRow>
      ),
    });
  }
  yourDayItems.push({ key: 'stretch', kind: 'stretch', done: isMorning ? stretchCompletion.morning === today : stretchCompletion.evening === today, word: 'rekken', node: stretchRow });
  if (weightRow.shown) yourDayItems.push({ key: 'weight', kind: 'weight', done: false, word: 'gewicht', node: <WeightReminder /> });
  if (creatineRow.line) yourDayItems.push({ key: 'creatine', kind: 'creatine', done: false, word: 'creatine', node: <CreatineRow line={creatineRow.line} /> });
  if (journeyRow.shown && !(journeyRow.journey.pick?.state === 'postponed')) yourDayItems.push({ key: 'journey', kind: 'journey', done: journeyRow.done, word: 'reis', node: <JourneyWeekCard /> });
  const shorterSetting = resolveShorterToday(settings.shorterToday);
  function proposeShorter(session: PlannedSession, template: SessionTemplate, minutes: number) {
    if (shorterSetting === 'off') return;
    const plan = planShorter({ template, shown: { model: settings.strengthModel, date: session.scheduledDate }, fullMinutes: plannedRowMinutes(session, template, program), available: minutes, how: shorterSetting });
    if (plan.kind !== 'ok') return;
    setShorter({ advice: shorterAdvice({ session, template, plan, now: new Date().toISOString() }), lines: plan.lines });
  }

  // On a rest day a loose training is what you did; a planned walk is still to do.
  const looseDone = looseTrainingDone(doneToday, templateById) && !illness && mainTiming?.state !== 'underway';

  // One filled mint button on Vandaag. When the mission has it, other cards are outlined; a decision is always
  // outlined. Decision: 2026-11-12-mission-card.md.
  const missionMint = !!(primary && primaryTemplate && mission) || (!!restToday && !allTodayDone && (!!walk || (restMode === 'active' && !looseDone)));

  // Only after pain yesterday or on the day of a test or race; any other day there is no tip.
  const coachLine = primary && primaryTemplate && mission ? coachLineForToday({
    template: primaryTemplate,
    program,
    yesterdayLogs: sessionLogs.filter((l) => l.completedDate === addDays(today, -1)),
    templateById,
  }) : undefined;
  const tipText = concurrentTrainingTip?.reason ?? coachLine;

  // The mission: today's training, or the calm card of a day without one.
  const missionCard: ReactNode = primary && primaryTemplate && mission ? (
    <TodayMissionCard
      session={primary}
      template={primaryTemplate}
      fullDuration={plannedRowMinutes(primary, primaryTemplate, program)}
      weekNote={mergeHostLine(primary, plannedSessions, mergedGuests, (id) => templateById.get(id)?.name) ?? weeklyProgressionNote(primaryTemplate, primary.scheduledDate, program)}
      chips={mission.chips}
      zone={zoneOfTemplate(primaryTemplate, primary.scheduledDate, program, templates)}
      paceNote={mission.paceNote}
      quickComplete={isQuickComplete(primaryTemplate)}
      onStart={(variant, feel, durationMinutes, extra) => startSession(primary, primaryTemplate, variant, feel, durationMinutes, extra)}
      onLog={(variant) => { setLoggingVariant(variant); setLoggingAtForm(true); setLoggingSession(primary); }}
      onShowPlan={() => { setLoggingVariant('full'); setLoggingAtForm(false); setLoggingSession(primary); }}
      onMove={(date) => handleMove(primary.id, date)}
      onSkip={() => handleSkip(primary.id)}
      suggestions={suggestMoves(primary.id)}
      ill={!!illness}
      onPickSuggestion={handleSuggestion}
      originalDate={primary.movedFromDate}
      onShortVersion={() => { setLoggingVariant('full'); setLoggingAtForm(false); setLoggingShort(true); setLoggingSession(primary); }}
      onShorter={shorterSetting === 'off' ? undefined : (minutes) => proposeShorter(primary, primaryTemplate, minutes)}
    />
  ) : restToday && !allTodayDone && !(looseDone && !walk) ? (
    <QuietDayCard
      title={walk ? walk.name : REST_DAY_COPY[restMode].title}
      body={walk ? weekText.walk(plannedRowMinutes(restToday, walk, program)) : pauseRestDayLine({ logs: sessionLogs, templates, today, leave: leavePeriods, illness: settings.illnessEpisodes, mode: restMode, told: advice[0]?.ruleId === 'REENTRY' }) ?? REST_DAY_COPY[restMode].valley}
      detail={!walk && restMode === 'active' ? REST_DAY_COPY.active.detail : undefined}
      doneLabel={walk || restMode === 'active' ? 'Gedaan' : undefined}
      onDone={() => { const t = templateById.get(restToday.templateId); if (t) doneAsPlanned(restToday, t); }}
      linkLabel={walk || restMode === 'active' ? 'Invullen wat je deed' : 'Toch gewandeld?'}
      onLink={() => { const t = templateById.get(restToday.templateId); if (t) startSession(restToday, t, 'full'); }}
      tomorrow={quietTomorrow}
    />
  ) : (allTodayDone && anyDoneToday) || looseDone ? (
    <DoneTodayCard
      title="Vandaag zit erop"
      line={`${doneToday.map((l) => templateById.get(l.templateId)?.name).filter(Boolean).join(' en ')} gedaan${doneMinutes > 0 ? `, ${doneMinutes} min` : ''}`}
      tomorrow={tomorrowLine}
    />
  ) : (
    <QuietDayCard
      title={mainTiming?.state === 'underway' ? `${mainGoal!.name}, dag ${mainTiming.day} van ${mainTiming.days}` : mainTiming?.state === 'past' ? 'Je hoofddoel ligt achter je' : onHoliday ? 'Vakantie' : allTodayDone ? 'Vandaag geen training' : notStarted?.title ?? 'Rust of vrije dag'}
      body={mainTiming?.state === 'underway'
        ? 'De tocht is je training. Tot het eind staat er niets anders gepland.'
        : mainTiming?.state === 'past' ? afterMainText({ goals: trainingGoals, milestones: goalMilestones, today })
        : onHoliday
        ? 'Vrij vandaag. Er staat niets op de planning.'
        : allTodayDone
          ? illness
            ? 'Je bent ziek gemeld. Rust uit. Wat je mist, hoef je niet in te halen.'
            : 'Je training van vandaag is van de planning gehaald. Rust is ook training.'
          : notStarted?.body ?? 'Vandaag staat er niets gepland.'}
      tomorrow={quietTomorrow}
    />
  );

  // A proposal about the whole plan gets its own row above the mission.
  const waitingPlan = planProposal(advice);
  // The cards competing with the mission for the top, and where they are now.
  const presentCards: TodayCardId[] = [
    ...(illness ? (['ill'] as const) : []),
    ...(illnessSignState.shown ? (['illnessSign'] as const) : []),
    ...(weatherWarnings.shown ? (['weatherWarning'] as const) : []),
    ...(morningCardVisible ? (['morning'] as const) : []),
    ...(!illness && (recoveryRamp(settings.illnessEpisodes, today) || activeReentry(settings.reentryWeeks, today)) ? (['ramp'] as const) : []),
    ...(waitingPlan ? (['planWaiting'] as const) : []),
    ...(advice.length > 0 ? (['advice'] as const) : []),
    ...(missed.item || missed.lapsed ? (['missed'] as const) : []),
    ...(freshStart.shown ? (['freshStart'] as const) : []),
    ...(showExportReminder ? (['backup'] as const) : []),
    ...(backupCard === 'due' ? (['backupDue'] as const) : []),
    // The quiet lines know whether they exist; always under the mission, at their place in the row.
    ...QUIET_TODAY_LINES,
  ];
  // At most two above the mission; a question about today right below it, a notice not about today under "Je dag"
  // (engine/today/todayCards.ts#placeTodayCards).
  const aboveLimit = capAboveMission(resolveAboveMission(settings.cardsAboveMission));
  const placement = placeTodayCards(presentCards, aboveLimit);
  // Without room above the mission it stays in the advice card.
  const planRowShown = placement.above.includes('planWaiting');
  const underDay = placement.underDay.filter((id) => id !== 'planWaiting' && !(id === 'advice' && planRowShown && advice.length === 1));
  // Each card in a box-less wrapper (`contents`) so the text map can count what is above the mission
  // (scripts/app-map/map.mjs).
  const around = (id: TodayCardId) => (
    <div key={id} className="contents" data-today-card={id} data-today-kind={todayCardKind(id)} data-today-safety={isSafetyCard(id) ? '' : undefined}>
      {aroundMission[id]}
    </div>
  );
  const aroundMission: Record<TodayCardId, ReactNode> = {
    // Reported sick, or building up again: the same card at another place in the order.
    ill: <IllnessStatusCard quiet={missionMint} />,
    ramp: <IllnessStatusCard quiet={missionMint} />,
    // Resting heart rate and HRV off together for a few mornings: a question, not a warning.
    illnessSign: <IllnessSignCard state={illnessSignState} />,
    // Thunder, storm, heat or avalanche danger on a trek or long outdoor training: the fact, always in full.
    weatherWarning: <WeatherWarningCard state={weatherWarnings} />,
    // The morning question: your answer can change the day.
    morning: <MorningCard />,
    planWaiting: waitingPlan ? <PlanWaitingRow key={waitingPlan.id} advice={waitingPlan} /> : null,
    advice: <CoachCard skipId={planRowShown ? waitingPlan?.id : undefined} />,
    // A missed training: one question or link proposal, oldest first.
    missed: <MissedTrainingCard state={missed} onLogNow={setActionSheetSession} />,
    freshStart: <FreshStartCard state={freshStart} quiet={missionMint || !!illness} />,
    // A stage today with coordinates and location on: how far to the end.
    stagePosition: <StagePositionLine />,
    // A watch sport without a chosen role: a quiet question, not a card.
    sportAsk: <SportAskLine />,
    // A proposal after a heavy sport that lapsed without a choice.
    sportRest: <SportRestLine />,
    backup: (
      <ExportReminderBanner
        logsSinceBackup={logsSinceBackup}
        neverBackedUp={!settings.lastExportedAt}
        onExport={() => void makeBackup()}
        {...backupResultProps}
        onDismiss={() => updateSettings({ lastExportReminderDismissedAt: new Date().toISOString() })}
      />
    ),
    backupDue: (
      <ExportReminderBanner
        due
        logsSinceBackup={logsSinceBackup}
        neverBackedUp={!settings.lastExportedAt}
        failure={autoBackup.failure ? autoBackupFailureText(autoBackup.failure.reason, autoBackup.platform) : undefined}
        onExport={() => void makeBackup()}
        {...backupResultProps}
        onDismiss={() => updateSettings({ lastExportReminderDismissedAt: new Date().toISOString() })}
      />
    ),
  };

  return (
    <div className="animate-page-in flex flex-col gap-5 px-4 pb-6">
      {/* The sky with the heading: mark, stretches and gear, below it date and week. The screen round puts the first card
         on it. */}
      <SkyBand actions={<StretchMenuButton />}>
        <header className="flex flex-col gap-1">
          <Eyebrow>{weekdayShortNL(today)} {formatDateNL(today)}</Eyebrow>
          {position && (
            <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>
              {waveHeader(position) ?? weekPositionLabel(position)}{restHeader ? ' · rustdag' : ''}
            </p>
          )}
        </header>
        <DayWeatherStrip today={today} />
        <WeekStrip plan={plan} today={today} tap={stripTap} emptyKind={emptyKind} />
      </SkyBand>

      {/* Cards around the mission in a fixed order, at most two above it (engine/today/todayCards.ts). The mission has a
         fixed place: when a card disappears the mission does not move. */}
      {placement.above.map(around)}
      <div className="contents" data-today-mission="" data-above-limit={String(aboveLimit)}>{missionCard}</div>
      {/* The evening before: from the chosen time tomorrow's training and what to lay out, right under the mission. */}
      <EveningBeforeCard onOpenTraining={setActionSheetSession} />
      {/* Right under the mission: the morning question, then decisions and warnings about today. A decision here has an
         outlined button. */}
      {placement.underMission.map(around)}
      {/* Race day: in the last week before a 10 km and the day after, one row to the sheet under the mission. */}
      <RaceDayLine />
      {/* A passed goal waiting to be closed: same place, never next to the review. */}
      <GoalClosingLine />
      {/* A proposal to move the test after what you recorded, only when it applies. */}
      <InfluenceMoveCard />
      {/* On the leg day after a heavy sport: the proposal from Week stays until you choose. */}
      <SportRestOfferCard />
      {/* Two of the three watch numbers off on the morning of a heavy training. */}
      <MorningProposalCard />
      {/* What needs confirming. */}
      <WatchActivityCard quiet />
      <WatchAlignCard />
      {/* Your maximum heart rate adjusted to your source: old and new number, source, date and "Terugzetten". */}
      <HeartAnchorNotice />
      {/* A trek day in mountains or snow: the weather at your trek's altitude. */}
      <MountainWeatherCard />
      <ScheduleAnomalyCard quiet />

      {showRecoveryWarning && (
        <Card className="flex flex-col gap-1">
          <Eyebrow>Herstelsignaal</Eyebrow>
          <p className="text-sm" style={{ color: 'var(--color-ink)' }}>
            Je lange duurloop voelde de laatste twee weken slechter na de heuvelintervallen. Vandaag rustiger?
            Minder herhalingen, een lagere helling of een kortere training kan helpen.
          </p>
        </Card>
      )}

      {dayOrderAdvice && <DayOrderCard advice={dayOrderAdvice} sessions={todaySessions} templateById={templateById} />}

      {/* "Je dag": what you do today besides your training, at most four rows. The training of the big card is not
         repeated. */}
      <YourDay items={yourDayItems} />

      {/* Standing and tomorrow. If the card of the day already names tomorrow, no "Morgen" line. */}
      <StandingSummaryCard
        tomorrow={standingTomorrow(tomorrow, !!(primary && primaryTemplate && mission))}
        legsElsewhere={morningCardVisible || (checkInMode !== 'none' && checkInRow.shown && !checkInRow.pain && !checkInFor(today, settings.morningCheckIns)?.allNormal)}
        trainedSinceAnswer={doneToday.length > 0 && !!checkInFor(today, settings.morningCheckIns)}
      />

      <div className="-mt-2 flex items-center justify-center gap-5">
        {/* One plus: log a training or plan a walk. */}
        <LogOrPlan />
        {!primary && <NotFitLink plain />}
      </div>

      {/* Under "Je dag": what is not about today or asks nothing: cards that did not fit above the mission, notices and
         tips, in the fixed order. */}
      {underDay.map(around)}
      {/* The shortcut to the morning question: only a sheet, no card. */}
      <MorningDeepLink />
      {/* A slow test waiting for your answer: a quiet line until you choose. */}
      <TestPendingLine />
      {/* Nothing comes in from your watch while the link works: one calm sentence. */}
      <SourceSilenceLine />
      <NextTrekLine onlyWhenOn />

      {/* One quiet place for a tip: the day-order tip wins, then the coach line, then the quote (only when nothing else
         and the setting allows). */}
      {tipText ? (
        <Card className="flex flex-col gap-1">
          <Eyebrow>Tip voor vandaag</Eyebrow>
          <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{tipText}</p>
        </Card>
      ) : quoteLanguage !== 'off' ? <QuoteCard quote={quote} language={quoteLanguage} /> : null}

      <LegEaseCard />

      {/* While a calmer return is asked, the look-back would tell the same pause again. */}
      {reviewWeek && !advice.some((a) => a.ruleId === 'REENTRY') && <WeekReviewCard weekStart={reviewWeek} />}

      <BodyCheckCard />

      <TodaySheets program={program} settings={settings} templateById={templateById} loggingSession={loggingSession} loggingTemplate={loggingTemplate} loggingVariant={loggingVariant} loggingAtForm={loggingAtForm} loggingShort={loggingShort} setLoggingShort={setLoggingShort} setLoggingSession={setLoggingSession} setLoggingVariant={setLoggingVariant} setLoggingAtForm={setLoggingAtForm} watchAskOpen={watchAskOpen} setWatchAskOpen={setWatchAskOpen} watchQuestion={watchQuestion} actionSheetSession={actionSheetSession} actionSheetTemplate={actionSheetTemplate} actionSheetLog={actionSheetLog} setActionSheetSession={setActionSheetSession} briefingFor={briefingFor} openLog={openLog} setOpenLog={setOpenLog} shorter={shorter} setShorter={setShorter} pendingProposal={pendingProposal} setPendingProposal={setPendingProposal} suggestMoves={suggestMoves} applyProposal={applyOrTell} proposeBackOnPlan={proposeBackOnPlan} showFailure={showFailure} undoLog={undoLog} isQuickComplete={isQuickComplete} startSession={startSession} handleMove={handleMove} handleSuggestion={handleSuggestion} handleSkip={handleSkip} onWalkDone={doneAsPlanned} />

    </div>
  );
}

// An app without program or planning (new install) opens with the welcome instead of a mission
// (2026-10-25-ask-first-then-plan.md). It stays while either of its two ways is open, also when data has
// arrived.
export function TodayPage() {
  const { program, plannedSessions } = useAppData();
  const [hold, setHold] = useState(false);
  const onHold = useCallback((value: boolean) => setHold(value), []);
  const empty = needsFirstPlan({ programs: program ? 1 : 0, plannedSessions: plannedSessions.length });
  if (empty || hold) return <StartWelcome onHold={onHold} />;
  return <TodayContent />;
}

import { resolveIntensityCounting } from '../engine/settings/intensitySettings';
import { canChangeKind, kindChoices, validKindFrom, type KindChoiceGroup } from '../engine/week/kindChoice';
import { KIND_STALE } from '../storage/history/kindChange';
import { useMergedGuests, useToppedUp } from '../components/history/useMergedGuests';
import { hiddenFromDay, weekPlan } from '../engine/week/dayPlan';
import { useKeyFocus } from '../components/core/useKeyFocus';
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { WeekdayPatternLine } from '../components/week/WeekdayPatternLine';
import { usePageState } from '../components/core/usePageState';
import { validWeekStart } from '../utils/pageMemory';
import { useBackToClose } from '../utils/useBackToClose';
import { scrollMainToTop } from '../utils/scrollMain';
import { buildWeekReview } from '../engine/week/weekReview';
import { weekHeading } from '../engine/week/weekLabel';
import { withoutReturnWeeks } from '../engine/history/durationLearning';
import { dayLoads, weekProgress } from '../engine/week/weekProfile';
import { plannedByIdOf } from '../engine/history/logDay';
import { leftOutOfCount, looseLogsOfWeek, weekDoneMinutes } from '../engine/week/weekLogs';
import { WeekRidge } from '../components/week/WeekRidge';
import { WeekReviewSheet } from '../components/week/WeekReview';
import type { StrengthDoneExtra } from '../components/forge/session/StrengthDoneElsewhere';
import { useAppData } from '../state/AppDataContext';
import { tickOff } from '../state/logSave';
import { addDays, mondayOfWeek, resolveProgramWeek, todayISO } from '../utils/dates';
import { resolveVariantDuration } from '../engine/planning/substitutions';
import type { PlannedSession, SessionLog, SessionTemplate, SessionVariant, SubjectiveFeel } from '../models/training';
import { useTrainingPlaces } from '../components/route/useTrainingPlaces';
import { WeekPlanner } from '../components/week/WeekPlanner';
import { useWeekDrag } from '../components/week/useWeekDrag';
import { WeekNotice } from '../components/week/WeekNotice';
import { WeekReplanRow } from '../components/week/WeekReplanRow';
import { placementStartDate, resolveEveningBefore } from '../engine/today/eveningBefore';
import { floorLapsed } from '../engine/week/floorWeeks';
import { coachText } from '../text/coach';
import { WeekFloorRow } from '../components/week/WeekFloorRow';
import { WeekProposalRow } from '../components/week/WeekProposalRow';
import { SheetRow, SheetRows } from '../components/core/SheetRows';
import { TextButton } from '../components/core/TextButton';
import { notStartedYet } from '../engine/planning/freshStart';
import { missedInWeek, replanSub, seasonRow, weekBox, weekSkyLine, weekSoFarRow } from '../engine/week/weekList';
import { elsewhereNotes, hasWeekTally, onlyElsewhereText, shiftedProgress } from '../engine/week/weekGlance';
import { raceDatesOf } from '../engine/goals/raceWindow';
import { rowNotes } from '../engine/week/weekConcerns';
import { allowedPairs } from '../engine/week/allowedPair';
import { WeekAdjustmentsRow } from '../components/week/WeekAdjustments';
import { LeavePeriodsRow } from '../components/week/LeavePeriods';
import { useEasyPace } from '../state/useEasyPace';
import { usePublicHolidays } from '../state/usePublicHolidays';
import { quietHolidays } from '../engine/week/publicHolidays';
import { returnShortens } from '../engine/history/durationScope';
import { adjustedIdsOf, weekAdjustments } from '../engine/history/changeLog';
import type { WeekAsk } from '../components/today/yourDay/useDayTaps';
import { usePlaceReason } from '../components/today/usePlaceReason';
import { SeasonOverview } from '../components/planning/SeasonOverview';
import { useSeasonHeader } from '../components/planning/useSeasonHeader';
import { useRaceRoad } from '../components/planning/useRaceRoad';
import { ROAD_TITLE } from '../engine/running/raceRoad';
import { SessionActionSheet } from '../components/today/SessionActionSheet';
import { MergeProposalSheet } from '../components/history/MergeProposal';
import { useMergeOffer } from '../components/history/useMergeOffer';
import { useTopUpOffer } from '../components/forge/program/useTopUpOffer';
import { topUpAdvice, topUpText } from '../engine/forge/program/topUpProposal';
import { mergeAdvice, mergeNoteFor, mergeText } from '../engine/history/mergeProposal';
import type { Advice } from '../engine/today/adviceShared';
import { useBriefingReturn } from '../utils/briefingReturn';
import { ExerciseLogger } from '../components/forge/exercises/ExerciseLogger';
import { RescheduleDialog } from '../components/week/RescheduleDialog';
import { Card, Eyebrow, Num } from '../components/core/ui';
import { AdHocLogFlow } from '../components/history/AdHocLogSheet';
import { LogView } from '../components/history/LogView';
import { WeekLoadRow } from '../components/week/WeekLoadCards';
import { MuscleWeekEntry } from '../components/forge/muscles/MuscleWeekEntry';
import type { ScheduleProposal } from '../engine/planning/scheduleProposals';
import { catchUpEligibility, caughtUpMap, caughtUpNoteFor } from '../engine/week/catchUp';
import { dragHandlesShown } from '../components/week/weekDragShown';
import { askOfSuggestion, decideMove, dragEligibility, type DecideOptions, type MoveDecision } from '../engine/week/weekDrag';
import { restDayFollowAfterMove, withRestDayFollow } from '../engine/week/restDayFollows';
import { REST_DAY_COPY } from '../data/restDayCopy';
import { keptAsk, keptRefusal } from '../engine/week/moveSuggestions';
import { twiceAfterMove } from '../engine/week/twiceInWeek';
import { applyOrTeller, proposeOrTell } from '../components/core/scheduleOrTell';
import { weekText } from '../text/week';
import { asPlannedLog, canTickOffAsPlanned } from '../engine/today/asPlanned';
import { AdviceItem } from '../components/today/CoachCard';
import { REST_BACK_RULE } from '../engine/week/restDayBack';
import { descentRowNotes } from '../engine/route/descentClock';
import { SkyBand } from '../components/core/SkyBand';
import { Icon } from '../components/core/icons';

const REST_RULES = ['REST-PULL', 'REST-SWAP', 'SKIPPED-KEY-TO-REST'];

export function WeekPage() {
  const { suggestMoves, trainingGoals, program, plannedSessions, templates, sessionLogs, settings, strengthExternal, templateById, sessionsForWeek, moveSession, applyProposal, proposeSkip, proposeBackOnPlan, logSession, reportStorageError, withdrawStorageNotice, refresh, undoLog, planChangeLog, advice, leavePeriods, weekFloor, weekNoticeFor, legsCloseAt, proposeSwap, swapOptionsFor, kindAsksFor, changeKind, showFailure, openDraftId, moveContext, injuryNotes } = useAppData();
  const applyOrTell = applyOrTeller(applyProposal, showFailure, refresh);
  const merged = useMergedGuests();
  const toppedUp = useToppedUp();
  // One-tap tick-off: time limit and top notice (state/logSave.ts#tickOff).
  const tickNotice = { report: reportStorageError, withdraw: withdrawStorageNotice, refresh };
  // Public holidays: the proposal is at "Vrije dagen en vakanties", the name sits quietly on an empty day.
  const holidays = usePublicHolidays(settings);
  const holidayNames = useMemo(() => quietHolidays({ holidays: holidays.holidays, country: holidays.country, periods: leavePeriods, enabled: holidays.enabled }), [holidays.holidays, holidays.country, holidays.enabled, leavePeriods]);
  const keyFocus = useKeyFocus();
  // Week and year view belong to this history step: back from a training the page is as you left it.
  const ask = useLocation().state as ({ road?: boolean } & Partial<WeekAsk>) | null;
  const [weekStart, setWeekStart] = usePageState('weekStart', ask?.week && validWeekStart(ask.week, todayISO()) ? ask.week : mondayOfWeek(todayISO()), (v) => validWeekStart(v, todayISO()));
  // The goal sheet on Ascend asks for the year view, where the road to the race stands on top.
  const asked = ask?.road === true;
  const [monthView, setMonthView] = usePageState('monthView', asked);
  const seasonHeader = useSeasonHeader();
  const road = useRaceRoad();
  const openYear = () => { setMonthView(true); scrollMainToTop(); };
  // The back button leaves the year view first, then the page.
  useBackToClose(monthView, () => { setMonthView(false); scrollMainToTop(); });
  // A day tapped on Vandaag opens its training here, once: back on this page the sheet stays closed.
  const [askUsed, setAskUsed] = usePageState('askUsed', false);
  const [selected, setSelected] = useState<PlannedSession | null>(() => (ask?.open && !askUsed ? plannedSessions.find((s) => s.id === ask.open) ?? null : null));
  useEffect(() => { if (ask?.open) setAskUsed(true); }, [ask?.open, setAskUsed]);
  // Merge: the proposal the row in the sheet opened.
  const [mergeOpen, setMergeOpen] = useState<Advice | null>(null);
  const mergeOfferFor = useMergeOffer();
  const topUpOfferFor = useTopUpOffer();
  const [topUpOpen, setTopUpOpen] = useState<Advice | null>(null);
  // A tap on the handle opens the action sheet at the "Verplaatsen" step.
  const [openOnMove, setOpenOnMove] = useState(false);
  // Back from a page opened from a sheet's Briefing: the sheet reopens with the Briefing over it, for that sheet only.
  const [briefingFor, setBriefingFor] = useState<string | null>(null);
  useBriefingReturn('sheet', (m) => {
    const back = plannedSessions.find((s) => s.id === m.sessionId);
    if (!back) return;
    setBriefingFor(back.id);
    setSelected(back);
  });
  // Once the sheet closes it is used up: a later tap opens no Briefing.
  if (briefingFor && selected?.id !== briefingFor) setBriefingFor(null);
  const [openPeriodId, setOpenPeriodId] = useState<string | null>(null);
  // A loose training done without a plan, opened from its row: the same log sheet as the Logbook.
  const [openLog, setOpenLog] = useState<SessionLog | null>(null);
  const [logging, setLogging] = useState<{ session: PlannedSession; variant: SessionVariant; atForm?: boolean } | null>(null);
  const [pendingProposal, setPendingProposal] = useState<ScheduleProposal | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  // The plus on a free day today: the same "Losse training" as on Vandaag.
  const [adHocOpen, setAdHocOpen] = useState(false);

  // What is wrong in this week, for the card and the lines in the rows.
  const notice = useMemo(() => weekNoticeFor(weekStart), [weekNoticeFor, weekStart]);
  const concernNotes = useMemo(() => rowNotes(notice.concerns), [notice]);
  // An easy run and leg strength on two days in a row is allowed on purpose: a quiet text, not a notice.
  const pairs = useMemo(() => allowedPairs(plannedSessions, templates, sessionLogs), [plannedSessions, templates, sessionLogs]);
  // The stair session behind an easy training also says what you do. Descending is never the second of an allowed
  // pair (that is strength or a run), so the two lists share no id.
  const pairNotes = useMemo(() => new Map([...[...pairs].map(([id, p]): [string, string] => [id, p.rowNote]), ...descentRowNotes(plannedSessions, templates)]), [pairs, plannedSessions, templates]);

  // A rest day ASCEND gave up for a catch-up is simply gone, not "skipped". Rest-day proposals show where you just
  // moved a training.
  const restAdvice = advice.filter((a) => REST_RULES.includes(a.ruleId) && weekStart <= todayISO() && todayISO() <= addDays(weekStart, 6));
  // A rest day that is free again sits with the week it falls in.
  const restBackAdvice = advice.filter((a) => a.ruleId === REST_BACK_RULE && a.proposal?.changes.some((c) => c.newSessionDraft?.weekStartDate === weekStart));
  const restCard = [...restAdvice, ...restBackAdvice];
  const extraAdvice = advice.filter((a) => a.ruleId === 'EXTRA-SESSION' && a.proposal?.changes.some((c) => c.newSessionDraft?.weekStartDate === weekStart));
  // What a holiday or trek dropped is explained by the band on those days: not listed or counted.
  const sessions = sessionsForWeek(weekStart).filter((s) => !hiddenFromDay(s, templateById));
  const position = program ? resolveProgramWeek(program, weekStart) : null;
  const caughtUp = useMemo(() => caughtUpMap(plannedSessions), [plannedSessions]);
  const selectedLog = selected ? sessionLogs.find((l) => l.plannedSessionId === selected.id) : undefined;
  // "Waarom staat dit hier?"
  const selectedPlace = usePlaceReason(selected);

  // Time done this week, the same sum as the week review (a loose training counts, a rest day does not).
  const plannedById = useMemo(() => plannedByIdOf(plannedSessions), [plannedSessions]);
  const doneMinutes = weekDoneMinutes(sessionLogs, templateById, weekStart, plannedById);
  // Done without a plan: a row on its day, not counted as planned.
  const looseLogs = useMemo(() => looseLogsOfWeek(sessionLogs, plannedSessions, weekStart), [sessionLogs, plannedSessions, weekStart]);

  // The ridge: load per day of this week and the one before.
  const today = todayISO();
  // The day plan: rows per day, the same derivation as Vandaag and the week bar.
  const plan = useMemo(() => weekPlan({ weekStart, sessions: plannedSessions, logs: sessionLogs, templateById, today, illness: settings.illnessEpisodes }), [weekStart, plannedSessions, sessionLogs, templateById, today, settings.illnessEpisodes]);
  const easyPace = useEasyPace();
  const places = useTrainingPlaces();
  const profile = useMemo(() => {
    const minutesOf = (s: PlannedSession, t: SessionTemplate) => resolveVariantDuration(t, 'full', s.scheduledDate, program);
    const usualLogs = withoutReturnWeeks(sessionLogs, settings.reentryWeeks);
    return {
      days: dayLoads({ weekStart, plannedSessions, logs: sessionLogs, templates, today, minutesOf, easyPace, places, usualLogs }),
      previous: dayLoads({ weekStart: addDays(weekStart, -7), plannedSessions, logs: sessionLogs, templates, today, minutesOf, easyPace, places, usualLogs }),
      // The Monday of the next week, for the sentence on leg days across the week boundary.
      next: dayLoads({ weekStart: addDays(weekStart, 7), plannedSessions, logs: sessionLogs, templates, today, minutesOf, easyPace, places, usualLogs })[0],
    };
  }, [weekStart, plannedSessions, sessionLogs, templates, today, program, easyPace, places, settings.reentryWeeks]);
  // Races in the planning: a taper training not done after the race lapses.
  const races = useMemo(() => raceDatesOf(plannedSessions, templateById), [plannedSessions, templateById]);
  // Catch-up and merge in the sheet: the same test.
  const selectedTemplate = selected ? templateById.get(selected.templateId) : undefined;
  const selectedCatchUp = !!selected && !!selectedTemplate && !selectedLog && selected.id !== openDraftId
    && catchUpEligibility(selected, selectedTemplate, { logged: false, today: todayISO(), caughtUp: caughtUp.has(selected.id), pause: { leave: settings.leavePeriods, templates: templateById, illness: settings.illnessEpisodes, races, programStart: program?.startDate, merged, toppedUp } }).ok;
  const selectedMerge = selected && selectedCatchUp ? mergeOfferFor(selected, true) : undefined;
  // Top-up: the same test, only in the sheet of the missed training.
  const selectedTopUp = selected && selectedCatchUp ? topUpOfferFor(selected, true) : undefined;
  const progress = weekProgress(sessions, sessionLogs, templateById, leftOutOfCount(plannedSessions, planChangeLog, settings.illnessEpisodes, today, program?.startDate, { periods: settings.leavePeriods, templates: templateById, loggedIds: new Set(sessionLogs.map((l) => l.plannedSessionId)), races, openDraft: openDraftId }));
  const review = weekStart <= today ? buildWeekReview({ weekStart, plannedById, plannedSessions, logs: sessionLogs, templates, program, planChangeLog, asOf: today, illnessEpisodes: settings.illnessEpisodes, leavePeriods: settings.leavePeriods, openDraft: openDraftId, weeklyChecks: settings.weeklyHealthChecks, heartRate: settings.heartRate, intensityCounting: resolveIntensityCounting(settings), keyFocus, injuries: injuryNotes }) : null;
  const heading = weekHeading(position);
  // A week without trainings says so in the sky; the rows about your week are absent.
  const trainings = sessions.filter((s) => templateById.get(s.templateId)?.type !== 'recovery').length;
  const current = weekStart === mondayOfWeek(today);
  // The one box above the days and what waits as row "Voorstel".
  const { box, waiting } = weekBox({ notice: notice.concerns.length > 0, rest: restCard, extra: extraAdvice });
  // Missed in the running week (from the logs): "Week opnieuw plannen" sits under the days with how much. The old
  // row of a catch-up does not count, it is skipped.
  const missed = current ? missedInWeek(sessions, sessionLogs, templateById, { leave: leavePeriods, templates: templateById, illness: settings.illnessEpisodes, races, openDraft: openDraftId, programStart: program?.startDate, merged }) : 0;
  const replanOn = !!program && trainings > 0 && addDays(weekStart, 6) >= today;
  // In a week with only what matters most nothing asks for more: the row then sits quietly in the list below.
  const lapsed = current ? floorLapsed(planChangeLog, plannedSessions).filter((s) => mondayOfWeek(s.scheduledDate) === weekStart) : [];
  const floored = lapsed.length > 0;
  const canReturn = lapsed.some((s) => s.scheduledDate >= placementStartDate(today, new Date(), resolveEveningBefore(settings).time));
  const urgent = missed > 0 && !floored;
  const replanRow = replanOn && <WeekReplanRow key={weekStart} weekStart={weekStart} sub={canReturn ? coachText.floor.backSub : replanSub(urgent ? missed : 0)} lead={floored ? coachText.floor.back : undefined} />;
  // "Alleen het belangrijkste deze week": only for the running week and only when something would lapse.
  const floorPlan = current && program ? weekFloor : undefined;
  const floorRow = floorPlan && <WeekFloorRow plan={floorPlan} templates={templates} />;
  // "Aangepast door ASCEND": one outcome for the row, the sheet and the word on the day row.
  const adjustments = useMemo(() => weekAdjustments(planChangeLog, plannedSessions, templates, weekStart, today, settings.reentryWeeks, returnShortens(settings, program, templateById, today)), [planChangeLog, plannedSessions, templates, weekStart, today, settings, program, templateById]);
  const adjustedIds = useMemo(() => adjustedIdsOf(adjustments), [adjustments]);

  function openWeekOf(date: string) {
    setWeekStart(mondayOfWeek(date));
    scrollMainToTop();
  }

  // A completed session is still selectable: the sheet shows undo instead of start, move or skip.
  function selectSession(session: PlannedSession) {
    setOpenOnMove(false);
    setSelected(session);
  }

  // As on Today: with strength "Bijgehouden in MacroFactor" on, starting a strength session logs it at once.
  function isQuickComplete(template?: SessionTemplate) {
    return template?.type === 'strength' && strengthExternal;
  }

  function startSession(session: PlannedSession, template: SessionTemplate, variant: SessionVariant, feel?: SubjectiveFeel, durationMinutes?: number, extra?: StrengthDoneExtra) {
    if (isQuickComplete(template)) {
      // With a time limit and an outcome at the top.
      void tickOff(logSession, {
        plannedSessionId: session.id,
        templateId: template.id,
        type: template.type,
        variant,
        durationMinutes: durationMinutes ?? resolveVariantDuration(template, variant, session.scheduledDate, program),
        subjectiveFeel: feel,
        rpe: extra?.rpe,
        strengthRir: extra?.rir,
        // Ticked off afterwards: it happened on its own day.
        completedDate: session.scheduledDate < todayISO() ? session.scheduledDate : undefined,
      }, tickNotice);
    } else {
      setLogging({ session, variant });
    }
  }

  // The one way to move, for the action sheet and dragging: a clean move goes at once (undo in the notice); a
  // cascade, clash, rest day or test asks for Akkoord first. Two heavy leg days in a row ask "Toch hier?".
  async function moveTo(sessionId: string, date: string, opts?: DecideOptions): Promise<MoveDecision['action']> {
    // Dropped on a day with exactly one training that may move: the two swap.
    if (opts?.verdict?.kind === 'swap' && opts.verdict.swapWithId) return swapWith(sessionId, opts.verdict.swapWithId);
    const moved = proposeOrTell(() => moveSession(sessionId, date), showFailure);
    if (!moved) return 'none';
    const decision = decideMove(moved, { ...opts, legsClose: legsCloseAt(sessionId, date), restDay: settings.restDay ?? 1, twice: twiceAfterMove(plannedSessions.find((s) => s.id === sessionId), date, { sessions: plannedSessions, logs: sessionLogs, templateById, today: todayISO(), leave: settings.leavePeriods, illness: settings.illnessEpisodes })?.ask });
    if (decision.action === 'none') return decision.action;
    // If your rest day moves along, it is one sheet with both and one undo.
    const follow = restFollow(decision.proposal);
    if (follow) {
      setPendingProposal(withRestDayFollow(decision.proposal, follow));
      return 'ask';
    }
    if (decision.action === 'apply') return (await applyOrTell(decision.proposal)) ? 'apply' : 'none';
    else setPendingProposal(decision.proposal);
    return decision.action;
  }

  // The rest day follows: a training you put on your rest day leads to one proposal with Akkoord to move the rest
  // day to the freed day. Your move stays. Computed on the plan before writing, with your move in it.
  function restFollow(proposal: ScheduleProposal): ScheduleProposal | undefined {
    if (settings.restDayFollows === false) return undefined;
    return restDayFollowAfterMove(proposal, { sessions: plannedSessions, templateById, logs: sessionLogs, today: todayISO(), leave: settings.leavePeriods, restTitle: REST_DAY_COPY[settings.restDayMode ?? 'rest'].title });
  }

  // Swapping, from sheet and drag, goes like moving: clean goes at once, otherwise the sheet with Akkoord and what
  // clashes. If writing fails both stay and the notice says so.
  async function swapWith(sessionId: string, otherId: string): Promise<MoveDecision['action']> {
    let decision: MoveDecision;
    try {
      decision = proposeSwap(sessionId, otherId);
    } catch (err) {
      console.error('Ruilen mislukt:', err);
      showFailure(weekText.notSwapped, weekText.stayed);
      return 'none';
    }
    if (decision.action === 'ask') setPendingProposal(decision.proposal);
    if (decision.action !== 'apply') return decision.action;
    return applyOrTell(decision.proposal).then((ok) => (ok ? 'apply' : 'none'));
  }

  // Change of kind: the choices for an open running training, and with kindFrom the name of what the plan had.
  function kindOptionsFor(session: PlannedSession, logged: boolean): { groups: KindChoiceGroup[]; plannedName?: string } | undefined {
    const template = templateById.get(session.templateId);
    if (!template || !canChangeKind(session, template, { logged, today: todayISO() })) return undefined;
    const plannedName = validKindFrom(session.kindFrom) ? templateById.get(session.kindFrom.templateId)?.name : undefined;
    return { groups: kindChoices(session, templates), plannedName };
  }

  // Change of kind or back to the plan: at once, with undo in the notice; a failure is said there.
  async function kindTo(sessionId: string, to: string | 'plan'): Promise<void> {
    try {
      await changeKind(sessionId, to);
    } catch (err) {
      console.error('Andere soort mislukt:', err);
      showFailure('Dat lukte niet, er is niets veranderd.', err instanceof Error && err.message === KIND_STALE ? KIND_STALE : 'Probeer het zo nog eens.');
    }
  }

  // Dragging: not in the year view and not while a sheet or screen is open.
  const dragOn = settings.dragWeek !== false && !monthView && !selected && !openLog && !logging && !pendingProposal && !adHocOpen && !reviewOpen;
  // The handles stay while a sheet is open or closing; only picking up is off (`enabled`), so they do not flash to
  // empty circles on closing.
  const dragHandles = dragHandlesShown({ setting: settings.dragWeek !== false, monthView });
  const weekDrag = useWeekDrag({
    weekStart,
    enabled: dragOn,
    moveTo,
    onOpenMove: (id) => {
      const session = sessions.find((s) => s.id === id);
      if (session) { setOpenOnMove(true); setSelected(session); }
    },
  });

  // A card with one or more advices for the box (rest day or extra training), without contour lines.
  const adviceCard = (eyebrow: string, list: typeof restCard) => (
    <Card className="flex flex-col gap-3">
      <Eyebrow>{eyebrow}</Eyebrow>
      {list.map((a) => (
        <div key={a.id}>
          <p className="mb-1 text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>{a.title}</p>
          <AdviceItem advice={a} compact />
        </div>
      ))}
    </Card>
  );
  const later = notStartedYet(program, today, plannedSessions, sessionLogs);
  const skyLine = later && weekStart < later.from ? later.week : weekSkyLine(heading.line, trainings);

  return (
    <div className="animate-page-in flex flex-col gap-4 px-4 pb-6">
      {/* Previous and next week sit top right next to the gear: same height and size (44 px), no circle. Absent in the
         year view. */}
      <SkyBand variant="low">
        {/* The arrows sit under the gear, right aligned. */}
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            {monthView ? (
              <div className="flex items-start gap-2">
                <button onClick={() => { setMonthView(false); scrollMainToTop(); }} aria-label="Terug naar de week" className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
                  <Icon name="terug" size={24} />
                </button>
                <div className="min-w-0 flex-1 pt-1">
                  <Eyebrow>Jaaroverzicht</Eyebrow>
                  <h1 className="font-display text-3xl leading-tight" style={{ color: 'var(--color-ink)' }}>{seasonHeader.title}</h1>
                  {seasonHeader.line && <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{seasonHeader.line}</p>}
                </div>
              </div>
            ) : (
              <>
                <h1 className="font-display text-[32px] leading-tight" style={{ color: 'var(--color-ink)' }}>
                  {heading.title}{heading.number !== undefined && <> <Num>{heading.number}</Num></>}
                  {/* The small line with the phase sits under the big number so it never breaks mid-line. */}
                  {skyLine && <>{' '}<span className="block font-sans text-sm" style={{ color: 'var(--color-ink-dim)' }}>{skyLine}</span></>}
                </h1>
                {/* Another week than this one: back with a dim text button in the sky. */}
                {!current && <TextButton tone="dim" className="-mb-2" onClick={() => setWeekStart(mondayOfWeek(today))}>Naar deze week</TextButton>}
              </>
            )}
          </div>
          {!monthView && (
            <div className="-mr-2.5 flex shrink-0 items-center">
              <button
                onClick={() => setWeekStart(addDays(weekStart, -7))}
                className="flex h-11 w-11 items-center justify-center"
                style={{ color: 'var(--color-on-light)' }}
                aria-label="Vorige week"
              >
                <Icon name="terug" size={24} />
              </button>
              <button
                onClick={() => setWeekStart(addDays(weekStart, 7))}
                className="flex h-11 w-11 items-center justify-center"
                style={{ color: 'var(--color-on-light)' }}
                aria-label="Volgende week"
              >
                <Icon name="verder" size={24} />
              </button>
            </div>
          )}
        </header>
      </SkyBand>

      {/* The one box above the days: "Let op", else a rest-day proposal, else an extra training. */}
      {!monthView && box?.kind === 'notice' && <WeekNotice notice={notice} weekStart={weekStart} />}
      {!monthView && box?.kind === 'rest' && adviceCard('Rustdag', box.advice)}
      {!monthView && box?.kind === 'extra' && adviceCard('Extra training', box.advice)}

      {monthView ? (
        <SeasonOverview
          onSelectWeek={(w) => {
            setMonthView(false);
            openWeekOf(w);
          }}
        />
      ) : (
        <>
          <WeekPlanner
            weekStartDate={weekStart}
            sessions={sessions}
            plan={plan}
            templateById={templateById}
            logs={sessionLogs}
            program={program}
            onSelectSession={selectSession}
            adjustedIds={adjustedIds}
            leave={leavePeriods}
            onAddFree={() => setAdHocOpen(true)}
            looseLogs={looseLogs}
            onSelectLog={setOpenLog}
            concernNotes={concernNotes}
            pairNotes={pairNotes}
            weekDrag={weekDrag}
            dragEnabled={dragHandles}
            onOpenPeriod={setOpenPeriodId}
            onOpenWeekOf={openWeekOf}
            holidayNames={holidayNames}
          />
          {/* Right under the days what needs you now: a waiting proposal, and after a missed training "Week opnieuw plannen",
             so it does not sink below the ridge out of view. */}
          {(waiting.length > 0 || (urgent && (floorRow || replanRow))) && (
            <SheetRows label="Wat nu wacht">
              {waiting.map((a) => <WeekProposalRow key={a.id} advice={a} />)}
              {urgent && floorRow}
              {urgent && replanRow}
            </SheetRows>
          )}
          {road && (
            <SheetRows label={ROAD_TITLE}>
              <SheetRow title={ROAD_TITLE} sub={road.line} onClick={openYear} />
            </SheetRows>
          )}
          {/* If your training lapses clearly more often on a weekday: one calm sentence under the days, no change. */}
          <WeekdayPatternLine />
          {/* Load per day stays until Stand shows it (Stand has per week and leg days, not per day). */}
          {profile.days.filter((d) => d.load > 0).length >= 2 && <WeekRidge days={profile.days} previous={profile.previous} next={profile.next} today={today} />}
          {/* The list under the days: one row form, no mint, every row opens something. */}
          <SheetRows label="Meer over deze week">
            <WeekLoadRow weekStart={weekStart} />
            {current && <MuscleWeekEntry place="week" />}
            {hasWeekTally(review) && trainings > 0 && (
              <SheetRow {...weekSoFarRow({ current, ...shiftedProgress(progress, review), doneMinutes, ...elsewhereNotes(review), only: onlyElsewhereText(review) })} onClick={() => setReviewOpen(true)} sheetFrom />
            )}
            <WeekAdjustmentsRow adjustments={adjustments} weekStart={weekStart} current={current} />
            {/* "Week opnieuw plannen": only for the shown week, today and later. */}
            {!urgent && floorRow}
            {!urgent && replanRow}
            <LeavePeriodsRow openId={openPeriodId} onOpenHandled={() => setOpenPeriodId(null)} holidays={holidays} />
            {!road && program && <SheetRow {...seasonRow(trainingGoals.some((g) => g.status === 'active' && !!g.targetDate && g.targetDate >= today))} onClick={openYear} />}
          </SheetRows>
        </>
      )}

      {adHocOpen && (
        <AdHocLogFlow templates={templates} program={program} date={todayISO()} onClose={() => setAdHocOpen(false)} />
      )}

      {reviewOpen && review && <WeekReviewSheet review={review} onClose={() => setReviewOpen(false)} />}

      {mergeOpen && <MergeProposalSheet advice={mergeOpen} onClose={() => setMergeOpen(null)} />}
      {topUpOpen && <MergeProposalSheet advice={topUpOpen} eyebrow="Bijvullen" failed="Niet bijgevuld." onClose={() => setTopUpOpen(null)} />}

      {openLog && (
        <LogView log={openLog} templateName={templateById.get(openLog.templateId)?.name ?? openLog.templateId} onClose={() => setOpenLog(null)} />
      )}

      {selected && templateById.get(selected.templateId) && (
        <SessionActionSheet
          session={selected}
          openBriefing={briefingFor === selected.id}
          startStep={openOnMove ? 'move' : undefined}
          caughtUpOn={!selectedLog && caughtUp.has(selected.id) ? caughtUpNoteFor(caughtUp.get(selected.id)!, selected) : !selectedLog && merged.has(selected.id) ? `samengevoegd ${mergeNoteFor(selected, plannedSessions, merged, (id) => templateById.get(id)?.name) ?? ''}`.trim() : undefined}
          catchUp={selectedCatchUp}
          mergeRow={selectedMerge ? { sub: mergeText(selectedMerge).short, onPick: () => setMergeOpen(mergeAdvice(selectedMerge)) } : undefined}
          topUpRow={selectedTopUp ? { sub: topUpText(selectedTopUp).short, onPick: () => setTopUpOpen(topUpAdvice(selectedTopUp)) } : undefined}
          template={templateById.get(selected.templateId)!}
          allowedPair={pairs.get(selected.id)}
          placeReason={selectedPlace}
          program={program}
          quickComplete={isQuickComplete(templateById.get(selected.templateId))}
          completedLog={selectedLog}
          onOpenLog={selectedLog ? () => setOpenLog(selectedLog) : undefined}
          onDoneAsPlanned={!selectedLog && selected.scheduledDate <= todayISO() && canTickOffAsPlanned(templateById.get(selected.templateId)!, strengthExternal, settings.restDayMode)
            ? () => {
                void tickOff(logSession, asPlannedLog(selected, templateById.get(selected.templateId)!, program, todayISO(), places?.[selected.id]), tickNotice);
                setSelected(null);
              }
            : undefined}
          onStart={(variant, feel, durationMinutes, extra) => {
            startSession(selected, templateById.get(selected.templateId)!, variant, feel, durationMinutes, extra);
            setSelected(null);
          }}
          onLog={(variant) => {
            setLogging({ session: selected, variant, atForm: true });
            setSelected(null);
          }}
          onMove={(date) => {
            // The same Akkoord question as at the handle (test, what a period placed or pushed aside).
            const sel = selected;
            const tpl = templateById.get(sel.templateId);
            const eligible = tpl ? dragEligibility(sel, tpl, { logged: !!selectedLog, today: todayISO(), periods: settings.leavePeriods }) : undefined;
            // No gym, a cold or building up after illness: the question first (engine/week/dayRules.ts).
            const context = moveContext();
            // A closed day (fever, after your goal): no move, with the same sentence as dragging.
            const refused = keptRefusal(context, tpl, date, todayISO());
            if (refused) { showFailure('Niet verplaatst.', refused); setSelected(null); return; }
            const extraAsk = keptAsk(context, tpl, date, todayISO());
            void moveTo(sel.id, date, eligible?.ok ? { askAlways: eligible.askAlways, extraAsk } : extraAsk ? { extraAsk } : undefined);
            setSelected(null);
          }}
          swapOptions={swapOptionsFor(selected.id)}
          onSwap={(otherId) => {
            void swapWith(selected.id, otherId);
            setSelected(null);
          }}
          kindOptions={kindOptionsFor(selected, !!selectedLog)}
          kindAsk={(to) => kindAsksFor(selected.id, to)}
          onKind={(to) => {
            void kindTo(selected.id, to);
            setSelected(null);
          }}
          onKindBack={() => {
            void kindTo(selected.id, 'plan');
            setSelected(null);
          }}
          suggestions={suggestMoves(selected.id)}
          onPickSuggestion={(sug) => {
            const asked = askOfSuggestion(sug);
            if (asked) setPendingProposal(asked);
            else void applyOrTell(sug.proposal);
            setSelected(null);
          }}
          onSkip={() => {
            const skip = proposeOrTell(() => proposeSkip(selected.id), showFailure);
            if (skip) setPendingProposal(skip);
            setSelected(null);
          }}
          onBackOnPlan={() => {
            // Fits on its day: back at once (undo in the notice); a clash asks first.
            const proposal = proposeOrTell(() => proposeBackOnPlan(selected.id), showFailure);
            if (proposal?.resolved && proposal.changes.length === 1) void applyOrTell(proposal);
            else if (proposal && proposal.changes.length > 0) setPendingProposal(proposal);
            setSelected(null);
          }}
          onUndo={() => {
            if (selectedLog) undoLog(selectedLog.id);
            setSelected(null);
          }}
          onClose={() => { setSelected(null); setOpenOnMove(false); }}
        />
      )}

      {logging && templateById.get(logging.session.templateId) && (
        <ExerciseLogger
          template={templateById.get(logging.session.templateId)!}
          plannedSessionId={logging.session.id}
          scheduledDate={logging.session.scheduledDate}
          program={program}
          initialVariant={logging.variant}
          startAtForm={logging.atForm}
          onClose={() => setLogging(null)}
        />
      )}

      {pendingProposal && (
        <RescheduleDialog
          proposal={pendingProposal}
          onApply={() => {
            void applyOrTell(pendingProposal);
            setPendingProposal(null);
          }}
          onCancel={() => setPendingProposal(null)}
        />
      )}
    </div>
  );
}

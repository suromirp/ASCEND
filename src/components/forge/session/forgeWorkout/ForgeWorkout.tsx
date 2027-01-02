// The workout screen of Forge: shows what the engine works out and keeps a draft. With MacroFactor as the source it
// is the same table without fields: the prescription to follow in the gym, and one button to tick off the training.

import { mergeHostLine } from '../../../../engine/history/mergeProposal';
import { useMergedGuests } from '../../../history/useMergedGuests';
import { legFactorsOf } from '../../../../engine/body/legIndexLearning';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrawingsFor } from '../../exercises/useExerciseArtPrefetch';
import { slimStrategy } from '../../../../engine/forge/session/forgeSlim';
import { swipeDeleteOn } from '../../../../engine/forge/session/forgeRows';
import { canSwap } from '../../../../engine/forge/session/addedExercises';
import { firstStrengthLine } from '../../../../engine/planning/beginnerPlan';
import { startAdvice } from '../../../../engine/forge/session/forgeStartAdvice';
import { capLineFor, capRemovedFor, capRemovedLine } from '../../../../engine/forge/session/forgeTimeCap';
import { activeStrengthStrategy } from '../../../../engine/forge/program/strengthProgram';
import { canAddExtra, takenIds } from '../../../../engine/forge/session/sessionExtras';
import { resolveForgeLayout } from '../../../../engine/forge/session/forgeLayout';
import { CALIBRATION_AUTO_LINE, calibrationSlot, isCalibrationRow } from '../../../../engine/forge/session/calibration';
import { bodyLoadView } from '../../../../engine/body/bodyLoad';
import { WeightSheet } from '../../../settings/groups/BodySheets';
import { BodyLoadSheet } from '../../muscles/BodyLoad';
import { loadBodyKg, loadWeight } from '../../../../engine/body/weightTrend';
import { activeRow, exerciseComplete, type RowRef } from '../../../../engine/forge/session/forgeInput';
import { exerciseOf, progress, type WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import { supersetView } from '../../../../engine/forge/session/superset';
import { legDayLine } from '../../../../engine/forge/session/forgeWorkout/legDayLine';
import { leftOnMachine } from '../../../../engine/forge/session/forgeWorkout/plateLoad';
import { isLegHeavyTemplate } from '../../../../engine/planning/scheduler';
import { resolveStrengthSettings } from '../../../../engine/forge/program/strengthSettings/strengthSettings';
import type { Program } from '../../../../models/program';
import type { SessionTemplate, SessionVariant } from '../../../../models/training';
import { useAppData } from '../../../../state/AppDataContext';
import { forgeComplaintHint } from '../../../../engine/body/painForge';
import { addDays, todayISO } from '../../../../utils/dates';
import { draftKey } from '../../../../utils/loggerDraft';
import { useBackToClose } from '../../../../utils/useBackToClose';
import { Portal } from '../../../core/Portal';
import { useGuardedSave } from '../../../body/useLegEase';
import { asksReserve } from '../../../../engine/forge/session/forgeReckon';
import { heavierStillOpen, heavierText, raisedFrom, raisedReason, raisedShown, raisedUndoable } from '../../../../engine/forge/session/forgeHeavier';
import { adjustText, fitStillOpen, noFitText as noFitLine, stillOpen } from '../../../../engine/forge/session/forgeAdjust';
import { ownWeightsFor } from '../../../../engine/forge/exercises/machineWeights';
import { appendEvents, deriveChanges, unseenCount, type ForgeCause } from '../../../../engine/forge/session/forgeLog/forgeLogEvents';
import type { ForgeEvent } from '../../../../models/forgeLog';
import { makeId } from '../../../../utils/id';
import { sessionIsDead } from '../../../../engine/forge/session/forgeSession';
import { useSessionWorld } from '../useForgeSession';
import { readSession } from '../../../../utils/forgeSessionStore';
import { useNavigate } from 'react-router-dom';
import { useWakeLock } from '../useWakeLock';
import { useRestNotice } from '../useRestNotice';
import { resolveDeviceNotices } from '../../../../engine/core/deviceNotices';
import { moreRest, type Rest } from '../forgeWorkoutHelpers';
import { ForgeLock } from '../lock/ForgeLock';
import { lockShows } from '../../../../engine/settings/forgeLockSetting';
import { stepsAround } from '../../../../engine/forge/session/forgeSteps';
import { ExerciseBlock } from '../exerciseBlock/ExerciseBlock';
import { OtherSessionRunning } from '../OtherSessionRunning';
import { columnOfDraft, poundLine } from '../forgeDraft';
import { beforeBarbell } from '../../../../engine/planning/strengthStart';
import { AddExtraButton, AddExtraSheet } from '../ExtraSheets';
import { useForgeDraft } from '../useForgeDraft';
import { useForgeClock } from '../useForgeClock';
import { useLearnedWeights } from '../../exercises/useLearnedWeights';
import { useForgeSheets } from '../useForgeSheets';
import { useForgeDock } from '../useForgeDock';
import { useForgeScroll } from '../useForgeScroll';
import { useForgeRowEdits } from '../useForgeRowEdits';
import { ForgeDock } from '../ForgeDock';
import { ForgeSheets } from '../ForgeSheets';
import { REST_DONE_LINGER_MS, useRestAlert } from '../useRestAlert';
import { doesLess } from '../../../../engine/forge/session/shortPlan';
import { ladderHint, ladderLines } from '../../../../engine/forge/program/forgeLadder';
import { ladderStateFor } from '../../../../engine/goals/skillLadder';
import { useForgePager, useLater } from '../useForgePager';
import { REST_BAR_ROOM, RestBar } from '../ForgeTimers';
import { ForgeIntro } from '../ForgeIntro';
import { GymLine, GymSwitchSheet, MachineSetupSheet } from '../../exercises/GymDevice';
import { swappedForName } from '../../../../engine/forge/session/exerciseSwaps';
import { RESTART_STOP } from '../../../../engine/forge/program/restartAfterBreak';
import { lightWeekText } from '../../../../text/lightWeek';
import { LIGHT_WORKOUT_LINE, restartWorkoutLine } from '../../../../engine/forge/program/lightWeek';
import { rampFullLabel, rampSlot, rampWorkoutLine } from '../../../../engine/forge/program/strengthRamp';
import { setsOf } from '../../../../engine/forge/program/prescribedSets';
import { ForgeHeader } from '../ForgeHeader';
import { LegEasePanel } from '../LegEasePanel';
import { comesBackSlots } from '../../../../engine/forge/session/leftOutFacts';
import { warmSourceNow } from '../../../../engine/forge/session/warmupLater';
import { calibrationProposal } from './calibrationProposal';
import { exerciseActions } from './exerciseActions';
import { shortActions } from './shortActions';
import { tickActions } from './tickActions';
import { useBlockActions } from './useBlockActions';
import { useForgeHints } from './useForgeHints';
import { useReplan } from './useReplan';
import { useSessionContent } from './useSessionContent';
import { useWorkoutPlan } from './useWorkoutPlan';
import { orderNotice } from '../../../../engine/forge/program/orderNotice';

// A reason older than this no longer belongs to the next change of the rows.
const CAUSE_MAX_AGE_MS = 2000;

interface ForgeWorkoutProps {
  template: SessionTemplate;
  plannedSessionId?: string;
  scheduledDate?: string;
  program?: Program | null;
  initialVariant?: SessionVariant;
  startAtForm?: boolean;
  // Opens on "Verkorte versie".
  startShort?: boolean;
  // The prescription for a training on a later day: no ticking, no finishing, no draft, and the screen may turn off.
  preview?: boolean;
  onClose: () => void;
}

export function ForgeWorkout(props: ForgeWorkoutProps) {
  const { strengthExternal } = useAppData();
  const world = useSessionWorld();
  const myKey = `${draftKey(props.template.id, props.plannedSessionId, props.scheduledDate)}:forge`;
  // Asked again after removing or "Begrepen": when a third training started elsewhere meanwhile, the sheet says so
  // and does not let two run at once.
  const findOther = () => {
    // Ticking off from "Vandaag" or "Week" (`startAtForm`) and only looking do not belong to a session.
    if (props.preview || props.startAtForm || strengthExternal) return undefined;
    const live = readSession();
    if (!live || live.pointer.key === myKey) return undefined;
    return sessionIsDead(live.pointer, world) ? undefined : live;
  };
  const [other, setOther] = useState(findOther);
  // After the old training is removed this one starts; every other choice closes this screen.
  if (other) return <OtherSessionRunning key={`${other.pointer.key}\u0001${other.startedAt}`} session={other} onClose={props.onClose} onDiscarded={() => setOther(findOther())} />;
  return <ForgeWorkoutInner {...props} />;
}

function ForgeWorkoutInner({
  template,
  plannedSessionId,
  scheduledDate,
  program,
  initialVariant = 'full',
  startAtForm = false,
  startShort = false,
  preview = false,
  onClose,
}: ForgeWorkoutProps) {
  const { settings, updateSettings, strengthExternal, templates, plannedSessions, sessionLogs, injuryNotes, trainingGoals, goalMilestones, strengthProgramStrategies, leftOut } = useAppData();
  const mergedGuests = useMergedGuests();
  // The active strength strategy; Slim reads its focus.
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const navigate = useNavigate();
  // The date of the start, so that the training keeps its day past midnight.
  const [today] = useState(() => todayISO());
  const date = scheduledDate ?? today;
  // Goes through `slimStrategy`, like "Week per spier", so that a focus with levels is the same in both.
  const { strategyId, block } = useMemo(() => slimStrategy(strategy, templates, { program, date }), [strategy, templates, program, date]);
  // With MacroFactor as the source, and when only looking, this is the prescription without fields.
  const readOnly = strengthExternal || preview;
  const strength = useMemo(() => resolveStrengthSettings(settings.strengthModel), [settings.strengthModel]);
  const bodyKg = loadBodyKg(settings);
  // Your own weight and the share of it that counts.
  const loadW = loadWeight(settings);
  const [bodyLoadSlot, setBodyLoadSlot] = useState<string | null>(null);
  const [weightOpen, setWeightOpen] = useState(false);
  const [calLater, setCalLater] = useState(false);
  const [calState, setCalState] = useState<{ phase: 'open' | 'added'; name: string }>({ phase: 'open', name: '' });
  // The stops of a machine, remembered when you tick a set.
  const learned = useLearnedWeights({ remember: strength.learnStands, readOnly, profile: strength.profile, logs: sessionLogs });
  // The same context as the adjusting during the training.
  const reckonCtx = { bodyKg, profile: strength.profile, workSets: strength.workSets, maxToFailure: strength.estimateUpTo, stackWeights: strength.stackWeights, on: strength.enabled && strength.reckon && !readOnly };
  // The key of the draft: the training, the planned session and the day.
  const key = `${draftKey(template.id, plannedSessionId, scheduledDate)}:forge`;
  const session = useSessionContent({ key, template, plannedSessionId, program, initialVariant, preview, strengthExternal, date, today, strategyId, block, strength, settings, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones });
  const { restored, calAccepted, setCalAccepted, sessionSwaps, blockSwaps, sessionAdded, sessionExtras, addingExtra, setAddingExtra, allSlots, capped, reference, priorityOf, order, slots } = session;

  const planned = useWorkoutPlan({ key, session, template, plannedSessionId, program, preview, readOnly, date, strategyId, bodyKg, strength, settings, templates, plannedSessions, sessionLogs, injuryNotes, trainingGoals });
  const { baseCtx, rampWeekNo, legEase, easeHow, easeOn, effSlots, sessionSlots, calBlocked, opening } = planned;
  const [workout, setWorkout] = useState<WorkoutExercise[]>(opening.workout);
  // Says what fell away when the training opened, by the first state of the session, and then stays.
  // In your very first strength training nothing was longer before, so a line about shortening means nothing. What a
  // short version leaves out is your own choice, not the limit.
  const [firstEver] = useState(() => !sessionLogs.some((l) => l.type === 'strength'));
  const [capLine] = useState(() => (firstEver || session.short ? undefined : capLineFor(capped, workout)));
  const words = strength.words;
  const [startLine] = useState(() => firstStrengthLine(template, date, program, sessionLogs));
  // The phone is locked and Forge stands above the lock with its own screen (`lock/ForgeLock.tsx`).
  const [locked, setLocked] = useState(false);
  const { startedAt, pauses, paused, lastAction, awayMs, dismissBreak, begin, togglePause, answerBreak } = useForgeClock(restored, readOnly, settings, locked);
  const later = useLater();
  const [rest, setRest] = useState<Rest | undefined>(() => (restored?.rest && restored.rest.endsAt > Date.now() - REST_DONE_LINGER_MS ? restored.rest : undefined));
  // The plan or what you did last time. Holds within this training; a new one starts on the plan.
  const [column, setColumn] = useState<'target' | 'previous'>(() => columnOfDraft(restored));
  const sh = useForgeSheets(startAtForm && !preview, startShort && !readOnly);
  const hints = useForgeHints();
  const { quickRir, cleanAsk, poundKept, lighter, setLighter, heavier, raised, fellBack, whyOpen, noFit, setNoFit, heavyTip, setHeavyTip } = hints;
  // The question and the band belong to the ladder lines, so they are off without them.
  const stepsOn = strength.ladderRow;
  const cleanOn = stepsOn && strength.askClean;
  const bandOn = stepsOn && strength.askBand;
  // The course of the training: what Forge adjusted, what was carried over and what you changed yourself. The
  // calibration set is in it as an added set, with Forge as the one who added it.
  const [forgeLog, setForgeLog] = useState<ForgeEvent[]>(opening.log);
  const [seenAt, setSeenAt] = useState<number>(() => (restored && typeof restored.seen === 'number' ? restored.seen : 0));
  // What caused the next change of the rows; without a cause it is no event. The time stamp makes sure that an action
  // that changed nothing leaves no cause behind for a later, unrelated change.
  const cause = useRef<{ why: ForgeCause; at: number }>({ why: { kind: 'negeer' }, at: 0 });
  const markCause = (why: ForgeCause) => { cause.current = { why, at: Date.now() }; };
  const prevWorkout = useRef(workout);
  // The drawings for the cards in the header.
  useDrawingsFor(useMemo(() => workout.map((e) => e.exerciseId), [workout]), !preview);
  // The set that is next, and the exercises that are folded.
  const [activeRef, setActiveRef] = useState<RowRef | undefined>(() => activeRow(workout));
  const [folded, setFolded] = useState<Record<string, boolean>>(() => Object.fromEntries(workout.filter(exerciseComplete).map((e) => [e.slot, true])));
  const { paged, pagerEl, page, pageRef, onPagerScroll, jumpTo, pageToOpen, pageToSlot } = useForgePager(resolveForgeLayout(settings) === 'scherm', workout, activeRef, later);
  // The exercise as it was when you started to edit this field (see `applyWeight`).
  const baseRef = useRef<{ key: string; ex: WorkoutExercise } | null>(null);
  const dockApi = useForgeDock({ workout, setWorkout, setActiveRef, begin, markCause, baseRef, strength, bodyKg, readOnly, reckonCtx });
  const { dock, dockH, closeDock, openField } = dockApi;
  const { scrollEl, headerEl, scrollToRow } = useForgeScroll(pageRef, dock, dockH, rest && !readOnly ? REST_BAR_ROOM : 0);
  // To a set of another exercise: first its page, then the set.
  const goToRow = (list: WorkoutExercise[], at: RowRef) => {
    const slid = pageToSlot(list, at.slot);
    later(() => scrollToRow(at.rowId), slid ? 450 : 0);
  };

  // Not above the lock: in your pocket the screen would stay on, with buttons that work without your code.
  useWakeLock(strength.keepScreenOn && !preview && !locked);

  // The first time you open a machine (a field or its menu), Forge takes its weights from your logs.
  const openSlot = sh.menuFor ?? dock?.slot;
  useEffect(() => {
    const ex = openSlot ? workout.find((e) => e.slot === openSlot) : undefined;
    if (ex) learned.onOpen(ex.exerciseId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSlot]);

  const { dropDraft } = useForgeDraft({ key, template, plannedSessionId, scheduledDate, variant: initialVariant, readOnly, startedAt, pauses, lastAction, workout, easeOn, rest, column, forgeLog, seenAt, stepSwaps: sessionSwaps, exerciseSwaps: blockSwaps, added: sessionAdded, calAccepted, extra: sessionExtras, short: session.short, order });
  // Your actions move the last moment of acting: ticking a set, typing, swapping an exercise.
  const firstWorkout = useRef(workout);
  useEffect(() => {
    if (workout !== firstWorkout.current) lastAction.current = Date.now();
  }, [workout, lastAction]);

  // The course follows the rows: each change of kilos, reps or reserve becomes an event, with the cause the action
  // gave. Ticking, planning again and swapping do not.
  useEffect(() => {
    const before = prevWorkout.current;
    prevWorkout.current = workout;
    const { why: given, at } = cause.current;
    cause.current = { why: { kind: 'negeer' }, at: 0 };
    const why: ForgeCause = Date.now() - at <= CAUSE_MAX_AGE_MS ? given : { kind: 'negeer' };
    if (readOnly || before === workout) return;
    const events = deriveChanges(before, workout, why, Date.now(), () => makeId('fe'));
    if (events.length > 0) setForgeLog((l) => appendEvents(l, events));
  }, [workout, readOnly]);

  const alerted = useRestAlert(rest, setRest, strength);
  const startRest = (next: Rest) => {
    alerted.current = null;
    setRest(next);
  };

  // The same end time as a notice of the phone, for when the screen is off.
  useRestNotice(readOnly ? undefined : rest, resolveDeviceNotices(settings).rest, strength.restAlert);

  // Back leaves the training as it is (the draft stays); discarding goes through the menu.
  useBackToClose(true, onClose);

  const legDay = isLegHeavyTemplate(template);
  const checkIns = settings.morningCheckIns;
  const legSafe = legFactorsOf(settings).safe;
  const legLine = useMemo(() => (legDay ? legDayLine(date, { today, logs: sessionLogs, templates, program, bodyKg, sore: { injuries: injuryNotes, checkIns: checkIns ?? [] }, excludeId: plannedSessionId, factor: legSafe, noIndex: firstEver }) : undefined), [legDay, firstEver, date, today, sessionLogs, templates, program, bodyKg, injuryNotes, checkIns, plannedSessionId, legSafe]);
  const guard = useGuardedSave();
  // Once something is ticked the training stays as it is: ticked rows never go.
  const started = workout.some((e) => e.rows.some((r) => r.done));

  const { replan, restartStop, gymOpen, setGymOpen, setupFor, setSetupFor, gymNote, gymInfo, gymMove, applyStrength, switchGym, saveGear, loadPlates, rampFull } = useReplan({ session, planned, hints, workout, setWorkout, forgeLog, setForgeLog, activeRef, setActiveRef, setFolded, markCause, baseRef, started, readOnly, date, strategyId, strength, settings, updateSettings });
  const gymShown = !strengthExternal && strength.profiles.length > 1;
  const gymLine = gymShown ? <GymLine name={strength.profile.name} {...(!readOnly ? { onSwitch: () => setGymOpen(true) } : {})} {...(gymNote ? { note: gymNote } : {})} {...(gymInfo ? { info: gymInfo } : {})} move={gymMove} /> : null;
  // A light week can be stopped too, as long as nothing was ticked and there is a block to write it on.
  const lightStop = !readOnly && !started && !preview && baseCtx.light && (baseCtx.light.restart || strategyId) ? { ...restartStop, label: baseCtx.light.restart ? RESTART_STOP : lightWeekText.own.trainThrough } : undefined;
  const restartLight = !readOnly && baseCtx.light?.restart ? baseCtx.light : undefined;
  // The numbers come from the same sets as Forge plans, never from a count of its own.
  const rampFullSets = setsOf(slots);
  const rampNowSets = baseCtx.ramp ? setsOf(slots.map((s) => rampSlot(s, baseCtx.ramp!, baseCtx.rampSets?.[s.id]))) : undefined;
  // The count of sets is that of the whole training, so it is no help in a short version.
  const rampLine = !readOnly && !session.short && baseCtx.ramp && rampWeekNo ? rampWorkoutLine(rampWeekNo, rampNowSets, rampFullSets) : undefined;
  const easeState = readOnly ? undefined : legEase.state;
  const legPanel = easeState && (easeState.offer.state === 'offer' || easeState.offer.state === 'eased') ? (
    <LegEasePanel easeState={easeState} legEase={legEase} guard={guard} easeOn={easeOn} started={started} legLine={legLine} slots={slots} easeHow={easeHow} modelEnabled={strength.enabled} replan={replan} />
  ) : null;
  const { done, total } = progress(workout);
  // What Forge did or saw since you last opened the course, without solved notices.
  const news = unseenCount(forgeLog, seenAt, workout);
  const { setExercise, undo, addSetLogged, removeSetLogged, undoRemove } = useForgeRowEdits({ workout, setWorkout, setForgeLog, begin, baseRef, readOnly });

  const adjustCtx = { bodyKg, profile: strength.profile, workSets: strength.workSets, maxToFailure: strength.estimateUpTo, stackWeights: strength.stackWeights };
  const { tick, tickAll, take, takeLighter, takeHeavier, undoHeavier, takeBack, chooseQuickRir, answerLeft, chooseClean, chooseBand } = tickActions({ workout, setWorkout, activeRef, setActiveRef, setFolded, setForgeLog, rest, setRest, alerted, dock, closeDock, baseRef, hints, learned, strength, bodyKg, reckonCtx, adjustCtx, readOnly, cleanOn, begin, markCause, setExercise, later, pageToOpen, scrollToRow, goToRow });

  const comesBack = useMemo(() => comesBackSlots(plannedSessions.find((s) => s.id === plannedSessionId), { sessions: plannedSessions, logs: sessionLogs, templates, model: settings.strengthModel }), [plannedSessions, plannedSessionId, sessionLogs, templates, settings.strengthModel]);

  const { stepTo, savePounds, swap, saveStrength, removeAddedExercise, addExtra, removeExtra, removeLeftOut, undoStepSwap, undoBlockSwap, startTurns, stopTurns, goToTurn } = exerciseActions({ template, plannedSessionId, leftOut: { back: comesBack, takeOff: leftOut.takeOff }, session, planned, hints, workout, setWorkout, setForgeLog, learned, strength, settings, updateSettings, readOnly, paged, begin, markCause, setExercise, later, jumpTo, setActiveRef, setRest, goToRow });

  const { startShort: openShort, takeShort } = shortActions({ session, planned, workout, setWorkout, sessionLogs, forgeLog, begin, markCause, setActiveRef, setRest, later, goToRow });

  const actions = useBlockActions({ handlers: { tick, tickAll, openField, take, setExercise, takeLighter, takeHeavier, undoHeavier, takeBack, addSetLogged, removeSetLogged, undoRemove, chooseQuickRir, savePounds, learnedUndo: learned.undo, stepTo, goToTurn, chooseBand, chooseClean }, sheets: sh, hints, setColumn, setFolded, setBodyLoadSlot });

  // The state of the ladder per exercise, from your logs up to the day of this training.
  const ladderIds = workout.map((e) => e.exerciseId).join('|');
  const ladderStates = useMemo(() => {
    const out = new Map<string, ReturnType<typeof ladderStateFor>>();
    if (!stepsOn) return out;
    for (const id of ladderIds.split('|')) if (!out.has(id)) out.set(id, ladderStateFor(id, sessionLogs, date));
    return out;
  }, [ladderIds, sessionLogs, date, stepsOn]);

  const bottomPad = dockH > 0 ? dockH + (rest && !readOnly ? REST_BAR_ROOM : 0) + 16 : `calc(${rest ? 120 : 48}px + var(--edge-bottom))`;
  // Only when the training opens: not when only looking and not after the first action.
  const mountainNotice = !readOnly && !startedAt;
  // At the same moment. The "Akkoord" holds from the next time you open the training, because this screen keeps
  // `sessionSwaps`.
  const stepNotice = !readOnly && !startedAt && strength.stepProposal;
  // The proposal for the calibration set, only before the first action.
  const calSlot = !readOnly && !startedAt && !calLater && strength.calibrationMode === 'vragen' && !calBlocked
    ? calibrationSlot(workout) : undefined;
  const calibration = calibrationProposal({ calSlot, calState, setCalState, setCalLater, setCalAccepted, workout, setWorkout, forgeLog, setForgeLog, begin, templateId: template.id, plannedSessionId, scheduledDate, initialVariant, onClose, navigate });
  // Only when the merge holds now.
  const mergeLine = mergeHostLine(plannedSessions.find((s) => s.id === plannedSessionId), plannedSessions, mergedGuests, (id) => templates.find((t) => t.id === id)?.name);
  const orderLine = useMemo(() => orderNotice({ given: capped.slots.map((s) => s.id), order, templateId: template.id, templates, logs: sessionLogs }), [capped.slots, order, template.id, templates, sessionLogs]);
  const intro = <ForgeIntro templateId={template.id} date={date} program={program} preview={preview} readOnly={readOnly} mountainNotice={mountainNotice} stepNotice={stepNotice} calibration={calibration} capLine={capLine} startLine={startLine} lightLine={restartLight ? restartWorkoutLine(restartLight.setsFactor) : !readOnly && baseCtx.light ? LIGHT_WORKOUT_LINE : undefined} restartStop={lightStop} rampLine={rampLine} rampFull={rampLine && !started && !preview && strategyId ? { ...rampFull, label: rampFullLabel(rampFullSets) } : undefined} legLine={legLine} legPanel={legPanel} gymLine={gymLine} mergeLine={mergeLine} orderLine={orderLine} />;
  // The advice is there once per kind, at the first exercise that needs it.
  const adviceSlots = new Set<string>();
  const adviceSeen = new Set<string>();
  for (const e of workout) {
    const line = startAdvice(e, exerciseOf(e));
    if (line && !adviceSeen.has(line)) { adviceSeen.add(line); adviceSlots.add(e.slot); }
  }
  const insteadOf = (ex: WorkoutExercise) => swappedForName({ exerciseSwaps: blockSwaps }, template.id, ex.slot, ex.exerciseId, date);
  const exerciseBlock = (ex: WorkoutExercise, i: number) => {
    const capRemoved = capRemovedFor(capped, ex, effSlots);
    const superset = supersetView(workout, ex);
    const lines = stepsOn && ex.known ? ladderLines(exerciseOf(ex)) : undefined;
    return (
    <ExerciseBlock
              key={ex.slot}
              ex={ex}
              platesLeft={leftOnMachine(workout, ex, strength.profile)}
              startAdviceOn={adviceSlots.has(ex.slot)}
              first={paged || i === 0}
              paged={paged}
              readOnly={readOnly}
              column={column}
              note={strength.exerciseNotes[ex.exerciseId]}
              active={activeRef?.slot === ex.slot ? activeRef.rowId : undefined}
              field={dock?.slot === ex.slot ? dock : null}
              selected={dock?.slot === ex.slot && dockApi.selected}
              folded={!paged && !!folded[ex.slot] && exerciseComplete(ex)}
              profile={strength.profile}
              showPlates={strength.showPlates}
              lighterText={lighter[ex.slot] && stillOpen(ex, lighter[ex.slot]) ? adjustText(stillOpen(ex, lighter[ex.slot])!, exerciseOf(ex)) : undefined}
              heavierText={heavier[ex.slot] && heavierStillOpen(ex, heavier[ex.slot]) ? heavierText(heavierStillOpen(ex, heavier[ex.slot])!, exerciseOf(ex)) : undefined}
              raisedView={!readOnly && raisedShown(ex, raised[ex.slot]) ? {
                from: Object.fromEntries(ex.rows.map((r) => [r.id, raisedFrom(ex, raised[ex.slot], r.id)]).filter(([, kg]) => kg !== undefined)) as Record<string, number>,
                reason: whyOpen === ex.slot ? raisedReason(raised[ex.slot]) : undefined,
                undo: raisedUndoable(ex, raised[ex.slot]),
              } : undefined}
              fellBackText={!readOnly && !exerciseComplete(ex) ? fellBack[ex.slot] : undefined}
              noFitText={noFit[ex.slot] && !lighter[ex.slot] && !exerciseComplete(ex) && fitStillOpen(ex, noFit[ex.slot]) ? noFitLine(noFit[ex.slot], !!ownWeightsFor(strength.profile, exerciseOf(ex))) : undefined}
              heavyTip={heavyTip[ex.slot] && !lighter[ex.slot] && !exerciseComplete(ex) && fitStillOpen(ex, heavyTip[ex.slot]) ? heavyTip[ex.slot].text : undefined}
              rirAsValue={strength.rirPrefill === 'target'}
              words={words}
              warmName={warmSourceNow(workout, ex)}
              swipeOn={swipeDeleteOn(settings)}
              undoText={undo?.slot === ex.slot ? `Set ${undo.label} verwijderd` : undefined}
              quickRirRow={quickRir?.slot === ex.slot && asksReserve(ex, quickRir.rowId, strength.enabled && strength.assumedCounts, strength.quickRirMode === 'vaker' ? 'vaker' : 'twijfel', strength.enabled && strength.leftCounts) ? quickRir.rowId : undefined}
              capText={capRemoved > 0 ? capRemovedLine(capRemoved) : undefined}
              learnedLine={learned.lineFor(ex, exerciseComplete(ex))}
              ladderLines={lines}
              bodyLoad={bodyLoadView(exerciseOf(ex), loadW, settings.weightForLoad)?.chip}
              painHint={!readOnly && !exerciseComplete(ex) ? forgeComplaintHint(exerciseOf(ex), injuryNotes, date) : undefined}
              ladderHint={lines ? ladderHint(exerciseOf(ex), ladderStates.get(ex.exerciseId)) : undefined}
              backFrom={comesBack.get(ex.slot)?.leftOutOn}
              insteadOf={insteadOf(ex)}
              supersetWith={superset?.name}
              supersetRest={superset?.restSec}
              supersetNext={superset?.otherNext && !readOnly}
              calibrationLine={!readOnly && ex.rows.some(isCalibrationRow) ? CALIBRATION_AUTO_LINE : undefined}
              canStep={!!lines && !readOnly && canSwap(sessionSlots, ex)}
              bandOn={bandOn}
              cleanRow={cleanAsk?.slot === ex.slot && cleanOn ? cleanAsk.rowId : undefined}
              poundText={!readOnly && !poundKept[ex.slot] && ex.rows.some((r) => r.done) ? poundLine(ex, strength.profile) : undefined}
              act={actions}
            />
    );
  };

  const extraButton = !readOnly && workout.length > 0 && canAddExtra(sessionExtras) ? <AddExtraButton onClick={() => setAddingExtra(true)} /> : null;

  return (
    <Portal>
      <div ref={scrollEl} id="forge-scroll" className={`fixed inset-0 z-50 animate-fade-in ${paged ? 'flex flex-col overflow-hidden' : 'overflow-y-auto'}`} style={{ background: 'var(--color-bg)' }}>
        <div className={paged ? 'mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col' : 'mx-auto max-w-md'} style={paged ? undefined : { paddingBottom: bottomPad }}>
          <ForgeHeader
            headerRef={headerEl}
            title={template.name}
            preview={preview}
            readOnly={readOnly}
            padOpen={!!dockApi.dock && !readOnly}
            startedAt={startedAt}
            pauses={pauses}
            paused={paused}
            done={done}
            total={total}
            news={news}
            paged={paged}
            workout={workout}
            page={page}
            reference={reference}
            priorityOf={priorityOf}
            onClose={onClose}
            onMenu={() => sh.setWorkoutMenu(true)}
            onFinish={() => sh.setFinishing(true)}
            onLog={() => { sh.setLogOpen(true); setSeenAt(Date.now()); }}
            onResume={togglePause}
            onJump={jumpTo}
          />
          {!paged && intro}
          {workout.length === 0 && (
            <p className="px-4 pt-6 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Deze training heeft nog geen oefeningen.</p>
          )}

          {paged ? (
            <div ref={pagerEl} className="forge-pager min-h-0 flex-1" onScroll={onPagerScroll} data-testid="forge-pager">
              {workout.map((ex, i) => (
                <div key={ex.slot} className="forge-page" data-forge-page={i} style={{ paddingBottom: bottomPad }}>
                  {i === 0 && intro}
                  {exerciseBlock(ex, i)}
                  {extraButton}
                </div>
              ))}
            </div>
          ) : (
            <>
              {workout.map((ex, i) => exerciseBlock(ex, i))}
              {extraButton}
            </>
          )}
        </div>

        {rest && !readOnly && (
          <RestBar
            rest={rest}
            lift={dockH}
            onAdd={(s) => setRest((r) => r && moreRest(r, s))}
            onSkip={() => setRest(undefined)}
          />
        )}
      </div>

      <ForgeLock
        shows={lockShows(settings.forgeOnLock)}
        on={!readOnly && !paused && !sh.finishing}
        locked={locked}
        onLocked={setLocked}
        title={template.name}
        workout={workout}
        profile={strength.profile}
        activeRef={activeRef}
        rest={rest}
        setRest={setRest}
        startedAt={startedAt}
        pauses={pauses}
        asks={strength.quickRir}
        restAuto={strength.restAuto}
        onTick={tick}
        around={(at, field, value) => stepsAround(at.ex, field, value, strength)}
        onSet={dockApi.changeField}
        onStep={dockApi.stepField}
        onType={(at) => dockApi.openField(at.slot, at.rowId, at.field)}
        typing={dockApi.dock}
        onTyped={dockApi.closeDock}
        onLeft={answerLeft}
        onChoose={(at) => { setActiveRef(at); goToRow(workout, at); }}
        onFinish={() => sh.setFinishing(true)}
      />

      <ForgeDock api={dockApi} workout={workout} strength={strength} readOnly={readOnly} overLock={locked} onLoading={loadPlates} />

      <ForgeSheets
        sh={sh}
        template={template}
        plannedSessionId={plannedSessionId}
        scheduledDate={scheduledDate}
        date={date}
        program={program}
        initialVariant={initialVariant}
        readOnly={readOnly}
        preview={preview}
        strength={strength}
        bodyKg={bodyKg}
        workout={workout}
        effSlots={sessionSlots}
        forgeLog={forgeLog}
        noFit={noFit}
        setWorkout={setWorkout}
        setNoFit={setNoFit}
        setLighter={setLighter}
        setHeavyTip={setHeavyTip}
        activeSlot={activeRef?.slot}
        saveGear={saveGear}
        startRest={startRest}
        markCause={markCause}
        setExercise={setExercise}
        take={take}
        removeSetLogged={removeSetLogged}
        addSetLogged={addSetLogged}
        tickAll={tickAll}
        swap={swap}
        cleanOn={cleanOn}
        chooseClean={chooseClean}
        removeAddedExercise={removeAddedExercise}
        removeExtra={removeExtra}
        comesBack={comesBack}
        removeLeftOut={removeLeftOut}
        startTurns={startTurns}
        stopTurns={stopTurns}
        {...(!started && !readOnly ? { machineSetup: (slot: string) => setSetupFor(workout.find((e) => e.slot === slot)?.exerciseId ?? null) } : {})}
        planSlots={allSlots}
        undoStepSwap={undoStepSwap}
        undoBlockSwap={undoBlockSwap}
        // From what is stored, so the way back is gone once you took it; the line in the card keeps to this session.
        insteadOf={(ex) => swappedForName(settings.strengthModel, template.id, ex.slot, ex.exerciseId, addDays(todayISO(), 1))}
        saveStrength={saveStrength}
        startedAt={startedAt}
        pauses={pauses}
        paused={paused}
        togglePause={togglePause}
        awayMs={awayMs}
        dismissBreak={dismissBreak}
        answerBreak={answerBreak}
        later={later}
        short={!readOnly && workout.length > 0 ? { current: session.short, less: doesLess(session.short), start: openShort, take: takeShort } : undefined}
        onAddExtra={!readOnly && workout.length > 0 && canAddExtra(sessionExtras) ? () => setAddingExtra(true) : undefined}
        dropDraft={dropDraft}
        onClose={onClose}
      />
      {bodyLoadSlot && (() => {
        const ex = workout.find((w) => w.slot === bodyLoadSlot);
        const view = ex ? bodyLoadView(exerciseOf(ex), loadW, settings.weightForLoad) : undefined;
        return ex && view ? <BodyLoadSheet name={ex.name} view={view} onAdjust={() => setWeightOpen(true)} onClose={() => setBodyLoadSlot(null)} /> : null;
      })()}
      {weightOpen && <WeightSheet onClose={() => setWeightOpen(false)} />}
      {gymOpen && <GymSwitchSheet started={started} profiles={strength.profiles} activeId={strength.profile.id} onPick={switchGym} onClose={() => setGymOpen(false)} />}
      {setupFor && <MachineSetupSheet exerciseId={setupFor} ticked={workout.some((e) => e.exerciseId === setupFor && e.rows.some((r) => r.done))} onSave={(next) => applyStrength(next, 'Opslaan lukte niet. Probeer het opnieuw.')} onClose={() => setSetupFor(null)} />}
      {addingExtra && <AddExtraSheet inWorkout={takenIds(workout, sessionExtras)} light={beforeBarbell(template)} onPick={addExtra} onClose={() => setAddingExtra(false)} />}
    </Portal>
  );
}

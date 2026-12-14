// ASCEND: het workoutscherm van Forge. Opbouw en werking zoals MacroFactor
// Workouts, in de stijl van ASCEND (steen en contour, één gouden knop):
// per oefening een tabel die altijd open staat, alles vooringevuld, één tik
// per set, de rusttimer start vanzelf, en bij een stang de schijven per kant.
// Besluit: docs/beslissingen/2026-10-22-forge-workoutscherm.md. Alle regels
// staan in engine/forgeWorkout.ts; dit bestand toont ze en bewaart een concept.
//
// Met MacroFactor als bron (Instellingen, Krachttraining bijhouden) is het
// dezelfde tabel zonder invulvelden: het voorschrift om in de sportschool mee
// te kijken, en één knop om de training af te vinken.

import { mergeHostLine } from '../../engine/mergeProposal';
import { useMergedGuests } from '../useMergedGuests';
import { legFactorsOf } from '../../engine/legIndexLearning';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { exerciseById } from '../../data/exercises';
import { useDrawingsFor } from '../useExerciseArtPrefetch';
import { slimBudgetFor, slimStrategy } from '../../engine/forgeSlim';
import { useBudgetShadowLog } from './useBudgetShadowLog';
import { restoreDropped, swipeDeleteOn } from '../../engine/forgeRows';
import { canSwap, sessionPrescription, withoutAddedSlot, workoutWithoutAdded } from '../../engine/addedExercises';
import { firstStrengthLine } from '../../engine/beginnerPlan';
import { startAdvice } from '../../engine/forgeStartAdvice';
import { capLineFor, capRemovedFor, capRemovedLine, referenceMinutes, resolveTimeCap, roleLabel } from '../../engine/forgeTimeCap';
import { forgeShown } from '../../engine/forgeShown';
import { activeStrengthStrategy } from '../../engine/strengthProgram';
import { canAddExtra, canPickExtra, extraSlotId, extraSlotsFor, planExtra, planWithExtras, sessionSlotsWith, stepTarget, takenIds } from '../../engine/sessionExtras';
import { withoutStepSwap } from '../../engine/stepSwaps';
import { hasMountainGoal } from '../../engine/mountainMuscles';
import { resolveForgeLayout } from '../../engine/forgeLayout';
import { CALIBRATION_ACCEPT_FACT, CALIBRATION_AUTO_LINE, calibrationBlock, calibrationSlot, hasCalibrationRow, isCalibrationRow, syncAutoCalibration, syncCalibrationFor, withAutoCalibration } from '../../engine/calibration';
import { bodyLoadView } from '../../engine/bodyLoad';
import { WeightSheet } from '../settings/groups/LichaamSheets';
import { BodyLoadSheet } from './BodyLoad';
import { loadBodyKg, loadWeight } from '../../engine/weightTrend';
import {
  activeRow,
  draftReplanned,
  resumeDraft,
  exerciseComplete,
  makeSnap,
  takeTarget,
  type RowRef,
} from '../../engine/forgeInput';
import {
  exerciseOf,
  legDayLine,
  planExercise,
  planStateBefore,
  progress,
  restRuleOf,
  tickAllRows,
  tickRow,
  type PlanContext,
  type PlanExerciseOptions,
  type WorkoutExercise,
} from '../../engine/forgeWorkout';
import { profileFor } from '../../engine/strengthWeights';
import { isLegHeavyTemplate } from '../../engine/scheduler';
import { normalizeStrengthSettings, resolveStrengthSettings, type StrengthSettings } from '../../engine/strengthSettings';
import { withTimeout } from '../../utils/withTimeout';
import type { Program } from '../../models/program';
import { quietWeeks } from '../../engine/quietWeeks';
import { closingRecoveries } from '../../engine/goalClosingState';
import { strengthTrainingOn } from '../../engine/strengthTraining';
import type { ExercisePrescription, SessionTemplate, SessionVariant } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { forgeComplaintHint } from '../../engine/painForge';
import { todayISO } from '../../utils/dates';
import { haptics } from '../../utils/haptics';
import { reducedMotion } from '../../utils/motion';
import { clearDraft, draftKey, loadDraft } from '../../utils/loggerDraft';
import { primeAudio } from '../../utils/sound';
import { useBackToClose } from '../../utils/useBackToClose';
import { Portal } from '../Portal';
import { useGuardedSave, useLegEase } from '../useLegEase';
import { decisionFor, easeBecause, easeSlots } from '../../engine/legDayEase';
import { resolveLegEaseHow } from '../../engine/legEaseSettings';
import { asksReserve, undoRaise } from '../../engine/forgeReckon';
import { poundStackProposal } from '../../engine/poundStack';
import { applyHeavier, heavierStillOpen, heavierText, raisedFrom, raisedReason, raisedShown, raisedUndoable, settleAfterRir, settleAfterTick, suggestHeavier, undoRaised, type Heavier, type Raised } from '../../engine/forgeHeavier';
import { adjustText, applyLighter, fitStillOpen, noFitText as noFitLine, stillOpen, suggestLighter, suggestOwnWeights, tooHeavy, type Adjustment, type NoFit } from '../../engine/forgeAdjust';
import { ownWeightsFor, withMachineSetup } from '../../engine/machineWeights';
import { appendEvents, deriveChanges, noFitEvent, spotterEvents, underRangeEvent, unseenCount, type ForgeCause, type ForgeEvent } from '../../engine/forgeLog';
import { makeId } from '../../utils/id';
import { sessionIsDead } from '../../engine/forgeSession';
import { useSessionWorld } from './useForgeSession';
import { otherDraftHasCalibration, readSession, rememberTrainingReturn } from '../../utils/forgeSessionStore';
import { useNavigate } from 'react-router-dom';
import { jumpRoute } from '../settings/jump';

// Zoals AFTER_SHEET_MS in YourWeek: eerst sluit het scherm, dan pas de sprong.
const AFTER_SCREEN_MS = 280;
import { useWakeLock } from './useWakeLock';
import { useRestNotice } from './useRestNotice';
import { resolveDeviceNotices } from '../../engine/deviceNotices';
import { type Rest, clock, type BlockActions } from './forgeWorkoutHelpers';
import { ExerciseBlock } from './ExerciseBlock';
import { OtherSessionRunning } from './OtherSessionRunning';
import { calAcceptedOf, columnOfDraft, draftFromStore, initialForgeLog, poundLine, sessionAddedExercises, sessionExtrasOf, sessionStepSwaps, type WorkoutDraft } from './forgeDraft';
import { AddExtraButton, AddExtraSheet } from './ExtraSheets';
import { useForgeDraft } from './useForgeDraft';
import { useForgeClock } from './useForgeClock';
import { useForgeStands } from './useForgeStands';
import { useForgeSheets } from './useForgeSheets';
import { useForgeDock } from './useForgeDock';
import { useForgeScroll } from './useForgeScroll';
import { useForgeRowEdits } from './useForgeRowEdits';
import { ForgeDock } from './ForgeDock';
import { ForgeSheets } from './ForgeSheets';
import { ownWeightsTickedAll } from '../../engine/toestelStanden';
import { REST_DONE_LINGER_MS, useRestAlert } from './useRestAlert';
import { asksClean, ladderHint, ladderLines, withBand, withClean } from '../../engine/forgeLadder';
import { ladderStateFor } from '../../engine/skillLadder';
import type { SetBand } from '../../models/training';
import { restNameAfter, useForgePager, useLater } from './useForgePager';
import { restBeforeNewExercise } from '../../engine/forgeInput';
import { RestBar } from './ForgeTimers';
import { ForgeIntro } from './ForgeIntro';
import { GymLine, GymSwitchSheet, MachineSetupSheet } from './GymDevice';
import { gymSwitchLine, regymWorkout } from '../../engine/gymSwitch';
import { LIGHT_WORKOUT_LINE, lightPlanOn, lightQuietWeek, restartWorkoutLine } from '../../engine/lightWeek';
import { useForgeStop, useRestartStop } from './useRestartStop';
import { rampFullLabel, rampOn, rampSets, rampSlot, rampWorkoutLine, withRampFull } from '../../engine/strengthRamp';
import { setsOf } from '../../engine/prescribedSets';

import { ForgeHeader } from './ForgeHeader';
import { LegEasePanel } from './LegEasePanel';
import { warmSourceNow } from '../../engine/warmupLater';

// Een lichte week (Krachtblok-wizard fase 5): alleen dan komt `light` in het plan; zonder markering hetzelfde plan.
const lightCtx = (model: unknown, date: string): { light?: NonNullable<ReturnType<typeof lightPlanOn>> } => {
  const light = lightPlanOn(model, date);
  return light ? { light } : {};
};

// De opbouw van een nieuw blok (I-385): alleen dan komt `ramp` in het plan, met het weeknummer voor de regel erboven.
const rampCtx = (model: Parameters<typeof rampOn>[0]['model'], strategyId: string | undefined, logs: Parameters<typeof rampOn>[0]['logs'], date: string, templateId: string, slots: readonly ExercisePrescription[]): { ramp?: NonNullable<ReturnType<typeof rampOn>>['ratio']; rampSets?: Record<string, number> } => {
  const ramp = rampOn({ model, strategyId, logs, date, templateId });
  if (!ramp) return {};
  // I-430: de grens per training, dezelfde functie als Week per spier en het overzicht van de wizard.
  const rampSetsNow = rampSets(slots, ramp.ratio, ramp.cap);
  return { ramp: ramp.ratio, ...(rampSetsNow ? { rampSets: rampSetsNow } : {}) };
};

// Een reden die ouder is dan dit hoort niet meer bij de volgende verandering van de rijen.
const CAUSE_MAX_AGE_MS = 2000;

interface ForgeWorkoutProps {
  template: SessionTemplate;
  plannedSessionId?: string;
  scheduledDate?: string;
  program?: Program | null;
  initialVariant?: SessionVariant;
  startAtForm?: boolean;
  // "Hoe je het doet" voor een training van een latere dag: hetzelfde voorschrift
  // als de tabel zonder invulvelden, maar zonder afvinken of afronden, zonder
  // concept en zonder het scherm aan te houden. Bovenaan staat Sluiten.
  preview?: boolean;
  onClose: () => void;
}

// Een sessie per keer: loopt er al een andere training, dan vraagt dit eerst wat je wilt
// (docs/beslissingen/2026-10-29-forge-als-sessie.md). Zonder andere sessie is dit gewoon het scherm.
// Hoe lang bewaren van een andere sportschool of toestelstand mag duren voor de training het zegt.
const GYM_SAVE_MS = 8000;

export function ForgeWorkout(props: ForgeWorkoutProps) {
  const { strengthExternal } = useAppData();
  const world = useSessionWorld();
  const myKey = `${draftKey(props.template.id, props.plannedSessionId, props.scheduledDate)}:forge`;
  // Loopt er een andere training? Ook opnieuw gevraagd na Verwijderen of Begrepen: start ondertussen een derde
  // training ergens anders, dan zegt dit blad dat eerlijk in plaats van er twee tegelijk te laten lopen.
  const findOther = () => {
    // "Gedaan" vanuit Vandaag of Week (startAtForm) en alleen kijken horen niet bij een sessie.
    if (props.preview || props.startAtForm || strengthExternal) return undefined;
    const live = readSession();
    if (!live || live.pointer.key === myKey) return undefined;
    return sessionIsDead(live.pointer, world) ? undefined : live;
  };
  const [other, setOther] = useState(findOther);
  // Na Verwijderen van de oude training (of Begrepen als hij elders al weg was) start deze gewoon; elke andere keuze sluit dit scherm.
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
  preview = false,
  onClose,
}: ForgeWorkoutProps) {
  const { settings, updateSettings, strengthExternal, templates, plannedSessions, sessionLogs, injuryNotes, trainingGoals, goalMilestones, strengthProgramStrategies } = useAppData();
  const mergedGuests = useMergedGuests();
  // De actieve krachtstrategie: Slim leest daar de focus uit (forgePlan, engine/forgeSlim.ts#focusOn).
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const navigate = useNavigate();
  // Datum van de start: de training houdt dezelfde dag, ook over middernacht.
  const [today] = useState(() => todayISO());
  const date = scheduledDate ?? today;
  // Aantal trainingen, minuten en de fase van je doel, voor een focus met niveaus (engine/focusPlan.ts); dezelfde
  // ingang als Week per spier (engine/forgeSlim.ts#slimStrategy).
  const { strategyId, block } = useMemo(() => slimStrategy(strategy, templates, { program, date }), [strategy, templates, program, date]);
  // Met MacroFactor als bron en bij alleen kijken is dit het voorschrift zonder invulvelden.
  const readOnly = strengthExternal || preview;
  const strength = useMemo(() => resolveStrengthSettings(settings.strengthModel), [settings.strengthModel]);
  const bodyKg = loadBodyKg(settings);
  // Eigen gewicht: het gewicht en het aandeel dat meetelt (BodyLoad.tsx); het blad en Gewicht aanpassen.
  const loadW = loadWeight(settings);
  const [bodyLoadSlot, setBodyLoadSlot] = useState<string | null>(null);
  const [weightOpen, setWeightOpen] = useState(false);
  const [calLater, setCalLater] = useState(false);
  const [calState, setCalState] = useState<{ phase: 'open' | 'added'; name: string }>({ phase: 'open', name: '' });
  // De standen van een toestel (engine/toestelStanden.ts): onthouden bij het afvinken, met Terugdraaien.
  const stands = useForgeStands({ remember: strength.learnStands, readOnly, profile: strength.profile, logs: sessionLogs });
  // "Forge rekent mee" (engine/forgeReckon.ts): dezelfde rekening als het bijsturen.
  const reckonCtx = { bodyKg, profile: strength.profile, workSets: strength.workSets, maxToFailure: strength.estimateUpTo, stackWeights: strength.stackWeights, on: strength.enabled && strength.reckon && !readOnly };
  // A program from MacroFactor gives the exercises of the week of this training, and an exercise you added after a
  // proposal with Akkoord comes behind them (engine/forgeSlots.ts, the same list the week review reads).
  const key = `${draftKey(template.id, plannedSessionId, scheduledDate)}:forge`;
  const [restored] = useState(() => {
    // Alleen kijken raakt het concept van de dag zelf niet aan.
    if (preview) return undefined;
    const d = draftFromStore(loadDraft<WorkoutDraft>(key, 'local'));
    if (!d) return undefined;
    // Een sessie eindigt met Afronden of Verwijderen, niet met de tijd; alleen een training die al in je logboek staat is klaar.
    const logged = !!plannedSessionId && sessionLogs.some((l) => l.plannedSessionId === plannedSessionId);
    if (logged) {
      clearDraft(key, 'local');
      return undefined;
    }
    return d;
  });

  // Een ladderstap die je in deze sessie met Akkoord koos (StepProposalNotice.tsx) geldt vanaf de volgende sessie:
  // deze sessie houdt de stappen van het openen, ook in het concept (forgeDraft.ts#sessionStepSwaps), anders wisselt
  // mergeDraft na herladen een onaangeraakte plek midden in de sessie.
  // Je Akkoord op de kaart IJkset is een feit van deze training, niet af te leiden uit de rij: Lichter haalt de rij weg en
  // Terugzetten zet hem terug. Een heropend concept met de set erin telt als aangenomen.
  const [calAccepted, setCalAccepted] = useState(() => calAcceptedOf(restored));
  const [sessionSwaps] = useState(() => sessionStepSwaps(restored, settings.strengthModel?.stepSwaps));
  // Zo ook de toevoegingen van Spieren voor de berg (forgeDraft.ts#sessionAddedExercises): een Akkoord tijdens de sessie
  // geldt vanaf de volgende keer; Uit deze training halen haalt hem ook hier weg.
  const [sessionAdded, setSessionAdded] = useState(() => sessionAddedExercises(restored, settings.strengthModel?.addedExercises));
  // Oefeningen die je in deze sessie zelf erbij zette (engine/sessionExtras.ts, I-237): alleen vandaag, alleen in het
  // concept. Ze staan achter de training en vallen nooit weg door de tijdsgrens: je koos ze zelf.
  const [sessionExtras, setSessionExtras] = useState<string[]>(() => sessionExtrasOf(restored));
  const [addingExtra, setAddingExtra] = useState(false);
  // Hoogstens per krachttraining en de beginnersladder: dezelfde berekening als de Vandaag-kaart
  // (engine/forgeShown.ts, I-291). Alleen de inhoud van deze sessie; de planning blijft zoals hij is.
  const mountainGoal = useMemo(() => strength.mountainMuscles && hasMountainGoal(trainingGoals, goalMilestones), [strength.mountainMuscles, trainingGoals, goalMilestones]);
  // Forge slim: K1, de weekstand en de focus worden eenmalig bij de start gelezen en blijven staan tot de training klaar
  // is. Een horlogeloop die binnenkomt of middernacht mag de oefeningen of de aantallen niet onder je handen veranderen.
  const [slim] = useState(() => slimBudgetFor({ model: settings.strengthModel, logs: sessionLogs, date, week: { plannedSessionId, planned: plannedSessions, templates, today, strategyId, ...(block ? { block } : {}) } }));
  const shown = useMemo(() => forgeShown({ template, date, variant: initialVariant, program, settings, logs: sessionLogs, mountainGoal, week: { plannedSessionId, planned: plannedSessions, templates, today, strategyId, ...(block ? { block } : {}) }, slim, stepSwaps: sessionSwaps, row: plannedSessions.find((s) => s.id === plannedSessionId), added: sessionAdded }), [template, date, initialVariant, program, settings, sessionLogs, mountainGoal, sessionSwaps, sessionAdded, plannedSessionId, plannedSessions, templates, today, strategyId, block, slim]);
  useBudgetShadowLog({ templateId: template.id, date, today, plannedSessionId, shown, logs: sessionLogs, plannedSessions, templates, strengthModel: settings.strengthModel, mountainGoal: !!mountainGoal, slim });
  const allSlots = shown.all;
  const capped = shown.capped;
  const capStrength = settings.forgeCapStrength;
  const capLegs = settings.forgeCapLegs;
  const capSetting = useMemo(() => resolveTimeCap({ forgeCapStrength: capStrength, forgeCapLegs: capLegs }), [capStrength, capLegs]);
  // De referentie voor de regel onder de klok (ForgeHeader.tsx): een gekozen grens, anders 60 of op een beendag 75.
  const reference = referenceMinutes(template, capSetting, date);
  // De rol per plek (Kern, Bijwerk, Extra), uit het voorschrift; een geruilde oefening houdt de rol van zijn plek.
  const priorityBySlot = useMemo(() => new Map([...allSlots, ...extraSlotsFor(sessionExtras)].map((s) => [s.id, s.priority])), [allSlots, sessionExtras]);
  const priorityOf = useCallback((slot: string) => priorityBySlot.get(slot) ?? 'core', [priorityBySlot]);
  const slots = capped.slots;

  // De planning van de rijen, één keer: de geschiedenis per oefening uit de logs.
  // Alleen "Stoppen met rustig terug" verandert hem nog: dan valt `light` weg en rekent de training opnieuw (fase 6).
  const [baseCtx, setBaseCtx] = useState<PlanContext>(() => ({ logs: sessionLogs, templates, program, bodyKg, settings: strength, date, modelOn: strength.enabled, sore: { injuries: injuryNotes, checkIns: settings.morningCheckIns ?? [] }, reentryWeeks: settings.reentryWeeks, legFactor: legFactorsOf(settings).safe, ...lightCtx(settings.strengthModel, date), ...rampCtx(settings.strengthModel, strategyId, sessionLogs, date, template.id, slots) }));
  // Het weeknummer van de opbouw voor de regel boven de training; vast bij het openen, zoals `baseCtx`.
  const [rampWeekNo] = useState(() => rampOn({ model: settings.strengthModel, strategyId, logs: sessionLogs, date })?.week);
  // Lichter bij vermoeide benen (engine/legDayEase.ts): heb je het voor deze training gekozen, dan zijn de
  // voorschriften van de beenoefeningen lichter. De training zelf verandert nooit; dit is alleen dit scherm.
  const legEase = useLegEase(preview ? null : (plannedSessionId ?? null));
  const easeHow = resolveLegEaseHow(settings);
  const decision = !preview && plannedSessionId ? decisionFor(settings.legEaseDays, date, plannedSessionId) : undefined;
  // Met de instelling op Uit maakt een eerder gekozen Lichter de rijen niet stil lichter.
  // Een begonnen training houdt de keuze waarmee hij begon: een later Lichter of Terugzetten op Vandaag
  // verandert afgevinkte rijen niet, dus het paneel volgt dan het concept.
  const [easeOn, setEaseOn] = useState(() => {
    if (legEase.mode === 'uit') return false;
    if (restored && restored.exercises.some((e) => e.rows.some((r) => r.done))) return restored.eased ?? false;
    return decision?.choice === 'lichter';
  });
  const [easeReasons] = useState(() => decision?.reasons ?? []);
  const ease = useMemo(() => (easeOn ? { how: easeHow, because: easeBecause(legEase.state?.signals.reasons ?? easeReasons) } : undefined), [easeOn, easeHow, legEase.state, easeReasons]);
  const ctx = useMemo<PlanContext>(() => ({ ...baseCtx, ...(ease ? { ease } : {}) }), [baseCtx, ease]);
  const effSlots = useMemo(() => (easeOn ? easeSlots(slots, easeHow).slots : slots), [easeOn, slots, easeHow]);
  // De voorschriften van deze sessie met de oefeningen erbij: daarmee rekent Ruilen ook voor zo'n oefening.
  const sessionSlots = useMemo(() => sessionSlotsWith(effSlots, sessionExtras, easeOn ? easeHow : undefined), [effSlots, sessionExtras, easeOn, easeHow]);
  // Waarom de ijkset nu niet kan (engine/calibration.ts): ziek, weg, zonder sportschool, lichter, een ander concept met
  // een ijkset, recent, tocht of test. `pendingCal` leest één keer het concept van een andere lopende training.
  const [pendingCal] = useState(() => !readOnly && otherDraftHasCalibration(key));
  const illnessEpisodes = settings.illnessEpisodes;
  const leavePeriods = settings.leavePeriods;
  // De rustige weken en kracht uit: de ene regel (engine/dayRules.ts) houdt de ijkset ook daar tegen (I-67).
  // Een lichte week telt als rustige week: Automatisch voegt er geen ijkset tot bijna falen aan toe (Warden fase 5,
  // punt 4). Dezelfde markering als de training (`baseCtx.light`, vast bij het openen).
  const quiet = useMemo(
    () => [...quietWeeks({ program, reentryWeeks: settings.reentryWeeks, around: date }), ...(baseCtx.light ? [lightQuietWeek(date)] : [])],
    [program, settings.reentryWeeks, date, baseCtx.light],
  );
  const strengthOff = !strengthTrainingOn(settings);
  // Het herstel na een afgesloten doel: geen ijkset tot en met de laatste dag (Doel afsluiten fase 2).
  const recovery = useMemo(() => closingRecoveries(trainingGoals), [trainingGoals]);
  const calBlockFor = useCallback((eased: boolean) => calibrationBlock({ date, lastAt: strength.calibratedAt, planned: plannedSessions, templates, illness: illnessEpisodes, leave: leavePeriods, eased, pending: pendingCal, quietWeeks: quiet, strengthOff, recovery }), [date, strength.calibratedAt, plannedSessions, templates, illnessEpisodes, leavePeriods, pendingCal, quiet, strengthOff, recovery]);
  const calBlocked = useMemo(() => !!calBlockFor(easeOn), [calBlockFor, easeOn]);
  // IJkset Automatisch erbij: de set staat bij het openen al bij de hoofdoefening, zonder dat de sessie begint. Na
  // Lichter aan of uit en bij een heropend concept dat opnieuw gepland werd geldt dezelfde regel (syncAutoCalibration);
  // een concept dat zijn rijen houdt, houdt ook de ijkset of dat je hem weghaalde.
  const calInput = (eased: boolean, accepted: boolean) => ({ mode: strength.calibrationMode, blocked: !!calBlockFor(eased), accepted, readOnly });
  const [opening] = useState(() => {
    const plan = planWithExtras(slots, sessionExtras, ctx);
    const replanned = draftReplanned(restored?.exercises, restored?.eased, easeOn);
    // Een onaangeraakte oefening krijgt in mergeDraft het plan van nu: met de ijkset erin als het concept hem had.
    const draftCal = restored && !replanned ? restored.exercises.find((e) => hasCalibrationRow([e]))?.slot : undefined;
    const withCal = draftCal ? withAutoCalibration(plan) : undefined;
    const fresh = withCal && withCal.slot === draftCal ? withCal.workout : plan;
    const w = restored ? resumeDraft(restored.exercises, restored.eased, easeOn, fresh) : plan;
    const log = initialForgeLog(w, restored, readOnly);
    // Een heropend concept volgt de stand: staat IJkset op Uit, dan gaat een ijkset die nog open staat eruit.
    if (readOnly || (!replanned && strength.calibrationMode !== 'uit')) return { workout: w, log };
    return syncCalibrationFor(w, log, calInput(easeOn, calAcceptedOf(restored)), Date.now(), () => makeId('fe'));
  });
  const [workout, setWorkout] = useState<WorkoutExercise[]>(opening.workout);
  // De regel "Ingekort tot ongeveer 60 minuten" zegt wat er bij het openen wegviel, bij de eerste stand van de
  // sessie (een heropend concept houdt wat je al deed), en blijft dan staan.
  const [capLine] = useState(() => capLineFor(capped, workout));
  const words = strength.words;
  const [startLine] = useState(() => firstStrengthLine(template, date, program, sessionLogs));
  const { startedAt, pauses, paused, lastAction, awayMs, dismissBreak, begin, togglePause, answerBreak } = useForgeClock(restored, readOnly, settings);
  const later = useLater();
  const [rest, setRest] = useState<Rest | undefined>(() => (restored?.rest && restored.rest.endsAt > Date.now() - REST_DONE_LINGER_MS ? restored.rest : undefined));
  // De tweede kolom van de tabel: het plan, of wat je vorige keer deed. Geldt binnen deze training; een nieuwe begint op het plan.
  const [column, setColumn] = useState<'target' | 'previous'>(() => columnOfDraft(restored));
  // Welk blad open staat (useForgeSheets.ts, getoond door ForgeSheets.tsx).
  const sh = useForgeSheets(startAtForm && !preview);
  // "Hoeveel over?" onder de set die je net afvinkte (alleen als het anders ging, of met Vaker vragen ook de topset en de laatste set; asksReserve).
  const [quickRir, setQuickRir] = useState<{ slot: string; rowId: string } | null>(null);
  // "Ging het netjes?" onder de werkset op een ladderstap die je net afvinkte; de volgende handeling in de oefening haalt hem weg.
  const [cleanAsk, setCleanAsk] = useState<{ slot: string; rowId: string } | null>(null);
  // Calisthenics (docs/beslissingen/2026-11-09-calisthenics-forge-rij.md): de regels en de tik alleen met Stappen bij
  // calisthenics; de vraag en de band horen daarbij en staan anders ook uit.
  const stepsOn = strength.ladderRow;
  const cleanOn = stepsOn && strength.askClean;
  const bandOn = stepsOn && strength.askBand;
  // Oefeningen waarvan je het voorstel "toestel in ponden" liet liggen, deze training.
  const [poundKept, setPoundKept] = useState<Record<string, true>>({});
  // Het voorstel "Lichter?" per oefening, na een set die te zwaar was (engine/forgeAdjust.ts).
  const [lighter, setLighter] = useState<Record<string, Adjustment>>({});
  // Het voorstel "Zwaarder?" per oefening, na een set die beter ging dan gevraagd (engine/forgeHeavier.ts, I-384).
  const [heavier, setHeavier] = useState<Record<string, Heavier>>({});
  // Zelf zetten (I-398): wat Forge per oefening zelf zwaarder zette (voor de pijl, het doorgestreepte gewicht en
  // Ongedaan maken), oefeningen waar het niet meer gebeurt (na Ongedaan maken of een mislukte zwaardere set), de korte
  // melding na terugzetten, en de oefening waarvan de reden open staat. Alleen in het scherm, zoals het voorstel.
  const [raised, setRaised] = useState<Record<string, Raised>>({});
  const [raiseOff, setRaiseOff] = useState<Record<string, true>>({});
  const [fellBack, setFellBack] = useState<Record<string, string>>({});
  const [whyOpen, setWhyOpen] = useState<string | null>(null);
  // Geen gewicht van dit toestel past: de regel die vraagt of je de gewichten invult, per oefening.
  const [noFit, setNoFit] = useState<Record<string, NoFit>>({});
  // Een stille tip na het invullen van de gewichten, als er dan nog steeds niets past.
  const [heavyTip, setHeavyTip] = useState<Record<string, { text: string; rowId?: string; weightKg?: number }>>({});
  // Het verloop van de training: wat Forge bijstuurde, wat doorgevoerd werd en wat jij zelf aanpaste.
  // De ijkset staat in het verloop als gewone toegevoegde set, met Forge als wie hem erbij zette.
  const [forgeLog, setForgeLog] = useState<ForgeEvent[]>(opening.log);
  const [seenAt, setSeenAt] = useState<number>(() => (restored && typeof restored.seen === 'number' ? restored.seen : 0));
  // Waardoor de volgende verandering van de rijen kwam; zonder opgave is het geen gebeurtenis.
  // Met een tijdstempel: een handeling die niets veranderde (dezelfde rijen) laat geen reden achter voor
  // een latere, onafhankelijke verandering.
  const cause = useRef<{ why: ForgeCause; at: number }>({ why: { kind: 'negeer' }, at: 0 });
  const markCause = (why: ForgeCause) => { cause.current = { why, at: Date.now() }; };
  const prevWorkout = useRef(workout);
  // De tekeningen van de oefeningen van deze training, voor de kaartjes in de kop.
  useDrawingsFor(useMemo(() => workout.map((e) => e.exerciseId), [workout]), !preview);
  // De set die nu aan de beurt is, en de oefeningen die zijn ingeklapt.
  const [activeRef, setActiveRef] = useState<RowRef | undefined>(() => activeRow(workout));
  const [folded, setFolded] = useState<Record<string, boolean>>(() => Object.fromEntries(workout.filter(exerciseComplete).map((e) => [e.slot, true])));
  const { paged, pagerEl, page, pageRef, onPagerScroll, jumpTo, pageToOpen } = useForgePager(resolveForgeLayout(settings) === 'scherm', workout, activeRef, later);
  // De oefening zoals hij was toen je dit veld begon te bewerken (zie applyWeight).
  const baseRef = useRef<{ key: string; ex: WorkoutExercise } | null>(null);
  // Het invoerpaneel (useForgeDock.ts) en een set in beeld (useForgeScroll.ts).
  const dockApi = useForgeDock({ workout, setWorkout, setActiveRef, begin, markCause, baseRef, strength, bodyKg, readOnly, reckonCtx });
  const { dock, dockH, closeDock, openField } = dockApi;
  const { scrollEl, headerEl, scrollToRow } = useForgeScroll(pageRef, dock, dockH, rest && !readOnly ? 70 : 0);

  useWakeLock(strength.keepScreenOn && !preview);

  // Een toestel dat je opent (een veld of het menu): de eerste keer neemt Forge de gewichten uit je logs over.
  const openSlot = sh.menuFor ?? dock?.slot;
  useEffect(() => {
    const ex = openSlot ? workout.find((e) => e.slot === openSlot) : undefined;
    if (ex) stands.onOpen(ex.exerciseId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSlot]);

  // Het concept en de wijzer van de sessie (useForgeDraft.ts).
  const { dropDraft } = useForgeDraft({ key, template, plannedSessionId, scheduledDate, variant: initialVariant, readOnly, startedAt, pauses, lastAction, workout, easeOn, rest, column, forgeLog, seenAt, stepSwaps: sessionSwaps, added: sessionAdded, calAccepted, extra: sessionExtras });
  // Jouw handelingen zetten het laatste moment van handelen: een set afvinken, typen, een oefening ruilen.
  const firstWorkout = useRef(workout);
  useEffect(() => {
    if (workout !== firstWorkout.current) lastAction.current = Date.now();
  }, [workout, lastAction]);

  // Het verloop volgt de rijen: elke verandering van kilo's, herhalingen of reserve wordt, met de reden die
  // de handeling opgaf, een gebeurtenis. Afvinken, een nieuwe planning en ruilen zijn dat niet.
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

  // Dezelfde eindtijd als melding van de telefoon, voor als het scherm uit is (useRestNotice.ts).
  useRestNotice(readOnly ? undefined : rest, resolveDeviceNotices(settings).rest, strength.restAlert);

  // Terug laat de training staan (het concept blijft); weggooien gaat via het menu.
  useBackToClose(true, onClose);

  const legDay = isLegHeavyTemplate(template);
  const checkIns = settings.morningCheckIns;
  const legSafe = legFactorsOf(settings).safe;
  const legLine = useMemo(() => (legDay ? legDayLine(date, { logs: sessionLogs, templates, program, bodyKg, sore: { injuries: injuryNotes, checkIns: checkIns ?? [] }, excludeId: plannedSessionId, factor: legSafe }) : undefined), [legDay, date, sessionLogs, templates, program, bodyKg, injuryNotes, checkIns, plannedSessionId, legSafe]);
  const guard = useGuardedSave();
  // Zodra je iets afvinkte, blijft de training zoals hij is: afgevinkte rijen blijven altijd staan.
  const started = workout.some((e) => e.rows.some((r) => r.done));

  // Opnieuw rekenen met of zonder Lichter. Alleen zolang er niets is afgevinkt. `base`: na Stoppen met rustig terug.
  function replan(on: boolean, base: PlanContext = baseCtx) {
    const because = easeBecause(legEase.state?.signals.reasons ?? easeReasons);
    const plan = planWithExtras(slots, sessionExtras, { ...base, ...(on ? { ease: { how: easeHow, because } } : {}) });
    // De ijkset volgt de nieuwe stand: een lichtere training krijgt er geen (calibrationBlock 'eased'), Terugzetten zet
    // hem terug, behalve als je hem zelf weghaalde (dat blijft in het verloop staan).
    const removed = forgeLog.filter((e) => e.kind === 'weggehaald' && isCalibrationRow({ id: e.rowId }));
    const synced = readOnly ? { workout: plan, log: [] } : syncCalibrationFor(plan, [...spotterEvents(plan, Date.now(), () => makeId('fe')), ...removed], calInput(on, calAccepted), Date.now(), () => makeId('fe'));
    const next = synced.workout;
    setEaseOn(on);
    markCause({ kind: 'negeer' });
    setWorkout(next);
    if (!readOnly) setForgeLog(synced.log);
    setLighter({});
    setHeavier({});
    setRaised({});
    setRaiseOff({});
    setFellBack({});
    setNoFit({});
    setHeavyTip({});
    setActiveRef(activeRow(next));
    setFolded({});
  }
  // Rustig terug beginnen (fase 6): stoppen kan zolang er niets is afgevinkt; daarna rekent de training met al je sets.
  // Het hook roept dit pas na het opslaan aan, met de stand van de laatste tekening: was er intussen iets afgevinkt,
  // dan is `replan` false en blijft elke afgevinkte set staan.
  const restartStop = useRestartStop(date, started, (canReplan) => {
    const { light: _gone, ...rest } = baseCtx;
    void _gone;
    setBaseCtx(rest);
    if (canReplan) replan(easeOn, rest);
  });
  // De sportschool in de training (I-383): zichtbaar bij meer dan één, Wisselen en Eigen gewicht en laden zolang er niets
  // is afgevinkt. Eerst bewaren (met een tijdsgrens), dan rekent de training opnieuw met de nieuwe stand.
  const [gymOpen, setGymOpen] = useState(false);
  const [setupFor, setSetupFor] = useState<string | null>(null);
  const [gymNote, setGymNote] = useState<string | undefined>();
  const [gymInfo, setGymInfo] = useState<string | undefined>();
  // Wisselen kan ook als je al sets deed (I-415): wat je deed blijft staan, wat je nog niet deed rekent opnieuw met de
  // nieuwe sportschool (engine/gymSwitch.ts), en Afronden schrijft de sportschool die dan actief is in het log.
  const applyStrength = (next: StrengthSettings, fail: string, to?: string) => {
    setGymNote(undefined);
    setGymInfo(undefined);
    const canReplan = !started;
    const before = workout;
    withTimeout(updateSettings({ strengthModel: next }), GYM_SAVE_MS, 'Opslaan')
      .then(() => {
        const base = { ...baseCtx, settings: resolveStrengthSettings(next) };
        if (canReplan) {
          setBaseCtx(base);
          replan(easeOn, base);
          return;
        }
        if (!to || readOnly) return;
        setBaseCtx(base);
        const because = easeBecause(legEase.state?.signals.reasons ?? easeReasons);
        const plan = planWithExtras(slots, sessionExtras, { ...base, ...(easeOn ? { ease: { how: easeHow, because } } : {}) });
        const keptSlots = regymWorkout(before, plan).kept;
        markCause({ kind: 'negeer' });
        setWorkout((cur) => regymWorkout(cur, plan).workout);
        setLighter({});
        setHeavier({});
        setRaised({});
        setRaiseOff({});
        setFellBack({});
        setNoFit({});
        setHeavyTip({});
        const names = keptSlots.map((slot) => before.find((e) => e.slot === slot)?.name).filter((n): n is string => !!n);
        setGymInfo(`${gymSwitchLine(true, to)}${names.length > 0 ? ` ${names.join(', ')} ${names.length === 1 ? 'rekent' : 'rekenen'} niet opnieuw, want je paste de sets aan.` : ''}`);
      })
      .catch(() => setGymNote(fail));
  };
  const switchGym = (id: string) => applyStrength(normalizeStrengthSettings({ ...settings.strengthModel, activeProfileId: id }) ?? {}, 'Wisselen lukte niet. Probeer het opnieuw.', strength.profiles.find((p) => p.id === id)?.name);
  const gymShown = !strengthExternal && strength.profiles.length > 1;
  const gymLine = gymShown ? <GymLine name={strength.profile.name} {...(!readOnly ? { onSwitch: () => setGymOpen(true) } : {})} {...(gymNote ? { note: gymNote } : {})} {...(gymInfo ? { info: gymInfo } : {})} /> : null;
  const restartLight = !readOnly && baseCtx.light?.restart ? baseCtx.light : undefined;
  // Opbouw (I-385): "Deze week volle volume" markeert deze week en rekent opnieuw met al je sets, zolang niets is
  // afgevinkt; dezelfde weg als Stoppen met rustig terug.
  const rampFull = useForgeStop(started, (m) => withRampFull(m, strategyId ?? '', date), (canReplan) => {
    const { ramp: _gone, rampSets: _goneSets, ...rest } = baseCtx;
    void _gone;
    void _goneSets;
    setBaseCtx(rest);
    if (canReplan) replan(easeOn, rest);
  });
  // De getallen komen uit dezelfde sets als Forge plant (rampSlot met de grens per training), nooit een eigen telling.
  const rampFullSets = setsOf(slots);
  const rampNowSets = baseCtx.ramp ? setsOf(slots.map((s) => rampSlot(s, baseCtx.ramp!, baseCtx.rampSets?.[s.id]))) : undefined;
  const rampLine = !readOnly && baseCtx.ramp && rampWeekNo ? rampWorkoutLine(rampWeekNo, rampNowSets, rampFullSets) : undefined;
  const easeState = readOnly ? undefined : legEase.state;
  const legPanel = easeState && (easeState.offer.state === 'offer' || easeState.offer.state === 'eased') ? (
    <LegEasePanel easeState={easeState} legEase={legEase} guard={guard} easeOn={easeOn} started={started} legLine={legLine} slots={slots} easeHow={easeHow} modelEnabled={strength.enabled} replan={replan} />
  ) : null;
  const { done, total } = progress(workout);
  // Iets nieuws in het verloop: wat Forge deed of zag sinds je het voor het laatst opende, zonder opgeloste meldingen.
  const news = unseenCount(forgeLog, seenAt, workout);
  const { setExercise, undo, addSetLogged, removeSetLogged, undoRemove } = useForgeRowEdits({ workout, setWorkout, setForgeLog, begin, baseRef, readOnly });

  const adjustCtx = { bodyKg, profile: strength.profile, workSets: strength.workSets, maxToFailure: strength.estimateUpTo, stackWeights: strength.stackWeights };
  // Zwaarder voorstellen (I-384): na elke afgevinkte set en na een gekozen RIR opnieuw; een andere tik vervangt het oude voorstel.
  function proposeHeavier(ex: WorkoutExercise | undefined, slot: string, rowId: string) {
    const on = !!ex && !ex.hold && strength.enabled && strength.heavierMode === 'vragen' && !readOnly && !!ex.rows.find((r) => r.id === rowId)?.done;
    const up = on ? suggestHeavier(ex, rowId, adjustCtx) : undefined;
    setHeavier((l) => {
      if (!up && !(slot in l)) return l;
      const { [slot]: _old, ...others } = l;
      void _old;
      return up ? { ...others, [slot]: up } : others;
    });
  }

  // Zelf zetten aan voor deze oefening: de stand Zelf zetten, Forge aan, niet alleen lezen, en niet uitgezet door
  // Ongedaan maken of een mislukte zwaardere set in deze training.
  const selfRaise = (slot: string) => strength.enabled && strength.heavierMode === 'zelf' && !readOnly && !raiseOff[slot];
  // Sets die al bezig zijn en dus blijven staan: het veld dat open staat, en na de rust de set die aan de beurt is.
  function busyRows(slot: string, afterRest: boolean): string[] {
    const out: string[] = [];
    if (dock?.slot === slot) out.push(dock.rowId);
    // Bezig na de rust: alleen als er een rustklok liep en die voorbij is. Zonder rustklok (Rust vanzelf uit) weet Forge
    // niet of je al tilt; dan telt de set die aan de beurt is niet als bezig.
    if (afterRest && rest && rest.endsAt <= clock() && activeRef?.slot === slot) out.push(activeRef.rowId);
    return out;
  }
  const dropSlot = <T,>(l: Record<string, T>, slot: string) => (slot in l ? Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot)) : l);

  function tick(slot: string, rowId: string) {
    if (!readOnly) begin();
    haptics.tap();
    primeAudio();
    baseRef.current = null;
    const raw = tickRow(workout, slot, rowId, Date.now(), restRuleOf(strength));
    // Na het afvinken in vaste volgorde (engine/forgeHeavier.ts#settleAfterTick): mislukte een zwaardere set, dan
    // gaat de rest terug en rekent Forge verder niet; anders rekent Forge mee (de volgende open werkset bijgesteld)
    // en zet het met Zelf zetten de open sets zwaarder. Een houding heeft geen gewicht: daar rekent Forge niet mee.
    const tickedRaw = raw.workout.find((e) => e.slot === slot)!;
    const settled = settleAfterTick(tickedRaw, rowId, { reckon: reckonCtx, adjust: adjustCtx, raised: raised[slot], self: selfRaise(slot), busy: busyRows(slot, false) });
    // Niet 'bijgestuurd' (dat zegt "je koos Zwaarder"): Forge deed het zelf na deze set, zoals bij meerekenen.
    if (settled.fellText !== undefined || settled.raisedNow || settled.reckoned) markCause({ kind: 'meegerekend', via: { slot, rowId } });
    if (settled.raisedChanged) setRaised((l) => (settled.raised ? { ...l, [slot]: settled.raised } : dropSlot(l, slot)));
    if (settled.fellText !== undefined) {
      setRaiseOff((o) => ({ ...o, [slot]: true }));
      setFellBack((f) => ({ ...f, [slot]: settled.fellText! }));
    } else if (settled.raisedNow) setFellBack((f) => dropSlot(f, slot));
    const self = { fell: settled.fellText !== undefined };
    const result = { ...raw, workout: raw.workout.map((e) => (e.slot === slot ? settled.exercise : e)) };
    setWorkout(result.workout);
    // Na het afvinken van de topset of de laatste set: één snelle vraag hoeveel je over had. Een andere tik haalt hem weg.
    const askEx = result.workout.find((e) => e.slot === slot);
    setQuickRir(strength.quickRir && !readOnly && askEx && !askEx.hold && asksReserve(askEx, rowId, strength.enabled && strength.assumedCounts, strength.quickRirMode === 'vaker' ? 'vaker' : 'twijfel', strength.enabled && strength.leftCounts) ? { slot, rowId } : null);
    setCleanAsk(cleanOn && !readOnly && askEx && asksClean(askEx, rowId, exerciseOf(askEx)) ? { slot, rowId } : null);
    // De focus schuift vloeiend naar de volgende open set; is de oefening af, dan
    // klapt hij zacht in en gaat het scherm naar de volgende oefening.
    const ticked = result.workout.find((e) => e.slot === slot)?.rows.find((r) => r.id === rowId)?.done;
    // Na een set die te zwaar was stelt Forge een lichter gewicht voor; een andere tik haalt een oud voorstel weg.
    const tickedEx = result.workout.find((e) => e.slot === slot);
    const live = !!ticked && !!tickedEx && !tickedEx.hold && strength.enabled && strength.adjustLive && !readOnly;
    // Stelde Forge de volgende set al zelf bij (Forge rekent mee), dan geen tweede vraag om lichter.
    const reckonedHere = settled.reckoned;
    // Zette Forge de rest net terug na een mislukte zwaardere set, dan geen tweede vraag om lichter.
    const proposal = live && !reckonedHere && !self.fell ? suggestLighter(tickedEx, rowId, adjustCtx) : undefined;
    // Past er geen enkel gewicht, dan vraagt Forge of je de gewichten van het toestel invult.
    const fit = live && !proposal ? suggestOwnWeights(tickedEx, rowId, adjustCtx) : undefined;
    setLighter((l) => {
      if (!proposal && !(slot in l)) return l;
      const { [slot]: _old, ...others } = l;
      void _old;
      return proposal ? { ...others, [slot]: proposal } : others;
    });
    proposeHeavier(tickedEx, slot, rowId);
    setHeavyTip((l) => (slot in l ? Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot)) : l));
    // Een afgevinkte set op een toestel met blok: het gewicht wordt een stand (alleen onthouden, nooit een vraag).
    if (ticked && tickedEx) {
      const doneRow = tickedEx.rows.find((r) => r.id === rowId);
      stands.onTick(tickedEx, doneRow?.weightKg);
    }
    // Het verloop: een set onder het bereik, en een set waarvoor geen gewicht van het toestel past.
    if (ticked && tickedEx && !readOnly) {
      const tickedRow = tickedEx.rows.find((r) => r.id === rowId);
      const at = Date.now();
      const found: ForgeEvent[] = [];
      if (tickedRow && tooHeavy(tickedRow)) found.push(underRangeEvent(tickedEx, tickedRow, at, makeId('fe')));
      const nf = fit ? noFitEvent(tickedEx, fit, at, makeId('fe')) : undefined;
      if (nf) found.push(nf);
      if (found.length > 0) setForgeLog((l) => appendEvents(l, found));
    }
    setNoFit((l) => {
      if (!fit && !(slot in l)) return l;
      const { [slot]: _old, ...others } = l;
      void _old;
      return fit ? { ...others, [slot]: fit } : others;
    });
    if (ticked) {
      const next = activeRow(result.workout, { slot, rowId });
      setActiveRef(next);
      const after = result.workout.find((e) => e.slot === slot);
      if (after && exerciseComplete(after)) {
        if (dock?.slot === slot) closeDock();
        const calm = reducedMotion();
        pageToOpen(result.workout, calm ? 0 : 700);
        later(() => {
          setFolded((f) => ({ ...f, [slot]: true }));
          if (next) later(() => scrollToRow(next.rowId), calm ? 0 : 320);
        }, calm ? 0 : 380);
      } else if (next) {
        later(() => scrollToRow(next.rowId), 140);
      }
    } else {
      setActiveRef({ slot, rowId });
    }
    if (result.restSec && strength.restAuto) {
      const ex = workout.find((e) => e.slot === slot);
      alerted.current = null;
      setRest({ endsAt: clock() + result.restSec * 1000, total: result.restSec, name: restNameAfter(result.workout, slot, ex?.name ?? ''), nextExercise: restBeforeNewExercise(result.workout, slot) });
    }
  }

  // De voorstellen en de stille tip van één oefening weg, bij alles afvinken en bij ruilen.
  function clearHints(slot: string) {
    const drop = <T,>(l: Record<string, T>) => (slot in l ? Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot)) : l);
    setLighter(drop);
    setHeavier(drop);
    setRaised(drop);
    setRaiseOff(drop);
    setFellBack(drop);
    setNoFit(drop);
    setHeavyTip(drop);
  }

  function tickAll(slot: string) {
    if (!readOnly) begin();
    haptics.tap();
    primeAudio();
    baseRef.current = null;
    clearHints(slot);
    setQuickRir(null);
    setCleanAsk(null);
    const result = tickAllRows(workout, slot, Date.now(), restRuleOf(strength));
    setWorkout(result.workout);
    {
      const before = workout.find((e) => e.slot === slot);
      const after = result.workout.find((e) => e.slot === slot);
      const weights = ownWeightsTickedAll(before, after);
      if (after) for (const w of weights) stands.onTick(after, w);
    }
    const after = result.workout.find((e) => e.slot === slot);
    if (after && exerciseComplete(after)) {
      if (dock?.slot === slot) closeDock();
      const next = activeRow(result.workout);
      setActiveRef(next);
      const calm = reducedMotion();
      pageToOpen(result.workout, calm ? 0 : 700);
      later(() => {
        setFolded((f) => ({ ...f, [slot]: true }));
        if (next) later(() => scrollToRow(next.rowId), calm ? 0 : 320);
      }, calm ? 0 : 380);
    }
    if (result.restSec && strength.restAuto) {
      const ex = workout.find((e) => e.slot === slot);
      alerted.current = null;
      setRest({ endsAt: clock() + result.restSec * 1000, total: result.restSec, name: restNameAfter(result.workout, slot, ex?.name ?? ''), nextExercise: restBeforeNewExercise(result.workout, slot) });
    }
  }

  function take(slot: string, rowId: string) {
    haptics.tap();
    markCause({ kind: 'eigen', edited: { slot, rowId } });
    setExercise(slot, (e) => takeTarget(e, rowId));
    setActiveRef({ slot, rowId });
  }

  // Vaste handelingen voor de tabel (zie BlockActions), die altijd de nieuwste staat gebruiken.
  // "Lichter": het voorgestelde gewicht erin, alleen in sets die nog open en onaangeraakt zijn.
  function takeLighter(slot: string) {
    const adj = lighter[slot];
    haptics.tap();
    if (adj) {
      markCause({ kind: 'bijgestuurd' });
      setExercise(slot, (e) => applyLighter(e, adj));
    }
    setLighter((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot)));
  }

  // "Zwaarder": de voorgestelde gewichten en herhalingen erin, alleen in sets die nog open en onaangeraakt zijn.
  function takeHeavier(slot: string) {
    const h = heavier[slot];
    haptics.tap();
    if (h) {
      markCause({ kind: 'bijgestuurd' });
      setExercise(slot, (e) => applyHeavier(e, h));
    }
    setHeavier((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot)));
  }

  // Ongedaan maken (I-398): alles wat Forge zelf zwaarder zette terug, in open sets die je niet aanraakte. Daarna
  // zet Forge in deze oefening niets meer zelf zwaarder deze training.
  function undoHeavier(slot: string) {
    const r = raised[slot];
    haptics.tap();
    if (r) {
      markCause({ kind: 'eigen' });
      setExercise(slot, (e) => undoRaised(e, r));
    }
    setRaised((l) => dropSlot(l, slot));
    setRaiseOff((o) => ({ ...o, [slot]: true }));
    setWhyOpen((w) => (w === slot ? null : w));
  }

  // Terugzetten: de stap omhoog die Forge na de bovenkant van het bereik zette, ongedaan.
  function takeBack(slot: string) {
    haptics.tap();
    markCause({ kind: 'eigen' });
    setExercise(slot, (e) => undoRaise(e, makeSnap(exerciseOf(e), profileFor(strength.profile, e.dumbbellTotal), bodyKg, e.rows.find((r) => r.kind === 'work')?.weightKg, e.dumbbellTotal)));
  }

  // Je koos bij "Hoeveel over?": de RIR is van jou (niet meer aangenomen), en Forge rekent met die set opnieuw mee.
  function chooseQuickRir(slot: string, rowId: string, rir: number) {
    const ex = workout.find((e) => e.slot === slot);
    setQuickRir(null);
    if (!ex) return;
    haptics.tap();
    // Vaste volgorde in engine/forgeHeavier.ts#settleAfterRir: na een mislukte zwaardere set rekent Forge niet opnieuw;
    // anders eerst een stap op de aangenomen RIR terug, dan meerekenen, en met Zelf zetten opnieuw zwaarder. Is de rust
    // al voorbij, dan blijft de set die aan de beurt is staan.
    const settled = settleAfterRir(ex, rowId, rir, { reckon: reckonCtx, adjust: adjustCtx, raised: raised[slot], self: selfRaise(slot), busy: busyRows(slot, true) });
    markCause(settled.reckoned || settled.raisedNow || settled.undone ? { kind: 'meegerekend', via: { slot, rowId } } : { kind: 'eigen', edited: { slot, rowId } });
    if (settled.raisedChanged) setRaised((l) => (settled.raised ? { ...l, [slot]: settled.raised } : dropSlot(l, slot)));
    setExercise(slot, () => settled.exercise);
    const after = settled.exercise;
    proposeHeavier(after, slot, rowId);
  }

  // "Ging het netjes?": Ja, Nee, of achteraf in het setmenu ook "weet ik niet". Alleen de rij; het log komt bij Afronden.
  function chooseClean(slot: string, rowId: string, clean: boolean | undefined) {
    setCleanAsk(null);
    haptics.tap();
    setExercise(slot, (e) => withClean(e, rowId, clean));
  }

  // De band voor de open sets van deze oefening; een gedane set houdt zijn band.
  function chooseBand(slot: string, band: SetBand | null) {
    if (!readOnly) begin();
    setCleanAsk((c) => (c?.slot === slot ? null : c));
    setExercise(slot, (e) => withBand(e, band));
  }

  // Stap lichter of Stap zwaarder: dezelfde weg als Ruilen, alleen voor dit scherm. Terug naar de oefening van het
  // plan is gewoon "Terug naar", zonder "voor ..." in de kop.
  function stepTo(slot: string, exerciseId: string) {
    // Met de oefeningen erbij (sessionSlots), zoals canStep: ook daar doet de knop wat hij zegt.
    const step = stepTarget(sessionSlots, workout, slot, exerciseId);
    if (!step) return;
    haptics.tap();
    setCleanAsk((c) => (c?.slot === slot ? null : c));
    swap(slot, step.to, { ladderStep: true });
  }

  // Het toestel als ponden opslaan in je sportschool: alleen na een tik op Opslaan.
  function savePounds(slot: string) {
    const ex = workout.find((e) => e.slot === slot);
    const p = ex ? poundStackProposal(ex, strength.profile) : undefined;
    setPoundKept((k) => ({ ...k, [slot]: true }));
    if (!ex || !p) return;
    saveStrength(withMachineSetup(settings.strengthModel, ex.exerciseId, { ranges: [p.range] }));
  }

  const latest = useRef({ tick, tickAll, openField, take, setExercise, takeLighter, takeHeavier, undoHeavier, takeBack, addSetLogged, removeSetLogged, undoRemove, chooseQuickRir, savePounds, standUndo: stands.undo, stepTo, chooseBand, chooseClean });
  useEffect(() => {
    latest.current = { tick, tickAll, openField, take, setExercise, takeLighter, takeHeavier, undoHeavier, takeBack, addSetLogged, removeSetLogged, undoRemove, chooseQuickRir, savePounds, standUndo: stands.undo, stepTo, chooseBand, chooseClean };
  });
  const { setMenuFor, setRowMenu, setRirFor, setFillFor, setSpotterInfo, setSwapFor } = sh;
  const actions = useMemo<BlockActions>(
    () => ({
      column: () => setColumn((c) => (c === 'target' ? 'previous' : 'target')),
      fold: (slot) => setFolded((f) => ({ ...f, [slot]: !f[slot] })),
      menu: (slot) => setMenuFor(slot),
      tick: (slot, rowId) => latest.current.tick(slot, rowId),
      open: (slot, rowId, name) => {
        setCleanAsk((c) => (c?.slot === slot ? null : c));
        latest.current.openField(slot, rowId, name);
      },
      take: (slot, rowId) => latest.current.take(slot, rowId),
      rowMenu: (slot, rowId) => setRowMenu({ slot, rowId }),
      rir: (slot, rowId) => setRirFor({ slot, rowId }),
      quickRir: (slot, rowId, rir) => latest.current.chooseQuickRir(slot, rowId, rir),
      poundSave: (slot) => latest.current.savePounds(slot),
      poundKeep: (slot) => setPoundKept((k) => ({ ...k, [slot]: true })),
      add: (slot) => latest.current.addSetLogged(slot, 'work'),
      remove: (slot, rowId) => latest.current.removeSetLogged(slot, rowId),
      restore: (slot) => latest.current.setExercise(slot, restoreDropped),
      undo: () => latest.current.undoRemove(),
      lighter: (slot) => latest.current.takeLighter(slot),
      heavier: (slot) => latest.current.takeHeavier(slot),
      keepHeavier: (slot) => setHeavier((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot))),
      undoHeavier: (slot) => latest.current.undoHeavier(slot),
      heavierWhy: (slot) => setWhyOpen((w) => (w === slot ? null : slot)),
      unraise: (slot) => latest.current.takeBack(slot),
      keep: (slot) => setLighter((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot))),
      fill: (slot) => setFillFor(slot),
      keepFit: (slot) => setNoFit((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot))),
      spotter: () => setSpotterInfo(true),
      standUndo: () => latest.current.standUndo(),
      step: (slot, exerciseId) => latest.current.stepTo(slot, exerciseId),
      bodyLoad: (slot) => setBodyLoadSlot(slot),
      swapSheet: (slot) => setSwapFor(slot),
      band: (slot, band) => latest.current.chooseBand(slot, band),
      clean: (slot, rowId, clean) => latest.current.chooseClean(slot, rowId, clean),
    }),
    [setMenuFor, setRowMenu, setRirFor, setFillFor, setSpotterInfo, setSwapFor, setBodyLoadSlot],
  );

  // `opts.ladderStep`: de ruil komt van Stap lichter of Stap zwaarder; alleen dan krijgt een ladderstap de rijen van
  // de stap zelf (forgeWorkout.ts#planExercise). Gewoon Ruilen houdt het voorschrift van het model.
  function swap(slot: string, exerciseId: string | null, opts: PlanExerciseOptions = {}) {
    const current = workout.find((e) => e.slot === slot);
    // Vangnet: met een afgevinkte set wordt nooit geruild, want ruilen zet nieuwe rijen neer.
    if (!current || !canSwap(sessionSlots, current)) return;
    const prescription = sessionPrescription(sessionSlots, current);
    if (!prescription) return;
    const state = planStateBefore(ctx, workout, slot);
    const to = exerciseId ? exerciseById(exerciseId) : undefined;
    clearHints(slot);
    stands.dismiss(slot);
    setCleanAsk((c) => (c?.slot === slot ? null : c));
    const swapped = planExercise(prescription, ctx, state, to, opts);
    if (!readOnly) {
      const found = spotterEvents([swapped], Date.now(), () => makeId('fe'));
      if (found.length > 0) setForgeLog((l) => appendEvents(l, found));
    }
    setExercise(slot, () => swapped);
  }

  function saveStrength(next: typeof settings.strengthModel) {
    void updateSettings({ strengthModel: next });
  }

  // "Uit deze training halen": de oefening gaat uit de lijst voor volgende keren. In deze training gaat hij er
  // alleen uit zolang er nog geen set is afgevinkt; afgevinkte sets gaan nooit stil weg.
  function removeAddedExercise(slot: string) {
    saveStrength(withoutAddedSlot(settings.strengthModel, template.id, slot));
    setSessionAdded((a) => withoutAddedSlot({ addedExercises: a }, template.id, slot).addedExercises);
    setWorkout((w) => workoutWithoutAdded(w, slot));
  }

  // Oefening erbij: alleen in deze sessie, als laatste oefening gepland. Het plan verandert niet; dat vraagt Forge pas
  // na Afronden (ForgeSheets.tsx, Vaker in deze training?). Toevoegen is een echte handeling: de sessie begint.
  function addExtra(exerciseId: string) {
    if (readOnly || !canPickExtra(exerciseId, workout, sessionExtras)) return;
    const planned = planExtra(exerciseId, ctx, workout);
    if (!planned) return;
    begin();
    setSessionExtras((ids) => [...ids, exerciseId]);
    const found = spotterEvents([planned], Date.now(), () => makeId('fe'));
    if (found.length > 0) setForgeLog((l) => appendEvents(l, found));
    markCause({ kind: 'negeer' });
    setWorkout((w) => [...w, planned]);
    if (paged) later(() => jumpTo(workout.length), 50);
  }

  // Weer weghalen, zolang er geen set van is afgevinkt.
  function removeExtra(slot: string) {
    const ex = workout.find((e) => e.slot === slot);
    if (!ex || ex.rows.some((r) => r.done)) return;
    setSessionExtras((ids) => ids.filter((id) => extraSlotId(id) !== slot));
    setWorkout((w) => w.filter((e) => e.slot !== slot));
  }

  // "Terug naar ... in je plan": de ladderstap gaat uit je plan, de volgende keer dat je de training opent. Deze sessie
  // blijft zoals hij is.
  function undoStepSwap(slot: string) {
    return updateSettings({ strengthModel: withoutStepSwap(settings.strengthModel, template.id, slot) });
  }


  // De stand van de ladder van elke oefening op een ladder, uit je logs tot de dag van deze training (engine/skillLadder.ts).
  const ladderIds = workout.map((e) => e.exerciseId).join('|');
  const ladderStates = useMemo(() => {
    const out = new Map<string, ReturnType<typeof ladderStateFor>>();
    if (!stepsOn) return out;
    for (const id of ladderIds.split('|')) if (!out.has(id)) out.set(id, ladderStateFor(id, sessionLogs, date));
    return out;
  }, [ladderIds, sessionLogs, date, stepsOn]);

  const bottomPad = dockH > 0 ? dockH + (rest && !readOnly ? 70 : 0) + 16 : rest ? 120 : 48;
  // Het voorstel van Spieren voor de berg, één keer rustig bij het openen van de training waar de oefening bij
  // zou komen (zelfde melding en zelfde Akkoord als in de weekterugblik). Niet bij kijken en niet na de eerste set.
  const mountainNotice = !readOnly && !startedAt;
  // Het voorstel voor een stap op een ladder (StepProposalNotice.tsx): zelfde moment als Spieren voor de berg. Akkoord
  // geldt de volgende keer dat je de training opent; dit scherm houdt `sessionSwaps` en `workout` is één keer opgebouwd.
  const stepNotice = !readOnly && !startedAt && strength.stepProposal;
  // De ijkset (CalibrationNotice.tsx): eens per vier weken, alleen vóór de eerste handeling en nooit in een week met een
  // tocht of test. Akkoord zet een werkset bij de hoofdoefening en onthoudt de dag.
  const calSlot = !readOnly && !startedAt && !calLater && strength.calibrationMode === 'vragen' && !calBlocked
    ? calibrationSlot(workout) : undefined;
  const calEx = calSlot ? workout.find((w) => w.slot === calSlot) : undefined;
  const calibration = calState.phase !== 'open' ? { name: calState.name, phase: calState.phase === 'added' && !hasCalibrationRow(workout) ? 'gone' as const : calState.phase, onAccept: async () => undefined, onLater: () => undefined, onSettings: () => undefined }
    : calEx ? {
      name: calEx.name,
      phase: 'open' as const,
      onAccept: async () => {
        setCalState({ phase: 'added', name: calEx.name });
        setCalAccepted(true);
        // De set krijgt de vaste id van de ijkset: de dag telt pas bij Afronden met hem afgevinkt (calibrationDone),
        // zodat Lichter aan de set mag weghalen zonder dat de vier weken al tellen.
        const synced = syncAutoCalibration(workout, forgeLog, true, Date.now(), () => makeId('fe'), CALIBRATION_ACCEPT_FACT);
        begin();
        setWorkout(synced.workout);
        setForgeLog(synced.log);
      },
      onLater: () => setCalLater(true),
      // Naar de instelling en met de terugknop weer in deze training (App.tsx). Eerst het scherm sluiten, dan pas
      // navigeren: de terugstap van het scherm mag de sprong niet inhalen. De timer wordt bewust niet opgeruimd (dit
      // scherm is dan weg, `navigate` blijft werken, zoals in YourWeek.tsx) en een tweede tik kan niet: onClose haalt
      // het scherm weg. De terugweg vervalt na twee minuten (forgeSessionStore.ts#RETURN_VALID_MS).
      onSettings: () => {
        rememberTrainingReturn({ templateId: template.id, plannedSessionId, scheduledDate, variant: initialVariant });
        onClose();
        window.setTimeout(() => {
          const r = jumpRoute('forge', { jumpTo: 'forge-ijkset', openSheet: true });
          navigate(r.to, { state: r.state });
        }, AFTER_SCREEN_MS);
      },
    } : undefined;
  // Samengevoegd met een gemiste training (I-382): een regel bovenaan, alleen als de samenvoeging nu geldt.
  const mergeLine = mergeHostLine(plannedSessions.find((s) => s.id === plannedSessionId), plannedSessions, mergedGuests, (id) => templates.find((t) => t.id === id)?.name);
  const intro = <ForgeIntro templateId={template.id} date={date} program={program} preview={preview} readOnly={readOnly} mountainNotice={mountainNotice} stepNotice={stepNotice} calibration={calibration} capLine={capLine} startLine={startLine} lightLine={restartLight ? restartWorkoutLine(restartLight.setsFactor) : !readOnly && baseCtx.light ? LIGHT_WORKOUT_LINE : undefined} restartStop={restartLight && !started && !preview ? restartStop : undefined} rampLine={rampLine} rampFull={rampLine && !started && !preview && strategyId ? { ...rampFull, label: rampFullLabel(rampFullSets) } : undefined} legLine={legLine} legPanel={legPanel} gymLine={gymLine} mergeLine={mergeLine} />;
  // Het startadvies staat één keer per soort (stang of vrij gewicht), bij de eerste oefening die het nodig heeft: minder tekst.
  const adviceSlots = new Set<string>();
  const adviceSeen = new Set<string>();
  for (const e of workout) {
    const line = startAdvice(e, exerciseOf(e));
    if (line && !adviceSeen.has(line)) { adviceSeen.add(line); adviceSlots.add(e.slot); }
  }
  const exerciseBlock = (ex: WorkoutExercise, i: number) => {
    const capRemoved = capRemovedFor(capped, ex, effSlots);
    const lines = stepsOn && ex.known ? ladderLines(exerciseOf(ex)) : undefined;
    return (
    <ExerciseBlock
              key={ex.slot}
              ex={ex}
              role={roleLabel(priorityOf(ex.slot))}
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
              standLine={stands.lineFor(ex, exerciseComplete(ex))}
              ladderLines={lines}
              bodyLoad={bodyLoadView(exerciseOf(ex), loadW, settings.weightForLoad)?.chip}
              painHint={!readOnly && !exerciseComplete(ex) ? forgeComplaintHint(exerciseOf(ex), injuryNotes, date) : undefined}
              ladderHint={lines ? ladderHint(exerciseOf(ex), ladderStates.get(ex.exerciseId)) : undefined}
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
            onAdd={(s) => setRest((r) => (r ? { ...r, endsAt: Math.max(Date.now(), r.endsAt) + s * 1000, total: r.total + s } : r))}
            onSkip={() => setRest(undefined)}
          />
        )}
      </div>

      <ForgeDock api={dockApi} workout={workout} strength={strength} readOnly={readOnly} />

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
        {...(!started && !readOnly ? { machineSetup: (slot: string) => setSetupFor(workout.find((e) => e.slot === slot)?.exerciseId ?? null) } : {})}
        planSlots={allSlots}
        undoStepSwap={undoStepSwap}
        saveStrength={saveStrength}
        startedAt={startedAt}
        pauses={pauses}
        paused={paused}
        togglePause={togglePause}
        awayMs={awayMs}
        dismissBreak={dismissBreak}
        answerBreak={answerBreak}
        later={later}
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
      {setupFor && <MachineSetupSheet exerciseId={setupFor} onSave={(next) => applyStrength(next, 'Opslaan lukte niet. Probeer het opnieuw.')} onClose={() => setSetupFor(null)} />}
      {addingExtra && <AddExtraSheet inWorkout={takenIds(workout, sessionExtras)} onPick={addExtra} onClose={() => setAddingExtra(false)} />}
    </Portal>
  );
}

import { formatNumberNL } from '../../utils/number';
import { painReports } from '../../engine/body/pain';
import type { SessionLog, WorkoutDetails } from '../../models/training';
import { getModality } from '../../data/modalities';
import { getCompatibility, COMPATIBILITY_LABEL } from '../../data/garminSuggested';
import { formatDateNL, formatWeekdayDateNL, todayISO } from '../../utils/dates';
import { trainingDayText } from '../../text/trainingDay';
import { DayCorrectionSheet } from './DayCorrectionSheet';
import { ValueCorrectionRow, ValueCorrectionSheet } from './ValueCorrectionSheet';
import { canCorrectValues } from '../../engine/history/valueCorrection';
import { detailFetchMode } from '../../engine/integrations/detailFetch';
import { isUsableRunDetail } from '../../engine/running/detail/buildRunDetail';
import { hasLeftoverDetail, runClimb } from '../../engine/running/runClimb';
import { minutesText } from '../../engine/integrations/activityText';
import { useSheetClose } from '../../utils/useSheetClose';
import { Portal } from '../core/Portal';
import { Card, Eyebrow, SecondaryButton, SheetGrip } from '../core/ui';
import { Icon } from '../core/icons';
import { fromFile, keptNumbersLine, logSource, sourceNoun } from '../../engine/history/logSource';
import { SheetHeader } from '../core/SheetHeader';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { useAppData } from '../../state/AppDataContext';
import { SportFeltBlock } from './sports/SportFeltBlock';
import { TestVerdictCard } from '../running/TestVerdictCard';
import { ZoneUpdateCard } from '../body/ZoneUpdateCard';
import { ShortTestCard } from '../running/ShortTestCard';
import { SHORT_TEST_RUN_ID } from '../../engine/running/shortTest';
import { TEST_TEMPLATE_ID } from '../../engine/running/raceBlock';
import { idHasRole } from '../../engine/planning/templateRoles';
import { ensureOutcomeText, ensureRunDetail, type EnsureOutcome } from '../../storage/history/activityDetail';
import { logKindLabel, logSport } from '../../engine/history/sports';
import { cleanDetails, detailForm, plannedDetails, workoutLine } from '../../engine/history/workoutDetails';
import { buildWorkoutPlan } from '../../engine/forge/session/workoutPlan';
import { WorkoutDetailsFields } from './WorkoutDetailsFields';
import { TrimSheet } from './TrimSheet';
import { GroundRow } from '../running/GroundCards';
import { WatchRouteRow } from '../integrations/WatchRouteRow';
import { ForgeLogSheet } from '../forge/session/ForgeLogSheet';
import { StravaTextButton } from '../integrations/StravaTextButton';
import { isTrimmable, trimOriginalLine, trimRangeLine } from '../../engine/history/trimLog';
import { canRestoreSourceUpdate, sourceOfferLine, sourceUpdateLine, sourceUpdatePreviousLine } from '../../engine/integrations/sourceCorrection';
import { TextButton } from '../core/TextButton';
import { SheetRow, SheetRows } from '../core/SheetRows';
import { LogInfluenceCard } from '../planning/influence/LogInfluenceCard';
import { InfluenceSheet } from '../planning/influence/InfluenceSheet';
import { useDeviation } from '../planning/influence/useInfluence';
import { entryForLog, isNoted } from '../../engine/planning/influence';
import { SweatSheet } from '../body/SweatSheet';
import { entryResultLine, isSweatLog } from '../../engine/body/sweat';
import { RunDetailScreen } from '../running/runDetail/RunDetailScreen';
import { activityFileText } from '../../text/activityFile';
import { runDetailRowLine, runTotalsOf } from '../../engine/running/detailView/detailLines';
import { resolveRunInsight } from '../../engine/running/runInsightSettings';
import { useDetailsOn } from '../running/useRunInsight';
import { MeaningCardView } from '../running/MeaningCard';
import { besideDoneScreen } from '../../engine/running/meaningCard';
import { useBestEffort } from './useBestEffort';
import { doneText } from '../../text/doneScreen';
import { useMeaningCard } from '../running/useMeaningCard';
import { kgLabel } from '../../utils/kg';
import { effectiveStrengthData, shownCorrections } from '../../engine/forge/exercises/exerciseCorrection';
import { ExerciseCorrectionSheet } from '../forge/exercises/ExerciseCorrectionSheet';
import { GymCorrectionSheet } from '../forge/exercises/GymCorrectionSheet';
import { canHaveGym, shownGymCorrection, effectiveGymProfileId } from '../../engine/forge/exercises/gymCorrection';
import { OTHER_GYM_NAME } from '../../engine/forge/exercises/gymDevice';
import { resolveStrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettings';

// Putting the numbers back is local work; longer than this means it is stuck.
const RESTORE_TIMEOUT_MS = 15_000;
const UNDO_TRIM_TIMEOUT_MS = 15_000;
const SOURCE_TIMEOUT_MS = 15_000;

const FEEL_LABEL: Record<string, string> = { better: 'Beter', normal: 'Normaal', worse: 'Slechter' };
const ENVIRONMENT_LABEL: Record<string, string> = { treadmill: 'Loopband', outdoor: 'Buiten' };

/** `manage`: opened from the screen after the training (done/DoneLookBack.tsx), so without what that screen shows. */
export function LogDetailSheet({ log: shown, templateName, onClose, manage = false }: { log: SessionLog; templateName: string; onClose: () => void; manage?: boolean }) {
  const { undoLog, setLogWorkout, restoreFromWatch, undoTrimWatchActivity, restoreSourceUpdate, takeOverSourceNumbers, sessionLogs, templates, program, settings, refresh } = useAppData();
  const navigate = useNavigate();
  // Read fresh, so the sheet follows a change such as your own numbers put back.
  const log = sessionLogs.find((l) => l.id === shown.id) ?? shown;
  // The exercises as they count now, with a "Dit was eigenlijk" correction on top.
  const strengthExercises = [...new Set((effectiveStrengthData(log) ?? []).map((e) => e.exerciseName).filter((n) => n.trim() !== ''))];
  const wasOf = new Map(shownCorrections(log).map((c) => [c.nowName, c.wasName]));
  const [correcting, setCorrecting] = useState(false);
  // The gym of a strength log, with a "Sportschool wijzigen" correction on top.
  const [gymOpen, setGymOpen] = useState(false);
  const [dayOpen, setDayOpen] = useState(false);
  const [valuesOpen, setValuesOpen] = useState(false);
  const ownValues = canCorrectValues(log);
  const gymProfiles = resolveStrengthSettings(settings.strengthModel).profiles;
  const gymShownCorrection = shownGymCorrection(log);
  const gymNameOf = (id: string | undefined): string => (id === undefined ? 'Niet bekend' : (gymProfiles.find((p) => p.id === id)?.name ?? OTHER_GYM_NAME));
  const gymRow = canHaveGym(log) && (gymProfiles.length > 1 || !!log.gymCorrection);
  const activity = log.outdoorData ?? log.cardioData;
  const modality = activity?.modality ? getModality(log.templateId, activity.modality) : undefined;
  const garminType = activity?.garminSuggestedType;
  useBestEffort(log);
  // An older run from the watch gets its kilometres and series once, when the sheet opens. Only when that found
  // nothing or did not finish does a quiet line say so.
  const hasRunDetail = !!log.runDetail;
  const [ensureOutcome, setEnsureOutcome] = useState<EnsureOutcome | undefined>();
  // An older run without kilometres fetches nothing by itself: "Details ophalen" does one run per tap, with a time
  // limit and a visible outcome.
  const fetchMode = detailFetchMode(log, todayISO());
  // The kilometres of a file are made again from the series on this phone, or by choosing the file once more.
  const file = fromFile(log);
  const usableDetail = isUsableRunDetail(log.runDetail);
  // After a tap on "Details ophalen" there is no second, automatic attempt for the same run.
  const tapped = useRef(false);
  const [fetching, setFetching] = useState(false);
  const [manualOutcome, setManualOutcome] = useState<EnsureOutcome | undefined>();
  async function fetchDetails() {
    if (fetching) return;
    tapped.current = true;
    setFetching(true);
    setManualOutcome(undefined);
    const r = await ensureRunDetail(log.id, { timeoutMs: 15_000, manual: true });
    setManualOutcome(r);
    setFetching(false);
    if (r === 'added') refresh();
  }
  useEffect(() => {
    if (log.externalId && !log.trim && (fetchMode === 'auto' || (file && fetchMode === 'button')) && !tapped.current) {
      void ensureRunDetail(log.id).then((r) => {
        setEnsureOutcome(r);
        if (r === 'added') refresh();
      });
    }
  }, [log.id, log.externalId, log.trim, hasRunDetail, fetchMode, file, refresh]);
  const compatibility = garminType ? getCompatibility(log.templateId, garminType) : undefined;
  const detailsOn = useDetailsOn();
  const [detailOpen, setDetailOpen] = useState(false);
  const meaning = useMeaningCard({ place: 'sheet', logIds: [log.id], meaningLogId: log.id });
  const card = manage ? besideDoneScreen(meaning.card) : meaning.card;
  const showRunDetail = !manage && detailsOn && resolveRunInsight(settings.runInsight).detail.show && logSport(log) === 'running' && (!!log.runDetail || !!log.externalId) && !hasLeftoverDetail(log);

  const rows: { label: string; value: string; icon?: 'horloge' | 'notitie' }[] = [];
  const done = workoutLine(log);
  if (done) rows.push({ label: 'Gedaan', value: done });
  if (modality) rows.push({ label: 'Modaliteit', value: modality.label });
  if (activity?.environment) rows.push({ label: 'Omgeving', value: ENVIRONMENT_LABEL[activity.environment] ?? activity.environment });
  if (activity?.guidanceMode) {
    rows.push({
      label: 'Manier van trainen',
      value: activity.guidanceMode === 'ascend_guided' ? 'Volgens ASCEND' : activity.guidanceMode === 'garmin_suggested' ? 'Voorstel van Garmin' : 'Vrije training',
    });
  }
  if (garminType) rows.push({ label: 'Garmin stelde voor', value: garminType });
  // 0 km means "I do not know", so there is no row.
  if (activity?.distanceKm !== undefined && activity.distanceKm > 0) rows.push({ label: 'Afstand', value: `${formatNumberNL(activity.distanceKm, 2)} km` });
  // One number for the climb, the same as in the completion moment and the run detail.
  const climb = runClimb(log);
  if (climb) {
    rows.push({ label: 'Stijging', value: `${formatNumberNL(climb.gainM, 0)} m D+${climb.from === 'log' && activity?.estimatedElevation ? ' (geschat)' : ''}` });
  }
  if (log.outdoorData?.elevationLossM !== undefined) rows.push({ label: 'Daling', value: `${formatNumberNL(log.outdoorData.elevationLossM, 0)} m D−` });
  if (log.outdoorData?.steps !== undefined) rows.push({ label: 'Verdiepingen (trap)', value: `${log.outdoorData.steps}` });
  if (log.outdoorData?.machineVerticalM !== undefined) rows.push({ label: 'Hoogtemeters op toestel', value: `${formatNumberNL(log.outdoorData.machineVerticalM, 0)} m` });
  if (activity?.avgHeartRate !== undefined) rows.push({ label: log.workout ? 'Gem. hartslag, hele training' : 'Gem. hartslag', value: `${activity.avgHeartRate} bpm` });
  // The sheet on its own has it in its numbers line; beside the screen after a training that line is gone.
  if (manage && activity?.maxHeartRate !== undefined) rows.push({ label: doneText.maxHeart, value: `${activity.maxHeartRate} bpm` });
  if (activity?.cadence !== undefined) rows.push({ label: 'Cadans', value: `${activity.cadence}` });
  if (activity?.power !== undefined) rows.push({ label: 'Vermogen', value: `${activity.power} W` });
  if (log.outdoorData?.poles) rows.push({ label: 'Wandelstokken', value: 'Met stokken' });
  if (log.outdoorData?.backpackWeightKg !== undefined) rows.push({ label: 'Rugzakgewicht', value: kgLabel(log.outdoorData.backpackWeightKg) });
  if (log.outdoorData?.terrain) rows.push({ label: 'Terrein', value: log.outdoorData.terrain });
  // On numbers of your own the rating stands in the row you can change.
  if (log.rpe !== undefined && !ownValues) rows.push({ label: 'Zwaarte', value: `${log.rpe} van 10` });
  if (log.legsAtStart) rows.push({ label: 'Benen bij het inlopen', value: log.legsAtStart });
  if (log.strengthRir !== undefined) rows.push({ label: 'Over in zwaarste sets', value: log.strengthRir >= 4 ? '4 of meer' : log.strengthRir === 2.5 ? '2 tot 3' : String(log.strengthRir) });
  const source = logSource(log);
  rows.push({ label: 'Bron', value: source.label, icon: source.icon });
  const pains = painReports(log);
  if (pains.length > 0) {
    rows.push({ label: 'Pijn', value: pains.map((p) => `${p.area}${p.side ? ` ${p.side}` : ''}${log.painReports ? ` ${p.score}/10` : ''}${p.worseDuring ? ', erger' : ''}${p.onBone ? ', op het bot' : ''}`).join('; ') });
  }

  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  // With a heart rate that stands out the block sits at the top; otherwise it is a quiet row lower down.
  const deviation = useDeviation(log);
  const showDeviation = !!deviation && settings.influenceSign !== false;
  const [influenceOpen, setInfluenceOpen] = useState(false);
  const [sweatOpen, setSweatOpen] = useState(false);
  const sweatEntry = settings.sweatEntries?.find((e) => e.logId === log.id);
  const influenceNoted = (() => { const e = entryForLog(settings.influences, log.id); return !!e && isNoted(e); })();
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreNote, setRestoreNote] = useState<string | null>(null);
  const keptLine = keptNumbersLine(log);
  async function putBack() {
    if (restoring) return;
    setRestoring(true);
    setRestoreNote(null);
    try {
      const n = await withTimeout(restoreFromWatch([log.id]), RESTORE_TIMEOUT_MS);
      setConfirmRestore(false);
      if (n === 0) setRestoreNote('Niets terug te zetten. Je getallen staan al zo.');
    } catch (err) {
      setRestoreNote(err instanceof TimeoutError
        ? 'Terugzetten duurt langer dan verwacht. Kijk zo of je getallen terug staan. Zo niet, probeer het nog eens.'
        : 'Terugzetten lukte niet. Er is niets veranderd. Probeer het zo nog eens.');
    } finally {
      setRestoring(false);
    }
  }
  const [trimming, setTrimming] = useState(false);
  const [forgeLogOpen, setForgeLogOpen] = useState(false);
  const [undoingTrim, setUndoingTrim] = useState(false);
  const [trimNote, setTrimNote] = useState<string | null>(null);
  async function putTrimBack() {
    if (undoingTrim) return;
    setUndoingTrim(true);
    setTrimNote(null);
    try {
      const done = await withTimeout(undoTrimWatchActivity(log.id), UNDO_TRIM_TIMEOUT_MS);
      if (!done) setTrimNote('Niets terug te zetten. De training is al zoals hij was.');
    } catch (err) {
      setTrimNote(err instanceof TimeoutError
        ? 'Ongedaan maken duurt langer dan verwacht. Kijk zo of je getallen terug staan. Zo niet, probeer het nog eens.'
        : 'Ongedaan maken lukte niet. Er is niets veranderd. Probeer het zo nog eens.');
    } finally {
      setUndoingTrim(false);
    }
  }
  // Corrections made at the source: "Vorige getallen terugzetten", and "Cijfers overnemen" for a cut log.
  const [sourceBusy, setSourceBusy] = useState(false);
  const [sourceNote, setSourceNote] = useState<string | null>(null);
  async function changeSourceNumbers(work: (id: string) => Promise<boolean>, nothing: string, failed: string) {
    if (sourceBusy) return;
    setSourceBusy(true);
    setSourceNote(null);
    try {
      const done = await withTimeout(work(log.id), SOURCE_TIMEOUT_MS);
      if (!done) setSourceNote(nothing);
    } catch (err) {
      setSourceNote(err instanceof TimeoutError ? 'Dit duurt langer dan verwacht. Kijk zo of de getallen kloppen. Zo niet, probeer het nog eens.' : failed);
    } finally {
      setSourceBusy(false);
    }
  }
  const updateLine = sourceUpdateLine(log);
  const previousLine = sourceUpdatePreviousLine(log);
  const offerLine = sourceOfferLine(log);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Fills in the hard part afterwards, from what was saved or from the plan of that day.
  const [editing, setEditing] = useState<WorkoutDetails | null>(null);
  function startEditing() {
    const template = templates.find((t) => t.id === log.templateId);
    setEditing(log.workout ?? plannedDetails(log.templateId, template ? buildWorkoutPlan(template, log.completedDate, program) : undefined));
  }

  return (
    <>
    <Portal>
      <div
        className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        onClick={requestClose}
      >
        <div ref={sheetRef}
          className={`relative max-h-[85vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <SheetGrip />
        <Card className="rounded-b-none border-b-0 pb-8">
          <div className="-mt-2"><SheetHeader eyebrow={formatDateNL(log.completedDate)} title={templateName} onClose={requestClose} /></div>
          {!manage && (
            <>
              <p className="mt-0.5 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
                {[logKindLabel(log), ...(meaning.summary.facts.main.length > 0 ? meaning.summary.facts.main : [minutesText(log.durationMinutes)])].join(' · ')}
              </p>
              {meaning.summary.facts.extra.length > 0 && (
                <p className="mt-0.5 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{meaning.summary.facts.extra.join(' · ')}</p>
              )}
            </>
          )}

          {/* Also for a log from the watch sync, which on purpose gets no completion moment. */}
          {card.rows.length > 0 && <MeaningCardView card={card} className="mt-3" />}

          {showRunDetail && (
            <div className="mt-3">
              <SheetRows label="Run in detail">
                <SheetRow title="Run in detail" sub={log.runDetail ? runDetailRowLine(log.runDetail, runTotalsOf(log, log.runDetail)) : file ? activityFileText.detail.row : 'Kilometer na kilometer, van je horloge'} onClick={() => setDetailOpen(true)} />
              </SheetRows>
            </div>
          )}

          {!manage && showDeviation && <LogInfluenceCard log={log} deviation={deviation} />}

          {!manage && log.subjectiveFeel && (
            <p className="mt-2 text-xs font-medium" style={{ color: log.subjectiveFeel === 'worse' ? 'var(--color-warning)' : 'var(--color-action)' }}>
              Gevoel: {FEEL_LABEL[log.subjectiveFeel]}
            </p>
          )}

          <SportFeltBlock log={log} />

          {!manage && log.templateId === TEST_TEMPLATE_ID && <div className="mt-3"><TestVerdictCard logId={log.id} /><ZoneUpdateCard logId={log.id} /></div>}
          {!manage && idHasRole(log.templateId, 'race', templates) && <ZoneUpdateCard logId={log.id} />}
          {!manage && log.templateId === SHORT_TEST_RUN_ID && <ShortTestCard logId={log.id} />}

          {file && !hasRunDetail && fetchMode !== 'none' && ensureOutcome && ensureOutcome !== 'added' && ensureOutcome !== 'ready' && ensureOutcome !== 'off' && (
            <p className="mt-3 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{activityFileText.detail.again}</p>
          )}
          {!file && ensureOutcome && (ensureOutcome === 'no-series' || ensureOutcome === 'failed' || ensureOutcome === 'timeout') && !hasRunDetail && (
            <p className="mt-3 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{ensureOutcomeText(ensureOutcome)}</p>
          )}

          {!file && (fetchMode === 'button' || fetching || manualOutcome !== undefined) && (!usableDetail || manualOutcome === 'added') && (
            <div className="mt-4 flex flex-col gap-2">
              {!usableDetail && (
                <SecondaryButton className="w-full" disabled={fetching} onClick={() => void fetchDetails()}>
                  {fetching ? 'Details ophalen…' : manualOutcome === 'failed' || manualOutcome === 'timeout' ? 'Opnieuw proberen' : 'Details ophalen'}
                </SecondaryButton>
              )}
              <p className="text-sm" role="status" style={{ color: 'var(--color-ink-dim)' }}>
                {fetching
                  ? 'Bij intervals.icu, hoogstens 15 seconden.'
                  : manualOutcome
                    ? ensureOutcomeText(manualOutcome, true) ?? 'Niets nieuws op te halen.'
                    : 'Kilometer na kilometer van deze loop, bij intervals.icu. Alleen deze loop.'}
              </p>
            </div>
          )}

          {strengthExercises.length > 0 && (
            <div className="mt-4 flex flex-col">
              <Eyebrow>Oefeningen</Eyebrow>
              {strengthExercises.map((name) => (
                <div key={name} className="flex items-center justify-between gap-3 border-b text-sm" style={{ borderColor: 'var(--color-card-border)' }}>
                  <span className="min-w-0">
                    <span className="block" style={{ color: 'var(--color-ink)' }}>{name}</span>
                    {wasOf.has(name) && <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>Was {wasOf.get(name)}</span>}
                  </span>
                  <TextButton aria-label={`Deze oefening in Forge: ${name}`} onClick={() => { requestClose(); window.setTimeout(() => navigate('/forge', { state: { zoek: name } }), 280); }}>In Forge</TextButton>
                </div>
              ))}
              <div className="mt-1 flex">
                <TextButton tone="dim" onClick={() => setCorrecting(true)}>Dit was eigenlijk</TextButton>
              </div>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between gap-3 border-b text-sm" style={{ borderColor: 'var(--color-card-border)' }} data-testid="log-dag">
            <span className="min-w-0 py-1">
              <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{trainingDayText.row}</span>
              <span className="block" style={{ color: 'var(--color-ink)' }}>{formatWeekdayDateNL(log.completedDate)}</span>
              {log.dayCorrection && <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{trainingDayText.was(formatWeekdayDateNL(log.dayCorrection.wasDate))}</span>}
            </span>
            <TextButton aria-label={trainingDayText.changeAria(formatWeekdayDateNL(log.completedDate))} onClick={() => setDayOpen(true)}>{trainingDayText.change}</TextButton>
          </div>

          {ownValues && <ValueCorrectionRow log={log} onChange={() => setValuesOpen(true)} />}

          {gymRow && (
            <div className="mt-3 flex items-center justify-between gap-3 border-b text-sm" style={{ borderColor: 'var(--color-card-border)' }} data-testid="log-sportschool">
              <span className="min-w-0 py-1">
                <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>Sportschool</span>
                <span className="block" style={{ color: 'var(--color-ink)' }}>{gymNameOf(effectiveGymProfileId(log))}</span>
                {gymShownCorrection && <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>Was {gymNameOf(gymShownCorrection.wasId)}</span>}
              </span>
              <TextButton aria-label={`Sportschool wijzigen, nu ${gymNameOf(effectiveGymProfileId(log))}`} onClick={() => setGymOpen(true)}>Wijzigen</TextButton>
            </div>
          )}

          {log.forgeLog && log.forgeLog.length > 0 && (
            <div className="mt-3 flex">
              <TextButton onClick={() => setForgeLogOpen(true)}>Verloop van de training</TextButton>
            </div>
          )}

          {rows.length > 0 && (
            <div className="mt-4 flex flex-col gap-2">
              {rows.map((r) => (
                <div key={r.label} className="flex items-center justify-between border-b py-1.5 text-sm" style={{ borderColor: 'var(--color-card-border)' }}>
                  <span style={{ color: 'var(--color-ink-dim)' }}>{r.label}</span>
                  <span className="flex items-center gap-1.5" style={{ color: 'var(--color-ink)' }}>
                    {r.icon && <Icon name={r.icon} size={16} />}
                    {r.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {isTrimmable(log) && (log.trim ? (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{trimRangeLine(log.trim)}</p>
              <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{trimOriginalLine(log.trim)}</p>
              <div className="flex"><SecondaryButton onClick={() => void putTrimBack()} disabled={undoingTrim}>{undoingTrim ? 'Bezig…' : 'Inkorten ongedaan maken'}</SecondaryButton></div>
              {trimNote && <p role="status" className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{trimNote}</p>}
            </div>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Een stuk dat niet van jou is, zoals een autorit? Haal het weg.</p>
              <div className="flex"><SecondaryButton onClick={() => setTrimming(true)}>Inkorten</SecondaryButton></div>
            </div>
          ))}

          <GroundRow log={log} />

          {/* Only a tap fetches the track of this run, and only the route is kept. */}
          <WatchRouteRow log={log} />

          {updateLine && (
            <div className="mt-3 flex flex-col gap-1">
              <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{updateLine}</p>
              {previousLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{previousLine}</p>}
              {canRestoreSourceUpdate(log) && (
                <div className="flex">
                  <TextButton
                    onClick={() => void changeSourceNumbers(restoreSourceUpdate, 'Niets terug te zetten. De getallen staan al zo.', 'Terugzetten lukte niet. Er is niets veranderd. Probeer het zo nog eens.')}
                    disabled={sourceBusy}
                  >
                    {sourceBusy ? 'Bezig…' : 'Vorige getallen terugzetten'}
                  </TextButton>
                </div>
              )}
            </div>
          )}

          {offerLine && (
            <div className="mt-3 flex flex-col gap-1">
              <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{offerLine}</p>
              <div className="flex">
                <TextButton
                  onClick={() => void changeSourceNumbers(takeOverSourceNumbers, 'Niets over te nemen.', 'Overnemen lukte niet. Er is niets veranderd. Probeer het zo nog eens.')}
                  disabled={sourceBusy}
                >
                  {sourceBusy ? 'Bezig…' : 'Cijfers overnemen'}
                </TextButton>
              </div>
            </div>
          )}
          {sourceNote && <p role="status" className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{sourceNote}</p>}

          {keptLine && (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{keptLine}</p>
              {confirmRestore ? (
                <>
                  <p className="text-xs" style={{ color: 'var(--color-ink)' }}>Je eigen getallen terugzetten? De getallen van {sourceNoun(source)} tellen dan niet meer voor deze training.</p>
                  <div className="flex gap-3">
                    <SecondaryButton onClick={() => setConfirmRestore(false)} disabled={restoring}>Annuleren</SecondaryButton>
                    <SecondaryButton onClick={() => void putBack()} disabled={restoring}>{restoring ? 'Bezig…' : 'Terugzetten'}</SecondaryButton>
                  </div>
                </>
              ) : (
                <div className="flex"><SecondaryButton onClick={() => setConfirmRestore(true)}>Mijn getallen terugzetten</SecondaryButton></div>
              )}
              {restoreNote && <p role="status" className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{restoreNote}</p>}
            </div>
          )}

          {compatibility && (
            <div
              className="mt-4 rounded-xl border p-3 text-xs leading-relaxed"
              style={{
                borderColor: compatibility.compatibility === 'not_equivalent' ? 'var(--color-warning)' : 'var(--color-card-border)',
                color: 'var(--color-ink-dim)',
              }}
            >
              <span className="font-medium" style={{ color: 'var(--color-ink)' }}>{COMPATIBILITY_LABEL[compatibility.compatibility]}. </span>
              {compatibility.note}
            </div>
          )}

          {detailForm(log.templateId) && (editing ? (
            <div className="mt-4 flex flex-col gap-3 rounded-xl border p-3" style={{ borderColor: 'var(--color-card-border)' }}>
              <WorkoutDetailsFields templateId={log.templateId} value={editing} onChange={setEditing} />
              <div className="flex gap-3">
                <button onClick={() => setEditing(null)} className="min-h-11 flex-1 rounded-xl border text-xs" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>Annuleren</button>
                <button onClick={() => void setLogWorkout(log.id, cleanDetails(editing)).then(() => setEditing(null))} className="min-h-11 flex-1 rounded-xl text-xs font-semibold" style={{ background: 'var(--color-action)', color: 'var(--color-bg)' }}>Opslaan</button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex">
              <SecondaryButton onClick={startEditing}>{log.workout ? 'Herhalingen en hartslag aanpassen' : form(log.templateId)}</SecondaryButton>
            </div>
          ))}

          {log.notes && (
            <div className="mt-4">
              <Eyebrow>Notities</Eyebrow>
              <p className="mt-1 text-sm" style={{ color: 'var(--color-ink)' }}>{log.notes}</p>
            </div>
          )}

          {!showDeviation && (
            <div className="mt-4">
              <SheetRows>
                <SheetRow title="Wat speelde er?" sub={influenceNoted ? 'Ingevuld, alleen voor jou' : undefined} onClick={() => setInfluenceOpen(true)} />
              </SheetRows>
            </div>
          )}

          {isSweatLog(log) && (
            <div className="mt-3">
              <SheetRows>
                <SheetRow
                  title="Zweetverlies"
                  sub={(sweatEntry && entryResultLine({ ...sweatEntry, durationMinutes: log.durationMinutes > 0 ? log.durationMinutes : sweatEntry.durationMinutes })) || 'Weeg jezelf voor en na en leer je eigen tempo'}
                  onClick={() => setSweatOpen(true)}
                />
              </SheetRows>
            </div>
          )}

          <div className="mt-2">
            <StravaTextButton log={log} template={templates.find((t) => t.id === log.templateId)} />
          </div>

          {/* A wrong or double log must be removable. Always behind a confirmation. */}
          {confirmDelete ? (
            <div className="mt-6 flex flex-col gap-2">
              <p className="text-xs" style={{ color: 'var(--color-danger-text)' }}>Deze training uit je logboek verwijderen? Dat kan niet terug.</p>
              <div className="flex gap-3">
                <SecondaryButton onClick={() => setConfirmDelete(false)}>Annuleren</SecondaryButton>
                <button onClick={() => void undoLog(log.id).then(requestClose)} className="min-h-[44px] flex-1 rounded-xl px-3 py-2 text-sm font-medium" style={{ background: 'var(--color-danger)', color: 'var(--color-ink)' }}>Verwijderen</button>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex">
              <SecondaryButton onClick={() => setConfirmDelete(true)}>Verwijderen</SecondaryButton>
            </div>
          )}
        </Card>
        </div>
      </div>
    </Portal>
    {/* Next to the sheet, not inside it: a tap in this one must not close that one. */}
    {forgeLogOpen && log.forgeLog && <ForgeLogSheet events={log.forgeLog} logged={log.strengthData} eyebrow={`${templateName}, ${formatDateNL(log.completedDate)}`} onClose={() => setForgeLogOpen(false)} />}
    {correcting && <ExerciseCorrectionSheet log={log} onClose={() => setCorrecting(false)} />}
    {dayOpen && <DayCorrectionSheet log={log} templateName={templateName} onClose={() => setDayOpen(false)} />}
    {valuesOpen && <ValueCorrectionSheet log={log} templateName={templateName} onClose={() => setValuesOpen(false)} />}
    {gymOpen && <GymCorrectionSheet log={log} onClose={() => setGymOpen(false)} />}
    {detailOpen && <RunDetailScreen logId={log.id} templateName={templateName} onClose={() => setDetailOpen(false)} />}
    {trimming && <TrimSheet log={log} templateName={templateName} onClose={() => setTrimming(false)} />}
    {sweatOpen && <SweatSheet log={log} templateName={templateName} onClose={() => setSweatOpen(false)} />}
    {influenceOpen && (
      <InfluenceSheet eyebrow={formatDateNL(log.completedDate)} title="Wat speelde er?" line={templateName} target={{ date: log.completedDate, logId: log.id }} log={log} onClose={() => setInfluenceOpen(false)} />
    )}
    </>
  );
}

function form(templateId: string): string {
  return detailForm(templateId) === 'block' ? 'Vul je stevige stuk in' : 'Vul je herhalingen in';
}

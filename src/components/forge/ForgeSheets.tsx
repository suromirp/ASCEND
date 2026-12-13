// De bladen van het workoutscherm van Forge (ForgeWorkout.tsx): welk blad open staat komt uit useForgeSheets.ts,
// de handelingen en de gegevens geeft het scherm mee. Geen eigen regels; de engine rekent.

import { lazy, Suspense, useState, type Dispatch, type SetStateAction } from 'react';
// Pas geladen als je Instellen tikt: het blad leest de samenvattingen van de instellingen (I-34).
const ForgeSettingsSheet = lazy(() => import('./ForgeSettingsSheet').then((m) => ({ default: m.ForgeSettingsSheet })));
import { copyRow } from '../../engine/forgeInput';
import { exerciseOf, removeLastRow, updateRow, type WorkoutExercise } from '../../engine/forgeWorkout';
import { refitAfterFill, type Adjustment, type NoFit } from '../../engine/forgeAdjust';
import type { ForgeCause, ForgeEvent } from '../../engine/forgeLog';
import { activeSeconds, type Pause } from '../../engine/forgeSession';
import { resolveForgeLayout } from '../../engine/forgeLayout';
import { EXERCISE_NOTE_MAX, resolveStrengthSettings, withExerciseValue, type ResolvedStrengthSettings } from '../../engine/strengthSettings';
import { durationForVariant, resolveVariantDuration } from '../../engine/substitutions';
import { guideDayLabel } from '../../data/trainingGuide';
import { useTrainingGuide } from '../../state/useTrainingGuide';
import type { ExercisePrescription } from '../../models/training';
import type { Program } from '../../models/program';
import type { SessionTemplate, SessionVariant } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { ExerciseArtSheet } from '../ExerciseArtSheet';
import { TrainingGuideSheet } from '../TrainingGuideSheet';
import { ExerciseAddOnForgeSheet } from './AddOnWeights';
import { ForgeLogSheet } from './ForgeLogSheet';
import { MachineWeightsForgeSheet } from './MachineWeights';
import { NoteSheet } from './ExerciseSheets';
import { FinishSheet } from './FinishSheet';
import { MoreSheet } from './ExtraSheets';
import { questionAfterSave, withMoreAccepted, type MoreQuestion } from '../../engine/sessionExtras';
import { AwaySheet, DiscardSheet, ExerciseMenuSheet, RirSheet, RowMenuSheet, SpotterSheet, SwapSheet, WorkoutMenuSheet } from './ForgeMenus';
import { reportIfGone, settleWithOwnNotice } from '../../state/logSave';
import { forgeLogInput } from './forgeFinishLog';
import { calibrationDone } from '../../engine/calibration';
import { clock, type Rest } from './forgeWorkoutHelpers';
import type { ForgeSheetState } from './useForgeSheets';

type Hints<T> = Dispatch<SetStateAction<Record<string, T>>>;

interface ForgeSheetsProps {
  sh: ForgeSheetState;
  template: SessionTemplate;
  plannedSessionId?: string;
  scheduledDate?: string;
  date: string;
  program?: Program | null;
  initialVariant: SessionVariant;
  readOnly: boolean;
  preview: boolean;
  strength: ResolvedStrengthSettings;
  bodyKg: number | undefined;
  workout: WorkoutExercise[];
  effSlots: readonly ExercisePrescription[];
  forgeLog: ForgeEvent[];
  noFit: Record<string, NoFit>;
  setWorkout: Dispatch<SetStateAction<WorkoutExercise[]>>;
  setNoFit: Hints<NoFit>;
  setLighter: Hints<Adjustment>;
  setHeavyTip: Hints<{ text: string; rowId?: string; weightKg?: number }>;
  // Een nieuwe rust: vergeet het signaal van de vorige eindtijd en zet de balk.
  startRest: (rest: Rest) => void;
  markCause: (why: ForgeCause) => void;
  setExercise: (slot: string, update: (ex: WorkoutExercise) => WorkoutExercise) => void;
  take: (slot: string, rowId: string) => void;
  removeSetLogged: (slot: string, rowId: string) => void;
  addSetLogged: (slot: string, kind: 'work' | 'warmup') => void;
  tickAll: (slot: string) => void;
  swap: (slot: string, exerciseId: string | null) => void;
  // "Ging het netjes?" achteraf in het setmenu (alleen op een ladderstap, met de instelling aan).
  cleanOn: boolean;
  chooseClean: (slot: string, rowId: string, clean: boolean | undefined) => void;
  removeAddedExercise: (slot: string) => void;
  // Een oefening erbij weer weghalen, zolang er geen set van is afgevinkt (engine/sessionExtras.ts).
  removeExtra: (slot: string) => void;
  // Eigen gewicht en laden van een toestel met schijven (I-383): alleen zolang er niets is afgevinkt.
  machineSetup?: (slot: string) => void;
  // De voorschriften van het plan van deze training: een oefening erbij die daar al in staat, wordt geen toevoeging.
  planSlots: readonly ExercisePrescription[];
  undoStepSwap: (slot: string) => Promise<unknown>;
  saveStrength: (next: ReturnType<typeof useAppData>['settings']['strengthModel']) => void;
  startedAt: number | null;
  pauses: Pause[];
  paused: boolean;
  togglePause: () => void;
  awayMs: number | undefined;
  dismissBreak: () => void;
  answerBreak: (counts: boolean) => void;
  later: (fn: () => void, ms: number) => void;
  // Oefening erbij vanuit het menu; leeg als het niet kan (alleen lezen, of al vol).
  onAddExtra?: () => void;
  dropDraft: () => void;
  onClose: () => void;
}

export function ForgeSheets(p: ForgeSheetsProps) {
  const { sh, template, plannedSessionId, scheduledDate, date, program, initialVariant, readOnly, preview, strength, workout, effSlots, markCause, setExercise, saveStrength, onClose } = p;
  const { logSession, reportStorageError, settings, updateSettings, plannedSessions, templates } = useAppData();
  // Na Afronden met een oefening erbij: de ene vraag Vaker in deze training? (engine/sessionExtras.ts). Forge sluit
  // pas na het antwoord; het log staat er dan al.
  const [more, setMore] = useState<MoreQuestion | null>(null);
  const guide = useTrainingGuide(template.id);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const menuEx = workout.find((e) => e.slot === sh.menuFor);
  const swapEx = workout.find((e) => e.slot === sh.swapFor);
  const noteEx = workout.find((e) => e.slot === sh.noteFor);
  const fillEx = workout.find((e) => e.slot === sh.fillFor);
  const addOnEx = workout.find((e) => e.slot === sh.addOnFor);
  const rowMenuEx = sh.rowMenu ? workout.find((e) => e.slot === sh.rowMenu?.slot) : undefined;
  const rowMenuRow = rowMenuEx?.rows.find((r) => r.id === sh.rowMenu?.rowId);
  const rirFor = sh.rirFor;
  const rirRow = rirFor ? workout.find((e) => e.slot === rirFor.slot)?.rows.find((r) => r.id === rirFor.rowId) : undefined;
  return (
    <>
      {sh.logOpen && <ForgeLogSheet events={p.forgeLog} workout={workout} onClose={() => sh.setLogOpen(false)} />}

      {sh.spotterInfo && <SpotterSheet onClose={() => sh.setSpotterInfo(false)} />}

      {sh.rowMenu && rowMenuEx && rowMenuRow && (
        <RowMenuSheet
          words={strength.words}
          ex={rowMenuEx}
          rowId={rowMenuRow.id}
          onTake={() => p.take(rowMenuEx.slot, rowMenuRow.id)}
          onCopy={() => setExercise(rowMenuEx.slot, (e) => copyRow(e, rowMenuRow.id))}
          onRemove={() => p.removeSetLogged(rowMenuEx.slot, rowMenuRow.id)}
          {...(p.cleanOn && rowMenuRow.kind === 'work' && rowMenuRow.done && exerciseOf(rowMenuEx)?.ladder ? { onClean: (v: boolean | undefined) => p.chooseClean(rowMenuEx.slot, rowMenuRow.id, v) } : {})}
          onClose={() => sh.setRowMenu(null)}
        />
      )}

      {menuEx && (
        <ExerciseMenuSheet
          key={menuEx.slot}
          ex={menuEx}
          workout={workout}
          effSlots={effSlots}
          readOnly={readOnly}
          preview={preview}
          templateId={template.id}
          settings={settings}
          strength={strength}
          onSwapBack={() => p.swap(menuEx.slot, null)}
          onPickSwap={() => sh.setSwapFor(menuEx.slot)}
          onNote={() => sh.setNoteFor(menuEx.slot)}
          onArt={() => sh.setArtFor(menuEx.exerciseId)}
          onFill={() => sh.setFillFor(menuEx.slot)}
          onAddOn={() => sh.setAddOnFor(menuEx.slot)}
          {...(p.machineSetup ? { onMachineSetup: () => p.machineSetup!(menuEx.slot) } : {})}
          onRemoveAdded={() => p.removeAddedExercise(menuEx.slot)}
          onRemoveExtra={() => p.removeExtra(menuEx.slot)}
          onUndoStep={() => p.undoStepSwap(menuEx.slot)}
          onAddSet={(kind) => p.addSetLogged(menuEx.slot, kind)}
          onTickAll={() => p.tickAll(menuEx.slot)}
          onRemoveLast={() => setExercise(menuEx.slot, removeLastRow)}
          onRestSeconds={(s) => {
            p.setWorkout((w) => w.map((e) => (e.exerciseId === menuEx.exerciseId ? { ...e, restSec: s } : e)));
            saveStrength(withExerciseValue(settings.strengthModel, 'restSeconds', menuEx.exerciseId, s));
          }}
          onStartRest={() => {
            p.startRest({ endsAt: clock() + menuEx.restSec * 1000, total: menuEx.restSec, name: menuEx.name });
          }}
          onClose={() => sh.setMenuFor(null)}
        />
      )}

      {sh.artFor && <ExerciseArtSheet exerciseId={sh.artFor} onClose={() => sh.setArtFor(null)} />}

      {swapEx && <SwapSheet ex={swapEx} workout={workout} strength={strength} program={program} onPick={(id) => p.swap(swapEx.slot, id)} onClose={() => sh.setSwapFor(null)} />}

      {noteEx && !preview && (
        <NoteSheet
          name={noteEx.name}
          value={strength.exerciseNotes[noteEx.exerciseId] ?? ''}
          onSave={(text) => saveStrength(withExerciseValue(settings.strengthModel, 'exerciseNotes', noteEx.exerciseId, text.trim() === '' ? undefined : text.trim().slice(0, EXERCISE_NOTE_MAX)))}
          onClose={() => sh.setNoteFor(null)}
        />
      )}

      {fillEx && (
        <MachineWeightsForgeSheet
          exerciseId={fillEx.exerciseId}
          onSaved={(next) => {
            // Met de nieuwe lijst opnieuw kijken of er een lichter gewicht past.
            const fit = p.noFit[fillEx.slot];
            p.setNoFit((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== fillEx.slot)));
            if (!fit) return;
            const profile = resolveStrengthSettings(next).profile;
            const ctx = { bodyKg: p.bodyKg, profile, workSets: strength.workSets, maxToFailure: strength.estimateUpTo, stackWeights: strength.stackWeights };
            const result = refitAfterFill(fillEx, fit, ctx);
            if (!result) return;
            if ('lighter' in result) p.setLighter((l) => ({ ...l, [fillEx.slot]: result.lighter }));
            else p.setHeavyTip((l) => ({ ...l, [fillEx.slot]: result.tip }));
          }}
          onClose={() => sh.setFillFor(null)}
        />
      )}

      {addOnEx && <ExerciseAddOnForgeSheet exerciseId={addOnEx.exerciseId} onClose={() => sh.setAddOnFor(null)} />}

      {rirFor && rirRow && (
        <RirSheet
          words={strength.words}
          target={rirRow.target.rir}
          current={rirRow.rir}
          assumed={rirRow.rirAssumed}
          onPick={(n) => { markCause({ kind: 'eigen', edited: { slot: rirFor.slot, rowId: rirFor.rowId } }); setExercise(rirFor.slot, (e) => updateRow(e, rirFor.rowId, { rir: n })); }}
          onClose={() => sh.setRirFor(null)}
        />
      )}

      {sh.workoutMenu && (
        <WorkoutMenuSheet
          name={template.name}
          readOnly={readOnly}
          preview={preview}
          paused={p.paused}
          hasGuide={!!guide}
          layoutPaged={resolveForgeLayout(settings) === 'scherm'}
          onTogglePause={p.togglePause}
          onLayout={(on) => void updateSettings({ forgeLayout: on ? 'scherm' : 'lijst' })}
          onGuide={() => sh.setShowGuide(true)}
          onAddExtra={p.onAddExtra ? () => p.later(() => p.onAddExtra?.(), 230) : undefined}
          onSettings={() => p.later(() => setSettingsOpen(true), 230)}
          onDiscard={() => p.later(() => sh.setConfirmDiscard(true), 230)}
          onClose={() => sh.setWorkoutMenu(false)}
        />
      )}

      {settingsOpen && <Suspense fallback={null}><ForgeSettingsSheet onClose={() => setSettingsOpen(false)} /></Suspense>}

      {sh.confirmDiscard && <DiscardSheet onDiscard={() => { p.dropDraft(); sh.setConfirmDiscard(false); onClose(); }} onClose={() => sh.setConfirmDiscard(false)} />}

      {p.awayMs !== undefined && !readOnly && <AwaySheet awayMs={p.awayMs} onAnswer={p.answerBreak} onClose={p.dismissBreak} />}

      {sh.showGuide && guide && (
        <TrainingGuideSheet title={template.name} guide={guide} template={template} dateIso={date} {...(plannedSessionId ? { plannedSessionId } : {})} dayLabel={guideDayLabel(template, date)} onClose={() => sh.setShowGuide(false)} />
      )}

      {sh.finishing && (
        <FinishSheet
          template={template}
          readOnly={readOnly}
          workout={workout}
          elapsedSeconds={p.startedAt === null ? 0 : activeSeconds({ startedAt: p.startedAt, pauses: p.pauses }, clock())}
          defaultMinutes={scheduledDate ? resolveVariantDuration(template, initialVariant, scheduledDate, program) : durationForVariant(template, initialVariant)}
          plannedSessionId={plannedSessionId}
          scheduledDate={scheduledDate}
          onClose={() => sh.setFinishing(false)}
          onSave={async (extra, seen) => {
            // Een geplande sessie die niet meer bestaat (planning vervangen): dan is het een losse training.
            const plannedStill = !!plannedSessionId && plannedSessions.some((s) => s.id === plannedSessionId);
            const input = forgeLogInput({ template, variant: initialVariant, extra, workout, readOnly, plannedSessionId, plannedStill, gymProfileId: strength.profile.id, forgeLog: p.forgeLog });
            // Een echte schrijffout gooit (het concept en het blad blijven, FinishSheet toont de fout); nee is
            // alleen "staat al in je logboek", en dan is het concept klaar. Het blad zegt het zelf, dus geen
            // melding bovenin erbij; leest niemand het blad nog (`seen`), dan gaat de fout wel bovenin.
            const saved = await settleWithOwnNotice(logSession, input, (err) => reportIfGone(seen(), err, reportStorageError));
            // IJkset Automatisch erbij: de vier weken tellen pas nu, als de training is afgerond met die set afgevinkt.
            // Lukt onthouden niet, dan staat hij de volgende keer weer klaar; het log staat er al.
            if (saved && !readOnly && calibrationDone(workout)) void updateSettings({ strengthModel: { ...settings.strengthModel, calibratedAt: extra.doneOn } }).catch(() => undefined);
            p.dropDraft();
            if (saved) {
              const question = questionAfterSave(saved, readOnly, workout, settings.strengthModel, template.id, templates.map((t) => t.id), p.planSlots);
              if (question) {
                setMore(question);
                sh.setFinishing(false);
              } else onClose();
            }
            return saved;
          }}
        />
      )}
      {more && (
        <MoreSheet
          question={more}
          onYes={() => updateSettings({ strengthModel: withMoreAccepted(settings.strengthModel, template.id, templates.map((t) => t.id), more) })}
          onDone={() => { setMore(null); onClose(); }}
        />
      )}
    </>
  );
}

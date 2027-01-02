// The sheets of the workout screen: `useForgeSheets.ts` says which one is open, and the screen passes the actions and
// the data.

import type { ComesBack } from '../../../engine/forge/session/leftOutFacts';
import { beforeBarbell } from '../../../engine/planning/strengthStart';
import { lazy, Suspense, useState, type Dispatch, type SetStateAction } from 'react';
import { copyRow } from '../../../engine/forge/session/forgeInput';
import { exerciseOf, type WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { removeLastRow, updateRow } from '../../../engine/forge/session/forgeWorkout/tickRow';
import { refitAfterFill, type Adjustment, type NoFit } from '../../../engine/forge/session/forgeAdjust';
import type { ForgeCause } from '../../../engine/forge/session/forgeLog/forgeLogEvents';
import type { ForgeEvent } from '../../../models/forgeLog';
import { activeSeconds, type Pause } from '../../../engine/forge/session/forgeSession';
import { resolveForgeLayout } from '../../../engine/forge/session/forgeLayout';
import { EXERCISE_NOTE_MAX, resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { withExerciseValue } from '../../../engine/forge/program/strengthSettings/strengthSettingsChange';
import type { ResolvedStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { durationForVariant, resolveVariantDuration } from '../../../engine/planning/substitutions';
import { guideDayLabel } from '../../../data/trainingGuide';
import { useTrainingGuide } from '../../../state/useTrainingGuide';
import type { ExercisePrescription, SessionTemplate, SessionVariant } from '../../../models/training';
import type { Program } from '../../../models/program';
import { useAppData } from '../../../state/AppDataContext';
import { ExerciseArtSheet } from '../exercises/ExerciseArtSheet';
import { TrainingGuideSheet } from '../../today/TrainingGuideSheet';
import { ExerciseAddOnForgeSheet } from '../exercises/AddOnWeights';
import { ForgeLogSheet } from './ForgeLogSheet';
import { MachineWeightsForgeSheet } from '../exercises/MachineWeights';
import { GymGearSheet } from '../exercises/GymGear';
import { NoteSheet } from '../exercises/ExerciseSheets';
import { FinishSheet } from './FinishSheet';
import { MoreSheet } from './ExtraSheets';
import { ShortVersionSheet, type ShortSheetActions } from './ShortVersionSheet';
import { SupersetSheet } from './SupersetSheet';
import { questionAfterSave, withMoreAccepted, type MoreQuestion } from '../../../engine/forge/session/sessionExtras';
import { AwaySheet, DiscardSheet, ExerciseMenuSheet, RirSheet, RowMenuSheet, SpotterSheet, SwapSheet, WorkoutMenuSheet } from './ForgeMenus';
import { reportIfGone, settleWithOwnNotice } from '../../../state/logSave';
import { forgeLogInput } from './forgeFinishLog';
import { calibrationDone } from '../../../engine/forge/session/calibration';
import type { GearSaved } from './forgeWorkout/useReplan';
import { learnedWeightsFor } from '../../../engine/forge/exercises/learnedWeights';
import { refitExercise, type GymGear } from '../../../engine/forge/exercises/gymGear';
import { clock, type Rest } from './forgeWorkoutHelpers';
import type { ForgeSheetState } from './useForgeSheets';
// Only loaded when you tap "Instellen", because this sheet reads the summaries of all settings.
const ForgeSettingsSheet = lazy(() => import('./ForgeSettingsSheet').then((m) => ({ default: m.ForgeSettingsSheet })));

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
  // The exercise whose turn it is.
  activeSlot: string | undefined;
  saveGear: (patch: Partial<GymGear>) => Promise<GearSaved>;
  // A new rest: forgets the signal of the earlier end time and shows the bar.
  startRest: (rest: Rest) => void;
  markCause: (why: ForgeCause) => void;
  setExercise: (slot: string, update: (ex: WorkoutExercise) => WorkoutExercise) => void;
  take: (slot: string, rowId: string) => void;
  removeSetLogged: (slot: string, rowId: string) => void;
  addSetLogged: (slot: string, kind: 'work' | 'warmup') => void;
  tickAll: (slot: string) => void;
  swap: (slot: string, exerciseId: string | null) => void;
  // "Ging het netjes?" afterwards in the menu of a set, only on a ladder step.
  cleanOn: boolean;
  chooseClean: (slot: string, rowId: string, clean: boolean | undefined) => void;
  removeAddedExercise: (slot: string) => void;
  // Takes away an exercise you added, for as long as none of its sets is ticked.
  removeExtra: (slot: string) => void;
  comesBack: ReadonlyMap<string, ComesBack>;
  removeLeftOut: (slot: string) => Promise<void>;
  // Two exercises in turns, and loose again.
  startTurns: (slot: string, other: string) => void;
  stopTurns: (slot: string) => void;
  // The own weight and the loading of a plate machine, only while nothing is ticked.
  machineSetup?: (slot: string) => void;
  // The prescriptions of the plan: an added exercise that is already in there becomes no addition.
  planSlots: readonly ExercisePrescription[];
  undoStepSwap: (slot: string) => Promise<unknown>;
  undoBlockSwap: (slot: string) => Promise<unknown>;
  insteadOf: (ex: WorkoutExercise) => string | undefined;
  saveStrength: (next: ReturnType<typeof useAppData>['settings']['strengthModel']) => void;
  startedAt: number | null;
  pauses: Pause[];
  paused: boolean;
  togglePause: () => void;
  awayMs: number | undefined;
  dismissBreak: () => void;
  answerBreak: (counts: boolean) => void;
  later: (fn: () => void, ms: number) => void;
  // The short version; absent when only looking or without exercises.
  short?: ShortSheetActions;
  // Absent when no exercise can be added: read only, or already full.
  onAddExtra?: () => void;
  dropDraft: () => void;
  onClose: () => void;
}

export function ForgeSheets(p: ForgeSheetsProps) {
  const { sh, template, plannedSessionId, scheduledDate, date, program, initialVariant, readOnly, preview, strength, workout, effSlots, markCause, setExercise, saveStrength, onClose } = p;
  const { logSession, reportStorageError, settings, updateSettings, plannedSessions, templates } = useAppData();
  // The question after "Afronden" with an added exercise. Forge only closes after the answer; the log is stored by
  // then.
  const [more, setMore] = useState<MoreQuestion | null>(null);
  const guide = useTrainingGuide(template.id);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const menuEx = workout.find((e) => e.slot === sh.menuFor);
  const swapEx = workout.find((e) => e.slot === sh.swapFor);
  const supersetEx = workout.find((e) => e.slot === sh.supersetFor);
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
          onAddInstead={p.onAddExtra ? () => p.later(() => p.onAddExtra?.(), 230) : undefined}
          onSuperset={() => sh.setSupersetFor(menuEx.slot)}
          onStopSuperset={() => p.stopTurns(menuEx.slot)}
          onNote={() => sh.setNoteFor(menuEx.slot)}
          onArt={() => sh.setArtFor(menuEx.exerciseId)}
          onFill={() => sh.setFillFor(menuEx.slot)}
          onAddOn={() => sh.setAddOnFor(menuEx.slot)}
          {...(p.machineSetup ? { onMachineSetup: () => p.machineSetup!(menuEx.slot) } : {})}
          onGear={() => sh.setGearFor({ slot: menuEx.slot })}
          onRemoveAdded={() => p.removeAddedExercise(menuEx.slot)}
          onRemoveExtra={() => p.removeExtra(menuEx.slot)}
          leftOutOn={p.comesBack.get(menuEx.slot)?.leftOutOn}
          onRemoveLeftOut={() => void p.removeLeftOut(menuEx.slot)}
          onUndoStep={() => p.undoStepSwap(menuEx.slot)}
          insteadOf={p.insteadOf(menuEx)}
          onUndoBlockSwap={() => p.undoBlockSwap(menuEx.slot)}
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

      {swapEx && <SwapSheet ex={swapEx} workout={workout} strength={strength} program={program} light={beforeBarbell(template)} onPick={(id) => p.swap(swapEx.slot, id)} onClose={() => sh.setSwapFor(null)} />}

      {supersetEx && <SupersetSheet ex={supersetEx} workout={workout} onPick={(other) => p.startTurns(supersetEx.slot, other)} onClose={() => sh.setSupersetFor(null)} />}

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
            // A stand you took away does not stay in a set you still have to do. The first stands of a machine move nothing.
            const saved = resolveStrengthSettings(next).profile;
            const stands = learnedWeightsFor(strength.profile, exerciseOf(fillEx))?.kg ?? [];
            const kept = learnedWeightsFor(saved, exerciseOf(fillEx))?.kg ?? [];
            const gone = stands.some((kg) => !kept.includes(kg));
            const reckon = { bodyKg: p.bodyKg, profile: saved, workSets: strength.workSets, maxToFailure: strength.estimateUpTo, stackWeights: strength.stackWeights, on: strength.enabled && strength.reckon };
            if (gone) {
              markCause({ kind: 'negeer' });
              p.setWorkout((w) => w.map((e) => (e.slot === fillEx.slot ? refitExercise(e, strength.profile, reckon) : e)));
            }
            // With the new list, look again whether a lighter weight fits.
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

      {sh.gearFor && (
        <GymGearSheet
          profile={strength.profile}
          workout={workout}
          slot={sh.gearFor.slot}
          onSave={p.saveGear}
          onMachine={(slot) => p.later(() => sh.setFillFor(slot), 230)}
          onClose={() => sh.setGearFor(null)}
        />
      )}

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
          onShort={p.short ? () => p.later(() => sh.setShortOpen(true), 230) : undefined}
          shortMinutes={p.short?.current?.minutes}
          onAddExtra={p.onAddExtra ? () => p.later(() => p.onAddExtra?.(), 230) : undefined}
          {...(!readOnly && !preview ? { onGear: () => p.later(() => sh.setGearFor({ slot: p.activeSlot ?? null }), 230), gymName: strength.profile.name } : {})}
          onSettings={() => p.later(() => setSettingsOpen(true), 230)}
          onDiscard={() => p.later(() => sh.setConfirmDiscard(true), 230)}
          onClose={() => sh.setWorkoutMenu(false)}
        />
      )}

      {sh.shortOpen && p.short && <ShortVersionSheet name={template.name} short={p.short} onClose={() => sh.setShortOpen(false)} />}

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
          {...(p.startedAt === null ? {} : { startedAt: p.startedAt })}
          defaultMinutes={scheduledDate ? resolveVariantDuration(template, initialVariant, scheduledDate, program) : durationForVariant(template, initialVariant)}
          plannedSessionId={plannedSessionId}
          scheduledDate={scheduledDate}
          onClose={() => sh.setFinishing(false)}
          onSave={async (extra, seen) => {
            // The planned session no longer exists (the planning was replaced), so this is a loose training.
            const plannedStill = !!plannedSessionId && plannedSessions.some((s) => s.id === plannedSessionId);
            const input = forgeLogInput({ template, variant: p.short?.less && initialVariant === 'full' ? 'short' : initialVariant, extra, workout, readOnly, plannedSessionId, plannedStill, gymProfileId: strength.profile.id, forgeLog: p.forgeLog });
            // A real write error throws: the draft and the sheet stay, and the sheet shows it. A no only means that
            // it already is in the logbook, and then the draft is done. When nobody reads the sheet any more
            // (`seen`), the error goes to the top of the app instead.
            const saved = await settleWithOwnNotice(logSession, input, (err) => reportIfGone(seen(), err, reportStorageError));
            // The weeks until the next calibration set only count now that the training is finished with that set
            // ticked. When remembering fails, the set simply comes back next time; the log is already stored.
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

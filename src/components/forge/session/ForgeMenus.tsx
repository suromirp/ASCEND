// The sheets and menus of the workout screen. They only show; what a choice does is in `forgeWorkout/` and the
// engine.

import { forgeLabels, type ForgeWords } from '../../../engine/forge/session/forgeWords';
import { canRemoveRow, reasonWithOwnCount } from '../../../engine/forge/session/forgeRows';
import { isAddedSlot, swapBlock } from '../../../engine/forge/session/addedExercises';
import { canRemoveExtra } from '../../../engine/forge/session/sessionExtras';
import { useState } from 'react';
import { resolveExerciseArt, showsExerciseArt } from '../../../engine/settings/exerciseArtSettings';
import { exerciseOf, type WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { swapGroups } from '../../../engine/forge/session/forgeWorkout/exerciseSwap';
import { gearKindOf } from '../../../engine/forge/exercises/gymGear';
import { rackSpan } from '../../../engine/forge/exercises/gymProfileEdit';
import { hasStack } from '../../../engine/forge/exercises/machineWeights';
import { hasMachineSetup, machineSetupSub } from '../../../engine/forge/exercises/gymDevice';
import { learnedWeightCount } from '../../../engine/forge/exercises/learnedWeights';
import { swapReason, swapWindow } from '../../../engine/forge/muscles/mountainMuscles';
import { SPOTTER_EXPLAIN, SPOTTER_HOW, SPOTTER_SIGN } from '../../../engine/forge/session/spotter';
import { formatAway } from '../../../engine/forge/session/forgeSession';
import type { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { ExercisePrescription } from '../../../models/training';
import type { Program } from '../../../models/program';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO, weekdayLongNL } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { gymWeightsText } from '../../../text/gymWeights';
import { leftOutText } from '../../../text/leftOut';
import { shortText } from '../../../text/shortVersion';
import { supersetText } from '../../../text/superset';
import { swapText } from '../../../text/swap';
import { Icon } from '../../core/icons';
import { ExerciseGuideInline } from '../exercises/ExerciseGuide';
import { PrimaryButton, SecondaryButton, Toggle } from '../../core/ui';
import { ForgeSheet, MenuRow, RirBubble, SheetGroup } from './parts';
import { SwapList } from '../exercises/ExerciseSheets';
import { blockVarietyText } from '../../../text/blockVariety';
import { StepUndoRow } from './StepUndoRow';
import { stepUndoFrom } from './stepUndo';
import { RestStepper } from './ForgeTimers';
import { addOnMenuSub } from './forgeWorkoutHelpers';
import { partnerOf, supersetChoices } from '../../../engine/forge/session/superset';
import { allTicked } from '../../../engine/forge/session/warmupLater';

const gearText = gymWeightsText.gear;

type Strength = ReturnType<typeof resolveStrengthSettings>;
type Settings = ReturnType<typeof useAppData>['settings'];

export function SpotterSheet({ onClose }: { onClose: () => void }) {
  return (
    <ForgeSheet title="Zonder spotter" sub={SPOTTER_SIGN} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{SPOTTER_EXPLAIN}</p>
          <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{SPOTTER_HOW}</p>
          <div className="flex"><SecondaryButton onClick={close}>Begrepen</SecondaryButton></div>
        </div>
      )}
    </ForgeSheet>
  );
}

export function RowMenuSheet({ words, ex, rowId, onTake, onCopy, onRemove, onClean, onClose }: {
  words: ForgeWords;
  ex: WorkoutExercise;
  rowId: string;
  onTake: () => void;
  onCopy: () => void;
  onRemove: () => void;
  // "Ging het netjes?" afterwards, only for a done work set on a ladder step.
  onClean?: (clean: boolean | undefined) => void;
  onClose: () => void;
}) {
  const row = ex.rows.find((r) => r.id === rowId);
  if (!row) return null;
  return (
    <ForgeSheet title={ex.name} sub={row.kind === 'warmup' ? 'Opwarmset' : `Werkset ${ex.rows.filter((r) => r.kind === 'work').indexOf(row) + 1}`} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col">
          {!row.done && <MenuRow icon="vinkje" title={`${forgeLabels(words).plan} overnemen`} sub={`Kilo's en herhalingen zoals het ${forgeLabels(words).plan.toLowerCase()} ze vraagt.`} onClick={() => { onTake(); close(); }} />}
          <MenuRow icon="plus" title="Set kopiëren" sub="Een kopie van deze set eronder." onClick={() => { onCopy(); close(); }} />
          {onClean && ([['Netjes: ja', true], ['Netjes: nee', false], ['Netjes: weet ik niet', undefined]] as const).map(([title, value]) => (
            // An empty place as large as an icon, so that the text lines up with the rows above.
            <MenuRow key={title} title={title} lead={<span className="h-5 w-5 shrink-0" aria-hidden="true" />} right={row.clean === value ? <span style={{ color: 'var(--color-action)' }}><Icon name="vinkje" size={18} /><span className="sr-only">gekozen</span></span> : undefined} onClick={() => { onClean(value); close(); }} />
          ))}
          {canRemoveRow(ex, row.id) && <MenuRow icon="min" title="Set verwijderen" danger onClick={() => { onRemove(); close(); }} />}
        </div>
      )}
    </ForgeSheet>
  );
}

export function ExerciseMenuSheet({ ex, workout, effSlots, readOnly, preview, templateId, settings, strength, onSwapBack, onPickSwap, onAddInstead, onSuperset, onStopSuperset, onNote, onArt, onFill, onAddOn, onGear, onMachineSetup, onRemoveAdded, onRemoveExtra, leftOutOn, onRemoveLeftOut, onUndoStep, insteadOf, onUndoBlockSwap, onAddSet, onTickAll, onRemoveLast, onRestSeconds, onStartRest, onClose }: {
  ex: WorkoutExercise;
  // The whole training, because what is ticked elsewhere decides whether a muted warm-up set may be left.
  workout: readonly WorkoutExercise[];
  effSlots: readonly ExercisePrescription[];
  readOnly: boolean;
  preview: boolean;
  templateId: string;
  settings: Settings;
  strength: Strength;
  onSwapBack: () => void;
  onPickSwap: () => void;
  // "Oefening erbij", the way on when swapping is not possible; absent when nothing can be added.
  onAddInstead?: () => void;
  onSuperset: () => void;
  onStopSuperset: () => void;
  onNote: () => void;
  onArt: () => void;
  onFill: () => void;
  onAddOn: () => void;
  // The dumbbells, or the bars and plates, of your gym.
  onGear: () => void;
  // The own weight and the loading of a plate machine; absent once something is ticked.
  onMachineSetup?: () => void;
  onRemoveAdded: () => void;
  // Takes away an exercise you added today, for as long as none of its sets is ticked.
  onRemoveExtra?: () => void;
  // The day you left out this exercise that came back; it can go for as long as none of its sets is ticked.
  leftOutOn?: string;
  onRemoveLeftOut: () => void;
  // Puts a ladder step you accepted back to the exercise of the template.
  onUndoStep: () => Promise<unknown>;
  // The exercise of your training that this one stands in for during the block, and the way back.
  insteadOf?: string;
  onUndoBlockSwap: () => Promise<unknown>;
  onAddSet: (kind: 'work' | 'warmup') => void;
  onTickAll: () => void;
  onRemoveLast: () => void;
  onRestSeconds: (s: number) => void;
  onStartRest: () => void;
  onClose: () => void;
}) {
  // Fixed when the sheet opens. After saving the step is gone, and the row must stay to show its outcome.
  const [stepFrom] = useState(() => (readOnly || preview ? undefined : stepUndoFrom(settings.strengthModel, templateId, ex)));
  // The same for another exercise of this block.
  const [swapFrom] = useState(() => (readOnly || preview || stepFrom || ex.swappedFrom ? undefined : insteadOf));
  return (
    <ForgeSheet title={ex.name} sub={ex.swappedFrom ? `In plaats van ${ex.swappedFrom}, alleen deze training` : undefined} onClose={onClose}>
      {(close) => {
        const exercise = exerciseOf(ex);
        const gear = gearKindOf(exercise);
        const why = reasonWithOwnCount(ex);
        const art = ex.known && !!exercise && showsExerciseArt(resolveExerciseArt(settings));
        // A muted warm-up set you left does not keep "Alle sets afvinken" open.
        const allDone = allTicked(workout, ex);
        const partner = readOnly ? undefined : partnerOf(workout, ex);
        const added = !readOnly && !preview && isAddedSlot(settings.strengthModel, templateId, ex.slot);
        const blocked = readOnly ? undefined : swapBlock(effSlots, ex);
        return (
          <div className="flex flex-col">
            {(why || ex.notice) && (
              <SheetGroup title="Waarom zo">
                {ex.notice && (
                  <p role="note" className="mb-3 border-l-2 pl-2 text-sm leading-snug" style={{ borderColor: 'var(--color-warning)', color: 'var(--color-ink)' }} data-testid="forge-waarschuwing">{ex.notice}</p>
                )}
                {why && <p className="pb-3 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{why}</p>}
              </SheetGroup>
            )}
            <SheetGroup title="Oefening">
              {blocked && (
                <MenuRow icon="ruilen" title={swapText.title} sub={onAddInstead ? swapText[`${blocked}Add`] : swapText[blocked]} {...(onAddInstead ? { onClick: () => { close(); onAddInstead(); } } : {})} />
              )}
              {!readOnly && !blocked && (ex.swappedFrom ? (
                <MenuRow icon="ruilen" title={`Terug naar ${ex.swappedFrom}`} onClick={() => { onSwapBack(); close(); }} />
              ) : (
                <MenuRow icon="ruilen" title={swapText.title} sub={swapText.sub} onClick={() => { close(); onPickSwap(); }} />
              ))}
              {partner && <MenuRow icon="koppel" title={supersetText.stop} sub={supersetText.stopSub(partner.name)} onClick={() => { onStopSuperset(); close(); }} />}
              {!readOnly && supersetChoices(workout, ex).length > 0 && (
                <MenuRow icon="koppel" title={supersetText.make} sub={supersetText.makeSub} onClick={() => { close(); onSuperset(); }} />
              )}
              {!readOnly && !preview && gear && (
                <MenuRow icon={gear === 'dumbbells' ? 'kracht' : 'stang'} title={gearText.menu[gear]} sub={`${strength.profile.name}: ${gear === 'dumbbells' ? rackSpan(strength.profile.dumbbells) : gymWeightsText.kg(strength.profile.platesKg.map((n) => formatNumberNL(n, 2)).join(' · '))}`} onClick={() => { close(); onGear(); }} />
              )}
              {preview ? (
                // Read only for a day that is still to come: an existing note is shown, writing is for the day
                // itself.
                strength.exerciseNotes[ex.exerciseId] && <p className="py-3 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Notitie: {strength.exerciseNotes[ex.exerciseId]}</p>
              ) : (
                <MenuRow icon="notitie" title="Notitie" sub={strength.exerciseNotes[ex.exerciseId] ?? 'Bijvoorbeeld de stand van de stoel. Blijft bij deze oefening staan.'} onClick={() => { close(); onNote(); }} />
              )}
              {art && (
                <MenuRow icon="info" sheetFrom title="Uitleg en tekening" sub="Hoe het gaat, welke spieren werken en waar je op let." onClick={() => { close(); onArt(); }} />
              )}
              {added && (
                <MenuRow icon="min" title="Uit deze training halen" sub={ex.rows.some((r) => r.done) ? 'Vanaf je volgende training. Wat je vandaag afvinkte blijft staan.' : 'Je voegde hem toe na een voorstel. Je sets van eerder blijven staan.'} onClick={() => { close(); onRemoveAdded(); }} />
              )}
              {!readOnly && !preview && onRemoveExtra && canRemoveExtra(ex) && (
                <MenuRow icon="min" title="Weghalen" sub="Je zette hem vandaag erbij. Je plan verandert niet." onClick={() => { close(); onRemoveExtra(); }} />
              )}
              {leftOutOn && !readOnly && !preview && !ex.rows.some((r) => r.done) && (
                <MenuRow icon="min" title={leftOutText.remove} sub={leftOutText.removeSub(weekdayLongNL(leftOutOn))} onClick={() => { close(); onRemoveLeftOut(); }} />
              )}
              {swapFrom && <StepUndoRow fromName={swapFrom} why={blockVarietyText.backSub} done={blockVarietyText.backDone} onUndo={onUndoBlockSwap} />}
              {stepFrom && <StepUndoRow fromName={stepFrom} onUndo={onUndoStep} />}
            </SheetGroup>
            {!readOnly && (
              <SheetGroup title="Sets">
                {!ex.timed && <MenuRow icon="plus" title="Set toevoegen" onClick={() => { onAddSet('work'); close(); }} />}
                {!ex.timed && <MenuRow icon="plus" title="Opwarmset toevoegen" onClick={() => { onAddSet('warmup'); close(); }} />}
                {ex.rows.length > 0 && (
                  <MenuRow icon="vinkje" title={allDone ? 'Alle vinkjes weghalen' : 'Alle sets afvinken'} sub={allDone ? undefined : 'Ook de rust start.'} onClick={() => { onTickAll(); close(); }} />
                )}
                {ex.rows.some((r) => !r.done) && ex.rows.length > 1 && (
                  <MenuRow icon="min" title="Laatste set verwijderen" sub="Een set die je al afvinkte blijft staan." onClick={() => { onRemoveLast(); close(); }} />
                )}
              </SheetGroup>
            )}
            {!readOnly && (
              <SheetGroup title="Rust">
                <MenuRow
                  icon="timer"
                  title="Rusttijd"
                  sub={partner ? supersetText.longestRest : strength.restSeconds[ex.exerciseId] !== undefined ? 'Je eigen tijd voor deze oefening' : 'Geschat: zwaarder en samengesteld langer'}
                  right={<RestStepper seconds={ex.restSec} onChange={onRestSeconds} />}
                />
                <MenuRow
                  icon="timer"
                  title="Rust nu starten"
                  sub="Ook als hij niet vanzelf start."
                  onClick={() => {
                    onStartRest();
                    close();
                  }}
                />
              </SheetGroup>
            )}
            {!readOnly && !preview && hasStack(exercise) && (
              <SheetGroup title="Toestel">
                <MenuRow icon="plus" title="Standen van dit toestel" sub={learnedWeightCount(strength.profile, exercise) > 0 ? `${learnedWeightCount(strength.profile, exercise)} ${learnedWeightCount(strength.profile, exercise) === 1 ? 'stand' : 'standen'} in ${strength.profile.name}.` : 'Nog geen standen. Tik een gewicht in en Forge onthoudt het.'} onClick={() => { close(); onFill(); }} />
                <MenuRow icon="plus" title="Tussengewicht van dit toestel" sub={addOnMenuSub(strength.profile, exercise)} onClick={() => { close(); onAddOn(); }} />
              </SheetGroup>
            )}
            {!readOnly && !preview && onMachineSetup && hasMachineSetup(exercise) && (
              <SheetGroup title="Toestel">
                <MenuRow icon="plus" title="Eigen gewicht en laden" sub={machineSetupSub(strength.profile, exercise!.id)} onClick={() => { close(); onMachineSetup(); }} />
              </SheetGroup>
            )}
            {/* The tips are in the sheet with the drawing; only without that sheet they are here. */}
            {!art && exercise?.guide && (
              <SheetGroup title="Uitleg">
                <div className="pb-2"><ExerciseGuideInline exerciseId={exercise.id} /></div>
              </SheetGroup>
            )}
            {!art && exercise && !exercise.guide && exercise.cues && (
              <SheetGroup title="Tips">
                <div className="flex flex-col gap-1.5 pb-2">
                  {exercise.cues.map((c) => (
                    <p key={c} className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{c}</p>
                  ))}
                </div>
              </SheetGroup>
            )}
          </div>
        );
      }}
    </ForgeSheet>
  );
}

export function SwapSheet({ ex, workout, strength, program, light, onPick, onClose }: {
  ex: WorkoutExercise;
  workout: WorkoutExercise[];
  strength: Strength;
  program?: Program | null;
  // The training is on a step of the light start without the barbell.
  light?: boolean;
  onPick: (exerciseId: string) => void;
  onClose: () => void;
}) {
  const { trainingGoals, goalMilestones, sessionLogs, leavePeriods } = useAppData();
  return (
    <ForgeSheet title={`${ex.name} ruilen`} sub="Zelfde spieren, met wat je sportschool heeft. Je programma blijft zoals het is." onClose={onClose}>
      {(close) => {
        // With a mountain goal and an equal choice, an exercise for a muscle that got little goes first.
        const { prefer, weeks } = swapWindow({ on: strength.mountainMuscles, goals: trainingGoals, milestones: goalMilestones, logs: sessionLogs, today: todayISO(), program, leave: leavePeriods });
        const groups = swapGroups(exerciseOf(ex), strength.profile, workout.map((e) => e.exerciseId), 8, prefer, light);
        if (groups.same.length + groups.other.length > 0) return <SwapList groups={groups} reasonOf={(e) => swapReason(e, prefer, weeks)} onPick={(id) => { onPick(id); close(); }} />;
        return <p className="py-2 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Voor deze oefening kent Forge geen vervanger met dezelfde spieren.</p>;
      }}
    </ForgeSheet>
  );
}

export function RirSheet({ words, target, current, assumed, onPick, onClose }: {
  words: ForgeWords;
  target: number | undefined;
  current: number | undefined;
  assumed: boolean | undefined;
  onPick: (rir: number) => void;
  onClose: () => void;
}) {
  return (
    <ForgeSheet title="Hoeveel had je nog over?" sub={target !== undefined ? `Het ${forgeLabels(words).plan.toLowerCase()} is ${target} over.` : undefined} onClose={onClose}>
      {(close) => (
        <div className="grid grid-cols-6 gap-2 pt-1" role="radiogroup" aria-label="Herhalingen in reserve">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={!assumed && current === n}
              onClick={() => { onPick(n); close(); }}
              className="flex min-h-[48px] items-center justify-center rounded-xl border"
              style={{ borderColor: !assumed && current === n ? 'var(--color-ink)' : 'var(--color-card-border)' }}
            >
              <RirBubble rir={n} label={`${n} over`} />
            </button>
          ))}
        </div>
      )}
    </ForgeSheet>
  );
}

/** Making it smaller (the back button) and "Afronden" are in the header of the training and not here again. */
export function WorkoutMenuSheet({ name, readOnly, preview, paused, hasGuide, layoutPaged, onTogglePause, onLayout, onGuide, onShort, shortMinutes, onAddExtra, onGear, gymName, onSettings, onDiscard, onClose }: {
  name: string;
  readOnly: boolean;
  preview: boolean;
  paused: boolean;
  hasGuide: boolean;
  layoutPaged: boolean;
  onTogglePause: () => void;
  onLayout: (paged: boolean) => void;
  onGuide: () => void;
  // Absent when there is nothing to shorten.
  onShort?: () => void;
  // The short version you are doing now.
  shortMinutes?: number;
  // Absent when no exercise can be added.
  onAddExtra?: () => void;
  // The weights of your gym; absent when only looking.
  onGear?: () => void;
  gymName?: string;
  // The sheet with the settings of Forge you need while training.
  onSettings: () => void;
  onDiscard: () => void;
  onClose: () => void;
}) {
  return (
    <ForgeSheet title={name} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col">
          {!readOnly && !preview && (
            <>
              <MenuRow icon="pauze" title={paused ? 'Verder' : 'Pauzeren'} sub={paused ? 'De klok loopt weer.' : 'De klok staat stil tot je verder gaat.'} onClick={() => { onTogglePause(); close(); }} />
            </>
          )}
          {onShort && <MenuRow icon="timer" title={shortText.title} sub={shortMinutes === undefined ? shortText.menuSub : shortText.menuSubOn(shortMinutes)} onClick={() => { close(); onShort(); }} />}
          {onAddExtra && <MenuRow icon="plus" title="Oefening erbij" sub="Alleen vandaag. Je plan blijft zoals het is." onClick={() => { close(); onAddExtra(); }} />}
          {onGear && <MenuRow icon="kracht" title={gearText.menu.all} sub={gymName} onClick={() => { close(); onGear(); }} />}
          <MenuRow
            title="Een oefening per scherm"
            sub="Opzij vegen van oefening naar oefening. Uit zet ze onder elkaar."
            right={<Toggle checked={layoutPaged} onChange={onLayout} label="Een oefening per scherm" />}
          />
          <MenuRow title="Instellen" sub="Rust, signaal, schijven, 1RM, bijsturen en uitleg." onClick={() => { close(); onSettings(); }} right={<span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>} />
          {hasGuide && <MenuRow title="Waarom deze training" onClick={() => { close(); onGuide(); }} right={<span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>} />}
          {!readOnly && (
            <MenuRow icon="sluiten" title="Training verwijderen" sub="De sets gaan weg. De training blijft gepland." danger onClick={() => { close(); onDiscard(); }} />
          )}
        </div>
      )}
    </ForgeSheet>
  );
}

export function DiscardSheet({ onDiscard, onClose }: { onDiscard: () => void; onClose: () => void }) {
  return (
    <ForgeSheet title="Training verwijderen?" onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>De sets van deze training gaan weg. Je logboek verandert niet.</p>
          <div className="flex gap-3">
            <SecondaryButton onClick={close}>Annuleren</SecondaryButton>
            <button
              type="button"
              onClick={onDiscard}
              className="min-h-[44px] flex-1 rounded-xl border text-sm font-medium"
              style={{ borderColor: 'var(--color-danger)', color: 'var(--color-danger-text)' }}
            >
              Verwijderen
            </button>
          </div>
        </div>
      )}
    </ForgeSheet>
  );
}

export function AwaySheet({ awayMs, onAnswer, onClose }: { awayMs: number; onAnswer: (counts: boolean) => void; onClose: () => void }) {
  return (
    <ForgeSheet title="Lange onderbreking" onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>Je was {formatAway(awayMs)} weg. Telt die tijd mee?</p>
          <div className="flex flex-col gap-3">
            <PrimaryButton onClick={() => { onAnswer(false); close(); }}>Nee, als pauze</PrimaryButton>
            <SecondaryButton onClick={() => { onAnswer(true); close(); }}>Ja, telt mee</SecondaryButton>
          </div>
        </div>
      )}
    </ForgeSheet>
  );
}

import { memo, useMemo, useState } from 'react';
import { ExerciseArtButton } from '../../exercises/ExerciseArtButton';
import { raiseOpen } from '../../../../engine/forge/session/forgeReckon';
import { droppedCount, droppedLine, reasonWithOwnCount } from '../../../../engine/forge/session/forgeRows';
import { startAdvice } from '../../../../engine/forge/session/forgeStartAdvice';
import { exerciseComplete, exerciseSummary } from '../../../../engine/forge/session/forgeInput';
import { exerciseOf, type WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import { formatClock } from '../../../../engine/forge/session/forgeWorkout/workoutRest';
import { plateSteps, usesPlates } from '../../../../engine/forge/session/forgeWorkout/plateLoad';
import { blockVarietyText } from '../../../../text/blockVariety';
import { leftOutText } from '../../../../text/leftOut';
import { weekdayLongNL } from '../../../../utils/dates';
import { supersetText } from '../../../../text/superset';
import { Icon } from '../../../core/icons';
import { TextButton } from '../../../core/TextButton';
import { InfoButton } from '../../../core/ui';
import { forgeLabels } from '../../../../engine/forge/session/forgeWords';
import { prescriptionLine } from '../forgeWorkoutHelpers';
import { ForgeReadSheet } from '../ForgeReadSheet';
import { addedKgOf } from '../../../../engine/forge/program/forgeLadder';
import { mutedWarmup } from '../../../../engine/forge/session/warmupLater';
import type { ExerciseBlockProps } from './exerciseBlockProps';
import { ExerciseHints } from './ExerciseHints';
import { SetRow } from './SetRow';
import { CleanAsk, QuickRir } from './QuickQuestions';

export const ExerciseBlock = memo(function ExerciseBlock({
  ex,
  role,
  startAdviceOn = false,
  first,
  paged = false,
  readOnly,
  column = 'target',
  note,
  active,
  field,
  selected,
  folded,
  profile,
  showPlates,
  lighterText,
  heavierText,
  raisedView,
  fellBackText,
  noFitText,
  heavyTip,
  rirAsValue,
  words = 'plain',
  warmName,
  swipeOn,
  undoText,
  quickRirRow,
  poundText,
  capText,
  learnedLine,
  ladderLines,
  ladderHint,
  painHint,
  calibrationLine,
  supersetWith,
  backFrom,
  insteadOf,
  supersetRest,
  supersetNext = false,
  canStep = false,
  bandOn = false,
  cleanRow,
  bodyLoad,
  act,
}: ExerciseBlockProps) {
  const reasonText = reasonWithOwnCount(ex) ?? '';
  const labels = forgeLabels(words);
  const [readOpen, setReadOpen] = useState(false);
  // Forge raised the weight one step: the line and "Terugzetten", for as long as an open set still has it.
  const raiseLine = !readOnly && ex.raise && raiseOpen(ex) ? ex.raise.line : undefined;
  const plates = useMemo(() => (usesPlates(exerciseOf(ex)) ? plateSteps(ex, profile) : undefined), [ex, profile]);
  const exercise = exerciseOf(ex);
  const assisted = exercise?.resistance === 'assisted_bodyweight';
  // A step with extra weight: the ordinary weight field holds the extra weight.
  const added = addedKgOf(exercise) !== undefined;
  const complete = !readOnly && exerciseComplete(ex);
  // The sentence is under the last muted warm-up set, for as long as that one is open.
  const warmNow = warmName !== undefined;
  const warmLineRow = !readOnly && warmName ? ex.rows.filter((r) => mutedWarmup(r, warmNow)).at(-1)?.id : undefined;
  // The sentence of the prescription stays for the screen reader, also when the column shows last time.
  const showPrevious = column === 'previous';
  const planLine = readOnly ? undefined : prescriptionLine(ex);
  const planId = `${ex.slot}-voorschrift`;
  // The icon is only there when there is a reason, and never in a folded exercise.
  const hasReason = !readOnly && !!reasonText && !(complete && folded);
  // The sign is there at most once per exercise, at the first open set where Forge raised the reserve. When you fill
  // in 0 yourself it goes, because you decided.
  const spotterRowId = ex.rows.find((r) => r.kind === 'work' && r.target.spotter && !r.done && (r.rir ?? r.target.rir ?? 1) >= 1)?.id;
  let workNo = 0;
  const nameText = (
    <span className="flex items-center gap-2">
      {complete && (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--color-progress)', color: 'var(--color-on-action)' }}>
          <Icon name="vinkje" size={14} />
        </span>
      )}
      {/* At most two lines; a long name breaks instead of falling away. */}
      <span data-testid="forge-naam" className="min-w-0 break-words font-display text-xl leading-tight" style={{ color: 'var(--color-ink)' }}>{ex.name}</span>
    </span>
  );
  // The role and the rest, and after a swap also the exercise it replaces.
  const metaText = (
    <span className="font-sans text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
      {role && <span data-testid="forge-rol">{role} · </span>}
      {complete && folded ? exerciseSummary(ex) : supersetRest !== undefined ? supersetText.restAfterBoth(formatClock(supersetRest)) : `Rust ${formatClock(ex.restSec)}`}
      {ex.swappedFrom ? ` · voor ${ex.swappedFrom}` : insteadOf ? ` · ${blockVarietyText.forExercise(insteadOf)}` : ''}
      {backFrom ? ` · ${leftOutText.fromDay(weekdayLongNL(backFrom))}` : ''}
    </span>
  );
  const startAdviceLine = startAdviceOn ? startAdvice(ex, exerciseOf(ex)) : undefined;
  const card = paged || active !== undefined;
  return (
    <section
      className={`pb-2 pt-4 ${card ? 'mx-2 mt-2 rounded-2xl border px-3' : `px-4 ${first ? '' : 'mt-2 border-t'}`}`}
      style={{ borderColor: 'var(--color-card-border)', background: card ? 'var(--color-raised)' : undefined }}
      aria-label={ex.name}
      data-slot={ex.slot}
    >
      <div className="flex items-start gap-2">
        {ex.known && <ExerciseArtButton key={ex.exerciseId} exerciseId={ex.exerciseId} name={ex.name} />}
        {complete ? (
          <button type="button" onClick={() => act.fold(ex.slot)} aria-expanded={!folded} aria-label={`${ex.name}, ${folded ? 'uitklappen' : 'inklappen'}`} className="min-h-[44px] min-w-0 flex-1 py-1.5 text-left">
            {nameText}
            <span className="mt-0.5 block">{metaText}</span>
          </button>
        ) : (
          <div className="min-w-0 flex-1 pt-1.5">
            <h2 className="m-0 p-0 font-[inherit]">{nameText}</h2>
            <div className="mt-0.5 flex items-center gap-1.5">
              {metaText}
              {hasReason && <InfoButton label="Waarom zo" onClick={() => act.menu(ex.slot)} />}
              {raisedView && !readOnly && (
                // The button is 44 by 44; the negative margins keep the row as low as the pill in it.
                <button
                  type="button"
                  onClick={() => act.heavierWhy(ex.slot)}
                  aria-expanded={!!raisedView.reason}
                  aria-label={`Zwaarder gezet door Forge, ${raisedView.reason ? 'reden verbergen' : 'tik voor de reden'}`}
                  data-testid="forge-zwaarder-markering"
                  className="relative -mx-[9px] -my-3 flex h-11 min-w-11 items-center justify-center"
                >
                  <span className="flex h-5 items-center rounded-full px-1.5" style={{ background: 'var(--color-action-soft)', color: 'var(--color-action)' }}>
                    <Icon name="omhoog" size={14} />
                  </span>
                </button>
              )}
            </div>
            {supersetWith && (supersetNext ? (
              <button type="button" onClick={() => act.turn(ex.slot)} data-testid="forge-superset" className="flex min-h-[44px] items-center gap-1 text-left text-sm font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>
                <span className="min-w-0 break-words">{supersetText.nowOther(supersetWith)}</span>
                <span className="shrink-0" aria-hidden><Icon name="pijlrechts" size={18} /></span>
              </button>
            ) : (
              <p className="mt-0.5 flex items-start gap-1 text-xs leading-snug" style={{ color: 'var(--color-ink)' }} data-testid="forge-superset">
                <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }} aria-hidden><Icon name="koppel" size={16} /></span>
                <span className="min-w-0 break-words">{supersetText.pairedWith(supersetWith)}</span>
              </p>
            ))}
          </div>
        )}
        <button type="button" data-sheet-from onClick={() => act.menu(ex.slot)} aria-label={`Menu van ${ex.name}`} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
          <Icon name="meer" size={22} />
        </button>
      </div>
      <div className="forge-fold" data-folded={folded} inert={folded}>
        <div>
          <ExerciseHints
            ex={ex}
            readOnly={readOnly}
            note={note}
            lighterText={lighterText}
            heavierText={heavierText}
            raisedView={raisedView}
            fellBackText={fellBackText}
            noFitText={noFitText}
            heavyTip={heavyTip}
            poundText={poundText}
            learnedLine={learnedLine}
            ladderLines={ladderLines}
            ladderHint={ladderHint}
            painHint={painHint}
            calibrationLine={calibrationLine}
            canStep={canStep}
            bandOn={bandOn}
            bodyLoad={bodyLoad}
            act={act}
            exercise={exercise}
            raiseLine={raiseLine}
            startAdviceLine={startAdviceLine}
          />

          {planLine && <p id={planId} className="sr-only">{planLine}</p>}
          <div className="mt-2" role="table" aria-label={`Sets van ${ex.name}`} aria-describedby={planLine ? planId : undefined}>
            <div role="row" className="forge-grid items-end pb-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              <span role="columnheader" className="text-center">Set</span>
              {/* A button of 44 px high; the negative margin keeps the height of the head row. */}
              <button type="button" role="columnheader" onClick={act.column} className="-my-3.5 flex h-11 min-w-0 items-center gap-1 text-left" aria-label={showPrevious ? `Toon ${labels.plan.toLowerCase()}` : 'Toon vorige keer'}>
                {showPrevious ? <><span aria-hidden>Vorige</span><span className="sr-only">Vorige keer</span></> : labels.plan}
                <Icon name="ruilen" size={14} />
              </button>
              {/* A hold has no kg (except with extra weight) and no RIR, so those heads stay empty. */}
              <span role="columnheader" className="text-center">{assisted ? 'hulp kg' : added ? '+ kg' : ex.hold ? '' : 'kg'}</span>
              <span role="columnheader" className="text-center">{ex.timed || ex.hold ? 'sec' : <><span aria-hidden>{labels.reps}</span><span className="sr-only">{labels.repsSpoken}</span></>}</span>
              <span role="columnheader" className="text-center">{ex.hold ? '' : labels.over}</span>
              {/* Ticking all sets is in the sheet of the exercise. */}
              <span role="columnheader" className="flex justify-center"><span className="sr-only">Gedaan</span>{!readOnly && <InfoButton label="Zo lees je dit" onClick={() => setReadOpen(true)} />}</span>
            </div>
            {ex.rows.map((row, i) => {
              if (row.kind === 'work') workNo++;
              const label = row.kind === 'warmup' ? 'W' : String(workNo);
              return (
                <SetRow
                  key={row.id}
                  row={row}
                  index={i}
                  ex={ex}
                  readOnly={readOnly}
                  active={active}
                  field={field}
                  selected={selected}
                  folded={folded}
                  profile={profile}
                  showPlates={showPlates}
                  raisedView={raisedView}
                  rirAsValue={rirAsValue}
                  warmName={warmName}
                  swipeOn={swipeOn}
                  quickRirRow={quickRirRow}
                  cleanRow={cleanRow}
                  ladderLines={ladderLines}
                  act={act}
                  label={label}
                  labels={labels}
                  exercise={exercise}
                  assisted={assisted}
                  showPrevious={showPrevious}
                  plates={plates}
                  warmNow={warmNow}
                  warmLineRow={warmLineRow}
                  spotterRowId={spotterRowId}
                />
              );
            })}
          </div>
          {!readOnly && undoText && (
            <p role="status" className="mt-1 flex min-h-[44px] items-center gap-3 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              <span>{undoText}</span>
              <TextButton onClick={act.undo}>Ongedaan maken</TextButton>
            </p>
          )}
          {!readOnly && !undoText && droppedCount(ex) > 0 && (
            <p className="mt-1 flex min-h-[44px] items-center gap-3 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              <span>{droppedLine(droppedCount(ex))}</span>
              <TextButton onClick={() => act.restore(ex.slot)}>Terugzetten</TextButton>
            </p>
          )}
          {!readOnly && !ex.timed && capText && (
            <p className="mt-1 flex min-h-[44px] items-center gap-3 text-xs" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-grens-set">
              <span>{capText}</span>
              <TextButton onClick={() => act.add(ex.slot)}>Terugzetten</TextButton>
            </p>
          )}
          {!readOnly && !ex.timed && (
            <button type="button" onClick={() => act.add(ex.slot)} className="mt-1 flex min-h-[44px] items-center gap-2 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              <Icon name="plus" size={16} /> Set toevoegen
            </button>
          )}
        </div>
      </div>
      {!readOnly && folded && quickRirRow && (
        <QuickRir label={rowLabel(ex, quickRirRow)} aim={ex.rows.find((r) => r.id === quickRirRow)?.target.rir} onPick={(n) => act.quickRir(ex.slot, quickRirRow, n)} />
      )}
      {!readOnly && folded && cleanRow && (
        <CleanAsk label={rowLabel(ex, cleanRow)} onPick={(v) => act.clean(ex.slot, cleanRow, v)} />
      )}
      {readOpen && <ForgeReadSheet words={words} onClose={() => setReadOpen(false)} />}
    </section>
  );
});

// The number of a work set as the table shows it.
function rowLabel(ex: WorkoutExercise, rowId: string): string {
  const work = ex.rows.filter((r) => r.kind === 'work');
  return String(work.findIndex((r) => r.id === rowId) + 1);
}

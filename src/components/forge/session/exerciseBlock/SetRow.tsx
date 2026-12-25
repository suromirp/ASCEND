// One set in the table of an exercise, with the lines and questions under it.

import { barNote } from '../../../../engine/forge/session/barCheck';
import { canRemoveRow, isOwnRow } from '../../../../engine/forge/session/forgeRows';
import { isCalibrationRow } from '../../../../engine/forge/session/calibration';
import { SwipeRow } from '../SwipeRow';
import { plateShortText, plateSideText, type FieldName } from '../../../../engine/forge/session/forgeInput';
import { exerciseOf, type WorkoutRow } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import type { PlateStep } from '../../../../engine/forge/session/forgeWorkout/plateLoad';
import { previousFor, overFace, previousText, repsText, targetParts } from '../../../../engine/forge/session/forgeWorkout/rowText';
import type { GymProfile } from '../../../../engine/forge/program/strengthSettings/gymProfile';
import type { Exercise } from '../../../../models/exercise';
import { stepFor } from '../../../../engine/forge/program/strengthWeights';
import { formatNumberNL } from '../../../../utils/number';
import { Icon } from '../../../core/icons';
import { addOnText } from '../../../../engine/forge/exercises/machineWeights';
import { SPOTTER_SIGN } from '../../../../engine/forge/session/spotter';
import { LongPressRow, RirBubble, TickBox, ValueCell } from '../parts';
import type { forgeLabels } from '../../../../engine/forge/session/forgeWords';
import { countsForLine } from '../../../../engine/forge/program/forgeLadder';
import { mutedWarmup, warmAlreadyLine } from '../../../../engine/forge/session/warmupLater';
import type { ExerciseBlockProps } from './exerciseBlockProps';
import { CleanAsk, QuickRir } from './QuickQuestions';

// A break is only allowed between weight and reps, never inside "7-9".
function PlanCell({ row, exercise }: { row: WorkoutRow; exercise?: Exercise }) {
  const { lead, reps } = targetParts(row, exercise);
  return (
    <span className="flex min-h-[44px] items-center">
      <span>
        {lead && <><span className="whitespace-nowrap">{lead}</span>{' '}</>}
        <span className="whitespace-nowrap">{reps}</span>
      </span>
    </span>
  );
}

// The tick confirms the aim: a ticked work set Forge asks nothing about keeps the aim as its RIR, and the bubble is
// not dimmed. While "Hoeveel over?" is still open it is not confirmed yet.
function tickConfirmed(row: WorkoutRow, askedRow?: string): boolean {
  return row.kind === 'work' && row.done && row.rir !== undefined && !!row.rirAssumed && row.id !== askedRow;
}

// "70 + 2,3" under a work set, when the weight is made with an add-on weight.
function addOnLine(profile: GymProfile, exercise: Exercise | undefined, weightKg: number | undefined): string | undefined {
  return addOnText(profile, exercise, weightKg, stepFor(exercise, profile));
}

// Plain text without a button, because the bar is already in the number pad.
function PlateLine({ step }: { step?: PlateStep }) {
  return (
    <div className="ml-10 h-5">
      {step && (
        <span data-testid="forge-schijven" className="flex h-5 items-center gap-1.5 font-sans text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
          <Icon name="schijf" size={14} />
          {step.shortKg > 0 ? plateShortText(step) : step.perSide.length > 0 ? `per kant ${plateSideText(step)}` : 'alleen de stang'}
        </span>
      )}
    </div>
  );
}

interface SetRowProps extends Pick<ExerciseBlockProps, 'ex' | 'readOnly' | 'active' | 'field' | 'selected' | 'folded' | 'profile' | 'showPlates' | 'raisedView' | 'rirAsValue' | 'warmName' | 'swipeOn' | 'quickRirRow' | 'cleanRow' | 'ladderLines' | 'act'> {
  row: WorkoutRow;
  index: number;
  label: string;
  labels: ReturnType<typeof forgeLabels>;
  exercise: Exercise | undefined;
  assisted: boolean;
  showPrevious: boolean;
  plates: (PlateStep | undefined)[] | undefined;
  warmNow: boolean;
  warmLineRow: string | undefined;
  spotterRowId: string | undefined;
}

export function SetRow({
  ex,
  readOnly,
  active,
  field,
  selected,
  folded,
  profile,
  showPlates,
  raisedView,
  rirAsValue,
  warmName,
  swipeOn,
  quickRirRow,
  cleanRow,
  ladderLines,
  act,
  row,
  index,
  label,
  labels,
  exercise,
  assisted,
  showPrevious,
  plates,
  warmNow,
  warmLineRow,
  spotterRowId,
}: SetRowProps) {
  const prev = previousText(previousFor(ex, row), exerciseOf(ex));
  const step = plates?.[index];
  const isActive = !readOnly && active === row.id;
  const own = isOwnRow(row);
  const fieldOn = (name: FieldName) => field?.slot === ex.slot && field.rowId === row.id && field.field === name;
  const barLine = readOnly ? undefined : barNote(ex, row.id, profile);
  return (
    <div data-row-id={row.id}>
      <SwipeRow label={label} enabled={!readOnly && swipeOn && canRemoveRow(ex, row.id)} onDelete={() => act.remove(ex.slot, row.id)}>
      <LongPressRow
        onLong={() => act.rowMenu(ex.slot, row.id)}
        disabled={readOnly}
        data-active={isActive}
        className="forge-grid forge-row items-center rounded-xl py-0.5"
        style={{
          background: row.done ? 'color-mix(in srgb, var(--color-progress) 16%, transparent)' : isActive ? 'color-mix(in srgb, var(--color-ink) 5%, transparent)' : 'transparent',
          opacity: !readOnly && mutedWarmup(row, warmNow) ? 0.55 : row.kind === 'warmup' && !row.done ? 0.78 : 1,
          transition: 'background-color 0.3s ease, opacity 0.3s ease',
        }}
      >
        <span role="cell" data-swipe-zone className="flex min-h-[44px] items-center justify-center">
          {/* The number is a button of 44 by 44 that opens the sheet of the set (a long press on the
              row does so too). The swipe to the left starts here as well. */}
          <button
            type="button"
            data-swipe-ok
            data-sheet-from
            disabled={readOnly}
            onClick={() => act.rowMenu(ex.slot, row.id)}
            aria-label={readOnly ? `Set ${label}` : `Set ${label}, opent het blad Set`}
            className="-mx-1 flex h-11 w-11 shrink-0 items-center justify-center disabled:cursor-default"
          >
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full font-sans text-xs font-semibold tabular-nums"
            style={{ background: row.done ? 'var(--color-progress)' : own ? 'transparent' : 'var(--color-surface)', boxShadow: own && !row.done ? 'inset 0 0 0 1.5px var(--color-control-border)' : undefined, color: row.done ? 'var(--color-on-action)' : row.kind === 'warmup' ? 'var(--color-ink-dim)' : 'var(--color-ink)', transition: 'background-color 0.3s ease' }}
          >
            {label}
          </span>
          </button>
        </span>
        <span role="cell" data-swipe-zone className="min-w-0 font-sans text-xs leading-tight tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
          {own ? (
            <span className="flex min-h-[44px] items-center text-sm">{isCalibrationRow(row) ? 'ijkset' : 'eigen set'}</span>
          ) : row.measure ? (
            <span className="flex min-h-[44px] items-center text-sm" data-testid="forge-meetset">meetset</span>
          ) : showPrevious ? (
            <span className="flex min-h-[44px] items-center">{prev ?? ''}</span>
          ) : (
            <PlanCell row={row} exercise={exercise} />
          )}
        </span>
        {readOnly || ex.timed ? (
          <>
            <span role="cell" className="text-center font-sans text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{ex.timed ? '' : row.target.weightKg !== undefined ? formatNumberNL(row.target.weightKg, 2) : ''}</span>
            <span role="cell" className="text-center font-sans text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{ex.timed ? row.target.timedSec : ex.hold ? row.target.holdSec : readOnly ? repsText(row.target) : row.reps}</span>
          </>
        ) : ex.hold ? (
          <>
            {/* A hold has no kg, because no step with extra weight is a hold. */}
            <span role="cell" />
            <span role="cell">
              <ValueCell value={row.seconds} decimals={0} label={`Seconden, set ${label}`} done={row.done} active={fieldOn('seconds')} selected={selected} onOpen={() => act.open(ex.slot, row.id, 'seconds')} />
            </span>
          </>
        ) : (
          <>
            <span role="cell">
              <ValueCell value={assisted && row.weightKg !== undefined ? Math.abs(row.weightKg) : row.weightKg} was={raisedView?.from[row.id] === undefined ? undefined : assisted ? Math.abs(raisedView.from[row.id]) : raisedView.from[row.id]} decimals={2} label={`${assisted ? 'Hulp' : 'Gewicht'}, set ${label}`} done={row.done} active={fieldOn('weightKg')} selected={selected} onOpen={() => act.open(ex.slot, row.id, 'weightKg')} />
            </span>
            <span role="cell">
              <ValueCell value={row.reps} decimals={0} label={`Herhalingen, set ${label}`} done={row.done} active={fieldOn('reps')} selected={selected} onOpen={() => act.open(ex.slot, row.id, 'reps')} />
            </span>
          </>
        )}
        <span role="cell" className="flex justify-center">
          {row.kind === 'work' && !ex.timed && !ex.hold && (readOnly ? row.target.rir : row.rir ?? row.target.rir) !== undefined && (
            <RirBubble
              rir={(readOnly ? row.target.rir : row.rir ?? row.target.rir)!}
              // To failure shows as F while the value is 0.
              face={overFace(row, (readOnly ? row.target.rir : row.rir ?? row.target.rir)!)}
              // A RIR you did not fill in yourself is dimmed: it is a hint and no measurement. With "RIR
              // vooraf invullen: Met het doel" the aim is an ordinary value.
              hint={!readOnly && (row.rir === undefined || (!!row.rirAssumed && !rirAsValue && !tickConfirmed(row, quickRirRow)))}
              label={
                !readOnly && tickConfirmed(row, quickRirRow) && !(row.target.failure && row.target.rir === 0)
                  ? `${row.rir} over, het doel, bevestigd met het vinkje, set ${label}, tik om te wijzigen`
                  : row.target.failure && (readOnly ? row.target.rir : row.rir ?? row.target.rir) === 0
                  ? `Tot falen, set ${label}${readOnly ? '' : !(row.rir === undefined || (row.rirAssumed && !rirAsValue)) ? ', tik om te wijzigen' : `, tik om je eigen ${labels.over === 'RIR' ? 'RIR' : 'waarde'} in te vullen`}`
                  : !readOnly && (row.rir === undefined || (row.rirAssumed && !rirAsValue))
                  ? `${labels.plan} ${row.rir ?? row.target.rir} over, set ${label}, tik om je eigen ${labels.over === 'RIR' ? 'RIR' : 'waarde'} in te vullen`
                  : `${row.rir ?? row.target.rir} over, set ${label}${readOnly ? '' : ', tik om te wijzigen'}`
              }
              onClick={readOnly ? undefined : () => act.rir(ex.slot, row.id)}
            />
          )}
        </span>
        <span role="cell" className="flex justify-center">
          {!readOnly && <TickBox done={row.done} onClick={() => act.tick(ex.slot, row.id)} label={`Set ${label} gedaan`} />}
        </span>
      </LongPressRow>
      </SwipeRow>
      {row.id === warmLineRow && warmName && (
        <p role="note" className="ml-10 font-sans text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{warmAlreadyLine(exercise, warmName)}</p>
      )}
      {!readOnly && row.kind === 'work' && addOnLine(profile, exercise, row.weightKg ?? row.target.weightKg) && (
        <p className="ml-10 h-5 font-sans text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{addOnLine(profile, exercise, row.weightKg ?? row.target.weightKg)} kg</p>
      )}
      {!readOnly && ladderLines && countsForLine(exercise, { kind: row.kind, weightKg: row.weightKg ?? row.target.weightKg, band: row.band }) && (
        <p className="ml-10 font-sans text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{countsForLine(exercise, { kind: row.kind, weightKg: row.weightKg ?? row.target.weightKg, band: row.band })}</p>
      )}
      {/* The plates per set only with the setting on. That a weight does not fit exactly is always
          there, without an empty line at the other sets. */}
      {!readOnly && row.kind === 'work' && plates && plates.some(Boolean) && (showPlates || (step !== undefined && step.shortKg > 0)) && (
        <PlateLine step={step} />
      )}
      {barLine && (
        <p role="note" className="ml-10 mt-0.5 border-l-2 pl-2 font-sans text-xs leading-snug tabular-nums" style={{ borderColor: 'var(--color-warning)', color: 'var(--color-ink-dim)' }}>{barLine}</p>
      )}
      {!readOnly && !folded && row.id === quickRirRow && <QuickRir label={label} aim={row.target.rir} onPick={(n) => act.quickRir(ex.slot, row.id, n)} />}
      {!readOnly && !folded && row.id === cleanRow && <CleanAsk label={label} onPick={(v) => act.clean(ex.slot, row.id, v)} />}
      {!readOnly && row.id === spotterRowId && (
        <div className="ml-10 h-5">
          <button type="button" onClick={act.spotter} aria-label={`${SPOTTER_SIGN}, set ${label}. Tik voor uitleg`} className="relative flex h-5 items-center gap-1.5 text-xs before:absolute before:-inset-x-2 before:-inset-y-3 before:content-['']" style={{ color: 'var(--color-ink-dim)' }}>
            <Icon name="schild" size={14} />
            {SPOTTER_SIGN}
          </button>
        </div>
      )}
    </div>
  );
}

// The lines between the name and the sets: the ladder, a complaint, notes, and the proposals of Forge.

import type { Exercise } from '../../../../models/exercise';
import { Icon } from '../../../core/icons';
import { TextButton } from '../../../core/TextButton';
import { BodyLoadChip } from '../../muscles/BodyLoad';
import { Segmented } from '../../../core/ui';
import { BAND_LABEL, bandOf } from '../../../../engine/forge/program/forgeLadder';
import { SET_BANDS, type SetBand } from '../../../../models/sessionMeasures';
import type { ExerciseBlockProps } from './exerciseBlockProps';

interface ExerciseHintsProps extends Pick<ExerciseBlockProps, 'ex' | 'readOnly' | 'note' | 'lighterText' | 'heavierText' | 'raisedView' | 'fellBackText' | 'noFitText' | 'heavyTip' | 'poundText' | 'learnedLine' | 'ladderLines' | 'ladderHint' | 'painHint' | 'calibrationLine' | 'canStep' | 'bandOn' | 'bodyLoad' | 'act'> {
  exercise: Exercise | undefined;
  raiseLine: string | undefined;
  startAdviceLine: string | undefined;
}

export function ExerciseHints({
  ex,
  readOnly,
  note,
  lighterText,
  heavierText,
  raisedView,
  fellBackText,
  noFitText,
  heavyTip,
  poundText,
  learnedLine,
  ladderLines,
  ladderHint,
  painHint,
  calibrationLine,
  canStep,
  bandOn,
  bodyLoad,
  act,
  exercise,
  raiseLine,
  startAdviceLine,
}: ExerciseHintsProps) {
  return (
    <>
      {bodyLoad && <BodyLoadChip text={bodyLoad} name={ex.name} onOpen={() => act.bodyLoad(ex.slot)} />}
      {ladderLines && (
        <div className="mt-1" data-testid="forge-ladder">
          <p className="font-sans text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{ladderLines.step}</p>
          <p className="font-sans text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{ladderLines.test}</p>
          <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{ladderLines.explain}</p>
          {!readOnly && canStep && (ladderLines.lighter || ladderLines.harder) && (
            <div className="-mb-1 flex flex-wrap gap-x-4">
              {ladderLines.lighter && (
                <TextButton className="shrink-0 whitespace-nowrap" onClick={() => act.step(ex.slot, ladderLines.lighter!.exerciseId)} aria-label={`Stap lichter, naar ${ladderLines.lighter.name}`}>Stap lichter</TextButton>
              )}
              {ladderLines.harder && (
                <TextButton className="shrink-0 whitespace-nowrap" onClick={() => act.step(ex.slot, ladderLines.harder!.exerciseId)} aria-label={`Stap zwaarder, naar ${ladderLines.harder.name}`}>Stap zwaarder</TextButton>
              )}
            </div>
          )}
          {!readOnly && bandOn && exercise?.assist === 'band' && (
            <div className="mt-2">
              <Segmented<SetBand | 'geen'>
                tall
                label="Band"
                value={bandOf(ex) ?? 'geen'}
                options={[{ value: 'geen', label: 'Geen', aria: 'Band: geen' }, ...SET_BANDS.map((b) => ({ value: b, label: BAND_LABEL[b], aria: `Band: ${BAND_LABEL[b].toLowerCase()}` }))]}
                onChange={(v) => act.band(ex.slot, v === 'geen' ? null : v)}
              />
            </div>
          )}
          {ladderHint && (
            <p className="mt-1.5 border-l-2 pl-2 text-xs leading-snug" style={{ borderColor: 'var(--color-sage)', color: 'var(--color-ink-dim)' }}>{ladderHint}</p>
          )}
        </div>
      )}
      {painHint && (
        // Serious is clearer than moderate in the same amber: a thicker line, a tint and bold text.
        <div
          className={`mt-1.5 flex items-center gap-2 pl-2 ${painHint.serious ? 'rounded-sm border-l-4 py-1' : 'border-l-2'}`}
          style={{ borderColor: 'var(--color-warning)', ...(painHint.serious ? { background: 'color-mix(in srgb, var(--color-warning) 14%, transparent)' } : {}) }}
          data-testid="forge-klachthint"
          data-serious={painHint.serious ? 'ja' : undefined}
        >
          <p className={`min-w-0 flex-1 text-xs leading-snug ${painHint.serious ? 'font-semibold' : ''}`} style={{ color: 'var(--color-ink)' }}>{painHint.text}</p>
          <TextButton tone="dim" onClick={() => act.swapSheet(ex.slot)} size="xs" className="shrink-0" aria-label={`Ruilen, ${ex.name}`}>Ruilen</TextButton>
        </div>
      )}
      {calibrationLine && (
        <p className="mt-1.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-ijkset-regel">{calibrationLine}</p>
      )}
      {ex.gymLine && (
        // A machine in another gym: where the estimate comes from.
        <p className="mt-1.5 border-l-2 pl-2 text-xs leading-snug" style={{ borderColor: 'var(--color-status)', color: 'var(--color-ink-dim)' }} data-testid="forge-sportschool-regel">{ex.gymLine}</p>
      )}
      {note && (
        <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-snug" style={{ color: 'var(--color-ink)' }}>
          <span className="mt-px shrink-0" style={{ color: 'var(--color-action)' }}><Icon name="notitie" size={14} /></span>
          <span>{note}</span>
        </p>
      )}
      {raiseLine && (
        <div className="mt-1.5 flex items-center gap-2 border-l-2 pl-2" style={{ borderColor: 'var(--color-sage)' }}>
          <p className="min-w-0 flex-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{raiseLine}</p>
          <TextButton onClick={() => act.unraise(ex.slot)} size="xs" className="shrink-0" aria-label={`Terugzetten, ${ex.name} zonder de stap omhoog`}>Terugzetten</TextButton>
        </div>
      )}
      {ex.notice && (
        <p role="note" className="mt-1.5 border-l-2 pl-2 text-xs leading-snug" style={{ borderColor: 'var(--color-warning)', color: 'var(--color-ink-dim)' }} data-testid="forge-waarschuwing">{ex.notice}</p>
      )}
      {!readOnly && startAdviceLine && (
        <p className="mt-1.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-startadvies">{startAdviceLine}</p>
      )}

      {lighterText && !readOnly && (
        <div className="mt-2 flex flex-col gap-0.5 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }} role="group" aria-label="Voorstel voor de volgende sets">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{lighterText}</p>
          <div className="-mb-1 flex gap-4">
            <TextButton onClick={() => act.lighter(ex.slot)}>Lichter</TextButton>
            <TextButton tone="dim" onClick={() => act.keep(ex.slot)}>Liever niet</TextButton>
          </div>
        </div>
      )}

      {heavierText && !readOnly && (
        <div className="mt-2 flex flex-col gap-0.5 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }} role="group" aria-label="Voorstel voor de volgende sets" data-testid="forge-zwaarder">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{heavierText}</p>
          <div className="-mb-1 flex gap-4">
            <TextButton onClick={() => act.heavier(ex.slot)}>Zwaarder</TextButton>
            <TextButton tone="dim" onClick={() => act.keepHeavier(ex.slot)}>Liever niet</TextButton>
          </div>
        </div>
      )}

      {raisedView && !readOnly && (raisedView.reason || raisedView.undo) && (
        // Closed: only "Ongedaan maken", without an empty line. Open: the reason before it.
        <div className="-mb-1 flex items-center gap-2" data-testid="forge-zwaarder-zelf">
          {raisedView.reason && (
            <p role="note" className="min-w-0 flex-1 text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{raisedView.reason}</p>
          )}
          {raisedView.undo && (
            <TextButton tone="dim" size="xs" icon="ongedaan" className="shrink-0" onClick={() => act.undoHeavier(ex.slot)} aria-label={`Ongedaan maken, ${ex.name} terug naar het vorige gewicht`}>Ongedaan maken</TextButton>
          )}
        </div>
      )}

      {fellBackText && !readOnly && (
        <p role="status" className="mt-1.5 border-l-2 pl-2 text-xs leading-snug tabular-nums" style={{ borderColor: 'var(--color-warning)', color: 'var(--color-ink-dim)' }} data-testid="forge-zwaarder-terug">{fellBackText}</p>
      )}

      {heavyTip && !readOnly && !noFitText && (
        <p className="mt-1.5 border-l-2 pl-2 text-xs leading-snug" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink-dim)' }}>{heavyTip}</p>
      )}

      {noFitText && !readOnly && (
        <div className="mt-2 flex flex-col gap-0.5 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }} role="group" aria-label="Gewichten van dit toestel">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{noFitText}</p>
          <div className="-mb-1 flex gap-4">
            <TextButton onClick={() => act.fill(ex.slot)}>{noFitText.endsWith('aanpassen?') ? 'Aanpassen' : 'Invullen'}</TextButton>
            <TextButton tone="dim" onClick={() => act.keepFit(ex.slot)}>Liever niet</TextButton>
          </div>
        </div>
      )}

      {learnedLine && !readOnly && (
        <div className="mt-1.5 flex items-center gap-2 border-l-2 pl-2" style={{ borderColor: 'var(--color-card-border)' }} role={learnedLine.kind === 'failed' ? 'alert' : 'status'}>
          <p className="min-w-0 flex-1 text-xs leading-snug" style={{ color: learnedLine.kind === 'failed' ? 'var(--color-danger-text)' : 'var(--color-ink-dim)' }}>{learnedLine.text}</p>
          {learnedLine.kind === 'learned' && (
            <TextButton tone="dim" onClick={() => act.learnedUndo()} size="xs" className="shrink-0" aria-label={`Terugdraaien, ${learnedLine.text}`}>Terugdraaien</TextButton>
          )}
        </div>
      )}

      {poundText && !readOnly && (
        <div className="mt-2 flex flex-col gap-0.5 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }} role="group" aria-label="Toestel in ponden">
          <p className="font-sans text-sm leading-snug tabular-nums" style={{ color: 'var(--color-ink)' }}>{poundText}</p>
          <div className="-mb-1 flex gap-4">
            <TextButton onClick={() => act.poundSave(ex.slot)}>Opslaan</TextButton>
            <TextButton tone="dim" onClick={() => act.poundKeep(ex.slot)}>Liever niet</TextButton>
          </div>
        </div>
      )}
    </>
  );
}

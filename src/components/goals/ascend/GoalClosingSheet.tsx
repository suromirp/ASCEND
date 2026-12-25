// The sheet "Doel afsluiten": result, recovery and what comes after, then the lines of the proposal. With `mode:
// 'result'` ("Uitslag wijzigen") only the result, with Bewaren and Annuleren. All text comes from GOAL_CLOSING_TEXT
// and closingView. Akkoord is the one mint accent.

import { useState } from 'react';
import type { GoalClosingOutcome } from '../../../models/goals';
import { GOAL_CLOSING_TEXT as T, type ClosingPick, type ClosingSheetView } from '../../../engine/goals/goalClosing';
import { Sheet } from '../../settings/Sheet';
import { Eyebrow, InfoButton, PrimaryButton, Segmented, Stepper } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { RaceTimeField } from './RaceTimeField';

export interface ClosingForm {
  outcome: GoalClosingOutcome;
  /** The time you typed, or the one from the log. */
  minutes?: number;
  /** The time from the log was not changed. */
  fromLog: boolean;
  daysDone?: number;
  next?: ClosingPick;
}

const ink = { color: 'var(--color-ink)' };
const dim = { color: 'var(--color-ink-dim)' };

export function GoalClosingSheet({
  mode, initial, viewFor, km, busy, onAccept, onDecline, onMoveDate, onClose,
}: {
  mode: 'close' | 'result';
  initial: ClosingForm;
  /** The sheet for the choices of now, from goalClosing.ts#closingView. */
  viewFor: (form: ClosingForm) => ClosingSheetView;
  km?: number;
  busy: boolean;
  onAccept: (form: ClosingForm) => void;
  onDecline: () => void;
  onMoveDate: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<ClosingForm>(initial);
  const [editTime, setEditTime] = useState(!initial.fromLog);
  const [problem, setProblem] = useState<string | undefined>();
  const [info, setInfo] = useState<'recovery' | 'next' | null>(null);
  const view = viewFor(form);
  const advice = view.next.kind === 'choose' ? view.next.advice : undefined;
  const set = (patch: Partial<ClosingForm>) => setForm((f) => ({ ...f, ...patch }));
  const showLog = !!view.fromLog && form.fromLog && !editTime;

  return (
    <Sheet eyebrow={mode === 'result' ? T.changeResult : view.eyebrow} title={view.title} line={view.line} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-5 pb-2">
          <section className="flex flex-col gap-2" aria-label={T.resultLabel}>
            {showLog ? (
              <>
                {view.fromLog!.lines.map((line) => <p key={line} className="text-sm leading-relaxed tabular-nums" style={ink}>{line}</p>)}
                <TextButton tone="dim" className="self-start" onClick={() => { setEditTime(true); set({ fromLog: false }); }}>{T.changeTime}</TextButton>
              </>
            ) : (
              <>
                <Segmented
                  label={T.resultLabel}
                  tall
                  value={form.outcome}
                  options={view.outcomes.map((o) => ({ value: o.id, label: o.label }))}
                  onChange={(outcome) => set({ outcome })}
                />
                {form.outcome === 'done' && !view.trek && (
                  <RaceTimeField label={T.timeField} helper={T.timeHint} value={form.minutes} km={km} onChange={(minutes) => set({ minutes, fromLog: false })} onProblem={setProblem} />
                )}
                {form.outcome === 'cut_short' && view.tripDays && form.daysDone !== undefined && (
                  <Stepper
                    label={T.daysField}
                    display={<span className="tabular-nums">{form.daysDone}</span>}
                    decLabel={T.dayLess}
                    incLabel={T.dayMore}
                    decDisabled={form.daysDone <= 1}
                    incDisabled={form.daysDone >= view.tripDays - 1}
                    onDec={() => set({ daysDone: form.daysDone! - 1 })}
                    onInc={() => set({ daysDone: form.daysDone! + 1 })}
                  />
                )}
              </>
            )}
            {mode === 'close' && <TextButton tone="dim" size="xs" className="self-start" onClick={() => { close(); onMoveDate(); }}>{T.moved}</TextButton>}
          </section>

          {mode === 'close' && view.recovery && (
            <section className="flex flex-col gap-1" aria-label={T.recoveryLabel}>
              <div className="flex items-center justify-between gap-3">
                <Eyebrow tone="var(--color-ink-dim)">{T.recoveryLabel}</Eyebrow>
                <InfoButton label={T.infoRecoveryLabel} onClick={() => setInfo(info === 'recovery' ? null : 'recovery')} />
              </div>
              <p className="text-sm leading-relaxed tabular-nums" style={ink}>{view.recovery.line}</p>
              {info === 'recovery' && <p className="text-xs leading-relaxed" style={dim}>{view.recovery.info}</p>}
              {view.recovery.pain && <p className="text-sm leading-relaxed" style={ink}>{view.recovery.pain}</p>}
            </section>
          )}

          {mode === 'close' && (
            <section className="flex flex-col gap-2" aria-label={T.nextLabel}>
              <div className="flex items-center justify-between gap-3">
                <Eyebrow tone="var(--color-ink-dim)">{T.nextLabel}</Eyebrow>
                {view.next.kind === 'choose' && <InfoButton label={T.infoNextLabel} onClick={() => setInfo(info === 'next' ? null : 'next')} />}
              </div>
              {view.next.kind === 'onward' ? (
                <p className="text-sm leading-relaxed" style={ink}>{T.onward(view.next.goalName, view.next.weeks)}</p>
              ) : (
                <Segmented
                  label={T.nextLabel}
                  tall
                  value={form.next ?? view.next.preset}
                  options={view.next.options.map((id) => ({
                    value: id,
                    // The advice carries the word Advies, dimmed inside the button.
                    label: id === advice ? <span className="flex flex-col leading-tight">{T.nextOptions[id]}<span className="text-xs" style={dim}>{T.adviceWord}</span></span> : T.nextOptions[id],
                    aria: id === advice ? `${T.nextOptions[id]}, ${T.adviceWord}` : undefined,
                  }))}
                  onChange={(next) => set({ next })}
                />
              )}
              {info === 'next' && <p className="text-xs leading-relaxed" style={dim}>{T.infoNext}</p>}
            </section>
          )}

          {mode === 'close' && (
            <ul className="flex flex-col gap-1">
              {view.proposalLines.map((line) => <li key={line} className="text-sm leading-relaxed" style={ink}>{line}</li>)}
            </ul>
          )}

          <div className="flex flex-col gap-1">
            <PrimaryButton disabled={busy || !!problem} onClick={() => onAccept(form)}>{mode === 'result' ? T.save : T.accept}</PrimaryButton>
            <TextButton tone="dim" className="self-center" onClick={() => { if (mode === 'close') onDecline(); close(); }}>{mode === 'result' ? T.cancel : T.decline}</TextButton>
          </div>
        </div>
      )}
    </Sheet>
  );
}

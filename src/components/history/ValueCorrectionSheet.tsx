// Corrects the duration and the rating of a training logged by hand. The first numbers stay on the log and come back
// with one tap.

import { useState } from 'react';
import { durationNeedsCheck, durationTooShort, entryMinutes, SHORT_DURATION_TEXT } from '../../engine/forge/session/inputLimits';
import { firstValues, sameValues, valuesOf, type LogValues } from '../../engine/history/valueCorrection';
import { minutesText } from '../../engine/integrations/activityText';
import type { SessionLog } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { logValuesText } from '../../text/logValues';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { NumberField } from '../core/NumberField';
import { TextButton } from '../core/TextButton';
import { Sheet } from '../settings/Sheet';
import { SheetFoot } from './HowDidItGoSheet';
import { SheetMode } from './logForm/formRules';
import { RpeChoice } from './logForm/LogFormParts';

const WRITE_MS = 15_000;

const valuesText = (v: LogValues) => logValuesText.value(minutesText(v.durationMinutes), v.rpe);

/** The row in the sheet of a log, with what it was before. */
export function ValueCorrectionRow({ log, onChange }: { log: SessionLog; onChange: () => void }) {
  const now = valuesText(valuesOf(log));
  return (
    <div className="mt-3 flex items-center justify-between gap-3 border-b text-sm" style={{ borderColor: 'var(--color-card-border)' }} data-testid="log-waarden">
      <span className="min-w-0 py-1">
        <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{logValuesText.row}</span>
        <span className="block" style={{ color: 'var(--color-ink)' }}>{now}</span>
        {log.valueCorrection && <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{logValuesText.was(valuesText(firstValues(log)))}</span>}
      </span>
      <TextButton aria-label={logValuesText.changeAria(now)} onClick={onChange}>{logValuesText.change}</TextButton>
    </div>
  );
}

export function ValueCorrectionSheet({ log, templateName, onClose }: { log: SessionLog; templateName: string; onClose: () => void }) {
  const { changeLogValues } = useAppData();
  // What the sheet opened with: a log that changed underneath is refused, never written over.
  const [from] = useState(() => valuesOf(log));
  const [minutes, setMinutes] = useState<number | undefined>(Math.round(from.durationMinutes));
  const [rpe, setRpe] = useState(from.rpe);
  const [confirmLong, setConfirmLong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string>();
  const typed = entryMinutes(minutes);
  const tooShort = durationTooShort(minutes);
  const same = sameValues({ durationMinutes: typed, rpe }, { ...from, durationMinutes: Math.round(from.durationMinutes) });
  const first = log.valueCorrection ? valuesText(firstValues(log)) : undefined;

  async function write(close: () => void, to?: LogValues) {
    if (busy) return;
    setBusy(true);
    setNote(undefined);
    setConfirmLong(false);
    try {
      if (await withTimeout(changeLogValues(log.id, from, to), WRITE_MS)) close();
      else setNote(logValuesText.gone);
    } catch (err) {
      setNote(err instanceof TimeoutError ? logValuesText.slow : logValuesText.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet eyebrow={templateName} title={logValuesText.title} onClose={onClose}>
      {(close) => (
        <SheetMode.Provider value>
          <div className="quiet-form flex flex-col gap-4 pb-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{logValuesText.duration}</span>
              <div className="w-32"><NumberField value={minutes} onChange={(v) => { setMinutes(v); setConfirmLong(false); }} unit={logValuesText.minutes} tall /></div>
            </div>
            {tooShort && <p className="-mt-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{SHORT_DURATION_TEXT}</p>}
            {/* A second tap on the choice goes back to what stood there: a rating is replaced, never taken away. */}
            <RpeChoice value={rpe ?? ''} onChange={(v) => setRpe(v === '' ? from.rpe : v)} />
            {first && (
              <div className="flex min-h-11 items-center justify-between gap-3">
                <span className="min-w-0 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{logValuesText.first(first)}</span>
                <TextButton tone="ink" disabled={busy} aria-label={logValuesText.backAria(first)} onClick={() => void write(close)}>{logValuesText.back}</TextButton>
              </div>
            )}
            <SheetFoot
              state={confirmLong ? 'confirm' : 'save'}
              saving={busy}
              slow={false}
              failed={!!note}
              failedText={note}
              rest={false}
              blocked={tooShort || same}
              minutes={typed}
              onClose={close}
              onAdjust={() => setConfirmLong(false)}
              onSave={(confirmed) => {
                if (!confirmed && typed !== Math.round(from.durationMinutes) && durationNeedsCheck(typed)) setConfirmLong(true);
                else void write(close, { durationMinutes: typed, rpe });
              }}
            />
          </div>
        </SheetMode.Provider>
      )}
    </Sheet>
  );
}

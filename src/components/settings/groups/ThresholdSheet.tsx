import { useState } from 'react';
import { setThresholdKept, syncWatchWorkouts } from '../../../storage/integrations/watchWorkouts';
import { settingsText } from '../../../text/settings';
import { watchText } from '../../../text/watch';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';
import { PrimaryButton, SecondaryButton } from '../../core/ui';
import { WORK_TIMEOUT_MS } from '../../integrations/useWatchWorkoutControls';
import { Sheet } from '../Sheet';

const T = watchText.threshold;

// The one yes before ASCEND writes your threshold in intervals.icu. It shows both numbers and what the write does.
export function ThresholdSheet({ there, here, onNote, onDone, onClose }: { there?: number; here?: number; onNote: (note: string | null) => void; onDone: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function agree(close: () => void) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if ((await withTimeout(setThresholdKept(true), WORK_TIMEOUT_MS)).status === 'error') {
        setError(T.notSaved);
        return;
      }
      // The yes is stored from here on, so the sheet closes also when the round fails; the settings say what went wrong.
      const result = await withTimeout(syncWatchWorkouts({ force: true }), WORK_TIMEOUT_MS);
      onNote(result.status === 'error' ? result.message : null);
      close();
    } catch (err) {
      setError(err instanceof TimeoutError ? T.tooSlow : T.notSaved);
    } finally {
      setBusy(false);
      onDone();
    }
  }

  return (
    <Sheet eyebrow={settingsText.groups.body} title={T.title} line={here === undefined ? T.noOwn : T.askLine} onClose={onClose} above>
      {(close) => (
        <div className="flex flex-col gap-4">
          {here !== undefined && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Beats label={T.here} value={`${here}`} />
                <Beats label={T.there} value={T.becomes(there, here)} />
              </div>
              <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{T.askAfter}</p>
            </>
          )}
          {error && <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }} role="alert">{error}</p>}
          <div className="flex gap-3">
            <SecondaryButton className="shrink-0 whitespace-nowrap" onClick={close} disabled={busy}>{T.notNow}</SecondaryButton>
            {here !== undefined && <PrimaryButton onClick={() => void agree(close)} disabled={busy}>{busy ? T.busy : T.agree}</PrimaryButton>}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function Beats({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border p-3" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
      <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{label}</p>
      <p className="mt-1 text-lg font-medium tabular-nums" style={{ color: 'var(--color-ink)' }}>{value}</p>
    </div>
  );
}

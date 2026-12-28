// A strength training, a rest day and anything done or past show nothing. The buttons run the same send as the
// automatic round, without its brake between two rounds.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../core/icons';
import { SecondaryButton } from '../core/ui';
import { useWatchStatuses } from './useWatchStatus';
import { useAppData } from '../../state/AppDataContext';
import { syncWatchWorkouts, type WorkoutSyncResult } from '../../storage/integrations/watchWorkouts';
import { watchStatusLine } from '../../engine/integrations/watchStatus';
import { todayISO } from '../../utils/dates';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import type { PlannedSession, SessionTemplate } from '../../models/training';

// After this time the button comes back and the row says it took too long. The send itself carries on, and the row
// follows its outcome.
const SEND_TIMEOUT_MS = 30_000;

function noteForResult(result: WorkoutSyncResult): string | null {
  if (result.status === 'off') return 'De schakelaar staat uit.';
  if (result.status === 'not-connected') return 'Er is geen koppeling met intervals.icu.';
  return null;
}

const COLOR = {
  sent: 'var(--color-success-text)',
  failed: 'var(--color-warning)',
  other: 'var(--color-ink-dim)',
} as const;

export function WatchStatusRow({
  session,
  template,
  onLeave,
  offer = true,
  plain = false,
  onlyFailed = false,
  className = '',
}: {
  session: PlannedSession;
  template: SessionTemplate;
  // Called before the row opens the Garmin page, so that a sheet can close first.
  onLeave?: () => void;
  // False on Vandaag: there the row reports only on a linked training and does not ask to link.
  offer?: boolean;
  // True in a list of rows, which has its own box.
  plain?: boolean;
  // True on a mission card with a Briefing: the row shows only a failed send, because a warning never hides behind a
  // tap. The normal status stands in the Briefing.
  onlyFailed?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  const { settings } = useAppData();
  const { statusOf, reload } = useWatchStatuses();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (settings.showWatchStatus === false) return null;
  const status = statusOf(session, template);
  const line = watchStatusLine(status, todayISO());
  if (!line || (!offer && status.kind === 'unlinked')) return null;
  if (onlyFailed && status.kind !== 'failed' && !status.offBeats) return null;

  async function send() {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      setNote(noteForResult(await withTimeout(syncWatchWorkouts({ force: true }), SEND_TIMEOUT_MS)));
    } catch (err) {
      setNote(err instanceof TimeoutError ? 'Dat duurde te lang. Probeer het zo nog eens.' : 'Versturen is niet gelukt. Probeer het zo nog eens.');
    } finally {
      setBusy(false);
      await reload();
    }
  }

  function toGarmin() {
    onLeave?.();
    navigate('/koppelen/horloge');
  }

  const color = status.offBeats ? COLOR.failed : status.kind === 'sent' ? COLOR.sent : status.kind === 'failed' ? COLOR.failed : COLOR.other;
  const body = (
    <>
      {plain
        ? <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--color-charcoal)', color }}><Icon name="horloge" size={18} /></span>
        : <span className="shrink-0" style={{ color }}><Icon name="horloge" size={20} /></span>}
      <span className="min-w-0 flex-1 text-balance text-sm leading-snug" style={{ color: status.kind === 'sent' || status.kind === 'failed' ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{line.text}</span>
    </>
  );
  const box = plain ? 'flex min-h-[52px] w-full items-center gap-3 text-left' : 'flex min-h-[44px] w-full items-center gap-3 rounded-xl border px-3 py-1.5 text-left';
  const boxStyle = plain ? undefined : { borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' };

  return (
    <div className={className} aria-live="polite">
      {line.action === 'link' ? (
        <button type="button" onClick={toGarmin} className={box} style={boxStyle}>
          {body}
          <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
        </button>
      ) : (
        <div className={box} style={boxStyle}>
          {body}
          {line.action && (
            <SecondaryButton onClick={() => void send()} disabled={busy} className="flex-none px-3">
              {busy ? 'Bezig…' : line.actionLabel}
            </SecondaryButton>
          )}
        </div>
      )}
      {note && <p className="mt-1.5 text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>{note}</p>}
    </div>
  );
}

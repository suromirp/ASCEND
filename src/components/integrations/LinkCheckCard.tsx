import { useState } from 'react';
import { Card, Eyebrow, SecondaryButton } from '../core/ui';
import type { LinkRow } from '../../engine/integrations/linkCheck';
import { checkWatchLink } from '../../storage/integrations/linkCheck';
import { watchText } from '../../text/watch';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { type Notice, NoticeLine } from './NoticeLine';
import { useWatchBrand } from './useWatchBrand';
import { WORK_TIMEOUT_MS } from './useWatchWorkoutControls';

const STATE: Record<LinkRow['state'], { word: string; color: string }> = {
  ok: { word: watchText.check.stateOk, color: 'var(--color-success-text)' },
  sent: { word: watchText.check.stateSent, color: 'var(--color-ink-dim)' },
  missing: { word: watchText.check.stateMissing, color: 'var(--color-warning)' },
  failed: { word: watchText.check.stateFailed, color: 'var(--color-warning)' },
  off: { word: watchText.check.stateOff, color: 'var(--color-ink-dim)' },
  info: { word: watchText.check.stateInfo, color: 'var(--color-ink-dim)' },
};

/** Per link what came through, after a tap. Nothing of it is kept. */
export function LinkCheckCard() {
  const brand = useWatchBrand();
  const [rows, setRows] = useState<LinkRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  async function check() {
    setBusy(true);
    setNotice(null);
    try {
      const result = await withTimeout(checkWatchLink({ brand }), WORK_TIMEOUT_MS);
      setRows(result?.rows ?? null);
      if (result?.problem) setNotice({ tone: 'error', text: result.problem });
    } catch (err) {
      setRows(null);
      setNotice({ tone: 'error', text: err instanceof TimeoutError ? watchText.check.slow : watchText.check.broken });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <Eyebrow>{watchText.check.title}</Eyebrow>
      <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{brand === 'android' ? watchText.check.introAndroid : watchText.check.intro}</p>
      {notice && <NoticeLine notice={notice} />}
      {rows && (
        <ul className="flex flex-col" role="status">
          {rows.map((row) => (
            <li key={row.id} className="border-t py-2.5" style={{ borderColor: 'var(--color-card-border)' }}>
              <p className="flex items-baseline justify-between gap-3">
                <span className="text-sm" style={{ color: 'var(--color-ink)' }}>{row.title}</span>
                <span className="shrink-0 text-xs" style={{ color: STATE[row.state].color }}>{STATE[row.state].word}</span>
              </p>
              <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{row.line}</p>
            </li>
          ))}
        </ul>
      )}
      <SecondaryButton onClick={() => void check()} disabled={busy}>{busy ? watchText.check.busy : watchText.check.button}</SecondaryButton>
    </Card>
  );
}

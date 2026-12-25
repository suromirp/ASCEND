import { useRef, useState } from 'react';
import { InfoButton, SecondaryButton } from '../core/ui';
import { DayRow } from '../today/yourDay/DayRow';
import { TodaySheet } from '../today/yourDay/TodaySheet';
import { BACKUP_BUSY_TEXT } from '../../engine/integrations/manualBackup';
import { backupNotice, type BackupResult } from '../../engine/integrations/backupNotice';

const RESULT_COLOR: Record<BackupResult['state'], string> = { made: 'var(--color-success-text)', ready: 'var(--color-ink)', failed: 'var(--color-warning)' };

/**
 * On Vandaag this is one row with an arrow and no buttons; the buttons stand in the sheet. The outcome stays visible,
 * on the row and in the sheet, until "Begrepen", because the row itself disappears once the backup is made.
 */
export function ExportReminderBanner({ logsSinceBackup, neverBackedUp, onExport, onDismiss, due = false, failure, busy = false, result, onDismissResult }: {
  logsSinceBackup: number;
  neverBackedUp: boolean;
  onExport: () => void;
  onDismiss: () => void;
  due?: boolean;
  failure?: string;
  busy?: boolean;
  result?: BackupResult;
  onDismissResult?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState(false);
  // "Niet nu" and "Begrepen" act only after the sheet is closed, so that it can slide out first.
  const afterClose = useRef<(() => void) | null>(null);
  const notice = backupNotice({ logsSinceBackup, neverBackedUp, due, failure, busy, result });
  return (
    <>
      <ol aria-label="Back-up" data-today-notice="" className="overflow-hidden rounded-2xl border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
        <DayRow label="Back-up" icon="info" alert={notice.alert} onClick={() => setOpen(true)} sheetFrom>{notice.row}</DayRow>
      </ol>
      {open && (
        <TodaySheet eyebrow="Back-up" onClose={() => { setOpen(false); setWhy(false); afterClose.current?.(); afterClose.current = null; }}>
          {(close) => (
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <p className="min-w-0 flex-1 text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>{notice.lead}</p>
                <InfoButton onClick={() => setWhy((w) => !w)} label={why ? 'Minder uitleg' : 'Meer uitleg'} />
              </div>
              {why && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{notice.more}</p>}
              {failure && result?.state !== 'ready' && (
                <p className="text-sm" role="status" style={{ color: 'var(--color-warning)' }}>{failure}</p>
              )}
              {result && (
                <p className="text-sm" role="status" style={{ color: RESULT_COLOR[result.state] }}>{result.text}</p>
              )}
              {busy && <p className="text-sm" role="status" style={{ color: 'var(--color-ink-dim)' }}>{BACKUP_BUSY_TEXT}</p>}
              <div className="mt-1 flex gap-3">
                {result?.state === 'made' ? (
                  <SecondaryButton onClick={() => { afterClose.current = () => onDismissResult?.(); close(); }}>Begrepen</SecondaryButton>
                ) : (
                  <>
                    <SecondaryButton onClick={() => { afterClose.current = () => { onDismiss(); if (result) onDismissResult?.(); }; close(); }} disabled={busy}>Niet nu</SecondaryButton>
                    <SecondaryButton onClick={onExport} disabled={busy}>{busy ? 'Back-up maken…' : 'Back-up maken'}</SecondaryButton>
                  </>
                )}
              </div>
            </div>
          )}
        </TodaySheet>
      )}
    </>
  );
}

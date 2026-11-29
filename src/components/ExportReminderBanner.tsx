import { useRef, useState } from 'react';
import { InfoButton, SecondaryButton } from './ui';
import { DayRow } from './vandaag/DayRow';
import { TodaySheet } from './vandaag/TodaySheet';
import { backupNotice } from '../engine/backupNotice';

// De back-up op Vandaag. Zonder `due` de herinnering na 7 dagen; met `due` het moment van de automatische back-up,
// met de reden in amber als die net mislukte. Een melding (regel 6, docs/beslissingen/2026-11-29-regel-6-drie-soorten.md):
// op het scherm één rij met een pijltje, zonder knoppen; Back-up maken en Niet nu staan in het blad. De uitkomst blijft
// zichtbaar, op de rij en in het blad, tot je Begrepen tikt.
export function ExportReminderBanner({ logsSinceBackup, neverBackedUp, onExport, onDismiss, due = false, failure, busy = false, result, onDismissResult }: {
  logsSinceBackup: number;
  neverBackedUp: boolean;
  onExport: () => void;
  onDismiss: () => void;
  due?: boolean;
  failure?: string;
  // Het maken loopt; en de uitkomst daarna, altijd zichtbaar (Begrepen sluit hem).
  busy?: boolean;
  result?: { text: string; ok: boolean };
  onDismissResult?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState(false);
  // Niet nu en Begrepen werken pas als het blad dicht is, zodat het netjes uitschuift.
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
              {failure && (
                <p className="text-sm" role="status" style={{ color: 'var(--color-warning)' }}>{failure}</p>
              )}
              {result && (
                <p className="text-sm" role="status" style={{ color: result.ok ? 'var(--color-success-text)' : 'var(--color-warning)' }}>{result.text}</p>
              )}
              <div className="mt-1 flex gap-3">
                {result?.ok ? (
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

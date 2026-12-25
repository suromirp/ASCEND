// "Je voorstel na padel is vervallen. Benen B was gisteren." One row on Vandaag, with Begrepen in the sheet. Nothing
// changes in your plan; Begrepen only stores that you saw it.

import { useState } from 'react';
import { SecondaryButton } from '../../core/ui';
import { DayRow } from '../../today/yourDay/DayRow';
import { TodaySheet } from '../../today/yourDay/TodaySheet';
import { SPORT_REST_FAILED, useSportRestLapsed } from './useSportRest';

export function SportRestLine() {
  const { lapsed, understood } = useSportRestLapsed();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // After Begrepen the proposal is gone at once, so the sheet keeps its line until it has slid out.
  const [line, setLine] = useState('');
  if (!lapsed && !open) return null;
  const tap = async (close: () => void) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await understood();
      close();
    } catch (err) {
      console.error('Begrepen kon niet worden bewaard:', err);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <ol aria-label="Voorstel vervallen" data-sport-rest-lapsed data-today-notice="" className="overflow-hidden rounded-2xl border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
        <DayRow label="Planning" icon="week" onClick={() => { setLine(lapsed?.line ?? line); setOpen(true); }} sheetFrom>Voorstel vervallen</DayRow>
      </ol>
      {open && (
        <TodaySheet eyebrow="Planning" title="Voorstel vervallen" onClose={() => { setOpen(false); setFailed(false); }}>
          {(close) => (
            <div className="flex flex-col gap-4">
              <p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>{line}</p>
              {failed && <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }} role="status">{SPORT_REST_FAILED}</p>}
              <SecondaryButton disabled={busy} onClick={() => void tap(close)}>{failed ? 'Opnieuw proberen' : 'Begrepen'}</SecondaryButton>
            </div>
          )}
        </TodaySheet>
      )}
    </>
  );
}

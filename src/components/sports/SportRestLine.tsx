// "Je voorstel na padel is vervallen. Benen B was gisteren." Een melding op Vandaag (groep gisteren, zoals de
// sportvraag), I-23 punt 10, docs/visie/Ontwerp Losse sport.md. Regel 6 (docs/beslissingen/2026-11-29-regel-6-drie-soorten.md):
// op het scherm één rij met een pijltje, zonder knop; Begrepen staat in het blad. Er verandert niets aan je planning;
// Begrepen bewaart alleen dat je het zag. Zonder voorstel dat verviel: niets.

import { useRef, useState } from 'react';
import { SecondaryButton } from '../ui';
import { DayRow } from '../vandaag/DayRow';
import { TodaySheet } from '../vandaag/TodaySheet';
import { SPORT_REST_FAILED, useSportRestLapsed } from './useSportRest';

export function SportRestLine() {
  const { lapsed, understood } = useSportRestLapsed();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Na Begrepen is het voorstel meteen weg; het blad houdt zijn regel tot het is uitgeschoven, daarna pas gaat de rij weg.
  const lastLine = useRef('');
  if (lapsed) lastLine.current = lapsed.line;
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
        <DayRow label="Planning" icon="week" onClick={() => setOpen(true)} sheetFrom>Voorstel vervallen</DayRow>
      </ol>
      {open && (
        <TodaySheet eyebrow="Planning" title="Voorstel vervallen" onClose={() => { setOpen(false); setFailed(false); }}>
          {(close) => (
            <div className="flex flex-col gap-4">
              <p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>{lastLine.current}</p>
              {failed && <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }} role="status">{SPORT_REST_FAILED}</p>}
              <SecondaryButton disabled={busy} onClick={() => void tap(close)}>{failed ? 'Opnieuw proberen' : 'Begrepen'}</SecondaryButton>
            </div>
          )}
        </TodaySheet>
      )}
    </>
  );
}

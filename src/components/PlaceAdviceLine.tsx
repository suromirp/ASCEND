// ASCEND: de adviesregel van de Briefing en het routeblad (I-174, docs/visie/Ontwerp advies eerst.md, deel B).
// De hoofdzin (16 px, hoogstens twee regels), gedempt eronder wat je laat liggen, rechts de i die het blad
// Waarom dit advies opent: de reden met de getallen en een weg naar de twee instellingen die het advies sturen.
// Rendert alleen wat engine/placeAdviceUi.ts zegt; plant niets. Tijdens het zoeken staat er een vaste hoogte
// van twee regels, zodat niets verspringt als het advies er is.

import { ADVICE_SETTINGS, ADVICE_TEXT, type AdviceLineView } from '../engine/placeAdviceUi';
import { InfoButton } from './ui';
import { TextButton } from './TextButton';
import { TodaySheet } from './vandaag/TodaySheet';

// Twee regels van 16 px op 1,375 regelhoogte.
const TWO_LINES = '2.75rem';

export function PlaceAdviceLine({ view, onWhy, extra }: { view: AdviceLineView; onWhy: () => void; extra?: string }) {
  return (
    <div className="flex flex-col" data-advice-line="">
      <div className="flex items-start justify-between gap-2">
        <p role="status" className="line-clamp-2 min-w-0 flex-1 text-base leading-snug" style={{ color: 'var(--color-ink)', ...(view.searching ? { minHeight: TWO_LINES } : {}) }}>{view.line}</p>
        {view.reason && <div className="mt-0.5 shrink-0" data-sheet-from=""><InfoButton label={ADVICE_TEXT.why} onClick={onWhy} /></div>}
      </div>
      {view.miss && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{view.miss}</p>}
      {extra && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{extra}</p>}
    </div>
  );
}

// Het blad Waarom dit advies: de zin zoals hij staat, de reden, en de instellingen die hem sturen.
// `longer`: de alinea van het voorstel Langer en rijd (engine/longerForDrive.ts), als het er staat.
export function WhyAdviceSheet({ eyebrow, view, longer, onSettings, onClose }: { eyebrow: string; view: AdviceLineView; longer?: string; onSettings: (page: string, row: string) => void; onClose: () => void }) {
  return (
    <TodaySheet eyebrow={eyebrow} title={ADVICE_TEXT.why} onClose={onClose}>
      <div className="flex flex-col gap-2">
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{view.line}</p>
        {view.reason && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{view.reason}</p>}
        {view.miss && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{view.miss}</p>}
        {longer && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{longer}</p>}
        <div className="mt-1 flex flex-col items-start">
          <TextButton tone="dim" icon="verder" onClick={() => onSettings(ADVICE_SETTINGS.drive.page, ADVICE_SETTINGS.drive.row)}>{ADVICE_TEXT.settingsDrive}</TextButton>
          <TextButton tone="dim" icon="verder" onClick={() => onSettings(ADVICE_SETTINGS.when.page, ADVICE_SETTINGS.when.row)}>{ADVICE_TEXT.settingsWhen}</TextButton>
          {longer && <TextButton tone="dim" icon="verder" onClick={() => onSettings(ADVICE_SETTINGS.longer.page, ADVICE_SETTINGS.longer.row)}>{ADVICE_TEXT.settingsLonger}</TextButton>}
        </div>
      </div>
    </TodaySheet>
  );
}

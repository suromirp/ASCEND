import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSheetClose } from '../../utils/useSheetClose';
import { strengthTrainingOn } from '../../engine/strengthTraining';
import { hasSettingsHelp, loadSettingsHelp, settingsHelpIfLoaded } from '../../data/settingsHelpKeys';
import { useAppData } from '../../state/AppDataContext';
import { Portal } from '../Portal';
import { Icon } from '../icons';
import { Eyebrow, SheetGrip } from '../ui';
import './settings.css';

// Het onderblad van de instellingen: een greep, de groep als Eyebrow, de titel in
// Marcellus 24 px, een sluitknop van 44 px en één regel eronder. Het blad scrolt
// onder de kop. Gemaakt van dezelfde onderdelen als TodaySheet (Portal en
// useSheetClose), zodat Vandaag niet verandert.
// `children` mag een functie zijn die een manier krijgt om het blad te sluiten.
export function Sheet({
  eyebrow,
  title,
  line,
  onClose,
  action,
  onLeave,
  above = false,
  children,
}: {
  eyebrow: string;
  title: string;
  line?: string;
  onClose: () => void;
  // Een knop links van het kruisje (de drie puntjes van een doel), 44 bij 44 px.
  action?: ReactNode;
  // Het blad begint te sluiten (utils/useSheetClose.ts): vanaf dan leest niemand een zin erop nog.
  onLeave?: () => void;
  // Een blad boven een ander blad (boven z-[60]), zoals de legenda van het verloop.
  above?: boolean;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose, 200, undefined, onLeave);
  return (
    <Portal>
      <div
        className={`st-sheet-root fixed inset-0 ${above ? 'z-[70]' : 'z-50'} flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        onClick={requestClose}
      >
        <div
          ref={sheetRef}
          aria-label={title}
          className={`st-sheet relative ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <SheetGrip />
          <div className="st-sh">
            <div className="min-w-0">
              <div className="st-eyebrow"><Eyebrow>{eyebrow}</Eyebrow></div>
              <h2>{title}</h2>
            </div>
            <div className="flex items-start">
              {action}
              <button type="button" className="st-close" aria-label="Sluiten" onClick={requestClose}>
                <Icon name="sluiten" size={22} />
              </button>
            </div>
            {line && <p>{line}</p>}
          </div>
          <div className="st-sheet-body">{typeof children === 'function' ? children(requestClose) : children}</div>
        </div>
      </div>
    </Portal>
  );
}

// Uitleg die snel te lezen is: één zin vooraf, daarna korte punten met een
// vetgedrukt begin. De teksten staan in engine/settingsDefs/uitleg/ en laden niet bij de start
// (data/settingsHelpKeys.ts): zijn ze er nog niet, dan opent het blad zodra ze binnen zijn, en na
// HELP_LIMIT_MS zonder tekst zegt het dat de uitleg niet laadt.
const HELP_LIMIT_MS = 4000;

export function InfoSheet({ helpKey, onClose }: { helpKey: string; onClose: () => void }) {
  const { settings } = useAppData();
  const named = settings.influenceNames !== false;
  const [, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const help = settingsHelpIfLoaded(helpKey, named, strengthTrainingOn(settings));
  const waiting = !help && hasSettingsHelp(helpKey);
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    const limit = window.setTimeout(() => live && setFailed(true), HELP_LIMIT_MS);
    loadSettingsHelp().then(
      () => { if (live) { window.clearTimeout(limit); setLoaded((n) => n + 1); } },
      () => { if (live) { window.clearTimeout(limit); setFailed(true); } },
    );
    return () => { live = false; window.clearTimeout(limit); };
  }, [waiting]);
  if (!help) {
    if (!failed) return null;
    return (
      <Sheet eyebrow="Uitleg" title="Uitleg laadt niet" onClose={onClose}>
        {(close) => (
          <>
            <p className="st-lead">Sluit de app en open hem opnieuw.</p>
            <div className="st-btns">
              <button type="button" className="st-btn" onClick={close}>Begrepen</button>
            </div>
          </>
        )}
      </Sheet>
    );
  }
  return (
    <Sheet eyebrow="Uitleg" title={help.title} onClose={onClose}>
      {(close) => (
        <>
          <p className="st-lead">{help.lead}</p>
          <ul className="st-points">
            {help.points.map((p) => (
              <li key={p.head}>
                <span><b>{p.head}:</b> {p.text}</span>
              </li>
            ))}
          </ul>
          <div className="st-btns">
            <button type="button" className="st-btn" onClick={close}>Begrepen</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

export interface ChoiceOption<T> {
  value: T;
  label: string;
  // Eén regel onder de naam: wat de keuze doet.
  note?: string;
}

// De lijst met opties van een keuze: het gouden vinkje bij de keuze en "Advies" als bronzen
// label bij het advies. Los te gebruiken in een blad met meer dan één keuze.
export function ChoiceList<T extends string | number>({
  label,
  options,
  value,
  advice,
  onPick,
}: {
  label: string;
  options: ChoiceOption<T>[];
  value: T | undefined;
  advice?: T;
  onPick: (value: T) => void;
}) {
  return (
    <div className="st-list" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={`st-opt${o.note ? '' : ' one'}`}
          onClick={() => onPick(o.value)}
        >
          <span>
            <span className="l">
              {o.label}
              {advice !== undefined && o.value === advice && <span className="st-tag">Advies</span>}
            </span>
            {o.note && <span className="n st-num">{o.note}</span>}
          </span>
          <span className="ck">{o.value === value && <Icon name="gedaan" size={24} />}</span>
        </button>
      ))}
    </div>
  );
}

// Een keuze uit een paar opties, in een onderblad: "Advies" als bronzen label bij
// het advies, het gouden vinkje bij de keuze, en na een keuze sluit het blad na
// 240 ms. Bestaat er uitleg, dan staat onderaan een rij "Meer uitleg".
export function ChoiceSheet<T extends string | number>({
  eyebrow,
  title,
  line,
  options,
  value,
  advice,
  helpKey,
  onPick,
  onClose,
  keepOpen = false,
  footer,
}: {
  eyebrow: string;
  title: string;
  line?: string;
  options: ChoiceOption<T>[];
  // Zonder waarde staat er niets gekozen (bij een advies dat per soort verschilt).
  value: T | undefined;
  advice?: T;
  helpKey?: string;
  onPick: (value: T) => void;
  onClose: () => void;
  // Het blad blijft open na een keuze (bij een keuze die verder gaat in hetzelfde blad).
  keepOpen?: boolean;
  footer?: ReactNode;
}) {
  const [help, setHelp] = useState(false);
  const closeRef = useRef<(() => void) | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <>
      <Sheet eyebrow={eyebrow} title={title} line={line} onClose={onClose}>
        {(close) => {
          closeRef.current = close;
          return (
            <>
              <ChoiceList
                label={title}
                options={options}
                value={value}
                advice={advice}
                onPick={(v) => {
                  onPick(v);
                  if (!keepOpen) timer.current = window.setTimeout(() => closeRef.current?.(), 240);
                }}
              />
              {helpKey && hasSettingsHelp(helpKey) && (
                <button type="button" className="st-more" style={{ marginTop: 8 }} onClick={() => setHelp(true)}>
                  <span>Meer uitleg</span>
                  <Icon name="verder" size={16} />
                </button>
              )}
              {footer}
            </>
          );
        }}
      </Sheet>
      {help && helpKey && <InfoSheet helpKey={helpKey} onClose={() => setHelp(false)} />}
    </>
  );
}

// Een rij met knoppen onderaan een blad. De ene gouden knop van het blad krijgt
// de klasse `st-btn gold`.
export function SheetButtons({ children, column = false, first = false }: { children: ReactNode; column?: boolean; first?: boolean }) {
  return <div className={`st-btns${column ? ' col' : ''}${first ? ' first' : ''}`}>{children}</div>;
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSheetClose } from '../../utils/useSheetClose';
import { strengthTrainingOn } from '../../engine/forge/program/strengthTraining';
import { hasSettingsHelp, loadSettingsHelp, settingsHelpIfLoaded } from '../../data/settingsHelpKeys';
import { useAppData } from '../../state/AppDataContext';
import { Portal } from '../core/Portal';
import { Icon } from '../core/icons';
import { Eyebrow, SheetGrip } from '../core/ui';
import './settings.css';

// The bottom sheet of the settings. It scrolls below its heading. `children` can be a function that gets a way to
// close the sheet.
export function Sheet({
  eyebrow,
  title,
  line,
  onClose,
  action,
  onLeave,
  above = false,
  canClose,
  screen,
  children,
}: {
  eyebrow: string;
  title: string;
  line?: string;
  onClose: () => void;
  // A button left of the cross, 44 by 44 px.
  action?: ReactNode;
  // Runs when the sheet starts to close: from then on nobody reads a sentence on it any more.
  onLeave?: () => void;
  // A sheet above another sheet (above z-[60]).
  above?: boolean;
  // While false, the cross, the backdrop and the back button do nothing.
  canClose?: () => boolean;
  // The id of the current step. Another one starts at its top.
  screen?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose, 200, canClose, onLeave);
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (screen !== undefined) bodyRef.current?.scrollTo({ top: 0 }); }, [screen]);
  const tryClose = () => {
    if (canClose?.() ?? true) requestClose();
  };
  return (
    <Portal>
      <div
        className={`st-sheet-root fixed inset-0 ${above ? 'z-[70]' : 'z-50'} flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        onClick={tryClose}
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
              <button type="button" className="st-close" aria-label="Sluiten" onClick={tryClose}>
                <Icon name="sluiten" size={22} />
              </button>
            </div>
            {line && <p>{line}</p>}
          </div>
          <div ref={bodyRef} className="st-sheet-body">{typeof children === 'function' ? children(requestClose) : children}</div>
        </div>
      </div>
    </Portal>
  );
}

// The texts of the explanations do not load at the start (data/settingsHelpKeys.ts). The sheet opens as soon as they
// are in, and after HELP_LIMIT_MS without a text it says that the explanation does not load.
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
  // One line below the name: what the choice does.
  note?: string;
}

// The options of a choice, with a tick at the choice and a label at the advice. Can be used on its own in a sheet with
// more than one choice.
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

// One choice from a few options. The sheet closes 240 ms after a choice, so you see the tick. With an explanation
// there is a row "Meer uitleg" at the bottom.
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
  // Without a value nothing is chosen, for an advice that differs per kind.
  value: T | undefined;
  advice?: T;
  helpKey?: string;
  onPick: (value: T) => void;
  onClose: () => void;
  // The sheet stays open after a choice, when that choice goes on in the same sheet.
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

// A row of buttons at the bottom of a sheet. The one main button of the sheet gets the class `st-btn gold`.
export function SheetButtons({ children, column = false, first = false }: { children: ReactNode; column?: boolean; first?: boolean }) {
  return <div className={`st-btns${column ? ' col' : ''}${first ? ' first' : ''}`}>{children}</div>;
}

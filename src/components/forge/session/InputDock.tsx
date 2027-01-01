// The input panel of the workout screen: a fixed number pad at the bottom instead of a sheet, so that the table stays
// visible above it.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  numberToText,
  plateChange,
  plateGroups,
  plateSentence,
  plateShortText,
  plateTone,
  pressKey,
  tapClosesDock,
  textToNumber,
  type PadKey,
} from '../../../engine/forge/session/forgeInput';
import type { PlateStep } from '../../../engine/forge/session/forgeWorkout/plateLoad';
import { forgeLockText } from '../../../text/forgeLock';
import { gymWeightsText } from '../../../text/gymWeights';
import { haptics } from '../../../utils/haptics';
import { decimalSign, formatNumberNL } from '../../../utils/number';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Icon } from '../../core/icons';
import { Portal } from '../../core/Portal';
import { PlateBar } from '../exercises/PlateBar';
import { PlateLoadingSwitch, type PlateLoadingProps } from './PlateLoadingSwitch';

export interface DockProps {
  // What you edit, in words: "Gewicht, set 2".
  label: string;
  // The key of the field: with another field the number starts "selected" again.
  fieldKey: string;
  value: number | undefined;
  decimals: number;
  onChange: (value: number | undefined) => void;
  // A step up or down gives the value it becomes; the engine reckons and the panel shows.
  onStep: (direction: 1 | -1) => number;
  onSelected: (selected: boolean) => void;
  // The next field; gets the close function for after the last field of a set.
  onNext: (close: () => void) => void;
  onClose: () => void;
  // The pad starts to close (the animation runs), so that a tap on a field in that time gives a new pad.
  onClosing?: () => void;
  onHeight: (px: number) => void;
  /** In front of the screen above the lock (`lock/ForgeLockScreen.tsx`). */
  overLock?: boolean;
  /** Nothing comes after this field, so the key for the next one says ready. */
  last?: boolean;
  // Only for a bar or a plate machine.
  plate?: PlateStep;
  plateOn: boolean;
  onTogglePlates: () => void;
  // On a machine with stops: the weight less and more jump to, small under the key.
  stepHints?: { down?: number; up?: number };
  // Only for a machine with plates: the switch under the keys.
  loading?: PlateLoadingProps;
}

const DIGITS: PadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function Key({ children, onPress, label, className = '', style, disabled }: { children: ReactNode; onPress: () => void; label: string; className?: string; style?: React.CSSProperties; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      // Keeps the focus outside the panel.
      onPointerDown={(e) => e.preventDefault()}
      onClick={onPress}
      className={`flex min-h-[48px] items-center justify-center rounded-xl font-sans tabular-nums disabled:opacity-30 ${className}`}
      style={style}
    >
      {children}
    </button>
  );
}

export function InputDock(props: DockProps) {
  const { label, fieldKey, value, decimals, onChange, onStep, onSelected, onNext, onClose, onClosing, onHeight, overLock, last, plate, plateOn, onTogglePlates, stepHints, loading } = props;
  const { closing, requestClose } = useSheetClose(onClose, 200);
  useEffect(() => {
    if (closing) onClosing?.();
  }, [closing, onClosing]);
  const plateShown = plate !== undefined && plateOn;
  const root = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(() => numberToText(value, decimals));
  const [fresh, setFresh] = useState(true);
  const [seenKey, setSeenKey] = useState(fieldKey);
  // Another field: the number is there again and is selected.
  if (seenKey !== fieldKey) {
    setSeenKey(fieldKey);
    setText(numberToText(value, decimals));
    setFresh(true);
  }
  // A change from outside (a step, the prescription) must not overwrite half typed text.
  if (textToNumber(text, decimals) !== value && !(text === '' && value === undefined) && !(text.endsWith(decimalSign()) && textToNumber(text, decimals) === value)) {
    setText(numberToText(value, decimals));
  }

  // The height of the panel, so that the table and the rest timer can stay above it.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const report = () => onHeight(Math.round(el.getBoundingClientRect().height));
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onHeight, plateShown]);
  useEffect(() => {
    if (closing) onHeight(0);
  }, [closing, onHeight]);
  useEffect(() => () => onHeight(0), [onHeight]);

  function press(key: PadKey) {
    const next = pressKey(text, key, { decimals, fresh });
    haptics.tap();
    setText(next);
    setFresh(false);
    onSelected(false);
    onChange(textToNumber(next, decimals));
  }

  function step(direction: 1 | -1) {
    haptics.tap();
    const next = onStep(direction);
    setText(numberToText(next, decimals));
    setFresh(true);
    onSelected(true);
  }

  // A physical keyboard, or a screen reader with keys, works too while the pad is open.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (/^[0-9]$/.test(k)) press(k as PadKey);
    else if (k === ',' || k === '.') press(',');
    else if (k === 'Backspace') press('back');
    else if (k === 'Enter') onNext(requestClose);
    else if (k === 'Escape') requestClose();
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    keyRef.current = onKey;
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // A tap outside the pad and the fields closes the pad, also when it ticks a set. A swipe to another exercise gives
  // no tap, so the pad stays.
  const closeRef = useRef(requestClose);
  useEffect(() => {
    closeRef.current = requestClose;
  });
  useEffect(() => {
    const on = (e: MouseEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      if (tapClosesDock(t)) closeRef.current();
    };
    document.addEventListener('click', on, true);
    return () => document.removeEventListener('click', on, true);
  }, []);

  const showPlates = plateShown;
  const change = plate ? plateChange(plate) : undefined;
  const sideKey = 'bg-[var(--color-surface)] active:bg-[var(--color-card-border)]';
  return (
    <Portal>
      <div
        ref={root}
        role="group"
        data-dock-keep=""
        aria-label={`Invoer: ${label}`}
        className={`fixed inset-x-0 bottom-0 ${overLock ? 'z-[96]' : 'z-[55]'} ${closing ? 'forge-down' : 'forge-up'}`}
        style={{ ['--forge-fill' as string]: 'var(--color-card)' }}
      >
 <p className="sr-only" aria-live="polite">{`${label}: ${text === '' ? 'leeg' : text}`}</p>
        <div className="mx-auto max-w-md rounded-t-2xl border border-b-0" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)', paddingBottom: 'max(var(--edge-bottom), 10px)' }}>
          {showPlates && plate && (
            <div className="border-b px-4 pb-2 pt-3" style={{ borderColor: 'var(--color-card-border)' }}>
              <div className="flex items-center gap-4">
                <PlateBar perSide={plate.perSide} oneTotal={!!plate.oneTotal} />
                <ul className="flex min-w-0 flex-1 flex-col gap-1 font-sans text-sm tabular-nums" style={{ color: 'var(--color-ink)' }} aria-label={plate.oneTotal ? gymWeightsText.loading.plates : 'Schijven per kant'}>
                  {plate.perSide.length === 0 && <li style={{ color: 'var(--color-ink-dim)' }}>{plate.oneTotal ? gymWeightsText.loading.noPlates : 'Alleen de stang'}</li>}
                  {plateGroups(plate.perSide).map((g) => (
                    <li key={g.kg} className="flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-[3px]" style={{ background: plateTone(g.kg) }} aria-hidden="true" />
                      {g.count} × {formatNumberNL(g.kg, 2)}
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-2 font-sans text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{plateSentence(plate)}</p>
              <p className="min-h-[16px] font-sans text-xs leading-snug tabular-nums" style={{ color: plate.shortKg > 0 ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>
                {plate.shortKg > 0 ? plateShortText(plate) : (change ?? 'Niets wisselen ten opzichte van de vorige set.')}
              </p>
            </div>
          )}
          <div className="grid grid-cols-[1fr_1fr_1fr_1.45fr] gap-1.5 px-3 pt-2">
            {DIGITS.map((k) => (
              <Key key={k} label={k} onPress={() => press(k)} className="text-xl active:bg-[var(--color-surface)]" style={{ color: 'var(--color-ink)' }}>{k}</Key>
            ))}
            <Key label="Komma" onPress={() => press(',')} disabled={decimals === 0} className="text-xl active:bg-[var(--color-surface)]" style={{ color: 'var(--color-ink)' }}>{decimals > 0 ? decimalSign() : ''}</Key>
            <Key label="0" onPress={() => press('0')} className="text-xl active:bg-[var(--color-surface)]" style={{ color: 'var(--color-ink)' }}>0</Key>
            <Key label="Wissen" onPress={() => press('back')} className="active:bg-[var(--color-surface)]" style={{ color: 'var(--color-ink)' }}><Icon name="wissen" size={24} /></Key>

            {/* The right column, from top to bottom. */}
            <div className={`col-start-4 row-start-1 flex ${overLock ? 'row-span-2' : ''}`}>
              <Key label="Toetsenblok verbergen" onPress={requestClose} className={`w-full ${sideKey}`} style={{ color: 'var(--color-ink-dim)' }}><Icon name="toetsenbordweg" size={24} /></Key>
            </div>
            {!overLock && <div className="col-start-4 row-start-2 flex">
              <Key label={plateOn ? 'Schijven verbergen' : 'Schijven tonen'} onPress={onTogglePlates} disabled={!plate} className={`w-full ${sideKey}`} style={{ color: plate && plateOn ? 'var(--color-ink)' : 'var(--color-ink-dim)', boxShadow: plate && plateOn ? 'inset 0 0 0 1px var(--color-control-border)' : undefined }}>
                <Icon name="stang" size={24} />
              </Key>
            </div>}
            <div className="col-start-4 row-start-3 grid grid-cols-2 gap-1.5">
              <Key label={stepHints?.down !== undefined ? `Minder, naar ${formatNumberNL(stepHints.down, 2)} kilo` : 'Minder'} onPress={() => step(-1)} className={`${sideKey} flex-col gap-0.5`} style={{ color: 'var(--color-ink)' }}>
                <Icon name="min" size={22} />
                {stepHints?.down !== undefined && <span className="text-xs leading-none tabular-nums" style={{ color: 'var(--color-ink-dim)' }} aria-hidden="true">{formatNumberNL(stepHints.down, 2)}</span>}
              </Key>
              <Key label={stepHints?.up !== undefined ? `Meer, naar ${formatNumberNL(stepHints.up, 2)} kilo` : 'Meer'} onPress={() => step(1)} className={`${sideKey} flex-col gap-0.5`} style={{ color: 'var(--color-ink)' }}>
                <Icon name="plus" size={22} />
                {stepHints?.up !== undefined && <span className="text-xs leading-none tabular-nums" style={{ color: 'var(--color-ink-dim)' }} aria-hidden="true">{formatNumberNL(stepHints.up, 2)}</span>}
              </Key>
            </div>
            <div className="col-start-4 row-start-4 flex">
              <Key label={last ? forgeLockText.typed : 'Volgende'} onPress={() => { haptics.tap(); onNext(requestClose); }} className="w-full" style={{ background: 'var(--color-action-fill)', color: 'var(--color-on-action)' }}>{last && !overLock ? <span className="text-base font-semibold">{forgeLockText.typed}</span> : <Icon name={last ? 'vinkje' : 'pijlrechts'} size={26} />}</Key>
            </div>
          </div>
          {loading && <PlateLoadingSwitch key={loading.exerciseId} {...loading} />}
        </div>
      </div>
    </Portal>
  );
}

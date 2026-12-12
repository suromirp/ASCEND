// ASCEND: de kleine onderdelen van het workoutscherm van Forge. Geen
// rekenwerk; dat staat in engine/forgeWorkout.ts.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { haptics } from '../../utils/haptics';
import { animateEl } from '../../utils/motion';
import { formatNumberNL } from '../../utils/number';
import { useSheetClose } from '../../utils/useSheetClose';
import { Icon } from '../icons';
import { Portal } from '../Portal';
import { Eyebrow, SheetGrip } from '../ui';

// De inspanningskleuren van het thema, van zwaar naar rustig: 0 en 1 over is
// Z5 (roze rood), 2 oranje, 3 geel, 4 groen en 5 of meer het lichte blauw. Het
// getal staat er altijd in, kleur is nooit het enige signaal.
function rirColor(rir: number): string {
  if (rir <= 1) return 'var(--color-effort-5)';
  if (rir === 2) return 'var(--color-effort-4)';
  if (rir === 3) return 'var(--color-effort-3)';
  if (rir === 4) return 'var(--color-effort-2)';
  return 'var(--color-effort-1)';
}

// Het bolletje met de herhalingen in reserve. Klein te zien, 44 px te tikken.
// `hint`: het doel van het voorschrift, nog niet door jou ingevuld: een omlijnd,
// gedimd bolletje in plaats van een gevuld. `face`: wat erin staat als dat niet het getal is (F bij tot falen,
// engine/forgeWorkout.ts#overFace).
export function RirBubble({ rir, onClick, label, hint = false, face: text }: { rir: number; onClick?: () => void; label: string; hint?: boolean; face?: string }) {
  const style = hint
    ? { background: 'transparent', color: 'var(--color-ink-dim)', border: '1.5px solid var(--color-control-border)' }
    : { background: rirColor(rir), color: 'var(--color-on-action)' };
  const face = <span className="flex h-6 w-6 items-center justify-center rounded-full font-sans text-xs font-semibold tabular-nums" style={style}>{text ?? (rir >= 5 ? '5+' : rir)}</span>;
  if (!onClick) return <span aria-label={label} className="flex h-6 w-6 items-center justify-center">{face}</span>;
  return (
    // Een echte knop van 44 bij 44 om het rondje van 24 px, zoals InfoButton; de negatieve marge houdt de rij zoals hij was.
    <button type="button" onClick={onClick} aria-label={label} className="-m-2.5 flex h-11 w-11 shrink-0 items-center justify-center">
      {face}
    </button>
  );
}

// Het afvinkvakje van een set: vult met een korte veer, het vinkje tekent zichzelf.
// Alleen een tik speelt de beweging af; een training die terugkomt uit het concept staat meteen goed.
export function TickBox({ done, onClick, label }: { done: boolean; onClick: () => void; label: string }) {
  const [played, setPlayed] = useState(false);
  return (
    // Een echte knop van 44 bij 44 om het vakje van 32 px, zoals InfoButton; de negatieve marge houdt de rij zoals hij was.
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      onClick={() => {
        setPlayed(!done);
        onClick();
      }}
      className="-m-1.5 flex h-11 w-11 shrink-0 items-center justify-center"
    >
      <span
        className={`relative flex h-8 w-8 items-center justify-center rounded-lg border ${done && played ? 'forge-pop' : ''}`}
        style={{
          borderColor: done ? 'var(--color-progress)' : 'var(--color-control-border)',
          background: done ? 'var(--color-progress)' : 'transparent',
          color: done ? 'var(--color-on-action)' : 'var(--color-ink)',
          transition: 'background-color 0.2s ease, border-color 0.2s ease',
        }}
      >
        {done && played && <span aria-hidden="true" className="mx-tick-ripple" />}
        {done && (
          <span className={played ? 'forge-check-draw' : 'forge-check'} style={{ display: 'flex' }}>
            <Icon name="vinkje" size={20} />
          </span>
        )}
      </span>
    </button>
  );
}

// Een getal in de tabel: een tikdoel dat het invoerpaneel opent (geen toetsenbord
// van het systeem). Het veld dat nu bewerkt wordt heeft een lichte rand; zolang
// het nog "geselecteerd" is, vervangt het eerste cijfer het getal.
export function ValueCell({
  value,
  decimals,
  label,
  done,
  active,
  selected,
  onOpen,
  was,
}: {
  value: number | undefined;
  decimals: number;
  label: string;
  done: boolean;
  active: boolean;
  selected: boolean;
  onOpen: () => void;
  // Zelf zetten (I-398): het gewicht van voor Forge het zwaarder zette. Klein en doorgestreept boven het getal,
  // met een korte pijl omhoog ervoor.
  was?: number;
}) {
  const text = value === undefined ? '' : formatNumberNL(value, decimals);
  const wasText = was === undefined ? undefined : formatNumberNL(was, decimals);
  const face = useRef<HTMLSpanElement>(null);
  const last = useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    animateEl(face.current, [{ opacity: 0.35, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' });
  }, [value]);
  return (
    <button
      type="button"
      onClick={onOpen}
      data-dock-keep=""
      aria-label={`${label}: ${text === '' ? 'leeg' : text}${wasText ? `, door Forge zwaarder gezet, was ${wasText}` : ''}`}
      aria-pressed={active}
      className="flex min-h-[44px] w-full min-w-0 items-center justify-center rounded-lg px-1 font-sans text-sm tabular-nums"
      style={{
        background: done ? 'transparent' : 'var(--color-surface)',
        boxShadow: active ? 'inset 0 0 0 2px var(--color-ink)' : `inset 0 0 0 1px ${done ? 'transparent' : 'var(--color-card-border)'}`,
        color: 'var(--color-ink)',
        transition: 'box-shadow 0.18s ease, background-color 0.2s ease',
      }}
    >
      {wasText !== undefined ? (
        <span className="flex flex-col items-center leading-none" data-testid="forge-zwaarder-gezet">
          {/* De pijl staat bij het oude gewicht, zodat het nieuwe getal de hele breedte houdt (102,5 op 360 px). */}
          <span className="flex items-center text-xs" style={{ color: 'var(--color-ink-dim)' }}>
            <span style={{ color: 'var(--color-action)' }} aria-hidden><Icon name="omhoog" size={12} /></span>
            <span className="line-through">{wasText}</span>
          </span>
          <span className="mt-0.5 flex items-center">
            <span ref={face} className="rounded px-0.5" style={{ background: active && selected && text !== '' ? 'color-mix(in srgb, var(--color-action) 32%, transparent)' : 'transparent', transition: 'background-color 0.15s ease' }}>
              {text === '' ? '\u00a0' : text}
            </span>
          </span>
        </span>
      ) : (
        <span ref={face} className="rounded px-1" style={{ background: active && selected && text !== '' ? 'color-mix(in srgb, var(--color-action) 32%, transparent)' : 'transparent', transition: 'background-color 0.15s ease' }}>
          {text === '' ? '\u00a0' : text}
        </span>
      )}
    </button>
  );
}

// Een rij van de tabel: lang drukken opent het menu van die set. Een tik erna
// (het loslaten) telt niet als tik op een veld in de rij.
export function LongPressRow({
  onLong,
  disabled,
  className,
  style,
  children,
  ...rest
}: {
  onLong: () => void;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  'data-active'?: boolean;
}) {
  const timer = useRef<number | undefined>(undefined);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => cancel, []);
  return (
    <div
      role="row"
      className={className}
      style={style}
      {...rest}
      onPointerDown={(e) => {
        if (disabled || e.button > 0) return;
        fired.current = false;
        origin.current = { x: e.clientX, y: e.clientY };
        cancel();
        timer.current = window.setTimeout(() => {
          fired.current = true;
          haptics.tap();
          onLong();
        }, 450);
      }}
      onPointerMove={(e) => {
        const o = origin.current;
        if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 8) cancel();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onPointerLeave={cancel}
      onClickCapture={(e) => {
        if (!fired.current) return;
        fired.current = false;
        e.stopPropagation();
        e.preventDefault();
      }}
      onContextMenu={(e) => {
        if (!disabled) e.preventDefault();
      }}
    >
      {children}
    </div>
  );
}

// Een blad van onderen, met een titel en een sluitknop.
// `onLeave`: het blad begint te sluiten (utils/useSheetClose.ts).
export function ForgeSheet({ title, sub, onClose, onLeave, children }: { title: string; sub?: string; onClose: () => void; onLeave?: () => void; children: (close: () => void) => ReactNode }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose, 200, undefined, onLeave);
  return (
    <Portal>
      <div className={`fixed inset-0 z-[60] flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div
          ref={sheetRef}
          className={`relative flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-b-0 ${closing ? 'forge-down' : 'forge-up'}`}
          style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)', ['--forge-fill' as string]: 'var(--color-surface)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <SheetGrip />
          <div className="flex items-start gap-2 px-4 pb-2 pt-3">
            <div className="min-w-0 flex-1 pt-2">
              <Eyebrow>Forge</Eyebrow>
              <h2 className="font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{title}</h2>
              {sub && <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{sub}</p>}
            </div>
            <button type="button" onClick={requestClose} aria-label="Sluiten" className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
              <Icon name="sluiten" size={20} />
            </button>
          </div>
          <div className="overflow-y-auto px-4 pb-4" style={{ paddingBottom: 'max(var(--rand-onder), 16px)' }}>
            {children(requestClose)}
          </div>
        </div>
      </div>
    </Portal>
  );
}

// Een groep in een blad (het blad Oefening): een kopje in de tabkleur en de regels eronder.
export function SheetGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-3 first:mt-0" aria-label={title}>
      <Eyebrow>{title}</Eyebrow>
      <div className="mt-1 flex flex-col">{children}</div>
    </section>
  );
}

// Een regel in een blad: een keuze met een pictogram, de hele regel is te tikken.
// `lead` is een eigen knop links (het kaartje van een oefening); die staat naast de rij, niet erin.
// `sheetFrom`: de regel opent een blad, dat vanuit deze regel uitgroeit (data-sheet-from).
export function MenuRow({ icon, title, sub, onClick, danger = false, right, lead, sheetFrom = false }: { icon?: Parameters<typeof Icon>[0]['name']; title: string; sub?: string; onClick?: () => void; danger?: boolean; right?: ReactNode; lead?: ReactNode; sheetFrom?: boolean }) {
  const body = (
    <>
      {icon && <span className="shrink-0" style={{ color: danger ? 'var(--color-danger-text)' : 'var(--color-ink-dim)' }}><Icon name={icon} size={20} /></span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug" style={{ color: danger ? 'var(--color-danger-text)' : 'var(--color-ink)' }}>{title}</span>
        {sub && <span className="mt-0.5 block text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{sub}</span>}
      </span>
      {right}
    </>
  );
  const cls = `flex w-full items-center gap-3 border-t py-2 text-left first:border-t-0 ${sub ? 'min-h-[60px]' : 'min-h-[52px]'}`;
  if (lead && onClick) {
    return (
      <div className={`flex items-center gap-3 border-t first:border-t-0 ${sub ? 'min-h-[60px]' : 'min-h-[52px]'}`} style={{ borderColor: 'var(--color-card-border)' }}>
        {lead}
        <button type="button" onClick={onClick} className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2 text-left active:opacity-70">
          {body}
        </button>
      </div>
    );
  }
  if (!onClick) return <div className={cls} style={{ borderColor: 'var(--color-card-border)' }}>{body}</div>;
  return (
    <button type="button" data-sheet-from={sheetFrom || undefined} onClick={onClick} className={`${cls} active:opacity-70`} style={{ borderColor: 'var(--color-card-border)' }}>
      {body}
    </button>
  );
}

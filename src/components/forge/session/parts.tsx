import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { haptics } from '../../../utils/haptics';
import { animateEl } from '../../../utils/motion';
import { formatNumberNL } from '../../../utils/number';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Icon } from '../../core/icons';
import { Portal } from '../../core/Portal';
import { Eyebrow, SheetGrip } from '../../core/ui';

// The effort colours of the theme, from heavy to calm. The number is always inside, because colour is never the only
// signal.
function rirColor(rir: number): string {
  if (rir <= 1) return 'var(--color-effort-5)';
  if (rir === 2) return 'var(--color-effort-4)';
  if (rir === 3) return 'var(--color-effort-3)';
  if (rir === 4) return 'var(--color-effort-2)';
  return 'var(--color-effort-1)';
}

/**
 * Small to see, 44 px to tap. `hint` is the aim of the prescription that you did not fill in yourself: outlined
 * instead of filled. `face` is what is inside when that is not the number.
 */
export function RirBubble({ rir, onClick, label, hint = false, face: text }: { rir: number; onClick?: () => void; label: string; hint?: boolean; face?: string }) {
  const style = hint
    ? { background: 'transparent', color: 'var(--color-ink-dim)', border: '1.5px solid var(--color-control-border)' }
    : { background: rirColor(rir), color: 'var(--color-on-action)' };
  const face = <span className="flex h-6 w-6 items-center justify-center rounded-full font-sans text-xs font-semibold tabular-nums" style={style}>{text ?? (rir >= 5 ? '5+' : rir)}</span>;
  if (!onClick) return <span aria-label={label} className="flex h-6 w-6 items-center justify-center">{face}</span>;
  return (
    // A real button of 44 by 44 around the circle of 24 px; the negative margin keeps the height of the row.
    <button type="button" onClick={onClick} aria-label={label} className="-m-2.5 flex h-11 w-11 shrink-0 items-center justify-center">
      {face}
    </button>
  );
}

/** Only a tap plays the movement; a training that comes back from the draft is right at once. */
export function TickBox({ done, onClick, label }: { done: boolean; onClick: () => void; label: string }) {
  const [played, setPlayed] = useState(false);
  return (
    // A real button of 44 by 44 around the box of 32 px; the negative margin keeps the height of the row.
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

/**
 * Opens the input panel, never the keyboard of the system. While the field is "selected", the first digit replaces
 * the number.
 */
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
  // The weight from before Forge made it heavier, small and struck through above the number.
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
          {/* The arrow is at the old weight, so that the new number keeps the full width (102,5 at 360 px). */}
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

/**
 * A long press opens the menu of the set. The tap that follows when you let go must not count as a tap on a field in
 * the row.
 */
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

/** `onLeave`: the sheet starts to close. */
/** `canClose` keeps the sheet open, also against a swipe and the back button; `onKept` says that a tap ran into that. */
export function ForgeSheet({ eyebrow = 'Forge', title, sub, onClose, onLeave, canClose, onKept, children }: { eyebrow?: string; title: string; sub?: string; onClose: () => void; onLeave?: () => void; canClose?: () => boolean; onKept?: () => void; children: (close: () => void) => ReactNode }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose, 200, canClose, onLeave);
  const tryClose = () => (canClose?.() ?? true ? requestClose() : onKept?.());
  return (
    <Portal>
      <div className={`fixed inset-0 z-[60] flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={tryClose}>
        <div
          ref={sheetRef}
          className={`relative flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-b-0 ${closing ? 'forge-down' : 'forge-up'}`}
          style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)', ['--forge-fill' as string]: 'var(--color-surface)', borderBottom: 'var(--edge-bottom) solid var(--color-surface)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <SheetGrip />
          <div className="flex items-start gap-2 px-4 pb-2 pt-3">
            <div className="min-w-0 flex-1 pt-2">
              <Eyebrow>{eyebrow}</Eyebrow>
              <h2 className="font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{title}</h2>
              {sub && <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{sub}</p>}
            </div>
            <button type="button" onClick={tryClose} aria-label="Sluiten" className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
              <Icon name="sluiten" size={20} />
            </button>
          </div>
          <div className="overflow-y-auto px-4 pb-4">
            {children(requestClose)}
          </div>
        </div>
      </div>
    </Portal>
  );
}

/** The buttons at the end of a ForgeSheet: they stay in view while the rest scrolls. */
export function SheetFoot({ children }: { children: ReactNode }) {
  return (
    <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 border-t px-4 pb-4 pt-3" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}>
      {children}
    </div>
  );
}

export function SheetGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-3 first:mt-0" aria-label={title}>
      <Eyebrow>{title}</Eyebrow>
      <div className="mt-1 flex flex-col">{children}</div>
    </section>
  );
}

/**
 * `lead` is a button of its own on the left, beside the row and not inside it. `sheetFrom`: the row opens a sheet
 * that grows out of this row.
 */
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

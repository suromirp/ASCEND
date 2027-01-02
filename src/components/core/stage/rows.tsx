import type { ReactNode } from 'react';
import { haptics } from '../../../utils/haptics';
import { Icon, type IconName } from '../icons';
import { Stat, ToggleVisual } from '../ui';

// The rows inside a ListTile or under a DataTile. The line between two rows starts at the text; the first row has none.
// The caller writes non-breaking spaces inside a name, a date and a number with its unit.

const ROW = 'border-t first:border-t-0';
const LINE = { borderColor: 'var(--color-card-border)' };
const INK = { color: 'var(--color-ink)' };
const DIM = { color: 'var(--color-ink-dim)' };

function Words({ title, sub }: { title: string; sub?: string }) {
  return (
    <span className="block min-w-0 flex-1">
      <span className="block text-base font-medium" style={INK}>{title}</span>
      {sub && <span className="block text-balance text-sm tabular-nums" style={DIM}>{sub}</span>}
    </span>
  );
}

// `icon` in its circle only where it means something: a direction, something reached. `end` is a RowValue or a
// StatusPill.
export function FactRow({ title, sub, icon, tone = 'dim', end }: { title: string; sub?: string; icon?: IconName; tone?: 'dim' | 'reached' | 'warning'; end?: ReactNode }) {
  const color = { dim: 'var(--color-ink-dim)', reached: 'var(--color-progress)', warning: 'var(--color-warning)' }[tone];
  return (
    <div className={`flex min-h-14 items-center gap-3 py-3 pr-4 ${ROW}`} style={LINE}>
      {icon && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--color-track)', color }}><Icon name={icon} size={16} /></span>}
      <Words title={title} sub={sub} />
      {end && <span className="shrink-0">{end}</span>}
    </div>
  );
}

// A number with its unit, or a word such as "Gelijk". Amber only for a result that went down.
export function RowValue({ value, unit, word, icon, warn = false }: { icon?: IconName; warn?: boolean } & ({ value: string | number; unit?: string; word?: undefined } | { word: string; value?: undefined; unit?: undefined })) {
  return (
    <span className="flex items-center justify-end gap-1" style={warn ? { '--color-ink': 'var(--color-warning)' } as React.CSSProperties : undefined}>
      {icon && <span style={{ color: warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}><Icon name={icon} size={16} /></span>}
      {word === undefined ? <Stat as="span" value={value} unit={unit} /> : <span className="text-base font-medium" style={INK}>{word}</span>}
    </span>
  );
}

// The whole row is the switch.
export function SwitchRow({ title, sub, checked, onChange, disabled }: { title: string; sub?: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => { haptics.tap(); onChange(!checked); }}
      className={`flex min-h-14 w-full items-center gap-3 py-3 pr-4 text-left disabled:opacity-40 ${ROW}`}
      style={LINE}
    >
      <Words title={title} sub={sub} />
      <ToggleVisual checked={checked} className="shrink-0" />
    </button>
  );
}

// A row that shows its choice and opens in place, with ChoicePills or a fact inside.
export function OpenRow({ title, sub, value, open, onToggle, disabled, children }: { title: string; sub?: string; value?: string; open: boolean; onToggle: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <div className={ROW} style={LINE}>
      <button type="button" aria-expanded={open} disabled={disabled} onClick={() => { haptics.tap(); onToggle(); }} className="flex min-h-14 w-full items-center gap-3 py-2 pr-4 text-left disabled:opacity-40">
        <Words title={title} sub={sub} />
        <span className="flex max-w-[60%] items-center gap-2 text-right text-sm tabular-nums" style={DIM}>
          {value}
          <span className="shrink-0 transition-transform duration-150" style={{ transform: open ? 'rotate(90deg)' : undefined }}><Icon name="verder" size={16} /></span>
        </span>
      </button>
      {open && <div className="mx-row-in flex flex-col gap-3 pb-4 pr-4">{children}</div>}
    </div>
  );
}

// A row that leads to another screen.
export function GoRow({ title, sub, onClick, disabled }: { title: string; sub?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={() => { haptics.tap(); onClick(); }} className={`flex min-h-14 w-full items-center gap-3 py-3 pr-4 text-left disabled:opacity-40 ${ROW}`} style={LINE}>
      <Words title={title} sub={sub} />
      <span className="shrink-0" style={DIM}><Icon name="verder" size={16} /></span>
    </button>
  );
}

// `onLess` or `onMore` left out: the end of the range, that button is off.
// `wrap`: with large letters the buttons go below the title instead of over it.
export function StepperRow({ title, value, onLess, onMore, lessLabel, moreLabel, wrap = false }: { title: string; value: string | number; onLess?: () => void; onMore?: () => void; lessLabel: string; moreLabel: string; wrap?: boolean }) {
  const button = (icon: 'min' | 'plus', label: string, go?: () => void) => (
    <button
      type="button"
      aria-label={label}
      disabled={!go}
      onClick={() => { haptics.tap(); go?.(); }}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
      style={{ background: 'var(--color-track)', color: 'var(--color-ink)' }}
    >
      <Icon name={icon} size={18} />
    </button>
  );
  return (
    <div role="group" aria-label={title} className={`flex min-h-14 items-center gap-x-3 gap-y-1 py-1.5 pr-4 ${wrap ? 'flex-wrap' : ''} ${ROW}`} style={LINE}>
      {wrap ? <span className="shrink-0 whitespace-nowrap text-base font-medium" style={INK}>{title}</span> : <Words title={title} />}
      <div className={`flex shrink-0 items-center gap-1 ${wrap ? 'ml-auto' : ''}`}>
        {button('min', lessLabel, onLess)}
        <span aria-live="polite" className="min-w-10 text-center text-xl font-semibold leading-6 tracking-[-0.02em] tabular-nums" style={INK}>{value}</span>
        {button('plus', moreLabel, onMore)}
      </div>
    </div>
  );
}

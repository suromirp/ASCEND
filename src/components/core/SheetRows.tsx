import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';

// The line below the title is a fact, never an explanation. The whole row is the tap target: 52 px with one line, 68
// px with two.
export function SheetRows({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="overflow-hidden rounded-2xl border"
      style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }}
    >
      {children}
    </div>
  );
}

// `sheetFrom`: the row opens a sheet that grows out of it. `value`: a short word to the right of the title; `aria` is
// then the full sentence for screen readers. `icon`: a picture before the title. `checked`: the row is a choice, with a
// tick instead of the arrow when it is the one that holds.
export function SheetRow({ title, sub, onClick, emphasis = false, sheetFrom = false, disabled = false, value, aria, icon, checked }: { title: string; sub?: string; onClick: () => void; disabled?: boolean; emphasis?: boolean; sheetFrom?: boolean; value?: string; aria?: string; icon?: IconName; checked?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-sheet-from={sheetFrom ? '' : undefined}
      aria-label={aria}
      aria-pressed={checked}
      className={`flex w-full items-center gap-3 border-t px-4 first:border-t-0 text-left transition-colors active:bg-black/20 disabled:opacity-40 ${sub ? 'min-h-[68px] py-2' : 'min-h-[52px]'}`}
      style={{ borderColor: 'var(--color-card-border)' }}
    >
      {icon && <span aria-hidden className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name={icon} size={20} /></span>}
      <span className="min-w-0 flex-1">
        {value ? (
          <span className="flex items-baseline justify-between gap-3">
            <span className="block text-[15px] leading-snug" style={{ color: 'var(--color-ink)', fontWeight: emphasis ? 600 : undefined }}>{title}</span>
            <span className="shrink-0 text-[15px] leading-snug" style={{ color: 'var(--color-ink)' }}>{value}</span>
          </span>
        ) : (
          <span className="block text-[15px] leading-snug" style={{ color: 'var(--color-ink)', fontWeight: emphasis ? 600 : undefined }}>{title}</span>
        )}
        {sub && <span className="mt-0.5 block text-[13px] leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{sub}</span>}
      </span>
      {checked === undefined ? <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span> : checked && <span className="shrink-0" style={{ color: 'var(--color-action)' }}><Icon name="vinkje" size={20} /></span>}
    </button>
  );
}

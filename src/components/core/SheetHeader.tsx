import type { ReactNode } from 'react';
import { Icon } from './icons';
import { Eyebrow } from './ui';

// The tap target is 44 by 44 px. The focus ring appears only when using the keyboard (`:focus-visible`).
export function SheetClose({ onClose, className = '' }: { onClose: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Sluiten"
      className={`flex h-11 w-11 shrink-0 items-center justify-center ${className}`}
      style={{ color: 'var(--color-ink-dim)' }}
    >
      <Icon name="sluiten" size={22} />
    </button>
  );
}

// One heading for all sheets; `facts` is at most one line.
export function SheetHeader({
  eyebrow,
  title,
  facts,
  info,
  beside,
  onBack,
  onClose,
}: {
  eyebrow: string;
  title?: string;
  facts?: ReactNode;
  info?: ReactNode;
  // A button of 44 px beside the closing button.
  beside?: ReactNode;
  onBack?: () => void;
  onClose: () => void;
}) {
  return (
    <div>
      <div className="flex h-11 items-center">
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Terug" className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
            <Icon name="terug" size={20} />
          </button>
        )}
        <div className="min-w-0 flex-1 truncate"><Eyebrow>{eyebrow}</Eyebrow></div>
        {beside}
        <SheetClose onClose={onClose} className="-mr-3" />
      </div>
      {title && (
        <div className="flex items-center gap-3">
          <h2 className="min-w-0 font-display text-2xl leading-tight" style={{ color: 'var(--color-ink)' }}>{title}</h2>
          {info}
        </div>
      )}
      {facts && <p className="mt-1 font-sans text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{facts}</p>}
    </div>
  );
}

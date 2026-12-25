import type { ReactNode } from 'react';
import { Icon } from '../icons';
import { Card, Stat, StatusPill } from '../ui';

// The three tiles below the sky of a Stage. A tile holds one idea; a card never stands inside a card. Rows are in
// rows.tsx. The heading of a full tile is 16 px in ink, the label of a half tile 12 px and dim.

const INK = { color: 'var(--color-ink)' };
const DIM = { color: 'var(--color-ink-dim)' };

// A heading with one chart or one group of controls. `rows` hang below it in the same tile, such as the steppers under a
// week.
export function DataTile({ title, caption, warn = false, rows, children }: { title: string; caption?: string; warn?: boolean; rows?: ReactNode; children?: ReactNode }) {
  return (
    <Card className="p-0!">
      <section className="p-4">
        <h3 className="text-base font-semibold" style={INK}>{title}</h3>
        {children && <div className="mt-3">{children}</div>}
        {caption && <p className="mt-3 text-xs tabular-nums" style={{ color: warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{caption}</p>}
      </section>
      {rows && <div className="ml-4 border-t" style={{ borderColor: 'var(--color-card-border)' }}>{rows}</div>}
    </Card>
  );
}

// Two half tiles side by side, equally high. Never three.
export function HalfTiles({ children }: { children: [ReactNode, ReactNode] }) {
  return <div className="grid grid-cols-2 gap-3">{children}</div>;
}

// `state` in place of a number that is not there yet.
export function ValueTile({ label, value, unit, state, caption, warn = false }: { label: string; caption?: string; warn?: boolean } & ({ value: string | number; unit?: string; state?: undefined } | { state: string; value?: undefined; unit?: undefined })) {
  return (
    <Card className="flex min-w-0 flex-col gap-1">
      {state === undefined ? <Stat label={label} value={value} unit={unit} size="m" /> : (
        <>
          <p className="text-xs font-medium" style={DIM}>{label}</p>
          <div className="flex min-h-7 items-center"><StatusPill tone="neutral">{state}</StatusPill></div>
        </>
      )}
      {caption && <p className="text-xs tabular-nums" style={{ color: warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{caption}</p>}
    </Card>
  );
}

export function ListTile({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <Card className="p-0!">
      {title && <h3 className="px-4 pb-1 pt-4 text-base font-semibold" style={INK}>{title}</h3>}
      <div className="ml-4">{children}</div>
    </Card>
  );
}

// A caveat or a consequence: flatter and darker than a result. `warn` puts only the icon in amber.
export function NoteTile({ title, warn = false, children }: { title?: string; warn?: boolean; children: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border px-4 py-3" style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)' }}>
      <span className="mt-0.5 shrink-0" style={{ color: warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}><Icon name="infoRond" size={16} /></span>
      <div className="min-w-0">
        {title && <p className="text-sm font-semibold" style={INK}>{title}</p>}
        <p className="text-sm tabular-nums" style={DIM}>{children}</p>
      </div>
    </div>
  );
}

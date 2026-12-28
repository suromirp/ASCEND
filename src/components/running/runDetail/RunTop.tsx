// What stands above the graph and stays in view: the title, the lines you can add and four numbers.

import type { ReactNode } from 'react';
import type { ReadCell } from '../../../engine/running/detailView/runReadout';
import { runDetailText } from '../../../text/runDetail';
import { Eyebrow } from '../../core/ui';
import { Icon } from '../../core/icons';
import { EXTRA_COLOR, type ExtraLine } from './graphSize';

const text = runDetailText;
const SIGN: Partial<Record<string, string>> = { pace: 'var(--color-sage)', heart: 'var(--color-ink)', height: 'var(--color-route-other)' };

export function RunTop({ measure, eyebrow, title, onBack, onLines, linesOpen, children }: {
  measure?: (node: HTMLElement | null) => void;
  eyebrow: string;
  title: string;
  onBack: () => void;
  onLines?: () => void;
  linesOpen: boolean;
  children?: ReactNode;
}) {
  return (
    <div ref={measure} className="pt-[max(4px,env(safe-area-inset-top))]" style={{ background: 'var(--color-bg)' }}>
      <div className="flex min-h-[60px] items-center px-1">
        <button type="button" onClick={onBack} aria-label={text.back} className="flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
          <Icon name="terug" size={24} />
        </button>
        <div className="min-w-0 flex-1 px-1">
          <Eyebrow tone="var(--color-ink-dim)">{eyebrow}</Eyebrow>
          <h1 className="font-display text-2xl leading-tight" style={{ color: 'var(--color-ink)' }}>{title}</h1>
        </div>
        {onLines && (
          <button type="button" onClick={onLines} aria-label={text.lines} aria-expanded={linesOpen} className="flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: linesOpen ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>
            <Icon name="lijnen" size={24} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

export function LineChips({ options, on, onToggle }: { options: ExtraLine[]; on: ExtraLine[]; onToggle: (key: ExtraLine) => void }) {
  return (
    <div className="flex gap-2 px-4 pb-2 pt-1" role="group" aria-label={text.lines}>
      {options.map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={on.includes(key)}
          onClick={() => onToggle(key)}
          className="flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-medium"
          style={on.includes(key)
            ? { background: 'var(--color-raised)', borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }
            : { borderColor: 'var(--color-card-border)', color: 'var(--color-ink-dim)' }}
        >
          <span className="h-[3px] w-2.5 rounded-full" style={{ background: EXTRA_COLOR[key] }} aria-hidden="true" />
          {text.extra[key]}
        </button>
      ))}
    </div>
  );
}

/** `chosen`: the numbers are of a piece or a spot and not of the whole run. */
export function Readout({ cells, chosen = false }: { cells: ReadCell[]; chosen?: boolean }) {
  return (
    <div className="flex min-h-[58px] justify-between gap-2 px-4 pb-1 pt-2">
      {cells.map((c) => (
        <div key={c.key} className="min-w-0">
          <p className="whitespace-nowrap font-sans text-xl font-semibold leading-tight tabular-nums" style={{ color: c.key === 'place' && chosen ? 'var(--color-action)' : 'var(--color-ink)' }}>
            {c.value}{c.unit && <span className="ml-0.5 text-xs font-normal" style={{ color: 'var(--color-ink-dim)' }}>{c.unit}</span>}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-xs" style={{ color: 'var(--color-ink-dim)' }}>
            {SIGN[c.key] && <span className="h-[3px] w-2.5 shrink-0 rounded-full" style={{ background: SIGN[c.key] }} aria-hidden="true" />}
            {c.label}
          </p>
        </div>
      ))}
    </div>
  );
}

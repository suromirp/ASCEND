import type { ReactNode } from 'react';
import type { SkillStepView } from '../../../engine/goals/goalReadinessFor';
import { ladderDots, type DotState } from '../../../engine/forge/program/ladderDots';
import { Icon } from '../../core/icons';

// One ladder as a row, with its steps as dots (ladderDots.ts).

// The target step is a square, so that it differs from a step ahead without colour too.
const DOT: Record<DotState, { background?: string; border: string; radius: string }> = {
  cleared: { background: 'var(--color-progress)', border: 'var(--color-progress)', radius: 'rounded-full' },
  current: { border: 'var(--color-ink)', radius: 'rounded-full' },
  ahead: { border: 'var(--color-ink-dim)', radius: 'rounded-full' },
  target: { border: 'var(--color-ink)', radius: 'rounded-[2px]' },
};

function LadderDotsView({ steps }: { steps: readonly SkillStepView[] }) {
  const { dots, clipped } = ladderDots(steps);
  return (
    <span className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
      {clipped && <span className="text-xs leading-none" style={{ color: 'var(--color-ink-dim)' }}>…</span>}
      {dots.map((d) => (
        <span
          key={d.step}
          className={`block h-2 w-2 ${DOT[d.state].radius}`}
          style={{ background: DOT[d.state].background ?? 'transparent', boxShadow: `inset 0 0 0 1.5px ${DOT[d.state].border}` }}
        />
      ))}
    </span>
  );
}

export function LadderRow({ name, steps, below, badge, label, onOpen }: {
  name: string;
  steps: readonly SkillStepView[];
  /** The name of the next step, or the line when there is none. */
  below: string;
  badge?: ReactNode;
  /** What a screen reader hears instead of the dots. */
  label: string;
  onOpen: () => void;
}) {
  return (
    <button type="button" onClick={onOpen} data-sheet-from aria-label={label} className="flex min-h-[56px] w-full items-center gap-3 border-b py-2 text-left last:border-b-0" style={{ borderColor: 'var(--color-card-border)' }}>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm" style={{ color: 'var(--color-ink)' }}>{name}</span>
          {badge}
        </span>
        <span className="truncate text-xs" style={{ color: 'var(--color-ink-dim)' }}>{below}</span>
      </span>
      <LadderDotsView steps={steps} />
      <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
    </button>
  );
}

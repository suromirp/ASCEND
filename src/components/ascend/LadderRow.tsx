import type { ReactNode } from 'react';
import type { SkillStepView } from '../../engine/goalReadinessFor';
import { ladderDots, type DotState } from '../../engine/ladderDots';
import { Icon } from '../icons';

// Eén ladder als rij (docs/visie/Ontwerp Ascend en Logboek minimaal.md, Vaardigheid en Algemeen sterk): links de naam,
// rechts de trap als stippen van 8 px met 6 px ertussen, eronder in 12 px gedempt de naam van de volgende stap. Gehaald
// is vol in --color-progress, je stap van nu heeft een rand in gewone inkt, de doelstap is open en vierkant. De rij is het tikdoel en
// opent het blad van de ladder. Rekent niets: de stippen komen uit engine/ladderDots.ts.

// De doelstap is een vierkantje, zodat hij ook zonder kleur te onderscheiden is van een stap die nog komt.
const DOT: Record<DotState, { background?: string; border: string; radius: string }> = {
  cleared: { background: 'var(--color-progress)', border: 'var(--color-progress)', radius: 'rounded-full' },
  current: { border: 'var(--color-ink)', radius: 'rounded-full' },
  ahead: { border: 'var(--color-ink-dim)', radius: 'rounded-full' },
  target: { border: 'var(--color-ink)', radius: 'rounded-[2px]' },
};

export function LadderDotsView({ steps }: { steps: readonly SkillStepView[] }) {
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
  // De naam van de volgende stap, of de regel als er geen volgende stap is.
  below: string;
  badge?: ReactNode;
  // Wat een schermlezer hoort in plaats van de stippen.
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

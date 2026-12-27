import { useState } from 'react';
import { markOf, type RuleId } from '../../../data/scheduleRules';
import type { ClimbGoal } from '../../../engine/today/why/whyMore';
import { whyText as text } from '../../../text/why';
import { Icon } from '../../core/icons';
import { Card } from '../../core/ui';
import { PeakMark } from './PeakMark';
import { RuleNote } from './RuleNote';

const GOALS: { id: ClimbGoal; rule: RuleId; up: number; down: number }[] = [
  { id: 'flat', rule: 'flatRace', up: 1, down: 1 },
  { id: 'hilly', rule: 'hillyRace', up: 2, down: 2 },
  { id: 'trek', rule: 'descent', up: 2, down: 3 },
];
const MOST = 3;

function Peaks({ label, count, down = false }: { label: string; count: number; down?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-center gap-1.5 text-sm"><span className={down ? 'rotate-90' : '-rotate-90'} aria-hidden><Icon name="verder" size={14} /></span>{label}</span>
      <div role="img" aria-label={text.climb.of(count)} className="flex gap-1.5">
        {Array.from({ length: MOST }, (_, i) => (
          <svg key={i} width={36} height={30} viewBox="0 0 24 20" aria-hidden="true">
            <path d="M12 2 22 18H2Z" transform={down ? 'rotate(180 12 10)' : undefined} strokeWidth={1.6} strokeLinejoin="round" style={{ fill: i < count ? 'var(--color-ink)' : 'none', stroke: i < count ? 'var(--color-ink)' : 'var(--color-control-border)' }} />
          </svg>
        ))}
      </div>
    </div>
  );
}

export function WhyClimb({ start }: { start: ClimbGoal }) {
  const [id, setId] = useState(start);
  const goal = GOALS.find((g) => g.id === id) ?? GOALS[0];
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(6.4rem,1fr))] gap-2">
        {GOALS.map((g) => (
          <button key={g.id} type="button" aria-pressed={g.id === id} onClick={() => setId(g.id)} className="min-h-12 rounded-xl border px-1 text-sm font-medium" style={{ borderColor: g.id === id ? 'var(--color-action)' : 'var(--color-card-border)', background: g.id === id ? 'var(--color-raised)' : 'var(--color-surface)' }}>
            {text.climb.pick[g.id]}
          </button>
        ))}
      </div>
      <Card>
        <div className="flex justify-around gap-4 py-3">
          <Peaks label={text.climb.up} count={goal.up} />
          <Peaks label={text.climb.down} count={goal.down} down />
        </div>
        <p className="mt-3 flex items-center gap-2 text-lg font-semibold"><PeakMark mark={markOf(goal.rule)} named />{text.climb.head[goal.id]}</p>
        <p className="mt-1 text-base leading-snug">{text.climb.say[goal.id]}</p>
      </Card>
      <Card>
        <p className="flex items-center gap-2 text-base font-semibold"><PeakMark mark={markOf('climbMetres')} named />{text.climb.metres}</p>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{text.climb.metresWhy}</p>
      </Card>
      <RuleNote rule={goal.rule} />
    </>
  );
}

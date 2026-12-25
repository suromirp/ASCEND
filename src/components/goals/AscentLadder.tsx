import type { GoalProgress } from '../../engine/forge/program/progression';
import { ObjectiveCard } from './ObjectiveCard';
import { Eyebrow } from '../core/ui';
import { Icon } from '../core/icons';
import { getGR5MilestoneDetail } from '../../data/gr5Details';

export function AscentLadder({
  progress,
  description,
  onMarkCleared,
  onSelectMilestone,
}: {
  progress: GoalProgress;
  description?: string;
  onMarkCleared: (milestoneId: string) => void;
  onSelectMilestone?: (milestoneId: string) => void;
}) {
  return (
    <div>
      <Eyebrow>De beklimming</Eyebrow>
      <h2 className="mt-1 font-display text-xl" style={{ color: 'var(--color-ink)' }}>{progress.goalName}</h2>
      {description && (
        <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{description}</p>
      )}

      <div className="mt-4">
        {progress.milestones.map((m, i) => (
          <div key={m.definition.id} className="animate-rise-in" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
            <ObjectiveCard
              milestone={m}
              subtitle={getGR5MilestoneDetail(m.definition.order)?.subtitle}
              isLast={i === progress.milestones.length - 1}
              onMarkCleared={() => onMarkCleared(m.definition.id)}
              onSelect={onSelectMilestone ? () => onSelectMilestone(m.definition.id) : undefined}
            />
          </div>
        ))}
      </div>

      <div className="mt-2 flex flex-col items-center gap-1 py-4">
        <span style={{ color: 'var(--color-action)' }}><Icon name="ascend" size={28} /></span>
        <Eyebrow as="span">Top</Eyebrow>
      </div>
    </div>
  );
}

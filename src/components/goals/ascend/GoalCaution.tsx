import { goalCautionFor } from '../../../engine/goals/goalCaution';
import type { GoalKindId } from '../../../models/goals';
import { goalsText } from '../../../text/goals';
import { Eyebrow } from '../../core/ui';

/** The caution of a goal kind, always in full. Renders nothing for a kind without one. */
export function GoalCaution({ kind, className = '' }: { kind: GoalKindId | undefined; className?: string }) {
  const caution = goalCautionFor(kind);
  if (!caution) return null;
  if (!caution.safety) {
    return <p data-goal-caution className={`${className} text-sm leading-relaxed`} style={{ color: 'var(--color-ink-dim)' }}>{caution.text}</p>;
  }
  return (
    <div data-goal-caution role="note" className={className}>
      <Eyebrow warn>{goalsText.cautionTitle}</Eyebrow>
      <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{caution.text}</p>
    </div>
  );
}

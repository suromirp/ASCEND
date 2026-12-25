import { goalRunwayText, type GoalRunway, type RunwayOpen } from '../../../engine/goals/goalRunway';
import { goalsText } from '../../../text/goals';
import { Eyebrow } from '../../core/ui';

/** Under the date of a goal: too little time to prepare, and what does fit. It never stops you. */
export function GoalRunwayNote({ runway, open, className = '' }: { runway: GoalRunway | undefined; open?: RunwayOpen; className?: string }) {
  return (
    <div data-goal-runway role="status" className={className}>
      {runway && (
        <>
          <Eyebrow warn>{goalsText.cautionTitle}</Eyebrow>
          <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{goalRunwayText(runway, open)}</p>
        </>
      )}
    </div>
  );
}

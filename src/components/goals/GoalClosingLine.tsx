// The row Afsluiten on Vandaag, in the place of the Racedag row: for a 10 km it replaces the look back, so there are
// never two. No mint, because the mission keeps the one accent of the screen.

import { useNavigate } from 'react-router-dom';
import { Icon } from '../core/icons';
import { Eyebrow } from '../core/ui';
import { useGoalClosing, useGoalClosingRow } from './ascend/useGoalClosing';

export function GoalClosingLine() {
  const navigate = useNavigate();
  const current = useGoalClosingRow();
  const closing = useGoalClosing({
    onNewGoal: () => navigate('/ascend', { state: { newGoal: true } }),
    onMoveDate: (goal) => navigate('/ascend', { state: { editGoalId: goal.id } }),
  });
  return (
    <>
      {current && (
        <button
          type="button"
          onClick={() => closing.open(current.goalId)}
          data-goal-closing
          className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left"
          style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}
          aria-label={`${current.row.eyebrow}: ${current.row.title}, ${current.row.line}`}
        >
          <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="vlag" size={22} /></span>
          <span className="min-w-0 flex-1">
            <Eyebrow as="span">{current.row.eyebrow}</Eyebrow>
            <span className="mt-0.5 block break-words font-display text-base" style={{ color: 'var(--color-ink)' }}>{current.row.title}</span>
            <span className="block text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{current.row.line}</span>
          </span>
          <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
        </button>
      )}
      {closing.note && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }} role="status">{closing.note}</p>}
      {closing.sheet}
    </>
  );
}

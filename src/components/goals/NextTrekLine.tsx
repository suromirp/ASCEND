// The next tocht as one calm line, when it comes before the main goal (trek.ts#nextTrek). No accent colour, because
// the mission keeps the one accent of the screen.

import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { programAnchorDate } from '../../engine/planning/programLayout';
import { nextTrek, trekFacts, whenText } from '../../engine/goals/trek';
import { describePeriodDates } from '../../engine/week/leave';
import { todayISO } from '../../utils/dates';
import { Icon } from '../core/icons';
import { Eyebrow } from '../core/ui';

export function NextTrekLine({ onlyWhenOn = false }: { onlyWhenOn?: boolean }) {
  const { leavePeriods, trainingGoals, goalMilestones, settings } = useAppData();
  const navigate = useNavigate();
  const today = todayISO();
  if (onlyWhenOn && settings.showNextTrek === false) return null;
  const next = nextTrek(leavePeriods, today, programAnchorDate(trainingGoals, goalMilestones, today));
  if (!next) return null;
  const when = whenText(next);

  return (
    <button
      onClick={() => navigate('/ascend/doelen')}
      className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left"
      style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}
      aria-label={`Eerstvolgende tocht: ${next.trek.name}, ${when}`}
    >
      <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="bivak" size={22} /></span>
      <span className="min-w-0 flex-1">
        <Eyebrow as="span">Volgende tocht</Eyebrow>
        <span className="mt-0.5 block truncate font-display text-base" style={{ color: 'var(--color-ink)' }}>{next.trek.name}</span>
        <span className="block text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{describePeriodDates(next.period, true)}</span>
        <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{trekFacts(next.period)}</span>
      </span>
      <span className="shrink-0 text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{when}</span>
    </button>
  );
}

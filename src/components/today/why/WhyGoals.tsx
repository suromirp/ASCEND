import type { GoalsWeek, TwoGoals } from '../../../engine/today/why/whyMore';
import { whyText as text } from '../../../text/why';
import { formatDateNL, formatDayMonthNL } from '../../../utils/dates';
import { Card } from '../../core/ui';
import { markOf } from '../../../data/scheduleRules';
import { PeakMark } from './PeakMark';
import { RuleNote } from './RuleNote';

const ROOM = 64;

function Row({ label, weeks, of, color }: { label: string; weeks: readonly GoalsWeek[]; of: 'run' | 'hike'; color: string }) {
  const most = Math.max(1, ...weeks.map((w) => w[of]));
  return (
    <div>
      <p className="mb-1.5 flex justify-between text-sm"><span>{label}</span><span className="tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{most > 1 ? `${most} min` : ''}</span></p>
      <div className="flex items-end gap-0.5" style={{ height: ROOM }}>
        {weeks.map((w) => (
          <span key={w.monday} className="flex h-full min-w-0 flex-1 items-end" style={w.goals.length > 0 ? { background: 'var(--color-raised)' } : undefined}>
            <span className="block w-full rounded-t-sm" style={{ height: w[of] > 0 ? Math.max(4, (w[of] / most) * ROOM) : 2, background: w[of] > 0 ? color : 'var(--color-track)' }} />
          </span>
        ))}
      </div>
    </div>
  );
}

export function WhyGoals({ data }: { data: TwoGoals }) {
  const [first, second] = data.goals;
  return (
    <>
      <Card>
        <div className="mb-4 flex justify-between gap-4">
          {data.goals.map((g, i) => (
            <p key={g.date} className={`min-w-0 text-sm ${i === 1 ? 'text-right' : ''}`}>
              <span className="block font-semibold">{g.name}</span>
              <span style={{ color: 'var(--color-ink-dim)' }}>{formatDayMonthNL(g.date)}</span>
            </p>
          ))}
        </div>
        <div role="img" aria-label={text.goals.chart(first.name, second.name)} className="flex flex-col gap-4">
          <Row label={text.goals.run} weeks={data.weeks} of="run" color="var(--color-control-border)" />
          <Row label={text.goals.hike} weeks={data.weeks} of="hike" color="var(--color-sage)" />
        </div>
        {data.planUntil && <p className="mt-2 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.goals.until(formatDateNL(data.planUntil))}</p>}
        <p className="mt-4 text-base leading-snug">{text.goals.say}</p>
      </Card>
      <Card>
        <p className="flex items-center gap-2 text-base font-semibold"><PeakMark mark={markOf('twoGoals')} named />{text.goals.apart(data.apartWeeks)}</p>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{text.goals.unknown}</p>
      </Card>
      <RuleNote rule="twoGoals" />
    </>
  );
}

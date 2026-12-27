import type { GoalsWeek, TwoGoals } from '../../../engine/today/why/whyMore';
import { whyText as text } from '../../../text/why';
import { formatDateNL, formatDayMonthNL } from '../../../utils/dates';
import { Card } from '../../core/ui';
import { markOf } from '../../../data/scheduleRules';
import { PeakMark } from './PeakMark';
import { RuleNote } from './RuleNote';

const ROOM = 64;
const RUN = 'var(--color-control-border)';
const MARK = '2px solid var(--color-ink)';

function Row({ label, weeks, of, color }: { label: string; weeks: readonly GoalsWeek[]; of: 'run' | 'hike'; color: string }) {
  const most = Math.max(1, ...weeks.map((w) => w[of]));
  return (
    <div>
      <p className="mb-1.5 flex justify-between text-sm"><span>{label}</span><span className="tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{most > 1 ? `${most} min` : ''}</span></p>
      <div className="flex items-end gap-0.5" style={{ height: ROOM }}>
        {weeks.map((w) => (
          <span key={w.monday} className="flex h-full min-w-0 flex-1 items-end" style={w.goals.length > 0 ? { backgroundImage: 'linear-gradient(var(--color-ink), var(--color-ink))', backgroundSize: '2px 100%', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' } : undefined}>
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
        <div role="img" aria-label={text.goals.chart(first.name, second.name)}>
          {data.goals.map((g, i) => {
            const at = (data.weeks.findIndex((w) => w.goals.includes(i)) + 0.5) / data.weeks.length;
            return at > 0 && (
              <p key={g.date} className="flex pb-1 text-sm" style={{ justifyContent: at > 0.5 ? 'flex-end' : 'flex-start' }}>
                <span className="px-1.5" style={at > 0.5 ? { marginRight: `${(1 - at) * 100}%`, borderRight: MARK, textAlign: 'right' } : { marginLeft: `${at * 100}%`, borderLeft: MARK }}>
                  <span className="font-semibold">{g.name}</span> <span style={{ color: 'var(--color-ink-dim)' }}>{formatDayMonthNL(g.date)}</span>
                </span>
              </p>
            );
          })}
          <div className="mt-1 flex flex-col gap-4">
            <Row label={text.goals.run} weeks={data.weeks} of="run" color={RUN} />
            <Row label={text.goals.hike} weeks={data.weeks} of="hike" color="var(--color-sage)" />
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.picture.now}</p>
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

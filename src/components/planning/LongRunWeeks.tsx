import { longRunChanges, type LongRunWeek } from '../../engine/running/raceBuildUpOffer';
import { coreText } from '../../text/core';
import { inDutch } from '../../text/language';
import { racePrepText } from '../../text/racePrep';
import { formatDateNL } from '../../utils/dates';
import { Eyebrow } from '../core/ui';

const HEIGHT = 72;

// The long run toward a race, a bar per week: the outline is the plan of now, the filled bar the plan after Akkoord.
// A week that stays has no outline, so what changes stands out. The words of the proposal stay beside it.
export function LongRunWeeks({ weeks }: { weeks: LongRunWeek[] }) {
  // Dutch like the rest of the proposal.
  return inDutch(() => draw(weeks));
}

function draw(weeks: LongRunWeek[]) {
  const text = racePrepText.longRuns;
  const longest = Math.max(1, ...weeks.flatMap((w) => [w.was ?? 0, w.now ?? 0]));
  const height = (minutes: number | undefined) => (minutes ? Math.max(4, Math.round((minutes / longest) * HEIGHT)) : 0);
  return (
    <figure className="mt-4 rounded-xl border p-3.5" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
      <figcaption className="flex items-baseline justify-between gap-3">
        <Eyebrow>{text.title}</Eyebrow>
        <span className="shrink-0 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }} aria-hidden>{coreText.minutes(longest)}</span>
      </figcaption>
      <div className="mt-1 border-t border-dashed" style={{ borderColor: 'var(--color-card-border)' }} aria-hidden />
      <div className="flex items-end gap-1" aria-hidden>
        {weeks.map((w) => (
          <div key={w.week} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <div className="relative w-full" style={{ height: HEIGHT }}>
              {w.was !== undefined && longRunChanges(w) && <span className="absolute inset-x-0 bottom-0 rounded-xs border" style={{ height: height(w.was), borderColor: 'var(--color-ink-dim)' }} />}
              {w.now !== undefined && <span className="absolute inset-x-[3px] bottom-0 rounded-xs" style={{ height: height(w.now), background: 'var(--color-ink)' }} />}
            </div>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: w.race ? 'var(--color-status)' : 'transparent' }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex items-center justify-between gap-3 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }} aria-hidden>
        <span>{formatDateNL(weeks[0].week)}</span>
        <span>{formatDateNL(weeks[weeks.length - 1].week)}</span>
      </div>
      <div className="mt-2 flex items-center gap-4 text-xs" style={{ color: 'var(--color-ink-dim)' }} aria-hidden>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-xs border" style={{ borderColor: 'var(--color-ink-dim)' }} />{text.now}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-xs" style={{ background: 'var(--color-ink)' }} />{text.next}</span>
        {weeks.some((w) => w.race) && <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--color-status)' }} />{text.race}</span>}
      </div>
      <ul className="sr-only">
        {weeks.map((w) => <li key={w.week}>{text.week(formatDateNL(w.week), w.now, w.was)}{w.race ? ` ${text.race}.` : ''}</li>)}
      </ul>
    </figure>
  );
}

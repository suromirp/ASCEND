import type { WhyMark } from '../../../data/scheduleRules';
import { whyText as text } from '../../../text/why';

// The small peak beside a number: full is backed by research, half fits the research, open is a choice.
const PEAK = 'M12 4 22 20H2Z';
const LEFT = 'M12 4V20H2Z';

export function PeakMark({ mark, size = 20, named = false }: { mark: WhyMark; size?: number; named?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" {...(named ? { role: 'img', 'aria-label': text.mark[mark] } : { 'aria-hidden': true })}>
      {mark === 'fits' && <path d={LEFT} fill="currentColor" />}
      <path d={PEAK} fill={mark === 'backed' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}

export function PeakLegend() {
  return (
    <ul className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
      {(['backed', 'fits', 'choice'] as const).map((mark) => (
        <li key={mark} className="flex items-center gap-1.5"><PeakMark mark={mark} size={16} />{text.mark[mark]}</li>
      ))}
    </ul>
  );
}

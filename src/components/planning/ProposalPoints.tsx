import { markOf, ruleRecord } from '../../data/scheduleRules';
import type { ProposalPoint } from '../../engine/running/steadyRuns';
import { inDutch } from '../../text/language';
import { whyText } from '../../text/why';
import { PeakMark } from '../today/why/PeakMark';
import { Icon } from '../core/icons';

/** What a proposal changes, each with how sure it is, what research says and the link. */
export function ProposalPoints({ points }: { points: readonly ProposalPoint[] }) {
  // The proposal around it is Dutch in every language, so this is too.
  const { advice, source: link, mark: marks } = inDutch(() => whyText);
  return (
    <ul className="mt-4 flex flex-col gap-4">
      {points.map(({ rule, text }) => {
        const [source] = ruleRecord(rule).sources;
        const mark = markOf(rule);
        return (
          <li key={rule} className="flex gap-3" style={{ color: 'var(--color-ink)' }}>
            <span className="pt-0.5"><PeakMark mark={mark} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{text}</p>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}><span style={{ color: 'var(--color-ink)' }}>{marks[mark]}.</span> {advice.said[rule]}</p>
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs underline underline-offset-2" style={{ color: 'var(--color-action)' }}>
                {`${link.read}, ${source.label}`}<Icon name="buiten" size={14} />
              </a>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

import { markOf, ruleRecord } from '../../data/scheduleRules';
import type { ProposalPoint } from '../../engine/running/steadyRuns';
import { inDutch } from '../../text/language';
import { whyText } from '../../text/why';
import { PeakMark } from '../today/why/PeakMark';
import { Icon } from '../core/icons';

/** What a proposal changes, each with how sure it is. A tap opens what research says, with the link. */
export function ProposalPoints({ points }: { points: readonly ProposalPoint[] }) {
  // The proposal around it is Dutch in every language, so this is too. Read inside, because the catalogue follows the
  // language at the moment you read it.
  const { advice, link, marks } = inDutch(() => ({ advice: whyText.advice, link: whyText.source, marks: whyText.mark }));
  return (
    <ul className="mt-4 flex flex-col gap-2" style={{ color: 'var(--color-ink)' }}>
      {points.map(({ rule, text }) => {
        const [source] = ruleRecord(rule).sources;
        const mark = markOf(rule);
        return (
          <li key={rule} className="flex gap-3">
            <span className="pt-0.5"><PeakMark mark={mark} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{text}</p>
              <details className="group">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-xs [&::-webkit-details-marker]:hidden" style={{ color: 'var(--color-ink-dim)' }}>
                  {marks[mark]}<span className="transition-transform group-open:rotate-180"><Icon name="omlaag" size={14} /></span>
                </summary>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{advice.said[rule]}</p>
                <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs underline underline-offset-2" style={{ color: 'var(--color-action)' }}>
                  {`${link.read}, ${source.label}`}<Icon name="buiten" size={14} />
                </a>
              </details>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

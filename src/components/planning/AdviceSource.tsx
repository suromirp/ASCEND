import { markOf, ruleRecord, type AdviceRule } from '../../data/scheduleRules';
import { inDutch } from '../../text/language';
import { whyText } from '../../text/why';
import { PeakMark } from '../today/why/PeakMark';
import { Icon } from '../core/icons';

/** Where a proposal comes from: that it is our advice, what the source does and does not say, and the link. */
export function AdviceSource({ rule, className = '' }: { rule: AdviceRule; className?: string }) {
  // The proposal around it is Dutch in every language, so this is too.
  const { advice: text, source: link } = inDutch(() => ({ advice: whyText.advice, source: whyText.source }));
  const [source] = ruleRecord(rule).sources;
  return (
    <section className={`flex gap-3 ${className}`}>
      <span className="pt-0.5" style={{ color: 'var(--color-ink)' }}><PeakMark mark={markOf(rule)} named /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>{text.title}</p>
        <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{text.said[rule]}</p>
        <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs underline underline-offset-2" style={{ color: 'var(--color-action)' }}>
          {`${source.guideline ? link.readGuideline : link.read}, ${source.label}`}<Icon name="buiten" size={14} />
        </a>
      </div>
    </section>
  );
}

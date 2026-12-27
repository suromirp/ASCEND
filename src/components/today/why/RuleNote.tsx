import { ruleRecord, type RuleId } from '../../../data/scheduleRules';
import { whyText as text } from '../../../text/why';
import { Icon } from '../../core/icons';
import { Card } from '../../core/ui';

/** What nobody knows about a rule yet, and where to read the research. */
export function RuleNote({ rule }: { rule: RuleId }) {
  const { sources } = ruleRecord(rule);
  return (
    <>
      <Card>
        <p className="text-base font-semibold">{text.source.unknown}</p>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{text.rules[rule].unknown}</p>
      </Card>
      {sources.length > 0 && (
        <div className="px-1">
          {sources.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1 text-sm underline underline-offset-2" style={{ color: 'var(--color-action)' }}>
              {`${s.guideline ? text.source.readGuideline : text.source.read}, ${s.label}`}<Icon name="buiten" size={14} />
            </a>
          ))}
        </div>
      )}
    </>
  );
}

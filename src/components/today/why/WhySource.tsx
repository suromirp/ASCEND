import { markOf, ruleRecord } from '../../../data/scheduleRules';
import type { WhyQuestion } from '../../../engine/today/why/whyTraining';
import { whyText as text } from '../../../text/why';
import { Card } from '../../core/ui';
import type { WhyMark } from '../../../data/scheduleRules';
import { PeakMark } from './PeakMark';
import { RuleNote } from './RuleNote';

interface Step { title: string; sub: string; mark?: WhyMark; end?: boolean }

function Chain({ steps }: { steps: Step[] }) {
  return (
    <Card>
      <ol>
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="flex w-6 shrink-0 flex-col items-center gap-1.5 pt-0.5">
              {s.mark ? <PeakMark mark={s.mark} named /> : <span className="my-1 h-3 w-3 rounded-full" style={{ background: s.end ? 'var(--color-action)' : 'var(--color-ink)' }} />}
              {i < steps.length - 1 && <span className="w-0.5 flex-1" style={{ background: 'var(--color-picture)' }} />}
            </span>
            <span className={`min-w-0 ${i < steps.length - 1 ? 'pb-4' : ''}`}>
              <span className="block text-base font-semibold">{s.title}</span>
              <span className="mt-0.5 block text-sm" style={{ color: 'var(--color-ink-dim)' }}>{s.sub}</span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

const DOTS = 20;

function People({ menPct }: { menPct: number }) {
  const men = Math.round((menPct / 100) * DOTS);
  return (
    <>
      <div aria-hidden="true" className="mt-3 flex justify-between">
        {Array.from({ length: DOTS }, (_, i) => (
          <span key={i} className="h-3 w-3 rounded-full" style={i < men ? { background: 'var(--color-ink)' } : { boxShadow: 'inset 0 0 0 2px var(--color-ink)' }} />
        ))}
      </div>
      <p className="mt-2 text-sm">{text.source.people(men)}</p>
    </>
  );
}

export function WhySource({ question }: { question: WhyQuestion }) {
  const { rule, origin } = question;
  const words = text.rules[rule];
  const { people } = ruleRecord(rule);
  const steps: Step[] = [
    { title: words.title, sub: words.said, mark: markOf(rule) },
    ...(origin ? [
      { title: text.source.inMinutes, sub: text.source.inMinutesWhy, mark: 'choice' as const },
      { title: text.source.longest(origin.longest, origin.ahead), sub: text.source.longestWhy },
      { title: text.source.result(origin.minutes), sub: origin.minutes > origin.longest ? text.source.resultWhy(origin.limit) : text.source.resultSame(origin.limit), end: true },
    ] : []),
  ];
  return (
    <>
      <Chain steps={steps} />
      {words.who && (
        <Card>
          <p className="text-base font-semibold">{text.source.who}</p>
          {people && <People menPct={people.menPct} />}
          <p className="mt-2 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{words.who}</p>
        </Card>
      )}
      <RuleNote rule={rule} />
    </>
  );
}

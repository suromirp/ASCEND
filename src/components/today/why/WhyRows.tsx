import { useState } from 'react';
import type { WhyQuestion } from '../../../engine/today/why/whyTraining';
import type { SessionTemplate } from '../../../models/training';
import { Icon } from '../../core/icons';
import { PeakMark } from './PeakMark';
import { useWhyTraining } from './useWhyTraining';
import { WhyScreen } from './WhyScreen';

/** The questions of a training as rows, for a sheet that already explains it. */
export function WhyRows({ template, sessionId }: { template: SessionTemplate | undefined; sessionId: string | undefined }) {
  const why = useWhyTraining(template, sessionId);
  const [start, setStart] = useState<WhyQuestion['id'] | null>(null);
  if (!why) return null;
  return (
    <>
      <ul className="mt-4 rounded-2xl border px-3" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }}>
        {why.questions.map((q, i) => (
          <li key={q.id} className={i > 0 ? 'border-t' : ''} style={{ borderColor: 'var(--color-card-border)' }}>
            <button type="button" onClick={() => setStart(q.id)} className="flex min-h-12 w-full items-center gap-3 text-left text-sm" style={{ color: 'var(--color-ink)' }}>
              <PeakMark mark={q.mark} named />
              <span className="min-w-0 flex-1">{q.ask}</span>
              <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={16} /></span>
            </button>
          </li>
        ))}
      </ul>
      {start && <WhyScreen why={why} start={start} onClose={() => setStart(null)} />}
    </>
  );
}

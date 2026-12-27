import { useState } from 'react';
import type { SessionTemplate } from '../../../models/training';
import { whyText as text } from '../../../text/why';
import { PeakMark } from './PeakMark';
import { useWhyTraining } from './useWhyTraining';
import { WhyScreen } from './WhyScreen';

/** The large minutes of the mission card. With a reason to show, a peak stands beside them and the whole opens it. */
export function WhyMinutes({ template, sessionId, minutes }: { template: SessionTemplate; sessionId: string | undefined; minutes: number }) {
  const why = useWhyTraining(template, sessionId);
  const [open, setOpen] = useState(false);
  const length = why?.questions.find((q) => q.id === 'length');
  const number = (
    <span className="flex flex-col gap-1">
      <span className="font-sans text-[40px] font-semibold leading-none tracking-[-0.03em] tabular-nums" style={{ color: 'var(--color-ink)' }}>{minutes}</span>
      <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.minutes}</span>
    </span>
  );
  if (!why || !length) return number;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`${text.ask.length(minutes)}, ${text.mark[length.mark]}`} className="flex min-h-12 items-center gap-3 text-left active:opacity-70">
        {number}
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}><PeakMark mark={length.mark} /></span>
      </button>
      {open && <WhyScreen why={why} start="length" onClose={() => setOpen(false)} />}
    </>
  );
}

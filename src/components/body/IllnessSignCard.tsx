// A question, not a warning or a diagnosis. The answer is a reminder on this device, not data about the planning.

import type { IllnessSignState } from './useIllnessSign';
import { Card, Eyebrow, SecondaryButton } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { IllnessReportButton } from './IllnessCard';

export function IllnessSignCard({ state }: { state: IllnessSignState }) {
  const { shown, sign, seen, today, remember } = state;
  if (!shown || !sign || !seen) return null;
  return (
    <Card>
      <Eyebrow>Je ochtenden</Eyebrow>
      <p className="mt-1 text-base" style={{ color: 'var(--color-ink)' }}>{sign.text}</p>
      <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Een slechte nacht, alcohol of stress kan hetzelfde doen. Jij weet het beter dan je horloge.</p>
      <div className="mt-3 flex gap-2">
        <SecondaryButton onClick={() => remember({ ...seen, goodFrom: sign.from })}>Voel me goed</SecondaryButton>
        <IllnessReportButton label="Word ziek" />
      </div>
      <div className="mt-1 flex justify-end">
        <TextButton tone="dim" onClick={() => remember({ ...seen, notNowOn: today })}>Niet nu</TextButton>
      </div>
    </Card>
  );
}

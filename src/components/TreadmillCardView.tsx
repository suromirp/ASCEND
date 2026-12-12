// ASCEND: het loopbandkaartje (I-389, engine/treadmillCard.ts): de stappen als korte lijst met één knop Kopieer.
// Na een tik staat er een paar seconden "Gekopieerd"; lukt kopiëren niet of duurt het te lang, dan staat er een melding.

import { useEffect, useState } from 'react';
import type { TreadmillCard } from '../engine/treadmillCard';
import { copyText } from '../utils/shareText';
import { withTimeout } from '../utils/withTimeout';
import { TextButton } from './TextButton';
import { Icon } from './icons';

const COPIED_MS = 3000;
const FAILED_MS = 6000;
const COPY_LIMIT_MS = 4000;

export function TreadmillCardView({ card, flat = false }: { card: TreadmillCard; flat?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), state === 'failed' ? FAILED_MS : COPIED_MS);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      setState((await withTimeout(copyText(card.text), COPY_LIMIT_MS)) ? 'copied' : 'failed');
    } catch {
      setState('failed');
    }
  }

  return (
    <section className={`${flat ? '' : 'mt-4 '}rounded-xl px-3 py-3`} style={{ background: 'var(--color-charcoal)', boxShadow: 'inset 0 0 0 1px var(--color-card-border)' }}>
      <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>Voor de band</p>
      <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Tik deze stappen in de profielbouwer van de loopband.</p>
      <ul className="mt-2 flex flex-col gap-1 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
        {card.lines.map((line, i) => (
          <li key={i} className="whitespace-pre-wrap" style={{ paddingLeft: line.startsWith('   ') ? '1rem' : 0 }}>{line.trim()}</li>
        ))}
      </ul>
      <TextButton onClick={() => void copy()}>
        {state === 'copied' ? (<><Icon name="vinkje" size={16} />Gekopieerd</>) : 'Kopieer'}
      </TextButton>
      <p role="status" className="text-xs" style={{ color: 'var(--color-warning)' }}>
        {state === 'failed' ? 'Kopiëren lukte niet. Houd de tekst ingedrukt om te kopiëren.' : ''}
      </p>
    </section>
  );
}

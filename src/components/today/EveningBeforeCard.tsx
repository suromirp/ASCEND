// Text only, no button and no accent: the mission of today stays the first thing you see and keeps the one mint.

import { Card, Eyebrow } from '../core/ui';
import { EVENING_TEXT } from '../../engine/today/eveningBefore';
import { useEveningBefore } from './useEveningBefore';

export function EveningBeforeCard() {
  const view = useEveningBefore();
  if (!view) return null;
  return (
    <Card className="flex flex-col gap-2" aria-label={EVENING_TEXT.eyebrow} data-evening-before="">
      <Eyebrow>{EVENING_TEXT.eyebrow}</Eyebrow>
      <p className="text-[15px] font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{view.title}</p>
      <ul className="flex flex-col gap-1">
        {view.lines.map((line) => (
          <li key={line} className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</li>
        ))}
      </ul>
    </Card>
  );
}

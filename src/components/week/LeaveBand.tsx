import { Eyebrow } from '../core/ui';
import type { LeaveLabel, LeaveLabelKind } from '../../engine/week/leave';

// A quiet band for a day of a holiday, trek or free days. It is not a training, so it has no status dot and no minutes.

const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

const TONE: Record<LeaveLabelKind, { color: string; text: string }> = {
  off: { color: 'var(--color-sage)', text: 'var(--color-success-text)' },
  trek: { color: 'var(--color-status)', text: 'var(--color-status)' },
  nogym: { color: 'var(--color-sage)', text: 'var(--color-ink)' },
  free: { color: 'var(--color-ink-dim)', text: 'var(--color-ink-dim)' },
  light: { color: 'var(--color-ink-dim)', text: 'var(--color-ink-dim)' },
};

export function LeaveBand({ label }: { label: LeaveLabel }) {
  const tone = TONE[label.kind];
  return (
    <div
      className="rounded-xl border px-3 py-2"
      style={{ borderColor: tint(tone.color, 50), background: tint(tone.color, 12), borderStyle: label.kind === 'light' ? 'dashed' : 'solid' }}
    >
      <p className="flex flex-wrap items-baseline gap-x-2">
        <Eyebrow as="span" tone={tone.text}>{label.title}</Eyebrow>
        <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{label.line}</span>
      </p>
      {label.note && <p className="mt-0.5 break-words text-xs" style={{ color: 'var(--color-ink)' }}>{label.note}</p>}
    </div>
  );
}

// One bar of Week per spier. All bars share one scale, and widths are percentages of `scale`. Done is filled, planned
// is dotted, the chosen training is mint and the target is a line. The bar is `aria-hidden`, because the row above it
// has the label.
import type { CSSProperties } from 'react';
import type { MuscleWeekRow } from '../../../engine/forge/muscles/muscleWeek';

type Segment = MuscleWeekRow['segments'][number];

function segmentStyle(s: Segment, scale: number): CSSProperties {
  const width = { width: `${Math.min(100, (s.value / scale) * 100)}%` };
  if (s.kind === 'done') return { ...width, background: s.selected ? 'var(--color-ink)' : 'var(--color-ink-dim)' };
  if (s.selected) return { ...width, background: 'var(--color-action-soft)', border: '1px dashed var(--color-action)' };
  return { ...width, border: '1px dashed var(--color-control-border)' };
}

export function MuscleBar({ segments, target, scale, muted = false }: { segments: MuscleWeekRow['segments']; target: number; scale: number; muted?: boolean }) {
  return (
    <div aria-hidden="true" className="relative h-2 w-full rounded-full" style={{ background: 'var(--color-track)', opacity: muted ? 0.5 : 1 }}>
      <div className="absolute inset-0 flex overflow-hidden rounded-full">
        {segments.map((s, i) => (
          <div key={i} className="mw-seg box-border h-full shrink-0" data-kind={s.kind} data-selected={s.selected ? '' : undefined} style={segmentStyle(s, scale)} />
        ))}
      </div>
      {target > 0 && (
        <div
          data-target=""
          className="absolute"
          style={{ left: `${Math.min(100, (target / scale) * 100)}%`, top: -4, width: 2, height: 16, marginLeft: -1, background: 'var(--color-ink)' }}
        />
      )}
    </div>
  );
}

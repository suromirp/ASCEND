// ASCEND: één balk van Forge week per spier (docs/ontwerp/Forge week per spier 2026-12-03.md, 3.5). Alle balken delen
// één schaal; de breedtes zijn procenten van `scale`. Gedaan is vol, gepland is gestippeld, de gekozen training is
// mint, het doel is een streep. De balk zelf is `aria-hidden`: de rij erboven heeft het label.
import type { CSSProperties } from 'react';
import type { MuscleWeekRow } from '../../engine/muscleWeek';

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

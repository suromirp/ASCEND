// The height of the loop as a picture: steeper is warmer, with the slope above each climb and the lowest and highest
// point beside it. What you ran is dim, and the band under it is the ground.

import { useMemo, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { climbsOf, gradeAt, heightAt, namedClimbs, steepnessOf, type Terrain } from '../../../engine/route/turns/terrain';
import { guideText } from '../../../text/guide';
import { formatNumberNL } from '../../../utils/number';
import { CLIMB_COLOR, GROUND_COLOR, percentText, wholeText } from './guideLook';

// Flat ground stays flat in the picture: a loop with three metres of difference is no mountain range.
const LEAST_SPAN_M = 25;
// In steps of the terrain (20 m).
const LEAST_PIECE = 3;
const TOP = 0.16;
const FLOOR = 0.1;
// One number above the graph takes about this share of its width.
const NUMBER_SHARE = 0.16;
// With less between low and high the two numbers would stand on top of each other.
const LEAST_BETWEEN = 0.4;

const percent = (share: number) => `${(share * 100).toFixed(2)}%`;

/** `alongM`: where you are. `markM`: the point under your finger, only with `onMark`. `children`: what stands under it on the same scale. */
export function TerrainGraph({ terrain, alongM, markM, onMark, height, children }: { terrain: Terrain; alongM?: number; markM?: number; onMark?: (m: number | undefined) => void; height: CSSProperties['height']; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { totalM, heights, lowM, highM, stepM } = terrain;
  const span = Math.max(LEAST_SPAN_M, highM - lowM);
  // From the top, as a share of the height.
  const yFrom = (h: number) => 1 - FLOOR - ((h - lowM) / span) * (1 - TOP - FLOOR);
  const yOf = (m: number) => yFrom(heightAt(terrain, m) ?? lowM);
  const drawing = useMemo(() => {
    const y = (h: number) => ((1 - FLOOR - ((h - lowM) / span) * (1 - TOP - FLOOR)) * 100).toFixed(2);
    const x = (i: number) => ((i / (heights.length - 1)) * 1000).toFixed(1);
    const pieces: { steep: number; from: number; to: number }[] = [];
    for (let i = 1; i < heights.length; i++) {
      const steep = steepnessOf(gradeAt(terrain, (i - 0.5) * stepM));
      const last = pieces[pieces.length - 1];
      if (last?.steep === steep) last.to = i;
      // A sliver at the foot of a climb is no piece you notice.
      else if (last && last.to - last.from < LEAST_PIECE) Object.assign(last, { steep, to: i });
      else pieces.push({ steep, from: i - 1, to: i });
    }
    const along = (from: number, to: number) => heights.slice(from, to + 1).map((h, n) => `L${x(from + n)} ${y(h)}`).join('');
    return {
      pieces: pieces.map((p) => ({ steep: p.steep, d: `M${x(p.from)} 100${along(p.from, p.to)}L${x(p.to)} 100Z` })),
      line: along(0, heights.length - 1).replace('L', 'M'),
    };
  }, [terrain, heights, lowM, span, stepM]);
  const climbs = useMemo(() => namedClimbs(terrain, climbsOf(terrain), NUMBER_SHARE), [terrain]);

  if (heights.length < 2) return children;

  const markAt = (e: PointerEvent) => {
    const rect = box.current?.getBoundingClientRect();
    if (rect && rect.width > 0) onMark?.(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * totalM);
  };
  const dot = (m: number, size: number, color: string, edge: string) => (
    <>
      <span className="absolute bottom-0 w-0.5 -translate-x-1/2" style={{ left: percent(m / totalM), top: percent(yOf(m)), background: edge }} />
      <span className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px]" style={{ left: percent(m / totalM), top: percent(yOf(m)), width: size, height: size, background: color, borderColor: edge }} />
    </>
  );
  // Before the start a flat loop has nothing to say above the graph; while running the room stays, so nothing jumps.
  const head = alongM !== undefined || climbs.length > 0;
  const share = markM === undefined ? 0 : markM / totalM;

  const levels = (highM - lowM) / span >= LEAST_BETWEEN ? [highM, lowM] : [highM];

  return (
    <div className="flex gap-2">
      <div className="min-w-0 flex-1">
        <div className={`relative ${head ? 'h-5' : 'h-1'} text-[13px] font-semibold leading-5 tabular-nums`} aria-hidden={markM !== undefined}>
          {markM === undefined && climbs.map((c) => (
            <span key={c.fromM} className="absolute -translate-x-1/2" style={{ left: percent(c.at), color: alongM !== undefined && alongM >= c.toM ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>
              {percentText(c.grade)}%
            </span>
          ))}
        </div>
        <div
          ref={box}
          role="img"
          aria-label={guideText.graph}
          className="guide-size relative"
          style={{ height, touchAction: onMark ? 'none' : undefined }}
          onPointerDown={onMark && ((e) => {
            // The sheet does not follow this finger.
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            markAt(e);
          })}
          onPointerMove={onMark && ((e) => e.currentTarget.hasPointerCapture(e.pointerId) && markAt(e))}
        >
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-hidden rounded-md" aria-hidden="true">
            {drawing.pieces.map((p) => <path key={p.d} d={p.d} fill={CLIMB_COLOR[p.steep]} stroke={CLIMB_COLOR[p.steep]} strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
            {alongM !== undefined && <rect x="0" y="0" width={(alongM / totalM) * 1000} height="100" fill="color-mix(in srgb, var(--color-bg) 68%, transparent)" />}
            <path d={drawing.line} fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {alongM !== undefined && dot(alongM, 18, 'var(--color-nav-me)', 'var(--color-ink)')}
          {markM !== undefined && (
            <>
              {dot(markM, 16, 'var(--color-ink)', 'var(--color-bg)')}
              <span
                className="absolute -top-2 whitespace-nowrap rounded-[10px] px-2.5 py-1 text-sm font-semibold tabular-nums"
                // Slides along its own width, so it never leaves the graph.
                style={{ left: percent(share), transform: `translateX(-${percent(share)})`, background: 'var(--color-ink)', color: 'var(--color-bg)' }}
              >
                {guideText.marked(formatNumberNL(markM / 1000, 1), wholeText(heightAt(terrain, markM) ?? 0), percentText(gradeAt(terrain, markM)))}
              </span>
            </>
          )}
        </div>
        {children}
      </div>
      <div className={`shrink-0 ${head ? 'pt-5' : 'pt-1'} text-[13px] leading-4 tabular-nums`} style={{ color: 'var(--color-ink-dim)' }}>
        <div className="guide-size relative" style={{ height }}>
          {levels.map((m) => <span key={m} className="absolute left-0 -translate-y-1/2 whitespace-nowrap" style={{ top: percent(yFrom(m)) }}>{wholeText(m)} m</span>)}
        </div>
        {/* Keeps the column as wide as its widest number. */}
        {levels.map((m) => <span key={m} aria-hidden="true" className="block h-0 overflow-hidden whitespace-nowrap">{wholeText(m)} m</span>)}
      </div>
    </div>
  );
}

export function GroundBand({ terrain, height }: { terrain: Terrain; height: CSSProperties['height'] }) {
  if (terrain.ground.every((g) => g.kind === undefined)) return null;
  return (
    <div className="guide-size flex overflow-hidden rounded-full" style={{ height }} aria-hidden="true">
      {terrain.ground.map((g) => <span key={g.fromM} style={{ width: percent((g.toM - g.fromM) / terrain.totalM), background: g.kind ? GROUND_COLOR[g.kind] : 'var(--color-card-border)' }} />)}
    </div>
  );
}

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { keyStep, nearestIndex, scrubIntent, yFraction } from '../../../engine/goals/standingChart';
import { haptics } from '../../../utils/haptics';

// The one chart for the screens of "Je stand". Full is done, dashed and open is planned. Slide sideways and the label
// follows to the nearest dot; let go and it returns to the fixed one. A short tap keeps a dot, a second tap on it
// lets go. Up and down still scrolls. The arrow keys walk along the dots and Escape goes back. The line itself never
// animates.

export interface ChartPoint {
  /** The place on the width, 0 to 1. */
  x: number;
  value: number;
  /** An open dot: planned, so it does not count yet. */
  open?: boolean;
  /** The part of the line towards this dot is dashed. */
  dashed?: boolean;
  /** An open dot above this one, with a dashed line towards it: what is still planned this week. */
  ahead?: number;
  /** A mark below the line: a diamond for a test or race, a dot for a hard day or a day for your legs. */
  mark?: 'diamond' | 'dot';
}

const W = 300;
const H = 120;
const TOP = 10;
const BOTTOM = 10;
const LEFT = 8;
// Room on the right for the label of the last dot and the labels of the thin lines.
const RIGHT = 48;
// The same beside a long word such as "gewoonlijk", which would otherwise lie under the last dot.
const RIGHT_WIDE = 70;
const plotH = H - TOP - BOTTOM;
const pct = (v: number, total: number) => `${(v / total) * 100}%`;

export function StandingLineChart({
  points, min, max, top, rest, lines = [], axis, scale, label, ariaLabel, valueText, dots = true, children,
}: {
  points: ChartPoint[];
  min: number;
  max: number;
  top: 'low' | 'high';
  /** The fixed dot, where the label stands while nobody slides: today or this week. */
  rest: number;
  /** `wide`: a long label, which gets more room on the right. */
  lines?: { value: number; label: string; wide?: boolean }[];
  axis: { at: number; label: string; strong?: boolean }[];
  /** The words left of the chart: what is at the top and what is at the bottom. */
  scale?: [string, string];
  label: (i: number) => string;
  ariaLabel: string;
  valueText: (i: number) => string;
  dots?: boolean;
  children?: (shown: number) => ReactNode;
}) {
  const [scrub, setScrub] = useState<number | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const gesture = useRef<{ id: number; x: number; y: number; mode?: 'scrub' | 'scroll' } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  if (points.length === 0) return null;
  const plotW = W - LEFT - (lines.some((l) => l.wide) ? RIGHT_WIDE : RIGHT);
  const px = (f: number) => LEFT + f * plotW;
  const restAt = Math.max(0, Math.min(points.length - 1, rest));
  const shown = Math.min(points.length - 1, scrub ?? held ?? restAt);
  const y = (v: number) => TOP + yFraction(v, min, max, top) * plotH;
  const xs = points.map((p) => p.x);

  const at = (clientX: number): number => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return shown;
    const f = (((clientX - rect.left) / rect.width) * W - LEFT) / plotW;
    return nearestIndex(xs, f);
  };
  const follow = (i: number) => {
    if (i !== scrub) haptics.tap();
    // Sliding lets go of a kept dot, so afterwards the label is back at the fixed one.
    setHeld(null);
    setScrub(i);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.mode) {
      g.mode = scrubIntent(e.clientX - g.x, e.clientY - g.y);
      if (g.mode === 'scrub') e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    if (g.mode === 'scrub') follow(at(e.clientX));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.id !== e.pointerId) return;
    if (g.mode === 'scrub') { setScrub(null); return; }
    if (g.mode) return;
    // A short tap keeps this dot, another tap puts it back.
    const i = at(e.clientX);
    setHeld((h) => (h === i || i === restAt ? null : i));
  };
  const cancel = () => { gesture.current = null; setScrub(null); };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = keyStep(shown, restAt, points.length, e.key);
    if (next === undefined) return;
    e.preventDefault();
    setHeld(next === restAt ? null : next);
  };

  // The line in pieces, because one path cannot be partly dashed.
  const segments: { d: string; dashed: boolean }[] = [];
  points.forEach((p, i) => {
    if (i === 0) return;
    const prev = points[i - 1];
    const d = `M${px(prev.x)},${y(prev.value)} L${px(p.x)},${y(p.value)}`;
    const last = segments.at(-1);
    if (last && last.dashed === !!p.dashed) last.d += ` ${d}`;
    else segments.push({ d, dashed: !!p.dashed });
  });
  const s = points[shown];
  const labelY = s.ahead !== undefined ? s.ahead : s.value;
  // The label of the last dot stands to the right of it. At another dot it stands above, or below when the dot is
  // near the top, so that it never covers the line. At the edges it stays inside the chart.
  const labelFrac = yFraction(labelY, min, max, top);
  const labelClass = shown === points.length - 1
    ? '-translate-y-1/2 pl-2.5'
    : `${labelFrac < 0.3 ? 'translate-y-2.5' : '-translate-y-[calc(100%+10px)]'} ${s.x < 0.1 ? '-translate-x-1' : s.x > 0.9 ? '-translate-x-full' : '-translate-x-1/2'}`;
  // The label of the last dot stands on the same side, so a line label close to it steps aside.
  const lineLabelClass = (l: { value: number }) => {
    const gap = y(points[points.length - 1].value) - y(l.value);
    if (shown !== points.length - 1 || Math.abs(gap) >= 14) return '-translate-y-1/2';
    return gap > 0 ? '-translate-y-[calc(100%+6px)]' : 'translate-y-1.5';
  };
  const marks = points.some((p) => p.mark);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        {scale && (
          <div className="flex shrink-0 flex-col justify-between text-xs" style={{ height: H, color: 'var(--color-ink-dim)' }} aria-hidden>
            <span>{scale[0]}</span>
            <span>{scale[1]}</span>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div
            ref={boxRef}
            className="relative select-none rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-ink)]"
            style={{ height: H, touchAction: 'pan-y' }}
            role="slider"
            tabIndex={0}
            aria-label={ariaLabel}
            aria-valuemin={0}
            aria-valuemax={points.length - 1}
            aria-valuenow={shown}
            aria-valuetext={valueText(shown)}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={cancel}
            onKeyDown={key}
            data-standing-chart
          >
            <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden>
              {lines.map((l) => (
                <line key={l.label} x1={LEFT} x2={LEFT + plotW} y1={y(l.value)} y2={y(l.value)} stroke="var(--color-card-border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              ))}
              <line x1={px(s.x)} x2={px(s.x)} y1={TOP - 6} y2={H - BOTTOM} stroke="var(--color-card-border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              {segments.map((seg, i) => (
                <path key={i} d={seg.d} fill="none" stroke="var(--color-progress)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" {...(seg.dashed ? { strokeDasharray: '4 4' } : {})} />
              ))}
              {points.map((p, i) => p.ahead !== undefined && (
                <line key={`a${i}`} x1={px(p.x)} x2={px(p.x)} y1={y(p.value)} y2={y(p.ahead)} stroke="var(--color-progress)" strokeWidth={2} strokeDasharray="4 4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              ))}
            </svg>
            {lines.map((l) => (
              <span key={l.label} className={`pointer-events-none absolute right-0 text-xs ${lineLabelClass(l)}`} style={{ top: pct(y(l.value), H), color: 'var(--color-ink-dim)' }} aria-hidden>{l.label}</span>
            ))}
            {/* The dots are HTML, so that they stay round when the chart is wider than its viewBox. */}
            {points.map((p, i) => (dots || i === shown) && (
              <span key={i} aria-hidden>
                <Dot left={pct(px(p.x), W)} top={pct(y(p.value), H)} open={!!p.open} chosen={i === shown} />
                {p.ahead !== undefined && <Dot left={pct(px(p.x), W)} top={pct(y(p.ahead), H)} open chosen={false} />}
              </span>
            ))}
            <span
              className={`standing-chart-label pointer-events-none absolute whitespace-nowrap text-xs font-medium tabular-nums ${labelClass}`}
              style={{ left: pct(px(s.x), W), top: pct(y(labelY), H), color: 'var(--color-ink)' }}
              aria-hidden
              data-end-label
            >
              {label(shown)}
            </span>
          </div>
          {marks && (
            <div className="relative h-3" aria-hidden>
              {points.map((p, i) => p.mark && (
                <span
                  key={i}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 ${p.mark === 'diamond' ? 'h-2 w-2 rotate-45' : 'h-1.5 w-1.5 rounded-full'}`}
                  style={{ left: pct(px(p.x), W), background: 'var(--color-ink-dim)', opacity: p.open ? 0.6 : 1 }}
                />
              ))}
            </div>
          )}
          <div className="relative mt-1 h-4 text-xs" style={{ color: 'var(--color-ink-dim)' }} aria-hidden>
            {axis.map((a) => (
              <span
                key={a.label}
                className={`absolute whitespace-nowrap ${a.at <= 0 ? '' : a.at >= 1 ? '-translate-x-full' : '-translate-x-1/2'}`}
                style={{ left: a.at <= 0 ? 0 : pct(px(Math.min(1, a.at)), W), color: a.strong ? 'var(--color-ink)' : undefined }}
              >
                {a.label}
              </span>
            ))}
          </div>
        </div>
      </div>
      {children?.(shown)}
    </div>
  );
}

function Dot({ left, top, open, chosen }: { left: string; top: string; open: boolean; chosen: boolean }) {
  return (
    <span
      className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
      style={{
        left, top,
        background: open ? 'var(--color-card)' : 'var(--color-progress)',
        borderColor: open ? 'var(--color-ink-dim)' : 'var(--color-card)',
        // An edge in ordinary ink, no second accent.
        outline: chosen ? '2px solid var(--color-ink)' : undefined,
        outlineOffset: 1,
      }}
    />
  );
}

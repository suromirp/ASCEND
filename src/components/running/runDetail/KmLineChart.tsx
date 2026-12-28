import { pathOf, rangeOf } from './graphPaths';
import { useElementSize } from './useElementSize';

const H = 88;
const PAD = 8;
const dim = { color: 'var(--color-ink-dim)' };

export interface KmPoint { km: number; value: number }

/** A line per kilometre, with the first and last value beside it. */
export function KmLineChart({ points, format }: { points: KmPoint[]; format: (v: number) => string }) {
  const [ref, w] = useElementSize(220);
  const values = points.map((p) => p.value);
  const r = rangeOf(values);
  if (!r) return null;
  const xs = points.map((_, i) => 4 + (i / (points.length - 1)) * (w - 8));
  const y = (v: number) => H - PAD - ((v - r.lo) / Math.max(1e-6, r.hi - r.lo)) * (H - 2 * PAD);
  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="w-12 shrink-0 font-sans text-xs tabular-nums" style={dim}>{format(values[0])}</span>
        <div ref={ref} className="min-w-0 flex-1" aria-hidden="true">
          <svg width={w} height={H} className="block" style={{ overflow: 'visible' }}>
            <line x1="0" y1={H} x2={w} y2={H} stroke="var(--color-card-border)" />
            <path d={pathOf(xs, values, y)} fill="none" stroke="var(--color-status)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mx-chart-in" />
            {points.map((p, i) => <circle key={p.km} cx={xs[i]} cy={y(p.value)} r="2.5" fill="var(--color-status)" stroke="var(--color-card)" strokeWidth="1.5" />)}
          </svg>
        </div>
        <span className="w-12 shrink-0 text-right font-sans text-xs tabular-nums" style={dim}>{format(values[values.length - 1])}</span>
      </div>
      <div className="mt-1 flex justify-between px-14 font-sans text-xs tabular-nums" style={dim}>
        <span>km {points[0].km}</span>
        <span>km {points[points.length - 1].km}</span>
      </div>
    </div>
  );
}

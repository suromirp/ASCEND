// The course of the run over the whole width. The model gives every point from 0 to 1; here they get their strip.

import type { DoneChart as DoneChartModel, LinePhase, Point } from '../../../engine/history/done/doneModel';
import { doneText as text } from '../../../text/doneScreen';
import { guideText } from '../../../text/guide';

const HEIGHT = 200;
// From top to bottom, in pixels: the heart rate, the pace and the height. A hike gives the height more room.
const STRIPS = {
  run: { heart: [12, 112], pace: [98, 146], ground: [160, HEIGHT] },
  hike: { heart: [12, 104], pace: [92, 128], ground: [118, HEIGHT] },
} as const;
const TONE = { in: 'var(--color-ink)', above: 'var(--color-warning)', below: 'color-mix(in srgb, var(--color-ink) 55%, var(--color-bg))' } as const;
const FILL = 'color-mix(in srgb, var(--color-ink-dim) 20%, transparent)';
const dim = { color: 'var(--color-ink-dim)' };

type Strip = readonly [top: number, bottom: number];
const yOf = (v: number, [top, bottom]: Strip) => bottom - v * (bottom - top);
const pathOf = (points: readonly Point[], strip: Strip) => points.map(([x, v], i) => `${i === 0 ? 'M' : 'L'}${(x * 1000).toFixed(1)} ${yOf(v, strip).toFixed(1)}`).join('');

function Legend({ chart }: { chart: DoneChartModel }) {
  const parts = [
    { name: text.chart.heart, color: 'var(--color-ink)', on: chart.hr.length > 0 },
    { name: text.chart.pace, color: 'var(--color-sage)', on: chart.pace.length > 0 },
    { name: text.chart.height, color: 'var(--color-control-border)', on: chart.height.length > 0 },
  ];
  return (
    <div className="flex h-5 items-center justify-end gap-3 px-4 text-xs" style={dim} aria-hidden="true">
      {parts.filter((p) => p.on).map((p) => (
        <span key={p.name} className="flex items-center gap-1.5">
          <span className="h-[3px] w-3.5 rounded-full" style={{ background: p.color }} />
          {p.name}
        </span>
      ))}
    </div>
  );
}

function Lines({ chart, strips }: { chart: DoneChartModel; strips: Record<'heart' | 'pace' | 'ground', Strip> }) {
  const { heart, pace, ground } = strips;
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' } as const;
  return (
    <svg viewBox={`0 0 1000 ${HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
      {chart.band && (
        <>
          <rect x="0" width="1000" y={yOf(chart.band.to, heart)} height={yOf(chart.band.from, heart) - yOf(chart.band.to, heart)} fill="var(--color-ink)" fillOpacity="0.08" />
          <line x1="0" x2="1000" y1={yOf(chart.band.to, heart)} y2={yOf(chart.band.to, heart)} stroke="var(--color-control-border)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        </>
      )}
      {chart.height.length > 1 && (
        <>
          <path d={`${pathOf(chart.height, ground)}L${chart.height[chart.height.length - 1][0] * 1000} ${HEIGHT}L${chart.height[0][0] * 1000} ${HEIGHT}Z`} fill={FILL} />
          <path d={pathOf(chart.height, ground)} {...line} stroke="var(--color-control-border)" strokeWidth="1.2" />
        </>
      )}
      {chart.shade && (
        <>
          <rect x={chart.shade.from * 1000} width={(chart.shade.to - chart.shade.from) * 1000} y="0" height={HEIGHT} fill="var(--color-warning)" fillOpacity="0.12" />
          <line x1={chart.shade.from * 1000} x2={chart.shade.from * 1000} y1="0" y2={HEIGHT} stroke="var(--color-warning)" strokeOpacity="0.6" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        </>
      )}
      {chart.pace.map((piece, i) => <path key={i} d={pathOf(piece, pace)} {...line} stroke="var(--color-sage)" strokeWidth="1.8" />)}
      {chart.hr.map((piece, i) => <path key={i} d={pathOf(piece.points, heart)} {...line} stroke={TONE[piece.tone]} strokeWidth="2.4" />)}
    </svg>
  );
}

/** Loading and failed have the same height, so nothing below moves when the line comes. With `onOpen` the whole chart is one
 * button to the run in detail. */
export function DoneChart({ chart, phase, hike, onOpen }: { chart?: DoneChartModel; phase: LinePhase; hike: boolean; onOpen?: () => void }) {
  if (phase === 'none') return null;
  const strips = hike ? STRIPS.hike : STRIPS.run;
  // A veil of the background keeps the words readable where a line runs under them.
  const label = 'absolute rounded-full bg-bg/80 px-1.5 text-xs tabular-nums leading-4';
  const body = (
    <>
      {chart ? <Legend chart={chart} /> : <div className="h-5" />}
      <div className="relative" style={{ height: HEIGHT }}>
        {chart ? (
          <>
            <Lines chart={chart} strips={strips} />
            {chart.band && <span className={`${label} left-2.5`} style={{ ...dim, top: Math.max(0, yOf(chart.band.to, strips.heart) - 20) }}>{guideText.zone(chart.band.zone)}</span>}
            {chart.paceStart && <span className={`${label} left-2.5`} style={{ color: 'var(--color-sage)', top: yOf(chart.paceStart.at, strips.pace) + 6 }}>{chart.paceStart.text}</span>}
            {chart.paceEnd && <span className={`${label} right-2.5`} style={{ color: 'var(--color-sage)', top: yOf(chart.paceEnd.at, strips.pace) + 6 }}>{chart.paceEnd.text}</span>}
          </>
        ) : (
          <>
            <svg viewBox={`0 0 1000 ${HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <line x1="0" x2="1000" y1="70" y2="70" stroke="var(--color-control-border)" strokeDasharray="3 6" vectorEffect="non-scaling-stroke" />
              <path d={`M0 158C160 130 280 150 440 138S760 146 1000 112V${HEIGHT}H0Z`} fill={FILL} />
            </svg>
            {phase === 'failed' && <p role="status" className="absolute inset-x-4 top-5 text-sm leading-snug" style={dim}>{text.chart.failed}</p>}
          </>
        )}
      </div>
      <div className="flex h-6 items-end justify-between px-4 text-xs tabular-nums" style={dim} aria-hidden="true">
        {chart?.axis.map((a) => <span key={a}>{a}</span>)}
      </div>
    </>
  );
  const name = chart?.label ?? (phase === 'failed' ? text.chart.failed : text.waiting.title);
  const place = '-mx-4 mt-2';
  if (!chart || !onOpen) return <div className={place} role="img" aria-label={name}>{body}</div>;
  return (
    <button type="button" onClick={onOpen} aria-label={`${text.detail}. ${name}`} className={`${place} block w-[calc(100%+2rem)] text-left active:opacity-80`}>{body}</button>
  );
}

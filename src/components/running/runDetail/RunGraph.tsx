// The whole run in one picture: heart rate on the height profile with the zone of the training, pace, and a block per
// kilometre or lap below. A finger over it reads one spot, a tap picks a block.

import { useMemo, useRef, type PointerEvent } from 'react';
import type { RunDetail, RunLine } from '../../../models/runDetail';
import type { HeartRateSettings } from '../../../engine/body/heartRateZones';
import { hrZoneOf } from '../../../engine/running/detailView/detailLines';
import type { PaceBars } from '../../../engine/running/detailView/paceBars';
import { spotIndex, type HeartBand } from '../../../engine/running/detailView/runPieces';
import { runDetailText } from '../../../text/runDetail';
import { isNum } from '../../../utils/guards';
import { EFFORT_COLOR } from '../../core/effortColor';
import { areaOf, pathOf, rangeOf, type Values } from './graphPaths';
import { EXTRA_COLOR, LANE, SMALL, STRIP, STRIP_FOOT, STRIP_GAP, TALL, type ExtraLine } from './graphSize';
import { useElementSize } from './useElementSize';

interface Range { startM: number; endM: number }

export function RunGraph({ rd, bars, band, best, range, spot, lanes, fold, hr, onSpot, onPick }: {
  rd: RunDetail;
  bars: PaceBars | undefined;
  band: HeartBand | undefined;
  // The best 5 km of a test.
  best?: Range;
  range?: Range;
  // Index in the line.
  spot: number | null;
  lanes: ExtraLine[];
  // 0 is the full height, 1 is folded.
  fold: number;
  hr: HeartRateSettings | undefined;
  onSpot: (i: number | null) => void;
  onPick: (barIndex: number) => void;
}) {
  const [ref, w] = useElementSize();
  const { line } = rd;
  const total = line.distM[line.n - 1] || 1;
  const down = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const share = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return r.width > 0 ? Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) : 0;
  };

  function start(e: PointerEvent<HTMLElement>) {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    down.current = { x: e.clientX, y: e.clientY, moved: false };
  }
  function move(e: PointerEvent<HTMLElement>) {
    const from = down.current;
    if (!from) return;
    if (Math.abs(e.clientX - from.x) > 6) from.moved = true;
    if (from.moved) onSpot(spotIndex(line, share(e)));
  }
  function end(e: PointerEvent<HTMLElement>) {
    const from = down.current;
    down.current = null;
    onSpot(null);
    if (!from || from.moved || Math.abs(e.clientY - from.y) > 10 || !bars) return;
    const at = share(e) * total;
    const hit = bars.bars.find((b) => at >= b.startM && at <= b.endM);
    if (hit) onPick(hit.index);
  }

  const height = TALL - fold * (TALL - SMALL);
  const laneH = LANE * (1 - fold);
  const stripTop = height + lanes.length * laneH + STRIP_GAP;
  const x = (m: number) => (Math.max(0, Math.min(total, m)) / total) * w;

  return (
    <div
      ref={ref}
      className="cursor-crosshair select-none"
      style={{ touchAction: 'pan-y', background: 'var(--color-bg)' }}
      role="img"
      aria-label={runDetailText.graph}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={() => { down.current = null; onSpot(null); }}
    >
      <svg width={w} height={stripTop + STRIP + STRIP_FOOT} className="block" aria-hidden="true">
        {best && <rect x={x(best.startM)} y="0" width={x(best.endM) - x(best.startM)} height={height} fill="var(--color-ink)" opacity="0.05" />}
        <Main line={line} w={w} h={height} band={band} spot={spot} />
        {lanes.map((key, i) => <Lane key={key} lane={key} values={line[key] ?? []} line={line} w={w} top={height + i * laneH} h={laneH} spot={spot} />)}
        {bars && <Strip bars={bars} x={x} top={stripTop} hr={hr} range={range} />}
        {range && (
          <g>
            <rect x={x(range.startM)} y="0" width={x(range.endM) - x(range.startM)} height={stripTop - STRIP_GAP} fill="var(--color-action)" opacity="0.1" />
            <path d={`M${x(range.startM)} 0V${stripTop - STRIP_GAP}M${x(range.endM)} 0V${stripTop - STRIP_GAP}`} stroke="var(--color-action)" opacity="0.6" />
          </g>
        )}
        {spot !== null && <line x1={x(line.distM[spot])} x2={x(line.distM[spot])} y1="0" y2={stripTop + STRIP} stroke="var(--color-action)" strokeWidth="1.5" />}
      </svg>
    </div>
  );
}

function Main({ line, w, h, band, spot }: { line: RunLine; w: number; h: number; band: HeartBand | undefined; spot: number | null }) {
  const scales = useMemo(() => {
    const total = line.distM[line.n - 1] || 1;
    const xs = line.distM.map((d) => (d / total) * w);
    const hrs = rangeOf(line.hr);
    // A few slow points (a stop, a walk) do not stretch the scale.
    const pace = rangeOf(line.paceSecKm, 0.02);
    const alt = rangeOf(line.altitudeM);
    return { xs, hrs, pace, alt: alt && alt.hi - alt.lo >= 3 ? alt : undefined };
  }, [line, w]);
  const { xs, hrs, pace, alt } = scales;
  const small = h < 150;
  const hrTop = 16;
  const hrEnd = h * (small ? 0.6 : 0.56);
  const lo = hrs ? Math.min(hrs.lo, band ? band.lo : hrs.lo) - 3 : 0;
  const hi = hrs ? Math.max(hrs.hi, band ? band.hi + 4 : hrs.hi) + 2 : 1;
  const hrY = (v: number) => hrEnd - ((v - lo) / (hi - lo)) * (hrEnd - hrTop);
  const paceTop = hrs ? h * (small ? 0.62 : 0.6) : hrTop;
  const paceEnd = h * (small ? 0.8 : 0.78);
  const span = pace ? Math.max(46, pace.hi - pace.lo) : 1;
  const paceY = (v: number) => (pace ? paceTop + Math.max(0, Math.min(1, (v - pace.lo) / span)) * (paceEnd - paceTop) : 0);
  const altY = (v: number) => (alt ? h - 3 - ((v - alt.lo) / Math.max(12, alt.hi - alt.lo)) * h * 0.17 : 0);
  // One line, amber where it is above the zone.
  const above = (v: number | null) => !!band && isNum(v) && v > band.hi;
  const hot: Values = line.hr.map((v, i) => (above(v) || (i > 0 && above(line.hr[i - 1])) ? v : null));
  const at = (list: Values): number | undefined => (spot !== null && isNum(list[spot]) ? (list[spot] as number) : undefined);
  const dots = spot === null ? [] : [
    { v: at(line.hr), y: hrY, color: 'var(--color-ink)' },
    { v: at(line.paceSecKm), y: paceY, color: 'var(--color-sage)' },
    { v: alt ? at(line.altitudeM) : undefined, y: altY, color: 'var(--color-ink-dim)' },
  ];
  return (
    <>
      {hrs && band && (
        <>
          <rect x="0" y={hrY(band.hi)} width={w} height={hrY(band.lo) - hrY(band.hi)} fill="var(--color-ink)" opacity="0.07" />
          <line x1="0" x2={w} y1={hrY(band.hi)} y2={hrY(band.hi)} stroke="var(--color-ink)" opacity="0.3" strokeDasharray="3 5" />
        </>
      )}
      {alt && (
        <>
          <path d={areaOf(xs, line.altitudeM, altY, h)} fill="var(--color-route-other)" opacity="0.22" />
          <path d={pathOf(xs, line.altitudeM, altY)} fill="none" stroke="var(--color-ink-dim)" strokeWidth="1.3" opacity="0.55" />
        </>
      )}
      {pace && <path d={pathOf(xs, line.paceSecKm, paceY)} fill="none" stroke="var(--color-sage)" strokeWidth="2" strokeLinejoin="round" className="mx-chart-in" />}
      {hrs && (
        <g fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" className="mx-chart-in">
          <path d={pathOf(xs, line.hr, hrY)} stroke="var(--color-ink)" />
          {hot.some(isNum) && <path d={pathOf(xs, hot, hrY)} stroke="var(--color-warning)" />}
        </g>
      )}
      {hrs && band && !small && (
        <text x="16" y={hrY(band.hi) - 7} fontSize="12" fill="var(--color-ink-dim)" stroke="var(--color-bg)" strokeWidth="4" style={{ paintOrder: 'stroke' }}>
          {runDetailText.band(runDetailText.zone[band.zone], band.zone)}
        </text>
      )}
      {spot !== null && dots.map((d) => (d.v === undefined ? null : <circle key={d.color} cx={xs[spot]} cy={d.y(d.v)} r="5" fill={d.color} stroke="var(--color-bg)" strokeWidth="2" />))}
    </>
  );
}

function Lane({ lane, values, line, w, top, h, spot }: { lane: ExtraLine; values: Values; line: RunLine; w: number; top: number; h: number; spot: number | null }) {
  const r = rangeOf(values, 0.02);
  if (!r || h < 24) return null;
  const total = line.distM[line.n - 1] || 1;
  const xs = line.distM.map((d) => (d / total) * w);
  const y = (v: number) => top + h - 8 - (Math.max(0, Math.min(1, (v - r.lo) / Math.max(4, r.hi - r.lo)))) * Math.max(2, h - 32);
  const v = spot !== null && isNum(values[spot]) ? (values[spot] as number) : undefined;
  const right = spot !== null && xs[spot] > w - 70;
  const halo = { stroke: 'var(--color-bg)', strokeWidth: 4, style: { paintOrder: 'stroke' as const } };
  return (
    <g>
      <line x1="0" x2={w} y1={top} y2={top} stroke="var(--color-card-border)" />
      <path d={pathOf(xs, values, y)} fill="none" stroke={EXTRA_COLOR[lane]} strokeWidth="1.7" strokeLinejoin="round" className="mx-chart-in" />
      <text x="16" y={top + 16} fontSize="12" fill={EXTRA_COLOR[lane]} {...halo}>{runDetailText.extra[lane]}</text>
      {spot !== null && v !== undefined && (
        <>
          <circle cx={xs[spot]} cy={y(v)} r="4" fill={EXTRA_COLOR[lane]} />
          <text x={right ? xs[spot] - 9 : xs[spot] + 9} y={top + 16} textAnchor={right ? 'end' : 'start'} fontSize="14" fontWeight="600" fill="var(--color-ink)" className="tabular-nums" {...halo}>{Math.round(v)}</text>
        </>
      )}
    </g>
  );
}

function Strip({ bars, x, top, hr, range }: { bars: PaceBars; x: (m: number) => number; top: number; hr: HeartRateSettings | undefined; range?: Range }) {
  const labelled = bars.bars.filter((b) => b.label).length;
  // With many blocks only every fifth number fits.
  const every = labelled > 12 ? 5 : 1;
  return (
    <g>
      {bars.bars.map((b) => {
        const gap = bars.bars.length > 20 ? 0.5 : 1.5;
        const left = x(b.startM) + gap;
        const width = Math.max(1, x(b.endM) - x(b.startM) - 2 * gap);
        const h = STRIP * (0.45 + 0.55 * b.height);
        const zone = hrZoneOf(b.hr, hr);
        const inRange = !range || (b.startM >= range.startM - 1 && b.endM <= range.endM + 1);
        const n = Number(b.label);
        return (
          <g key={b.index}>
            <rect x={left} y={top + STRIP - h} width={width} height={h} rx={Math.min(5, width / 3)} fill={zone ? EFFORT_COLOR[zone] : 'var(--color-sage)'} opacity={!inRange ? 0.28 : b.counts || range ? 0.92 : 0.5} />
            {b.label && (n === 1 || n % every === 0) && (
              <text x={left + width / 2} y={top + STRIP + 16} textAnchor="middle" fontSize="12" fontWeight={range && inRange ? 600 : 400} fill={range && inRange ? 'var(--color-action)' : 'var(--color-ink-dim)'} className="tabular-nums">{b.label}</text>
            )}
          </g>
        );
      })}
    </g>
  );
}

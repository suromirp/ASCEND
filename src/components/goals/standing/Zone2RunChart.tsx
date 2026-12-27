import { useLayoutEffect, useRef, useState } from 'react';
import { climbLabelAt, dotLabel, tooltipBelow, tooltipLeftPx, type Zone2Chart, type Zone2ChartDot } from '../../../engine/running/zone2Chart';
import { formatPace } from '../../../engine/running/aerobicTrend';
import { zone2RunsText } from '../../../text/zone2Runs';
import { formatDayMonthNL } from '../../../utils/dates';

// A mark per run of the last 8 weeks: its shape says where it was, never the colour alone. A line only when the chart
// has one. A tap shows the nearest run. No animation, so "Rustig" and "Uit" need no exception.

const H = 136;
const TOP = 12;
const BOTTOM = 10;
// Half a mark at the left, the pace labels at the right.
const LEFT = 8;
const RIGHT = 44;

type MarkKind = 'road' | 'hills' | 'unknown' | 'warm';
const kindOf = (d: Pick<Zone2ChartDot, 'ground' | 'warm'>): MarkKind => (d.ground === 'road' && d.warm ? 'warm' : d.ground);

function Mark({ kind, active = false }: { kind: MarkKind; active?: boolean }) {
  const ring = active ? '2px solid var(--color-ink)' : undefined;
  if (kind === 'hills') {
    return (
      <svg width={14} height={13} viewBox="0 0 14 13" className="block rounded-sm" style={{ outline: ring }} aria-hidden>
        <path d="M7 1.2 L13 12 L1 12 Z" fill="var(--color-ground-path)" stroke="var(--color-card)" strokeWidth={1} strokeLinejoin="round" />
      </svg>
    );
  }
  const style = kind === 'unknown'
    ? { border: '1.5px solid var(--color-ink-dim)', background: 'var(--color-card)' }
    : { border: '1px solid var(--color-card)', background: 'var(--color-progress)', opacity: kind === 'warm' ? 0.4 : 1 };
  return <span className="block h-3 w-3 rounded-full" style={{ ...style, outline: ring }} aria-hidden />;
}

/** `band`: with the fan of the statement, behind the i. `onPick` hears which run is shown. */
export function Zone2RunChart({ chart, band = false, onPick }: { chart: Zone2Chart; band?: boolean; onPick?: (logId: string | undefined) => void }) {
  const [active, setActive] = useState<string | undefined>();
  const plotRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const shown = chart.dots.find((d) => d.logId === active);
  // The tooltip is measured after drawing and placed directly on the element, so that it stays inside the chart at
  // 360 px. Until then it is invisible.
  useLayoutEffect(() => {
    const plot = plotRef.current;
    const tip = tipRef.current;
    if (!plot || !tip || !shown) return;
    const w = plot.getBoundingClientRect().width;
    tip.style.left = `${tooltipLeftPx(shown.x * w, tip.getBoundingClientRect().width, w)}px`;
    tip.style.visibility = 'visible';
  }, [shown]);
  if (chart.dots.length === 0) return null;

  const range = chart.slowSec - chart.fastSec || 1;
  // Faster, so fewer seconds, is at the top.
  const y = (sec: number) => (sec - chart.fastSec) / range;
  const pct = (f: number) => `${f * 100}%`;
  const { line } = chart;
  const fan = band ? chart.fan : undefined;
  const label = shown ? undefined : climbLabelAt(chart);
  const labelled = label && chart.dots.find((d) => d.logId === label.logId);
  const legend = (['road', 'hills', 'unknown', 'warm'] as const).filter((k) => chart.dots.some((d) => kindOf(d) === k));

  const pick = (e: { clientX: number; clientY: number }) => {
    const box = plotRef.current?.getBoundingClientRect();
    if (!box) return;
    const far = (d: Zone2ChartDot) => Math.hypot(box.left + d.x * box.width - e.clientX, box.top + y(d.paceSec) * box.height - e.clientY);
    const best = chart.dots.reduce((a, b) => (far(b) < far(a) ? b : a));
    const next = best.logId === active ? undefined : best.logId;
    setActive(next);
    onPick?.(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative select-none" style={{ height: H }} role="img" aria-label={[zone2RunsText.chart(chart.dots.length), ...(line ? [zone2RunsText.chartLine(formatPace(line.sec1), formatPace(line.sec2))] : [])].join(' ')} onClick={pick}>
        {chart.ticks.map((t) => (
          <span key={t} className="absolute right-0 -translate-y-1/2 text-xs tabular-nums" style={{ top: TOP + y(t) * (H - TOP - BOTTOM), color: 'var(--color-ink-dim)' }} aria-hidden>{formatPace(t)}</span>
        ))}
        <div ref={plotRef} className="absolute" style={{ top: TOP, bottom: BOTTOM, left: LEFT, right: RIGHT }} aria-hidden>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            {chart.ticks.map((t) => <line key={t} x1={0} x2={100} y1={y(t) * 100} y2={y(t) * 100} stroke="var(--color-card-border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
            {fan && <path d={`M${fan.x1 * 100},${y(fan.fast1) * 100} L${fan.x2 * 100},${y(fan.fast2) * 100} L${fan.x2 * 100},${y(fan.slow2) * 100} L${fan.x1 * 100},${y(fan.slow1) * 100} Z`} fill="var(--color-progress)" opacity={0.12} data-fan />}
            {line && <line x1={line.x1 * 100} y1={y(line.sec1) * 100} x2={line.x2 * 100} y2={y(line.sec2) * 100} stroke="var(--color-progress)" strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" data-line {...(chart.lineUnclear ? { strokeDasharray: '2 5', opacity: 0.5 } : {})} />}
          </svg>
          {/* The marks are HTML, so that they keep their shape at every width. */}
          {chart.dots.map((d) => (
            <span key={d.logId} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: pct(d.x), top: pct(y(d.paceSec)) }} data-mark={kindOf(d)}>
              <Mark kind={kindOf(d)} active={d.logId === active} />
            </span>
          ))}
          {label && labelled?.climbM && (
            <span
              className={`absolute -translate-y-1/2 whitespace-nowrap text-xs ${label.side === 'left' ? '-translate-x-full pr-3' : 'pl-3'}`}
              style={{ left: pct(labelled.x), top: pct(y(labelled.paceSec)), color: 'var(--color-ink)' }}
              data-climb-label
            >
              {zone2RunsText.climb(labelled.climbM)}
            </span>
          )}
          {shown && (
            <div
              ref={tipRef}
              className={`absolute z-10 whitespace-nowrap rounded-lg border px-2 py-1 text-xs ${tooltipBelow(y(shown.paceSec)) ? 'translate-y-3' : '-translate-y-[calc(100%+12px)]'}`}
              style={{ left: 0, top: pct(y(shown.paceSec)), visibility: 'hidden', background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)' }}
              data-tooltip
            >
              <span style={{ color: 'var(--color-ink-dim)' }}>{formatDayMonthNL(shown.date)}</span>{' '}
              <span style={{ color: 'var(--color-ink)' }}>{dotLabel(shown)}</span>
            </div>
          )}
        </div>
      </div>
      <div className="flex justify-between text-xs" style={{ color: 'var(--color-ink-dim)', paddingLeft: LEFT, paddingRight: RIGHT }} aria-hidden>
        <span>{formatDayMonthNL(chart.fromDate)}</span>
        <span>{zone2RunsText.today}</span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
        {legend.map((k) => <span key={k} className="flex items-center gap-1.5"><Mark kind={k} />{zone2RunsText.legend[k]}</span>)}
      </div>
    </div>
  );
}

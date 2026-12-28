import { useLayoutEffect, useRef, useState } from 'react';
import type { HeartPicture } from '../../../engine/body/heartPicture';
import { thresholdText } from '../../../text/threshold';
import { formatShortDateNL, todayISO } from '../../../utils/dates';

// The zones as bands over the past year, every run with a chest strap as a stroke from its average to its top, and the
// threshold with how sure it was. No motion, so "Rustig" and "Uit" need no exception.

// Text in an svg scales with the width. The sheet is over 320 px wide at 360 px, so a text of 12 is never below 12 px.
const W = 320;
const H = 236;
const TOP = 6;
const BOTTOM = 24;
// The width of the bands; with large letters they give room to the labels beside them.
const PLOT_MAX = 210;
const PLOT_MIN = 130;
const LABEL_X = 10;
const PAD = 8;
// The smallest distance between two labels beside the bands.
const LABEL_GAP = 15;

const color = (zone: number) => `var(--color-effort-${zone})`;

export function HeartChart({ picture, lthr }: { picture: HeartPicture; lthr?: number }) {
  const text = thresholdText.heart;
  const { zones, runs, line, marks, low, high } = picture;
  const svg = useRef<SVGSVGElement>(null);
  const [plot, setPlot] = useState(PLOT_MAX);
  useLayoutEffect(() => {
    const widths = [...(svg.current?.querySelectorAll<SVGTextElement>('[data-zone-label]') ?? [])].map((t) => t.getComputedTextLength?.() ?? 0);
    const room = Math.floor(W - LABEL_X - Math.max(0, ...widths));
    setPlot(Math.max(PLOT_MIN, Math.min(PLOT_MAX, room)));
  }, [zones, text]);
  const x = (at: number) => PAD + at * (plot - 2 * PAD);
  const y = (bpm: number) => TOP + (1 - (Math.min(high, Math.max(low, bpm)) - low) / (high - low)) * (H - TOP - BOTTOM);
  const bands = zones.map((from, i) => ({ from, to: zones[i + 1] ?? high }));
  // From the top down: a narrow zone pushes the label under it further down.
  const labels: number[] = [];
  for (let i = bands.length - 1; i >= 0; i--) {
    const middle = (y(bands[i].from) + y(bands[i].to)) / 2 + 4;
    labels[i] = i === bands.length - 1 ? Math.max(middle, TOP + 10) : Math.max(middle, labels[i + 1] + LABEL_GAP);
  }
  // Up to the edge of the picture, so that a change of today is a step and not a tick.
  // With only the number of today the line runs over the whole width, as the zones of today do.
  const steps = line.length === 1 ? [{ ...line[0], x: 0 }, { ...line[0], x: plot }] : [...line.map((p) => ({ ...p, x: x(p.at) })), ...line.slice(-1).map((p) => ({ ...p, x: plot }))];
  const path = (points: [number, number][]) => points.map(([a, b], i) => `${i === 0 ? 'M' : 'L'}${a.toFixed(1)},${b.toFixed(1)}`).join('');
  const band = [...steps.map((p): [number, number] => [p.x, y(p.value + p.margin)]), ...[...steps].reverse().map((p): [number, number] => [p.x, y(p.value - p.margin)])];
  return (
    <div className="flex flex-col gap-2">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={lthr === undefined ? text.chartNoLine(runs.length) : text.chart(runs.length, lthr)}>
        {bands.map((b, i) => (
          <g key={text.zones[i]}>
            <rect x={0} y={y(b.to)} width={plot} height={Math.max(0, y(b.from) - y(b.to) - 1.5)} fill={color(i + 1)} opacity={0.17} />
            <rect x={plot} y={y(b.to)} width={4} height={Math.max(0, y(b.from) - y(b.to) - 1.5)} rx={2} fill={color(i + 1)} />
            <text data-zone-label x={plot + LABEL_X} y={labels[i]} fontSize={12} fill="var(--color-ink-dim)">
              {text.zones[i]} <tspan fill="var(--color-ink)" fontWeight={600}>{b.from}+</tspan>
            </text>
          </g>
        ))}
        {runs.map((r, i) => (
          <line key={i} x1={x(r.at)} x2={x(r.at)} y1={y(r.avg)} y2={y(r.peak)} stroke="var(--color-stone)" strokeWidth={3} strokeLinecap="round" opacity={0.75} />
        ))}
        {line.length > 0 && <path d={`${path(band)}Z`} fill="var(--color-ink)" opacity={0.26} />}
        {line.length > 0 && <path d={path(steps.map((p) => [p.x, y(p.value)]))} fill="none" stroke="var(--color-ink)" strokeWidth={2.5} strokeLinejoin="round" />}
        {marks.map((m, i) => (
          <circle key={i} cx={x(m.at)} cy={y(m.value)} r={5} fill="var(--color-action)" stroke="var(--color-surface)" strokeWidth={2} />
        ))}
        <text x={PAD} y={H - 6} fontSize={12} fill="var(--color-ink-dim)">{formatShortDateNL(picture.from, todayISO())}</text>
        <text x={plot - PAD} y={H - 6} textAnchor="end" fontSize={12} fill="var(--color-ink-dim)">{thresholdText.notice.today}</text>
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
        {runs.length > 0 && <span className="flex items-center gap-1.5"><span className="h-3.5 w-[3px] rounded-full" style={{ background: 'var(--color-stone)' }} aria-hidden />{text.keyRun}</span>}
        {marks.length > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: 'var(--color-action)' }} aria-hidden />{text.keyTest}</span>}
        {line.length > 0 && <span className="flex items-center gap-1.5"><span className="h-[2.5px] w-4 rounded-full" style={{ background: 'var(--color-ink)' }} aria-hidden />{text.keyLine}</span>}
        {line.length > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm" style={{ background: 'color-mix(in srgb, var(--color-ink) 40%, transparent)' }} aria-hidden />{text.keyBand}</span>}
      </div>
    </div>
  );
}

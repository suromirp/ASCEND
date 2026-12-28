// The small pictures in the tiles. They say one thing each and carry no numbers; those stand beside them.

import type { RunLine } from '../../../models/runDetail';
import type { TileKey, TilePicture as Picture } from '../../../engine/running/detailView/runTiles';
import { runDetailText } from '../../../text/runDetail';
import { areaOf, pathOf, rangeOf, type Values } from './graphPaths';
import { useElementSize } from './useElementSize';

const LOW = 46;
const HIGH = 104;

export function TilePicture({ picture, tile, line, mapLine, open }: { picture: Picture; tile: TileKey; line: RunLine; mapLine?: Values; open: boolean }) {
  const [ref, w] = useElementSize(130);
  const h = open && (picture.kind === 'pair' || picture.kind === 'height') ? HIGH : LOW;
  return (
    <span ref={ref} className="my-2.5 block w-full" aria-hidden="true">
      <svg width={w} height={h} className="block" style={{ overflow: 'visible' }}>
        {picture.kind === 'bars' && <Bars heights={picture.heights} on={picture.on} w={w} h={h} color={tile === 'reps' ? 'var(--color-effort-4)' : 'var(--color-control-border)'} />}
        {picture.kind === 'pair' && <Pair picture={picture} w={w} h={h} open={open} />}
        {picture.kind === 'line' && <Line values={picture.values} w={w} h={h} />}
        {picture.kind === 'height' && <Height line={line} mapLine={open ? mapLine : undefined} w={w} h={h} />}
        {picture.kind === 'drops' && <Drops drops={picture.drops} w={w} h={h} />}
      </svg>
    </span>
  );
}

function Bars({ heights, on, w, h, color }: { heights: number[]; on: number[]; w: number; h: number; color: string }) {
  const slot = w / heights.length;
  return heights.map((v, i) => (
    <rect key={i} x={i * slot + 1.5} y={h - v * h} width={Math.max(1, slot - 3)} height={v * h} rx={Math.min(5, slot / 3)} fill={on.includes(i) ? 'var(--color-ink)' : color} />
  ));
}

const spread = (n: number, w: number) => Array.from({ length: n }, (_, i) => (n > 1 ? 3 + (i / (n - 1)) * (w - 6) : w / 2));

function Pair({ picture, w, h, open }: { picture: Extract<Picture, { kind: 'pair' }>; w: number; h: number; open: boolean }) {
  const r = rangeOf([...picture.pace, ...picture.heart]);
  if (!r) return null;
  // At least twelve percent high, so a small wander stays small.
  const mid = (r.lo + r.hi) / 2;
  const half = Math.max(6, (r.hi - r.lo) / 2);
  const foot = open ? 20 : 3;
  const y = (v: number) => h - foot - ((v - (mid - half)) / (2 * half)) * (h - foot - 4);
  const xs = spread(picture.pace.length, w);
  return (
    <>
      <g fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d={pathOf(xs, picture.pace, y)} stroke="var(--color-sage)" />
        <path d={pathOf(xs, picture.heart, y)} stroke="var(--color-ink)" />
      </g>
      {open && (
        <g fontSize="12">
          <text x="0" y={h - 2} fill="var(--color-ink)">{runDetailText.heart.heart}</text>
          <text x={w} y={h - 2} textAnchor="end" fill="var(--color-sage)">{runDetailText.heart.pace}</text>
        </g>
      )}
    </>
  );
}

function Line({ values, w, h }: { values: number[]; w: number; h: number }) {
  const r = rangeOf(values);
  if (!r) return null;
  const mid = (r.lo + r.hi) / 2;
  const half = Math.max(mid * 0.04, (r.hi - r.lo) / 2, 0.001);
  return <path d={pathOf(spread(values.length, w), values, (v) => h - 6 - ((v - mid + half) / (2 * half)) * (h - 12))} fill="none" stroke="var(--color-status)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />;
}

function Height({ line, mapLine, w, h }: { line: RunLine; mapLine?: Values; w: number; h: number }) {
  const total = line.distM[line.n - 1] || 1;
  const xs = line.distM.map((d) => (d / total) * w);
  const r = rangeOf([...line.altitudeM, ...(mapLine ?? [])]);
  if (!r) return null;
  const y = (v: number) => h - 4 - ((v - r.lo) / Math.max(20, r.hi - r.lo)) * (h - 10);
  return (
    <>
      <path d={areaOf(xs, line.altitudeM, y, h)} fill="var(--color-route-other)" opacity="0.25" />
      <path d={pathOf(xs, line.altitudeM, y)} fill="none" stroke="var(--color-ink-dim)" strokeWidth="2" strokeLinejoin="round" />
      {mapLine && <path d={pathOf(xs, mapLine, y)} fill="none" stroke="var(--color-ink)" strokeWidth="1" strokeLinejoin="round" />}
    </>
  );
}

function Drops({ drops, w, h }: { drops: number[]; w: number; h: number }) {
  const slot = w / drops.length;
  const most = Math.max(...drops);
  return drops.map((d, i) => {
    const end = 7 + (Math.max(0, d) / most) * (h - 14);
    return (
      <g key={i}>
        <line x1={i * slot + 5} y1="7" x2={(i + 1) * slot - 6} y2={end} stroke="var(--color-control-border)" strokeWidth="3" strokeLinecap="round" />
        <circle cx={i * slot + 5} cy="7" r="3.5" fill="var(--color-effort-4)" />
        <circle cx={(i + 1) * slot - 6} cy={end} r="3.5" fill="var(--color-effort-2)" />
      </g>
    );
  });
}

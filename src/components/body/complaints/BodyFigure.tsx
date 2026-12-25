import { useId } from 'react';
import { FIGURE_HEIGHT, FIGURE_SCALE, FIGURE_WIDTH, HEAD, SILHOUETTE, figureLines } from '../../../data/bodyFigure';
import { halfClip, hitBoxes, spotById, spotsForSide, spotsForView, type SideChoice } from '../../../engine/body/bodyMap';
import type { BodySpot, BodyView } from '../../../data/bodySpots';
import type { Figure } from '../../../engine/settings/figureSettings';

// Only drawing: the shapes come from data/bodyFigure.ts, the spots from engine/body/bodyMap.ts. Lines keep their
// width at every size (non-scaling-stroke).

const LINE = { fill: 'none', stroke: 'var(--color-ink-dim)', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function Body({ view, figure }: { view: BodyView; figure: Figure }) {
  const half = SILHOUETTE[figure];
  const lines = figureLines(view, figure);
  const mirror = `translate(${FIGURE_WIDTH} 0) scale(-1 1)`;
  const nonScaling = { vectorEffect: 'non-scaling-stroke' } as const;
  const detail = (transform?: string) => (
    <g transform={transform}>
      {lines.half.map((d) => <path key={d} d={d} {...nonScaling} />)}
      {lines.chest && <path d={lines.chest} {...nonScaling} />}
      {lines.kneeCap && <ellipse {...lines.kneeCap} {...nonScaling} />}
    </g>
  );
  return (
    <>
      <g style={{ fill: 'var(--color-surface)', stroke: 'none' }}>
        <path d={`${half} L100,47 Z`} />
        <path d={`${half} L100,47 Z`} transform={mirror} />
        <ellipse cx={HEAD.cx} cy={HEAD.cy} rx={HEAD.rx} ry={HEAD.ry} />
      </g>
      <g {...LINE} strokeWidth={1.6}>
        <path d={half} {...nonScaling} />
        <path d={half} transform={mirror} {...nonScaling} />
        <ellipse cx={HEAD.cx} cy={HEAD.cy} rx={HEAD.rx} ry={HEAD.ry} {...nonScaling} />
      </g>
      <g {...LINE} strokeWidth={1} strokeOpacity={0.5}>
        {detail()}
        {detail(mirror)}
        {lines.center.map((d) => <path key={d} d={d} {...nonScaling} />)}
        {lines.navel && <circle {...lines.navel} {...nonScaling} />}
      </g>
    </>
  );
}

// With `half` only that part of a spot along the spine turns mint (halfClip); the rest stays dotted.
function Mark({ spot, on, half }: { spot: BodySpot; on: boolean; half?: SideChoice }) {
  const clipId = useId();
  const partial = on && spot.middle && half !== undefined && half !== 'beide';
  if (!partial) return <ellipse className="mx-body-mark" data-on={on} cx={spot.cx} cy={spot.cy} rx={spot.rx} ry={spot.ry} />;
  const { x1, x2 } = halfClip(spot, half);
  return (
    <>
      <ellipse className="mx-body-mark" data-on={false} cx={spot.cx} cy={spot.cy} rx={spot.rx} ry={spot.ry} />
      <clipPath id={clipId}><rect x={x1} y={spot.cy - spot.ry - 4} width={x2 - x1} height={spot.ry * 2 + 8} /></clipPath>
      <g clipPath={`url(#${clipId})`}>
        <ellipse className="mx-body-mark" data-on cx={spot.cx} cy={spot.cy} rx={spot.rx} ry={spot.ry} style={{ transform: 'none' }} />
      </g>
    </>
  );
}

// The level is also in the opacity and never only in the colour, so the shape of the spot stays visible.
const GLOW_OPACITY = { 1: 0.28, 2: 0.42, 3: 0.58 } as const;
export type GlowLevel = keyof typeof GLOW_OPACITY;

function Glow({ spot, level, tone = 'sage' }: { spot: BodySpot; level: GlowLevel; tone?: 'sage' | 'warning' }) {
  return (
    <ellipse
      className="mx-body-glow"
      cx={spot.cx}
      cy={spot.cy}
      rx={spot.rx}
      ry={spot.ry}
      style={{ fill: tone === 'warning' ? 'var(--color-warning)' : 'var(--color-sage)', fillOpacity: GLOW_OPACITY[level] }}
    />
  );
}

// An open complaint. Amber means attention.
function Flag({ spot }: { spot: BodySpot }) {
  return <circle cx={spot.cx + spot.rx * 0.72} cy={spot.cy - spot.ry * 0.72} r={4.2} style={{ fill: 'var(--color-warning)', stroke: 'var(--color-bg)', strokeWidth: 1 }} />;
}

// Largest first, so that a small spot is drawn on top.
function byAreaDescending(a: BodySpot, b: BodySpot): number {
  return b.rx * b.ry - a.rx * a.ry;
}

export function BodyFigure({
  view,
  figure,
  selectedId,
  flagged,
  glow,
  onPick,
  scale = FIGURE_SCALE,
}: {
  view: BodyView;
  figure: Figure;
  selectedId?: string;
  // Ids of spots with an open complaint.
  flagged: ReadonlySet<string>;
  // Recurring spots, with the level per spot.
  glow?: Readonly<Record<string, GlowLevel>>;
  onPick: (spot: BodySpot) => void;
  scale?: number;
}) {
  const spots = spotsForView(view).slice().sort(byAreaDescending);
  const boxes = hitBoxes(view, scale);
  const title = useId();
  const width = FIGURE_WIDTH * scale;
  const height = FIGURE_HEIGHT * scale;
  return (
    <div className="relative mx-auto" style={{ width, height }}>
      <svg viewBox={`0 0 ${FIGURE_WIDTH} ${FIGURE_HEIGHT}`} width={width} height={height} role="img" aria-labelledby={title} className="absolute inset-0">
        <title id={title}>{`Lichaam met spieren, ${view === 'front' ? 'voorkant' : 'achterkant'}`}</title>
        <Body view={view} figure={figure} />
        {glow && spots.filter((s) => glow[s.id]).map((s) => <Glow key={s.id} spot={s} level={glow[s.id]} />)}
        {spots.map((s) => <Mark key={s.id} spot={s} on={s.id === selectedId} />)}
        {spots.filter((s) => flagged.has(s.id)).map((s) => <Flag key={s.id} spot={s} />)}
      </svg>
      {boxes.map((b) => {
        const s = spots.find((x) => x.id === b.id)!;
        return (
          <button
            key={s.id}
            type="button"
            aria-label={flagged.has(s.id) ? `${s.name}, open klacht` : s.name}
            aria-pressed={s.id === selectedId}
            data-spot={s.id}
            onClick={() => onPick(s)}
            className="absolute rounded-xl focus-visible:outline focus-visible:outline-2"
            style={{ left: b.left, top: b.top, width: b.width, height: b.height, outlineColor: 'var(--color-action)' }}
          />
        );
      })}
    </div>
  );
}

/**
 * A small cut-out of the figure with one spot, next to the title of the detail. With `side` only the chosen side
 * lights up. It stands on the sky, where the tokens are dark on light; the border holds the picture together.
 */
export function SpotThumb({ spot, figure, side }: { spot: BodySpot; figure: Figure; side?: SideChoice }) {
  const w = 72;
  const h = 80;
  const marks = spotsForSide(spot, side);
  // All chosen spots must fit, with some room around them.
  const left = Math.min(...marks.map((m) => m.cx - m.rx));
  const right = Math.max(...marks.map((m) => m.cx + m.rx));
  const top = Math.min(...marks.map((m) => m.cy - m.ry));
  const bottom = Math.max(...marks.map((m) => m.cy + m.ry));
  const vw = Math.max(96, right - left + 28, ((bottom - top + 28) * w) / h);
  const vh = (vw * h) / w;
  // Keeps the cut-out inside the body.
  const x = Math.min(Math.max((left + right) / 2 - vw / 2, 0), FIGURE_WIDTH - vw);
  const y = Math.min(Math.max((top + bottom) / 2 - vh / 2, 0), FIGURE_HEIGHT - vh);
  return (
    <svg
      viewBox={`${x} ${y} ${vw} ${vh}`}
      width={w}
      height={h}
      aria-hidden="true"
      className="shrink-0 rounded-xl border"
      style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}
    >
      <Body view={spot.view} figure={figure} />
      {marks.map((m) => <Mark key={m.id} spot={m} on half={side} />)}
    </svg>
  );
}

// Only a picture: the rows next to it are the tap targets, because at this size the spots are too close together for
// 44 px.
export interface MiniMark {
  spotId: string;
  level: GlowLevel;
  pain?: boolean;
}

export function MiniBody({ figure, marks, label }: { figure: Figure; marks: MiniMark[]; label: string }) {
  const title = useId();
  const views: BodyView[] = ['front', 'back'];
  return (
    <div className="flex shrink-0 gap-0.5" role="img" aria-labelledby={title}>
      <span id={title} className="sr-only">{label}</span>
      {views.map((view) => (
        <svg key={view} viewBox={`0 0 ${FIGURE_WIDTH} ${FIGURE_HEIGHT}`} width={44} height={97} aria-hidden="true">
          <Body view={view} figure={figure} />
          {marks
            .map((m) => ({ m, spot: spotById(m.spotId) }))
            .filter((x): x is { m: MiniMark; spot: BodySpot } => x.spot !== undefined && x.spot.view === view)
            .map(({ m, spot }) => <Glow key={spot.id} spot={spot} level={m.level} tone={m.pain ? 'warning' : 'sage'} />)}
        </svg>
      ))}
    </div>
  );
}

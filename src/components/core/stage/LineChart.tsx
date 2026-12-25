import type { CSSProperties } from 'react';
import { lineShape, type LineShape, type Spot } from './lineShape';

// One line over the weeks, for a DataTile. The drawing stretches with the tile, the words never do: every label is HTML of
// 12 or 14 px. The holes in `values` stay holes. For a road to a goal the last piece is dotted: that is the day itself,
// not a training.

// Room for a label above the highest and below the lowest dot.
const PLOT = 'absolute inset-x-2 bottom-7 top-7';
const DIM = 'var(--color-ink-dim)';
const at = (s: Spot): CSSProperties => ({ left: `${s.x}%`, top: `${s.y}%` });
const path = (spots: readonly Spot[]) => spots.map((s, i) => `${i === 0 ? 'M' : 'L'}${s.x.toFixed(2)} ${s.y.toFixed(2)}`).join(' ');

function Dot({ spot, size, fill, ring }: { spot: Spot; size: number; fill: string; ring?: string }) {
  return <span className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ ...at(spot), width: size, height: size, background: fill, border: ring ? `2px solid ${ring}` : undefined }} />;
}

// `beyond`: how far it reaches past its dot. Where the line does not go on, 8 px puts it level with the text of the tile.
function Label({ spot, place, beyond = 0, className, color, children }: { spot: Spot; place: LineShape['startLabel']; beyond?: number; className: string; color: string; children: string }) {
  const side = place.right ? { left: `calc(${spot.x}% - ${beyond}px)` } : { right: `calc(${100 - spot.x}% - ${beyond}px)` };
  return <span className={`absolute whitespace-nowrap tabular-nums ${place.below ? 'mt-1.5' : '-mt-2 -translate-y-full'} ${className}`} style={{ ...side, top: `${place.y}%`, color }}>{children}</span>;
}

export function LineChart({ label, sport, values, startLabel, endLabel, axis, goal, lead = 0, planned, marks = [], peak, floor, light }: {
  // What the line says, for a screen reader: from where to where, and any week that is missing.
  label: string;
  sport: 'run' | 'strength' | 'walk' | 'mountain' | 'other';
  // One per week, in order; null is a week without a value.
  values: readonly (number | null)[];
  // At the first dot, and at the goal or else the last dot. With the unit, at most about 16 characters.
  startLabel: string;
  endLabel: string;
  axis: { start: string; end: string };
  // The value of the day itself, one step after the last week. The dotted piece needs a value in that last week.
  goal?: number;
  // The first weeks that are another kind of training, two or more: dotted and dim up to the last of them.
  lead?: number;
  // How many weeks are in the plan itself. The ones after it are an expectation: dashed and fainter, without a fill. The
  // caption of the tile names the difference.
  planned?: number;
  // Weeks with a white dot; the caption of the tile says what it means.
  marks?: readonly number[];
  // A label at one week, such as the highest before the goal. Left out at the first or last dot and when it would run into another label.
  peak?: { index: number; label: string };
  // The lowest value of the plot. With 0 an easy week looks as small a dip as it is.
  floor?: number;
  // Weeks that lie beside the line as a small dot, such as the easier ones. The caption of the tile says what they are.
  light?: readonly number[];
}) {
  const shape = lineShape(values, { start: startLabel, end: endLabel }, goal, peak, floor, light);
  if (!shape) return null;
  const { runs, start, last } = shape;
  const color = `var(--color-chart-${sport})`;
  const sure = planned ?? values.length;
  const spots = runs.flat();
  const end = shape.goal ?? last;
  const alone = end.index === start.index;
  const stroke = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' } as const;
  return (
    <div role="img" aria-label={label}>
      <div aria-hidden="true" className="mx-chart-in">
        <div className="relative h-[144px] overflow-hidden min-[390px]:h-[168px]">
          <div className={PLOT}>
            {[start, end].map((s, i) => <span key={i} className="absolute -inset-x-2 border-t" style={{ top: `${s.y}%`, borderColor: 'var(--color-track)' }} />)}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
              {runs.map((r) => r.filter((s) => s.index < sure)).filter((r) => r.length > 1).map((r) => (
                <path key={r[0].index} d={`${path(r)} L${r[r.length - 1].x.toFixed(2)} 116 L${r[0].x.toFixed(2)} 116 Z`} style={{ fill: `color-mix(in srgb, ${color} 12%, transparent)` }} />
              ))}
              {runs.map((r) => {
                // Up to the first week after the lead when the last weeks of the lead lie beside the line.
                const lastLead = r.findLast((s) => s.index < lead);
                const early = !lastLead ? [] : r.slice(0, r.indexOf(lastLead) + (lastLead.index < lead - 1 ? 2 : 1));
                // Each piece begins at the last week of the one before it, so they meet.
                const rest = r.filter((s) => s.index >= (early.at(-1)?.index ?? 0) && s.index < sure);
                const later = r.filter((s) => s.index >= (r.findLast((x) => x.index < sure)?.index ?? 0));
                return (
                  <g key={r[0].index}>
                    {early.length > 1 && <path data-line="lead" d={path(early)} {...stroke} strokeWidth={2.5} strokeDasharray="0.1 6" style={{ stroke: DIM }} />}
                    {rest.length > 1 && <path data-line="weeks" d={path(rest)} {...stroke} strokeWidth={2.5} style={{ stroke: color }} />}
                    {later.length > 1 && <path data-line="later" d={path(later)} {...stroke} strokeWidth={2} strokeDasharray="5 5" strokeOpacity={0.6} style={{ stroke: color }} />}
                  </g>
                );
              })}
              {shape.goalLine && <path data-line="goal" d={path(shape.goalLine)} {...stroke} strokeWidth={2.5} strokeDasharray="0.1 6" style={{ stroke: color }} />}
            </svg>
            {shape.light.map((s) => <Dot key={s.index} spot={s} size={5} fill={`color-mix(in srgb, ${s.index < lead ? DIM : color} ${s.index < sure ? 60 : 35}%, transparent)`} />)}
            {/* A dot at every hole, so the line stops there on purpose. */}
            {runs.flatMap((r) => [...new Set([r[0], r[r.length - 1]])]).filter((s) => s !== start && s !== last).map((s) => <Dot key={s.index} spot={s} size={8} fill={s.index < lead ? DIM : color} />)}
            {!alone && <Dot spot={start} size={10} fill="var(--color-card)" ring={DIM} />}
            {!shape.goalLine && last !== start && <Dot spot={last} size={10} fill={color} />}
            {shape.goal ? <Dot spot={shape.goal} size={12} fill="var(--color-card)" ring={color} /> : alone && <Dot spot={last} size={10} fill={color} />}
            {spots.filter((s) => marks.includes(s.index)).map((s) => <Dot key={s.index} spot={s} size={8} fill="var(--color-ink)" />)}
            {!alone && <Label spot={start} place={shape.startLabel} beyond={shape.startLabel.right ? 8 : 0} className="text-xs" color={DIM}>{startLabel}</Label>}
            {peak && shape.peak && <Label spot={shape.peak.spot} place={shape.peak.place} className="text-xs" color="var(--color-ink)">{peak.label}</Label>}
            <Label spot={end} place={shape.endLabel} beyond={shape.endLabel.right ? 0 : 8} className="text-sm font-semibold" color="var(--color-ink)">{endLabel}</Label>
          </div>
        </div>
        <div className="mt-1.5 flex justify-between gap-3 text-xs tabular-nums" style={{ color: DIM }}><span>{axis.start}</span><span>{axis.end}</span></div>
      </div>
    </div>
  );
}

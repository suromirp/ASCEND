import type { CSSProperties } from 'react';
import { FIGURE_WIDTH } from '../../../data/bodyFigure';
import { cropFor, mainSide, regionPath, type MuscleMark } from '../../../engine/forge/muscles/muscleMap';
import type { MuscleSide } from '../../../data/muscleRegions';
import type { Figure } from '../../../engine/settings/figureSettings';
import { Body } from '../../body/complaints/BodyFigure';

// The figure of Lichaam with the working muscles in lilac, the colour of strength and only for muscle data. The main
// muscle is full, a helper 40 percent.

const MIRROR = `translate(${FIGURE_WIDTH} 0) scale(-1 1)`;
const OPACITY = { primary: 0.92, secondary: 0.4, light: 0.4 } as const;
// The main muscle first, the helpers 200 ms later (.ea-light in index.css).
const DELAY = { primary: 360, secondary: 560, light: 560 } as const;

function Muscles({ marks, side }: { marks: MuscleMark[]; side: MuscleSide }) {
  // Helpers first, so the main muscle comes on top.
  const here = marks.filter((m) => m.side === side).sort((a, b) => (a.level === 'primary' ? 1 : -1) - (b.level === 'primary' ? 1 : -1));
  return (
    <g style={{ fill: 'var(--color-sport-strength)' }}>
      {here.map((m) => {
        const d = regionPath(m.group, side);
        if (!d) return null;
        return (
          <g key={m.group} className="ea-m" style={{ '--o': OPACITY[m.level], '--d': `${DELAY[m.level]}ms` } as CSSProperties}>
            <path d={d} />
            <path d={d} transform={MIRROR} />
          </g>
        );
      })}
    </g>
  );
}

/** One side of the body, cut to `crop` ([x, y, width, height]) and drawn at width by height px. */
export function MuscleFigure({ marks, side, crop, width, height, figure }: { marks: MuscleMark[]; side: MuscleSide; crop: [number, number, number, number]; width: number; height: number; figure: Figure }) {
  return (
    <svg viewBox={crop.map((v) => Math.round(v * 10) / 10).join(' ')} width={width} height={height} aria-hidden="true">
      <Body view={side} figure={figure} />
      <Muscles marks={marks} side={side} />
    </svg>
  );
}

/** The small square map: the side with the main muscles, cut to what works. */
export function MuscleThumb({ marks, size, figure }: { marks: MuscleMark[]; size: number; figure: Figure }) {
  const side = mainSide(marks);
  const here = marks.filter((m) => m.side === side);
  const focus = here.filter((m) => m.level === 'primary');
  const crop = cropFor(focus.length > 0 ? focus : here, { square: true, minW: 100, minH: 100, margin: 10 });
  return (
    <span className="ea-mini">
      <MuscleFigure marks={here} side={side} crop={crop} width={size} height={size} figure={figure} />
    </span>
  );
}

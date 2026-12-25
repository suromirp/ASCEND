import type { ReactNode } from 'react';
import type { CueSound } from '../../../models/turnCue';

const RIGHT = 'M7 20v-7a4 4 0 0 1 4-4h8M14.5 4.5 19 9l-4.5 4.5';
const RIGHT_LEFT = 'M6 20.5v-4a3.5 3.5 0 0 1 3.5-3.5h4a3.5 3.5 0 0 0 3.5-3.5V4M12.5 8.5 17 4l4.5 4.5';
const RIGHT_RIGHT = 'M6 20V8.5A3.5 3.5 0 0 1 9.5 5H13a3.5 3.5 0 0 1 3.5 3.5V18M12 13.5l4.5 4.5 4.5-4.5';
const AROUND = 'M17 20V9A5 5 0 0 0 7 9v9M2.5 13.5 7 18l4.5-4.5';
const STRAIGHT = 'M12 20V5M5.5 11.5 12 5l6.5 6.5';
const FINISH = 'M6.5 21V4h11l-3 4 3 4h-11';

const DRAWN: Partial<Record<CueSound | 'straight', { d: string; mirrored?: boolean }>> = {
  straight: { d: STRAIGHT },
  right: { d: RIGHT },
  left: { d: RIGHT, mirrored: true },
  'right-left': { d: RIGHT_LEFT },
  'left-right': { d: RIGHT_LEFT, mirrored: true },
  'right-right': { d: RIGHT_RIGHT },
  'left-left': { d: RIGHT_RIGHT, mirrored: true },
  around: { d: AROUND },
  end: { d: FINISH },
  // Turned toward the line by TurnStrip.
  off: { d: STRAIGHT },
};

/** `children` stands there for a cue without an arrow. */
export function CueSign({ sign, size, turnDeg = 0, children }: { sign: CueSound | 'straight' | undefined; size: number; turnDeg?: number; children?: ReactNode }) {
  const drawn = sign && DRAWN[sign];
  if (!drawn) return children;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: drawn.mirrored ? 'scaleX(-1)' : `rotate(${turnDeg}deg)` }}>
      <path d={drawn.d} />
    </svg>
  );
}

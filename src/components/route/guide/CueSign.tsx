import type { ReactNode } from 'react';
import type { CueSound } from '../../../models/turnCue';
import { SIGNS } from './guideLook';

/** `children` stands there for a cue without an arrow. */
export function CueSign({ sign, size, turnDeg = 0, children }: { sign: CueSound | 'straight' | undefined; size: number; turnDeg?: number; children?: ReactNode }) {
  const drawn = sign && SIGNS[sign];
  if (!drawn) return children;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: drawn.mirrored ? 'scaleX(-1)' : `rotate(${turnDeg}deg)` }}>
      {drawn.behind && <path d={drawn.behind} opacity="0.35" />}
      <path d={drawn.d} />
    </svg>
  );
}

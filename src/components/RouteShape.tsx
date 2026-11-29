// ASCEND: de lijnvorm van een bewaarde route, als klein SVG zonder kaart en zonder netwerk
// (engine/placeRoutes.ts#routeShapePath). Noord boven. Rendert alleen; laat zien in plaats van uitleggen.

import type { RoutePoint } from '../models/route';
import { routeShapePath } from '../engine/placeRoutes';

export function RouteShape({ points, width = 56, height = 40, tone = 'var(--color-ink-dim)' }: { points: readonly RoutePoint[]; width?: number; height?: number; tone?: string }) {
  const d = routeShapePath(points, width, height);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="shrink-0 rounded-lg" style={{ background: 'var(--color-raised)' }}>
      {d && <path d={d} fill="none" stroke={tone} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />}
    </svg>
  );
}

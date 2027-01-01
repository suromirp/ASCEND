// The GPX file as a second way when the route goes to an app by sharing: after a tap on share, so a line that says
// "download the GPX file" has its button.

import { useState } from 'react';
import { gpxCourseName, routeGpx } from '../../../engine/route/gpx';
import { routeLeft, routeOutcomeLine } from '../../../engine/route/routeSheet';
import type { RoutePoint, RouteStyle } from '../../../models/route';
import { saveRouteGpx, type RouteFileResult } from '../../../storage/route/routeFile';
import { routeStartText as text } from '../../../text/routeStart';
import { TextButton } from '../../core/TextButton';

export function GpxFallback({ points, style, distanceM, date, hold, onTake }: { points: RoutePoint[]; style: RouteStyle; distanceM: number; date: string; hold?: () => void; onTake?: () => void }) {
  const [done, setDone] = useState<RouteFileResult | 'busy'>();
  const line = done && done !== 'busy' ? routeOutcomeLine(true, { file: done }) : undefined;
  async function download() {
    hold?.();
    setDone('busy');
    const file = await saveRouteGpx(routeGpx(points, gpxCourseName(style, distanceM)), style, date);
    if (routeLeft({ file })) onTake?.();
    setDone(file);
  }
  return (
    <div className="flex flex-col items-start">
      <TextButton tone="dim" disabled={done === 'busy'} onClick={() => void download()}>{text.gpx}</TextButton>
      {line && <p role="status" className="text-xs leading-snug" style={{ color: line.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{line.text}</p>}
    </div>
  );
}

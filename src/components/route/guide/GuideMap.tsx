import { useEffect, useRef, useState } from 'react';
import type { RoutePoint } from '../../../models/route';
import { guideColors, type GuideColors } from '../../../engine/route/turns/guideMap';
import { hasWebGL2, loadMapLibre } from '../../../integrations/mapLibre';
import { guideZoom, keepGuideZoom } from '../../../storage/route/guideZoom';
import { createGuideMapView, type GuideMapLib, type GuideMapView } from './guideMapView';

const LOAD_MS = 20_000;

const readColors = (night: boolean): GuideColors => {
  const style = getComputedStyle(document.documentElement);
  return guideColors(night, (token) => style.getPropertyValue(token));
};

/** Only the map. `onView` hands over its control; `onFailed` when it cannot draw or gets no answer. */
export function GuideMap({ points, night, still, onView, onSize, onFree, onFailed }: { points: readonly RoutePoint[]; night: boolean; still: boolean; onView: (view: GuideMapView | undefined) => void; /** Chosen by hand. */ onSize: (zoom: number) => void; onFree: () => void; onFailed: (failed: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const latest = useRef({ points, still, onView, onSize, onFree, onFailed });
  const shown = useRef<GuideMapView>(undefined);
  useEffect(() => {
    latest.current = { points, still, onView, onSize, onFree, onFailed };
  });
  useEffect(() => {
    let gone = false;
    let view: GuideMapView | undefined;
    const fail = () => {
      if (!gone) latest.current.onFailed(true);
    };
    if (!hasWebGL2()) return fail();
    const timer = setTimeout(fail, LOAD_MS);
    loadMapLibre().then((lib) => {
      if (gone || !box.current) return;
      view = createGuideMapView(box.current, latest.current.points, lib as unknown as GuideMapLib, {
        colors: readColors(night),
        still: () => latest.current.still,
        size: guideZoom(),
        onSize: (zoom) => {
          keepGuideZoom(zoom);
          latest.current.onSize(zoom);
        },
        onFree: () => latest.current.onFree(),
        onReady: () => {
          setReady(true);
        },
        onTiles: (good) => {
          if (good) clearTimeout(timer);
          if (!gone) latest.current.onFailed(!good);
        },
      });
      shown.current = view;
      latest.current.onView(view);
    }).catch(fail);
    return () => {
      gone = true;
      clearTimeout(timer);
      view?.destroy();
      shown.current = undefined;
      latest.current.onView(undefined);
    };
  }, [night]);
  // Another way during the run: the same map with another line.
  useEffect(() => shown.current?.route(points), [points]);
  // The style sheet of MapLibre sets `position` on its own box, so the place is on the one around it.
  return (
    <div className="absolute inset-0 transition-opacity duration-300 ease-out" style={{ opacity: ready ? 1 : 0 }}>
      <div ref={box} className="h-full w-full" />
    </div>
  );
}

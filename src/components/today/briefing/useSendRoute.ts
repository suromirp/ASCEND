import { useEffect, useRef, useState } from 'react';
import type { RouteStyle } from '../../../models/route';
import { useWatchBrand } from '../../integrations/useWatchBrand';
import { routeLeft, routeOutcomeLine } from '../../../engine/route/routeSheet';
import { gpxCourseName, routeGpx } from '../../../engine/route/gpx';
import type { RouteSendOutcome } from '../../../engine/route/routeSend';
import { saveRouteGpx, type RouteFileResult } from '../../../storage/route/routeFile';
import { sendRouteGpx } from '../../../storage/route/routeSend';
import type { RouteSearchModel } from '../../route/search/routeSearchModel';

// One outcome below the button, and never busy longer than the time limit.
// `onTake`: the route really went out.
export function useSendRoute(model: RouteSearchModel, date: string) {
  const [done, setDone] = useState<{ send: RouteSendOutcome } | { file: RouteFileResult } | 'busy' | undefined>();
  const brand = useWatchBrand();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // `file`: always the GPX file, also with a link to Garmin Connect.
  async function go(style: RouteStyle, proposal: { points: Parameters<typeof routeGpx>[0]; distanceM: number }, file: boolean, onTake?: () => void) {
    setDone('busy');
    const gpx = routeGpx(proposal.points, gpxCourseName(style, proposal.distanceM));
    // Sending and downloading each have a time limit and always give an outcome, so the button never stays busy.
    const result: { send: RouteSendOutcome } | { file: RouteFileResult } = model.sender && !file
      ? { send: await sendRouteGpx(gpx, style, date, model.sender) }
      : { file: await saveRouteGpx(gpx, style, date) };
    if (routeLeft(result)) onTake?.();
    if (mounted.current) setDone(result);
  }
  return {
    busy: done === 'busy',
    line: routeOutcomeLine(!!model.sender && !(typeof done === 'object' && 'file' in done), done === 'busy' ? undefined : done, brand),
    go,
  };
}

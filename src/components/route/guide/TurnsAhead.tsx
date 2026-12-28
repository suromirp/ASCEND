import type { RoutePoint } from '../../../models/route';
import { useTurnsAhead } from '../../../state/routeTurns';
import { useAppData } from '../../../state/useAppData';

/** Stands beside every button that opens a run, so that the turns are there when you tap it. Shows nothing. */
export function TurnsAhead({ points }: { points: readonly RoutePoint[] }) {
  const { settings } = useAppData();
  useTurnsAhead(points, settings.routeAvoidBigRoads !== false);
  return null;
}

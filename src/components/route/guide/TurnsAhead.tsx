import type { RoutePoint } from '../../../models/route';
import { useTurnsAhead } from '../../../state/routeTurns';
import { useAppData } from '../../../state/useAppData';
import type { RouteSearchModel } from '../search/routeSearchModel';

type Search = Pick<RouteSearchModel, 'stage' | 'more'> & { other: Pick<RouteSearchModel['other'], 'busy'> };

// The first loop is on the screen while the search for the others goes on, and that search has its own time limit.
const searching = ({ stage, more, other }: Search) => stage === 'searching' || !!more || !!other.busy;

/** Stands beside every button that opens a run, so that the turns are there when you tap it. Shows nothing. */
export function TurnsAhead({ points, search }: { points: readonly RoutePoint[]; search: Search }) {
  const { settings } = useAppData();
  useTurnsAhead(searching(search) ? undefined : points, settings.routeAvoidBigRoads !== false);
  return null;
}

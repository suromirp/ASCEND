// The climb tiles of the route card, from the loop on screen, the proposal of less climb, the places of the row and
// leg pain.

import { climbTiles } from '../../../engine/route/climbTiles';
import { runningPain } from '../../../engine/route/placeAdvice';
import { askedAscent } from '../../../engine/route/planner/planInput';
import { trayFacts, type RouteLike } from '../../../engine/route/startTray';
import type { ClimbPlace } from '../../../engine/route/startPlaces';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';
import type { RouteSearchModel } from '../search/routeSearchModel';

export function useClimbTiles(model: RouteSearchModel, proposal: RouteLike | undefined, hills: (askedM: number, gotM: number) => ClimbPlace[]) {
  const { sessionLogs } = useAppData();
  const climb = proposal ? trayFacts(proposal, model.target).climb : undefined;
  const places = climb?.short ? hills(askedAscent(model.target), climb.m) : [];
  const tiles = climbTiles({ view: model.ascent?.view, short: !!climb?.short, got: climb?.m ?? 0, asked: climb?.asked ?? 0, places, pain: runningPain(sessionLogs, todayISO()) });
  return { tiles, short: !!climb?.short, offered: (tiles?.places.length ?? 0) > 0 };
}

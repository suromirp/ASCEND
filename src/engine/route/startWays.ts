// The ways to do a training (data/modalities.ts) as tiles beside the places in the start screen, so that where you
// train and where you start are one row. One outdoor way with a route is the map itself and its places; every other
// way is a tile. Pure: it chooses and stores nothing.

import { isFlatWay } from '../../data/modalities';
import { shortPlaceLabels, type PlaceChoice } from './trainingPlace';

type StartWayKind = 'indoor' | 'flat' | 'outdoor';

export interface StartWay {
  key: string;
  // Short, so a tile holds it on one line.
  name: string;
  // The full name, for a screen reader.
  label: string;
  kind: StartWayKind;
  chosen: boolean;
  advised: boolean;
}

export interface StartWays {
  // The outdoor way the map and the place cards stand for; a tap on a place chooses it.
  routeKey: string | undefined;
  // That way as a tile of its own, for when no place card can stand for it.
  route: StartWay | undefined;
  // How many ways are outdoors with a map.
  outdoor: number;
  tiles: StartWay[];
  // The chosen way has no map: the screen shows what to do there.
  indoor: boolean;
}

const kindOf = (p: PlaceChoice): StartWayKind => (isFlatWay(p.key) ? 'flat' : p.environment === 'outdoor' ? 'outdoor' : 'indoor');

// `places`: the ways you can choose now. `chosen`: the way of this training. `advised`: the way the advice names.
export function startWays({ places, chosen, advised }: { places: readonly PlaceChoice[]; chosen: string | undefined; advised?: string }): StartWays {
  const open = places.filter((p) => !p.locked);
  const names = shortPlaceLabels(open.map((p) => p.label));
  const outdoor = open.filter((p) => kindOf(p) === 'outdoor');
  // The chosen outdoor way, else the advised one, else the first: that is what the map shows.
  const route = outdoor.find((p) => p.key === chosen) ?? outdoor.find((p) => p.key === advised) ?? outdoor[0];
  const now = open.find((p) => p.key === chosen);
  const all = open.map((p, i) => ({ key: p.key, name: names[i], label: p.label, kind: kindOf(p), chosen: p.key === chosen, advised: p.key === advised }));
  const tiles = all.filter((t) => t.key !== route?.key);
  const own = all.find((t) => t.key === route?.key);
  // Without a choice you train the first way, which is the map.
  return { routeKey: route?.key, route: own && { ...own, chosen: !tiles.some((t) => t.chosen) }, outdoor: outdoor.length, tiles, indoor: !!now && kindOf(now) === 'indoor' };
}

// The tiles the row shows beside `cards` place cards. The way of the map is a tile when no place card stands for it,
// or when there is more than one way outdoors, so what you chose is always in the row and there is always a way back
// outside. The row is there when it holds a choice.
export function whereTiles(ways: Pick<StartWays, 'route' | 'outdoor' | 'tiles'> | undefined, cards: number): { tiles: StartWay[]; show: boolean } {
  if (!ways) return { tiles: [], show: cards > 1 };
  const own = ways.route && (cards === 0 || ways.outdoor > 1) ? [ways.route] : [];
  const tiles = [...own, ...ways.tiles];
  return { tiles, show: cards + tiles.length > 1 };
}

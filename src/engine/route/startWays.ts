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
  const tiles = open
    .map((p, i) => ({ key: p.key, name: names[i], label: p.label, kind: kindOf(p), chosen: p.key === chosen, advised: p.key === advised }))
    .filter((t) => t.key !== route?.key);
  return { routeKey: route?.key, tiles, indoor: !!now && kindOf(now) === 'indoor' };
}

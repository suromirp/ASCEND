// The ways to do a training (data/modalities.ts) as the switch of the start screen, above the places: where you train
// and where you start are two choices, each with its own fixed spot. Pure: it chooses and stores nothing.

import { isFlatWay } from '../../data/modalities';
import { shortPlaceLabels, type PlaceChoice } from './trainingPlace';

export interface StartWay {
  key: string;
  // Short, so a segment holds it on one line.
  name: string;
  // The full name, for a screen reader.
  label: string;
  chosen: boolean;
  advised: boolean;
}

export interface StartWays {
  // The outdoor way the map and the place cards stand for; a tap on a place chooses it.
  routeKey: string | undefined;
  // Every way, in the order of the list, so none changes its spot with the choice or the advice.
  all: StartWay[];
  // The chosen way has no map: the screen shows what to do there.
  indoor: boolean;
}

const outdoors = (p: PlaceChoice): boolean => !isFlatWay(p.key) && p.environment === 'outdoor';

// `places`: the ways you can choose now. `chosen`: the way of this training. `advised`: the way the advice names.
export function startWays({ places, chosen, advised }: { places: readonly PlaceChoice[]; chosen: string | undefined; advised?: string }): StartWays {
  const open = places.filter((p) => !p.locked);
  const names = shortPlaceLabels(open.map((p) => p.label));
  const outdoor = open.filter(outdoors);
  // The chosen outdoor way, else the advised one, else the first: that is what the map shows.
  const route = outdoor.find((p) => p.key === chosen) ?? outdoor.find((p) => p.key === advised) ?? outdoor[0];
  const now = open.find((p) => p.key === chosen);
  // Without a choice you train the way of the map.
  const picked = now?.key ?? route?.key;
  const all = open.map((p, i) => ({ key: p.key, name: names[i], label: p.label, chosen: p.key === picked, advised: p.key === advised }));
  return { routeKey: route?.key, all, indoor: !!now && !isFlatWay(now.key) && now.environment !== 'outdoor' };
}

/** The segments of the switch: none when there is nothing to choose. */
export const switchWays = (ways: Pick<StartWays, 'all'> | undefined): StartWay[] => (ways && ways.all.length > 1 ? ways.all : []);

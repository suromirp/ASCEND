// The places of the start screen's row, and which one a tap chooses. Where the row counts from is fixed when the
// screen opens (engine: startOrigin), so it stays the first card while you look at others.

import { useState } from 'react';
import type { RoutePoint } from '../../../models/route';
import type { IconName } from '../../core/icons';
import { useGuideSpots } from '../useGuideSpots';
import { useAppData } from '../../../state/AppDataContext';
import type { RouteSearchModel } from '../search/routeSearchModel';
import { startOrigin, startPlaceCards, wayThere, type StartPlaceCard } from '../../../engine/route/startPlaces';
import { resolveDriveLimit } from '../../../engine/route/routeClimbPlan';
import { resolveRouteStart } from '../../../engine/route/routeStart';
import { routeStartText as text } from '../../../text/routeStart';

export const TRAVEL_ICON: Record<NonNullable<StartPlaceCard['travel']>['mode'], IconName> = { walk: 'lopen', drive: 'auto' };

export function useStartPlaces(model: RouteSearchModel, templateId: string, advised: 'origin' | RoutePoint | undefined) {
  const { settings } = useAppData();
  const guide = useGuideSpots();
  // Where the phone first said you are: it stays the first card while you look around, and is never the start of the
  // route, which can be a place you chose before.
  const [here, setHere] = useState(model.mePoint);
  if (!here && model.mePoint) setHere(model.mePoint);
  const home = model.homePoint;
  const origin = startOrigin({ ...(home ? { home } : {}), ...(here ? { here } : {}), ...(settings.homeLocation ? { town: settings.homeLocation } : {}), labels: { home: text.fromHome, here: text.fromHere } });
  const homeChip = model.startChips.find((c) => c.kind === 'home') ?? model.savedStarts.find((c) => c.kind === 'home');
  const all = startPlaceCards({ spots: guide.spots, origin, templateId, start: model.placeStart?.point ?? model.tapPoint ?? model.mapStartPoint, ...(advised ? { advised } : {}), noDrive: resolveDriveLimit(settings.routeDriveMinutes) === 0, ...(home ? { home: { ...home, label: text.home } } : {}), ...(!model.mePoint && resolveRouteStart(settings.routeStart) === 'here' ? { locate: text.fromHere } : {}) });
  const pick = (card: StartPlaceCard) => {
    if (card.chosen) return;
    // Thuis goes through its own chip, so it stays Thuis and is not saved as another place.
    if (card.home && !card.origin) return homeChip && model.pickStart(homeChip);
    if (!card.origin && !card.locate) return model.choosePlace?.({ name: card.name, lat: card.point.lat, lon: card.point.lon });
    // The first card is where the row counts from: Thuis when that is all the phone knows, else where you are.
    const chip = card.origin && card.home ? homeChip : model.startChips.find((c) => c.kind === 'here');
    if (chip) model.pickStart(chip);
  };
  // Only where you are is no row: there is nothing to choose.
  return { cards: all.length > 1 ? all : [], pick, away: wayThere(all, model.mePoint) };
}

// The places of the start screen's row, and which one a tap chooses. The first card is always where you are (engine:
// startOrigin); the position the phone gave first stays, so the row does not shuffle while you look at others.

import { useState } from 'react';
import type { RoutePoint } from '../../../models/route';
import type { IconName } from '../../core/icons';
import { useGuideSpots } from '../useGuideSpots';
import { useAppData } from '../../../state/AppDataContext';
import type { RouteSearchModel } from '../search/routeSearchModel';
import { isListedPlace, placesWithClimb, startOrigin, startPlaceCards, wayThere, type StartPlaceCard } from '../../../engine/route/startPlaces';
import { driveLimitMinutes, resolveDriveLimit } from '../../../engine/route/routeClimbPlan';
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
  const homeAddress = model.savedPlaces?.find((p) => p.home)?.address;
  const approx = resolveRouteStart(settings.routeStart) === 'approx';
  const origin = startOrigin({ ...(home ? { home } : {}), ...(here ? { here } : {}), ...(settings.homeLocation ? { town: settings.homeLocation } : {}), ...(approx ? { approx } : {}), label: text.fromHere });
  const homeChip = model.startChips.find((c) => c.kind === 'home') ?? model.savedStarts.find((c) => c.kind === 'home');
  const atHere = model.startChip === 'here' && !model.placeStart && !model.tapPoint;
  const cards = startPlaceCards({ spots: guide.spots, origin, hereLabel: text.fromHere, templateId, start: model.placeStart?.point ?? model.tapPoint ?? model.mapStartPoint, ...(atHere ? { atHere } : {}), ...(model.placeStart || model.tapPoint ? { pointed: true } : {}), ...(advised ? { advised } : {}), noDrive: resolveDriveLimit(settings.routeDriveMinutes) === 0, ...(home ? { home: { ...home, label: text.home, ...(homeAddress ? { address: homeAddress } : {}) } } : {}), own: (model.savedPlaces ?? []).filter((p) => !p.home) });
  // The phone did not give a position: the card says what to do and a tap asks once more.
  const failed = model.ask ? model.ask.reason : undefined;
  const pick = (card: StartPlaceCard) => {
    if (card.locate && failed) return model.retryHere();
    if (card.chosen) return;
    // Thuis goes through its own chip, so it stays Thuis and is not saved as another place.
    if (card.home && !card.origin) return homeChip && model.pickStart(homeChip);
    if (card.placeId) return model.pickStart({ kind: 'place', label: card.name, placeId: card.placeId });
    if (!card.origin) return model.choosePlace?.({ name: card.name, lat: card.point.lat, lon: card.point.lon });
    // Where you are: at Thuis that is Thuis, else the position of the phone.
    const chip = card.home ? homeChip : model.startChips.find((c) => c.kind === 'here');
    if (chip) model.pickStart(chip);
  };
  const hills = (askedM: number, gotM: number) => placesWithClimb({ cards, askedM, gotM, target: model.target, driveLimitMin: driveLimitMinutes(resolveDriveLimit(settings.routeDriveMinutes)) });
  const listed = isListedPlace(guide.spots, model.placeStart?.point);
  return { cards, pick, hills, listed, failed, away: wayThere(cards, model.mePoint) };
}

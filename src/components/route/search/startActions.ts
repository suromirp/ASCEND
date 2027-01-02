import type { RoutePoint } from '../../../models/route';
import { roundExact, roundHere, startFailureReason, type resolveRouteStart, type StartPick } from '../../../engine/route/routeStart';
import { saveRouteStartPoint, START_LOCATE_LIMIT_MS, startFromMap, type StartLocation } from '../../../storage/route/routeStart';
import type { StartChip } from '../../../engine/route/places';
import { placeLabel, placeToSave, pointToSave, sameWithin, savedAt, type FoundPlace } from '../../../engine/route/placeSearch';
import { savePlace } from '../../../storage/route/places';
import type { Place } from '../../../models/place';
import { makeId } from '../../../utils/id';
import { todayISO } from '../../../utils/dates';
import { withTimeout } from '../../../utils/withTimeout';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { StartAnswer } from './routeSearchModel';

export interface StartPlace {
  key: string;
  name: string;
  point: RoutePoint;
  found?: FoundPlace;
  saveId?: string;
}
export interface RememberedStart {
  name: string;
  lat: number;
  lon: number;
  placeId?: string;
  found?: FoundPlace;
}

interface StartActionsInput {
  locateStop: RefObject<AbortController>;
  mounted: RefObject<boolean>;
  setStartPlace: Dispatch<SetStateAction<StartPlace | undefined>>;
  setMapStart: Dispatch<SetStateAction<RoutePoint | undefined>>;
  setStartPicked: Dispatch<SetStateAction<StartPick | undefined>>;
  setAttempt: Dispatch<SetStateAction<number>>;
  setPlaces: Dispatch<SetStateAction<Place[]>>;
  setSaved: Dispatch<SetStateAction<RoutePoint | null | 'unread' | undefined>>;
  setHomeKept: Dispatch<SetStateAction<Place | undefined>>;
  remember: (choice: RememberedStart | undefined) => void;
  places: Place[];
  allPlaces: Place[];
  startPlace: StartPlace | undefined;
  hereFound: StartLocation | undefined;
  mode: ReturnType<typeof resolveRouteStart>;
}

// What a tap does with where the loop starts. No hooks: the state stays in useRouteSearch.
export function startActions({ locateStop, mounted, setStartPlace, setMapStart, setStartPicked, setAttempt, setPlaces, setSaved, setHomeKept, remember, places, allPlaces, startPlace, hereFound, mode }: StartActionsInput) {
  // "Start hier" applies to this search only and leaves "Thuis" where it is.
  async function startOnMap(from: { tap: RoutePoint }): Promise<StartAnswer> {
    const found = await startFromMap(from, { signal: locateStop.current.signal });
    if (!found.ok) return { ok: false, line: startFailureReason(found.reason) };
    if (mounted.current) {
      // The tapped point is now the start, so a chosen place chip is no longer selected.
      setStartPlace(undefined);
      setMapStart(found.point);
      remember(undefined);
    }
    return found;
  }

  // A chip holds for this training. A tapped point lapses and a running search stops (new key).
  // "Andere plek" opens the new place sheet.
  function pickStart(chip: StartChip, home = allPlaces.find((p) => p.home)) {
    if (chip.kind === 'other') return;
    setMapStart(undefined);
    if (chip.kind === 'place') {
      const p = places.find((x) => x.id === chip.placeId);
      if (p) {
        setStartPlace({ key: p.id, name: p.name, point: { lat: p.lat, lon: p.lon } });
        remember({ name: p.name, lat: p.lat, lon: p.lon, placeId: p.id });
      }
      return;
    }
    setStartPlace(undefined);
    // Rounded: only that it was Thuis counts when you come back. Where Thuis is the setting there is nothing to remember.
    remember(chip.kind === 'home' && home && mode !== 'exact' ? { name: home.name, ...roundHere(home), placeId: home.id } : undefined);
    const next: StartPick = chip.kind === 'home' ? 'home' : 'here';
    setStartPicked(next);
    // After a failed position, tapping "Waar je nu bent" is a new attempt with one new request.
    if (next === 'here' && hereFound && !hereFound.ok && mode !== 'approx') setAttempt((n) => n + 1);
  }

  // A hit near a saved place selects that place; a spot you tapped yourself only when it is that very spot. Holds
  // for this training and saves nothing: a place that was just kept is taken over here.
  function choosePlace(found: FoundPlace, how: { kept?: Place } = {}) {
    const { kept } = how;
    if (kept?.home) {
      setSaved({ lat: kept.lat, lon: kept.lon });
      setHomeKept(kept);
    } else if (kept) setPlaces((list) => [...list.filter((p) => p.id !== kept.id), kept]);
    const known = kept ?? savedAt(found, allPlaces, sameWithin(found));
    if (known?.home) return pickStart({ kind: 'home', label: known.name, placeId: known.id }, known);
    setMapStart(undefined);
    if (known) {
      setStartPlace({ key: known.id, name: known.name, point: { lat: known.lat, lon: known.lon } });
      remember({ name: known.name, lat: known.lat, lon: known.lon, placeId: known.id });
      return;
    }
    const name = placeLabel(found, allPlaces);
    setStartPlace({ key: 'other', name, point: { lat: found.lat, lon: found.lon }, found, saveId: makeId('place') });
    remember({ name, lat: found.lat, lon: found.lon, found });
  }

  // "Bewaar als plek" for a searched place via savePlace, never twice; then it is a chip like
  // the others.
  async function keepPlace(): Promise<boolean> {
    const found = startPlace?.found;
    if (!found) return false;
    const next = placeToSave({ ...found, name: startPlace.name }, allPlaces, todayISO(), startPlace.saveId ?? makeId('place'));
    const ok = next.kind === 'same' || (await withTimeout(savePlace(next.place), START_LOCATE_LIMIT_MS).catch(() => false));
    if (!ok || !mounted.current) return ok;
    if (next.kind === 'new') setPlaces((list) => [...list.filter((p) => p.id !== next.place.id), next.place]);
    setStartPlace({ key: next.place.id, name: next.place.name, point: { lat: next.place.lat, lon: next.place.lon } });
    remember({ name: next.place.name, lat: next.place.lat, lon: next.place.lon, placeId: next.place.id });
    return true;
  }

  // A point of your own as a place in the row, under your name. The route stays where it starts.
  async function keepPoint(point: RoutePoint, name: string, source: 'here' | 'map'): Promise<boolean> {
    const next = pointToSave(point, name, source, allPlaces, todayISO(), makeId('place'));
    const ok = next.kind === 'same' || (await withTimeout(savePlace(next.place), START_LOCATE_LIMIT_MS).catch(() => false));
    if (ok && mounted.current && next.kind === 'new') setPlaces((list) => [...list, next.place]);
    return ok;
  }

  // "Maak dit Thuis" moves "Thuis" (name and routes stay).
  async function makeHome(point: RoutePoint): Promise<boolean> {
    const ok = await withTimeout(saveRouteStartPoint(point, 'map'), START_LOCATE_LIMIT_MS).catch(() => false);
    if (ok && mounted.current) setSaved(roundExact(point));
    return ok;
  }

  return { startOnMap, pickStart, choosePlace, keepPlace, keepPoint, makeHome };
}

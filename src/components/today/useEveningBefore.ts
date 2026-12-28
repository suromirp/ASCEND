import { raceKmOn } from '../../engine/goals/goalLabels';
import { useEffect, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useEasyPace } from '../../state/useEasyPace';
import { useWatchStatuses } from '../integrations/useWatchStatus';
import { eveningBefore, resolveEveningBefore, tomorrowPrep, type EveningInput, type EveningTrainingView } from '../../engine/today/eveningBefore';
import { showClothingAdvice, showWeatherLine, showPlaceWeather } from '../../engine/settings/overviewSettings';
import { adjustFor } from '../../engine/weather/clothingFeedback';
import { templateSport } from '../../engine/history/sports';
import { sunPlace } from '../../engine/route/sun';
import { fuelOn } from '../../engine/running/fuelOnTheGo';
import { loadBodyKg } from '../../engine/body/weightTrend';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { useSessionRoutes } from '../../state/useSessionRoutes';
import { routeOfSession } from '../../engine/route/sessionRoute';
import { useAscentAsks } from '../running/useAscentAsks';
import { usePlaceWeather } from '../weather/usePlaceWeather';
import { eveningPlaceTarget, type StartPlaceChoices } from '../../engine/route/startPlaceChoice';
import { routeShownFor } from '../../engine/route/trainingPlace';
import { peekStartPlaceChoices, readStartPlaceChoices, subscribeStartPlaceChoices } from '../../storage/route/startPlaceChoice';
import { getRouteStartPoint } from '../../storage/route/routeStart';
import type { RoutePoint } from '../../models/route';
import type { Place } from '../../models/place';
import { readPlaceStore } from '../../storage/route/places';
import { addDays, toISODate } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';
import { inDutch } from '../../text/language';

// How long to wait for the storage with the remembered place and home; after that the weather of home is used.
const READ_LIMIT_MS = 5_000;

// The weather of the remembered start place for the training of tomorrow. As long as something loads: the weather of
// home, without a place name.
function useEveningPlaceWeather(now: Date, enabled: boolean): EveningInput['placeWeather'] {
  const { plannedSessions, templateById, settings } = useAppData();
  const trainingPlaces = useTrainingPlaces();
  const [choices, setChoices] = useState<StartPlaceChoices | undefined>(() => peekStartPlaceChoices());
  const [home, setHome] = useState<RoutePoint | null | undefined>();
  // A deleted place gives no weather, and a renamed one its new name.
  const [places, setPlaces] = useState<Place[] | undefined>();
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const read = () => void withTimeout(readStartPlaceChoices(), READ_LIMIT_MS).then((m) => alive && setChoices(m), () => undefined);
    read();
    void withTimeout(getRouteStartPoint(), READ_LIMIT_MS).then((p) => alive && setHome(p ?? null), () => alive && setHome(null));
    void withTimeout(readPlaceStore(), READ_LIMIT_MS).then((r) => alive && r.ok && setPlaces(r.places), () => undefined);
    const stop = subscribeStartPlaceChoices(() => setChoices(peekStartPlaceChoices()));
    return () => {
      alive = false;
      stop();
    };
  }, [enabled]);
  const today = toISODate(now);
  const tomorrow = addDays(today, 1);
  const sessions = plannedSessions
    .filter((s) => s.scheduledDate === tomorrow && s.status !== 'skipped')
    .sort((a, b) => a.order - b.order)
    .map((s) => ({ id: s.id, date: s.scheduledDate, routeShown: routeShownFor(templateById.get(s.templateId), trainingPlaces?.[s.id]) }));
  const found = !enabled || home === undefined ? undefined : eveningPlaceTarget({
    placeWeatherOn: showPlaceWeather(settings.overviews),
    rememberOn: settings.rememberStartPlace !== false,
    routeOn: settings.routeProposal !== false,
    sessions,
    choices,
    today,
    home: home ?? undefined,
    weatherHome: settings.homeLocation,
    places,
  });
  const state = usePlaceWeather(found?.target);
  if (!found || !state || state.status === 'loading') return undefined;
  return state.status === 'ok'
    ? { sessionId: found.sessionId, name: found.target.name, state: 'shown', forecast: state.forecast }
    : { sessionId: found.sessionId, name: found.target.name, state: 'failed' };
}

// For the card `now` is the present, for the notice the moment it appears. Only with `placeOn` is the remembered
// place read and its weather fetched.
function useEveningInput(now: Date, placeOn = true): EveningInput {
  const { plannedSessions, sessionLogs, templateById, program, leavePeriods, settings, weather, trainingGoals } = useAppData();
  const { statusOf, ready } = useWatchStatuses();
  const trainingPlaces = useTrainingPlaces();
  const easyPace = useEasyPace();
  const placeWeather = useEveningPlaceWeather(now, placeOn && resolveEveningBefore(settings).on);
  const asks = useAscentAsks();
  const routes = useSessionRoutes();
  return {
    placeWeather,
    now,
    settings: resolveEveningBefore(settings),
    planned: plannedSessions,
    logs: sessionLogs,
    templateById,
    program,
    leavePeriods,
    illnessEpisodes: settings.illnessEpisodes,
    forecast: weather.forecast ?? undefined,
    weatherOn: showWeatherLine(settings.overviews),
    clothingOn: showClothingAdvice(settings.overviews),
    clothingAdjust: (t) => adjustFor(settings.clothingAdjust, templateSport(t)),
    place: sunPlace(settings.homeLocation),
    sweatEntries: settings.sweatEntries,
    // As long as the state loads there is no line about the watch; the rest is already there.
    watchStatus: ready ? (s, t) => statusOf(s, t).kind : undefined,
    showWatchStatus: settings.showWatchStatus !== false,
    routeOn: settings.routeProposal !== false,
    easyPace,
    bodyKg: loadBodyKg(settings),
    runOver: settings.routeRunOver,
    raceKm: (date) => raceKmOn(trainingGoals, date),
    ...(asks ? { ascentAsks: asks } : {}),
    fuelOn: fuelOn(settings),
    trainingPlaces,
    routeOf: (s) => routeOfSession(s, routes, plannedSessions),
  };
}

// A clock that follows the minute, so that the card appears at the chosen time and goes away after midnight, also
// when the screen stays open.
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const next = new Date(now);
    next.setMinutes(now.getMinutes() + 1, 0, 0);
    const timer = window.setTimeout(() => setNow(new Date()), Math.max(1000, next.getTime() - Date.now() + 500));
    const onVisible = () => {
      if (document.visibilityState === 'visible') setNow(new Date());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [now]);
  return now;
}

export function useEveningBefore(): EveningTrainingView | undefined {
  const now = useMinuteClock();
  const input = useEveningInput(now);
  return eveningBefore(input);
}

// What the notice of tonight says, in Dutch as every notice, calculated for the moment it appears.
export function useEveningNoticeView(at: Date | undefined): EveningTrainingView | undefined {
  const input = useEveningInput(at ?? new Date(), !!at);
  return at && input.settings.on ? inDutch(() => tomorrowPrep(input)) : undefined;
}

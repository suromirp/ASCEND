// Drives "Route voorstellen", separate from drawing: the question, start point, search and chosen
// loop, shared by the Route sheet and the Briefing. `enabled` gates searching: until then nothing
// leaves the phone, not even a location request. Only "Maak dit Thuis" and "Bewaar als plek" save
// a place. It plans nothing. `walk` searches for a self planned walk instead of a training.

import { raceKmOn } from '../../../engine/goals/goalLabels';
import { routeWayText } from '../../../text/routeWay';
import { isFlatWay } from '../../../data/modalities';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { RoutePoint, RouteProposal, RouteStyle, RouteTarget } from '../../../models/route';
import { useAppData } from '../../../state/AppDataContext';
import { judgmentOptions, pacesFromLogs } from '../../../engine/running/testJudgment';
import { loadBodyKg } from '../../../engine/body/weightTrend';
import { firstLoopStyle, roundStart, routeTarget, walkKind } from '../../../engine/route/routeTarget';
import { mapAgeLine, renotedProposal, searchLines } from '../../../engine/route/planner/outcomeNotes';
import type { LoopPriority } from '../../../engine/route/planner/planInput';
import { driveLimitMinutes, loopChoiceRows, outdoorPlus, ascentLengthFor, resolveAscentLean, resolveDriveLimit, resolveLoopPriority } from '../../../engine/route/routeClimbPlan';
import { routeSheetParts, routeSheetStage, searchFailLine } from '../../../engine/route/routeSheet';
import { spotsPageFor } from '../../../engine/route/trainingSpots';
import { findOtherLoop, grantRouteConsent, hasRouteConsent, PROPOSAL_LIMIT_MS, type RouteSearch } from '../../../storage/route/routeProposal';
import { metersBetween } from '../../../engine/route/routeGeometry';
import { askMapCenter, locateAnswerCounts, locateNow, maySearch, planStart, startView, resolveRouteStart, roundHere, type RouteStartMode, type StartPick } from '../../../engine/route/routeStart';
import { getRouteStartPoint, locateStartHere, START_LOCATE_LIMIT_MS, type StartLocation } from '../../../storage/route/routeStart';
import { homeFromStartPoint, placeNeed, placeReachKm, savedStartChips, startChoices } from '../../../engine/route/places';
import { showHillsNearby } from '../../../engine/settings/overviewSettings';
import type { NearbyAsk } from '../NearbyPlaces';
import { readPlaceStore } from '../../../storage/route/places';
import { readStartPlaceChoices, saveStartPlaceChoice } from '../../../storage/route/startPlaceChoice';
import { saveAscentAsk } from '../../../storage/running/ascentAsk';
import { useAscentAsks } from '../../running/useAscentAsks';
import { ascentAsk, askFor, declineAscent, loweredAscent } from '../../../engine/running/ascentAsk';
import { hillChoiceRows } from '../../../engine/route/hillChoice';
import { useHillKind } from './useHillKind';
import { choiceFor, startAgain } from '../../../engine/route/startPlaceChoice';
import type { Place } from '../../../models/place';
import { makeId } from '../../../utils/id';
import { todayISO } from '../../../utils/dates';
import { searchLimitLine, searchSteps } from '../../../engine/route/routeSearchSteps';
import { phoneCovers } from '../../../integrations/phoneRoutes';
import { isOffline } from '../../../integrations/routing';
import { routeSender } from '../../../storage/route/routeSend';
import { withTimeout } from '../../../utils/withTimeout';
import { resolveMapBase, resolveMapPhoto } from '../../../engine/route/routeMap';
import { INITIAL_SEARCH_STATE, answerFor, currentAdjust, failLineFor, needsSearch, pendingStale, searchKey, searchReducer } from '../../../engine/route/routeSearchState';
import { adjustKey, adjustSummary, avoidPiece, canReverse, isAdjusted, searchTarget, stepDistance, type AdjustAction, type LoopAdjust, type LoopPiece } from '../../../engine/route/routeAdjust';
import { loopStep, stepFits, type AdjustedFrom } from '../../../engine/route/loopStep';
import { isTimedRun } from '../../../engine/route/planner/loopBand';
import { askedSize, loopSize } from '../../../engine/route/planner/runTime';
import { reverseLoop, type OtherLoopChoice } from '../../../engine/route/routeOtherLoop';
import { windLine } from '../../../engine/route/routeWind';
import type { RouteSearchFor, RouteSearchModel } from './routeSearchModel';
import { startActions, type RememberedStart, type StartPlace } from './startActions';
import { useShownPlans, type ShownVariant } from './useShownPlans';
import { useGuideSpots } from '../useGuideSpots';
import { useMapRetry } from './useMapRetry';
import { useSearchRun } from './useSearchRun';

const CONSENT_LIMIT_MS = 3000;

export function useRouteSearch({ template, walk, date, closing = false, enabled = true, sessionId, modalityKey }: RouteSearchFor & { date: string; closing?: boolean; enabled?: boolean; sessionId?: string; modalityKey?: string }): RouteSearchModel {
  const { settings, program, sessionLogs, plannedSessions, updateSettings, weather, templates: allTemplates, trainingGoals } = useAppData();
  const guide = useGuideSpots(enabled);
  const [consent, setConsent] = useState<boolean | undefined>();
  // Successful answers per key, the current failure, the adjustment and what is still searching:
  // never search for a key that has an answer and never retry by itself.
  const [searchState, dispatch] = useReducer(searchReducer, INITIAL_SEARCH_STATE);
  const [attempt, setAttempt] = useState(0);
  // Your "Thuis" point: undefined while reading, null when there is none, 'unread' when storage
  // failed or was too slow, so never guess there is no "Thuis".
  const [stored, setSaved] = useState<RoutePoint | null | 'unread' | undefined>();
  const homeUnread = stored === 'unread';
  const saved = stored === 'unread' ? null : stored;
  // A tap on a start chip holds for this training and is not saved.
  const [startPicked, setStartPicked] = useState<StartPick | undefined>();
  // "Start hier": a tapped point for this search only, not saved.
  const [mapStart, setMapStart] = useState<RoutePoint | undefined>();
  // A saved or searched place for this training. With a planned session and the remember setting
  // it stays until the day has passed. `key` is the saved place id or `other`. `saveId` is
  // stable per hit, so a second "Bewaar als plek" after slow storage overwrites the same place.
  const [startPlace, setStartPlace] = useState<StartPlace | undefined>();
  // Your saved places except "Thuis"; empty when storage does not answer.
  const [places, setPlaces] = useState<Place[]>([]);
  // Thuis as it was kept, for its address only: where it lies is `stored`.
  const [homeKept, setHomeKept] = useState<Place | undefined>();
  // The loop chosen on the map; without a choice the first. The kind stays for a next search, but only in the search
  // where you tapped does it count as your own choice.
  const [tap, setTap] = useState<{ base: string; adjusted: string | undefined; style: RouteStyle } | undefined>();
  // Langer or Korter was tapped in this search: then you chose for a loop outside, however little it climbs.
  const [stepped, setStepped] = useState<string | undefined>();
  // The search whose loop you ran or sent.
  const [heldKey, setHeldKey] = useState<string | undefined>();
  // "Waar je nu bent": the position of this attempt (one request per search), or why it failed.
  const [here, setHere] = useState<{ attempt: number; found: StartLocation } | undefined>();
  // The map could not draw this search, so rows do not name the colours of the lines.
  const [noMapKey, setNoMapKey] = useState<string | undefined>();
  // "Andere route": the chosen variant (one search key), whether it is searching and the failure
  // line.
  const [variant, setVariant] = useState<ShownVariant | undefined>();
  // Point picking belongs to one search key; a new search clears it.
  const [viaChoosingKey, setViaChoosingKey] = useState<string | undefined>();
  const [otherBusy, setOtherBusy] = useState<string | undefined>();
  const [otherFail, setOtherFail] = useState<{ key: string; line: string; choice: OtherLoopChoice; final?: true } | undefined>();
  const seen = useRef<{ key: string; lines: RoutePoint[][] }>({ key: '', lines: [] }); // so "Andere route" goes on to a new side
  const otherStop = useRef<AbortController | undefined>(undefined);
  const mounted = useRef(true);
  const locateStop = useRef(new AbortController());
  // The attempt for which your position was requested: never twice per attempt, also not after a
  // chip tap.
  const askedFor = useRef<number | undefined>(undefined);
  useEffect(() => {
    mounted.current = true;
    // A new controller per mount: StrictMode runs this twice, and the aborted signal of the
    // first run would drop every later location request and "Start hier".
    const stop = new AbortController();
    locateStop.current = stop;
    return () => {
      mounted.current = false;
      stop.abort();
      otherStop.current?.abort();
    };
  }, []);
  // Avoid big roads in the router request (on by default).
  const avoidBigRoads = settings.routeAvoidBigRoads !== false;
  // A walking training uses body weight for the rucksack on your own climbing pace. Memoised per
  // training, logs or settings because pace estimates scan all logs. The saved choice "Minder
  // hoogtemeters" of this session is read and followed.
  const asks = useAscentAsks();
  const askOn = settings.routeAscentAsk !== false;
  const ascentChoice = askOn && !walk ? askFor(asks ?? {}, sessionId, date, todayISO()) : undefined;
  const lowered = loweredAscent(ascentChoice);
  // A race is as long as its goal says.
  const raceKm = raceKmOn(trainingGoals, date);
  const trainingTarget = useMemo(
    () => {
      const base = walk ?? routeTarget({ template, date, program, logs: sessionLogs, testPace: pacesFromLogs(sessionLogs, judgmentOptions(settings, allTemplates)).paces?.easy, bodyKg: loadBodyKg(settings), ...(modalityKey ? { modalityKey } : {}), runOver: settings.routeRunOver, raceKm, ...(lowered !== undefined ? { loweredAscentM: lowered } : {}) });
      // A running training gets its limit from routeTarget; a planned walk keeps its own.
      // "Rondje" adds the length tolerance and doubled share, for running and walking.
      return { ...base, ...(settings.routeLoopBand !== undefined ? { loopBand: settings.routeLoopBand } : {}), ...(settings.routeLoopRepeat !== undefined ? { loopRepeat: settings.routeLoopRepeat } : {}) };
    },
    // plannedSessions: the fixed length of a row is read through a register that follows them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [walk, template, date, program, sessionLogs, plannedSessions, settings, allTemplates, modalityKey, lowered, raceKm],
  );
  // The first loop follows the training: out and back for repeats on a slope, otherwise the
  // setting.
  const first = firstLoopStyle(trainingTarget, settings.routeStyle);

  useEffect(() => {
    let alive = true;
    // If storage hangs, the question simply appears after a few seconds.
    void withTimeout(hasRouteConsent(), CONSENT_LIMIT_MS).catch(() => false).then((ok) => {
      if (alive) setConsent(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  // The place chosen earlier for this session is restored on opening, before searching.
  const rememberOn = !!sessionId && settings.rememberStartPlace !== false;
  // A tap before storage answered wins: nothing is restored.
  const touched = useRef(false);
  useEffect(() => {
    let alive = true;
    const home = withTimeout(getRouteStartPoint(), CONSENT_LIMIT_MS).then((p) => p ?? null, () => 'unread' as const);
    const back = rememberOn
      ? withTimeout(Promise.all([readStartPlaceChoices(), readPlaceStore()]), CONSENT_LIMIT_MS).then(
        ([map, read]) => startAgain(choiceFor(map, sessionId, date, todayISO()), read.ok ? read.places : undefined),
        () => undefined,
      )
      : Promise.resolve(undefined);
    void Promise.all([home, back]).then(([p, again]) => {
      if (!alive) return;
      if (again === 'home') { if (!touched.current) setStartPicked('home'); } else if (again && !touched.current) setStartPlace({ key: again.placeId ?? 'other', name: again.name, point: again.point, ...(again.found ? { found: again.found, saveId: makeId('place') } : {}) });
      // Slow or broken storage means "Thuis" is unknown, not absent: the line says so, "Maak dit Thuis" is hidden.
      setSaved(p);
    });
    return () => {
      alive = false;
    };
    // Once, on opening; a later choice already lives in this hook.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Remembers or clears the place of this training. A failed save just means the loop starts as
  // before next time.
  function remember(choice: RememberedStart | undefined) {
    touched.current = true;
    if (!rememberOn || !sessionId) return;
    void saveStartPlaceChoice(sessionId, choice ? { ...choice, date } : undefined);
  }

  useEffect(() => {
    let alive = true;
    void withTimeout(readPlaceStore(), CONSENT_LIMIT_MS).then((read) => {
      if (!alive || !read.ok) return;
      setPlaces(read.places.filter((p) => !p.home));
      setHomeKept((now) => now ?? read.places.find((p) => p.home));
    }, () => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const mode = resolveRouteStart(settings.routeStart);
  // Someone who consented before there was a start choice gets the question once more, or the
  // loop would silently stay approximate and never start from the door.
  const asked = consent === true && settings.routeStart !== undefined;
  const homePlace = saved ? homeFromStartPoint(saved, todayISO(), undefined, homeKept && metersBetween(homeKept, saved) < 1 ? homeKept.address : undefined) : undefined;
  const allPlaces = homePlace ? [homePlace, ...places] : places;
  // Your position of this attempt, or why it failed.
  const hereFound = here?.attempt === attempt ? here.found : undefined;
  const plan = stored === undefined ? undefined : planStart({ mode, home: saved, homeUnread, picked: startPicked, tap: mapStart, place: startPlace?.point, found: hereFound });
  const chipKey = startPlace?.key ?? plan?.chip ?? (mode === 'exact' && saved ? 'home' : 'here');
  const chips = startChoices(mode, allPlaces, undefined, chipKey, startPlace?.key === 'other' ? startPlace.name : undefined).chips;
  // What the start plan means: whether to search, the question when position failed, the line,
  // and whether finding your position is a step.
  const start = startView(plan);
  const hereMode = start.hereMode;
  const planKind = plan?.kind;
  const locatingHere = planKind === 'locate';
  const exactPoint = plan && 'point' in plan ? plan.point : undefined;
  // Without a town in the settings the start you chose is the place, rounded as every start is: who picks "Werk" has a place.
  const place = settings.homeLocation ?? (exactPoint ? roundStart(exactPoint) : undefined);
  const lat = place?.lat;
  const lon = place?.lon;
  const exactLat = exactPoint?.lat;
  const exactLon = exactPoint?.lon;
  // Hills around your current position to about 100 m; around "Thuis" or a tapped point at that
  // point.
  const terrainAt = plan?.kind === 'here' ? roundHere(plan.point) : undefined;
  const terrainLat = terrainAt?.lat;
  const terrainLon = terrainAt?.lon;
  // Your position failed: ask instead of searching, never fall back to "Thuis" silently.
  const ready = start.ready;
  // A chosen other place shows its name in the fixed line under the chips, not in a line that
  // would jump.
  const startLine = plan?.kind === 'place' && startPlace ? routeWayText.start.at(startPlace.name) : start.line;
  // The length of a run on time to 100 m, so a search is not repeated for a second per kilometre.
  const timeKey = trainingTarget.run?.flatKm?.toFixed(1) ?? '';
  // Adjustment belongs to this start point and training.
  const adjustBase = `${lat}|${lon}|${exactLat}|${exactLon}|${trainingTarget.distanceKm}|${trainingTarget.ascentM}|${timeKey}`;
  // A tap holds in the search where you tapped. After Langer, Korter or other terrain a run on time only keeps the kind you
  // like (useShownPlans.ts); another start, training or a new search drops it.
  const tapBase = `${attempt}|${adjustBase}`;
  const adjust = currentAdjust(searchState, adjustBase);
  const adjusted = adjustKey(adjust);
  const chosen = tap && { style: tap.style, here: tap.base === tapBase && tap.adjusted === adjusted };
  // A pending adjustment for another start point or attempt is dropped.
  if (pendingStale(searchState, adjustBase, attempt)) dispatch({ type: 'drop' });
  // The whole target, including duration and climb demand, because the planner sentences read
  // them. Stable by content with every field, so equal targets from new logs never abort a
  // running search.
  const trainingSig = JSON.stringify(trainingTarget);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableTraining = useMemo(() => trainingTarget, [trainingSig]);
  const target: RouteTarget = useMemo(() => searchTarget(stableTraining, adjust.deltaKm), [stableTraining, adjust.deltaKm]);
  const { ascentM } = target;
  const avoid = adjust.avoid;

  // Closing also stops a running location request.
  useEffect(() => {
    if (closing) locateStop.current.abort();
  }, [closing]);
  // Closing also stops a running "Andere route" search.
  useEffect(() => {
    if (closing || !enabled) otherStop.current?.abort();
  }, [closing, enabled]);

  useEffect(() => {
    if (closing || !enabled || !asked || !locateNow(planKind, askedFor.current, attempt)) return;
    askedFor.current = attempt;
    const closed = locateStop.current.signal;
    // One location request with the same 50 m limit as "Thuis", saving nothing. A chip tap does
    // not abort it: the answer stays for this attempt, so returning to "Waar je nu bent" asks no
    // second time.
    void locateStartHere({ persist: false, signal: closed }).then((result) => {
      // Only for the attempt that asked: a late answer of an old attempt never overwrites the
      // new one.
      if (!closed.aborted && mounted.current && locateAnswerCounts(askedFor.current, attempt)) setHere({ attempt, found: result });
    });
  }, [closing, enabled, asked, planKind, attempt]);

  // One search per place, training and attempt; until the answer for this key is in, the panel
  // searches. "Simpel" with a priority returns both; which shows first follows the setting or
  // your tap.
  const advisedPriority = resolveLoopPriority(settings.routeLoopPriority, trainingTarget);
  const driveLimit = driveLimitMinutes(resolveDriveLimit(settings.routeDriveMinutes));
  const lengthFactor = ascentLengthFor(settings.routeAscentLength, !walk && !!template && !walkKind(template));
  const ascentLean = resolveAscentLean(settings.routeAscentLean);
  const [priorityPick, setPriorityPick] = useState<LoopPriority | undefined>();
  const priority = priorityPick ?? advisedPriority;
  const { hillKind, takeHill } = useHillKind();
  const keyBase = `${attempt}|${lat}|${lon}|${exactLat}|${exactLon}|${terrainLat}|${terrainLon}|${trainingTarget.distanceKm}|${ascentM}|${timeKey}|${advisedPriority}|${driveLimit ?? 'free'}|${lengthFactor}|${ascentLean}`;
  const key = searchKey(keyBase, adjust);
  const answer: RouteSearch | 'busy' = answerFor(searchState, key);
  const searchNeeded = needsSearch(searchState, key);
  // The current key, so a late answer does not count.
  const keyNow = useRef(key);
  useEffect(() => {
    keyNow.current = key;
  });

  // While Langer or Korter searches, the loop on the screen sets the bar for what may show.
  const stepping = searchState.pending?.key === key ? searchState.pending : undefined;
  const from = stepping?.from;
  const dir = stepping?.action === 'longer' || stepping?.action === 'shorter' ? stepping.action : undefined;
  const accept = from && dir && isTimedRun(from.target) ? (p: RouteProposal) => stepFits(dir, from, p) : undefined;

  const running = useSearchRun({
    may: maySearch({ closing, enabled, asked, ready, searchNeeded, hasPlace: lat !== undefined && lon !== undefined }),
    key, keyNow, dispatch, attempt, choice: `${startPicked}|${startPlace?.key}|${mapStart?.lat}|${mapStart?.lon}`, lat, lon, exactLat, exactLon, terrainLat, terrainLon, target, named: tap?.style ?? first,
    held: heldKey === key || !!chosen?.here || stepped === tapBase || variant?.key === key || isAdjusted(adjust),
    question: JSON.stringify([target, advisedPriority, driveLimit ?? 'free', lengthFactor, ascentLean, avoidBigRoads, adjusted]),
    options: { loop: { priority: advisedPriority, maxLengthFactor: lengthFactor, ascentLean, ...(driveLimit !== undefined ? { driveLimitMin: driveLimit } : {}) }, avoidBigRoads, ...(avoid.length > 0 ? { avoid } : {}), hillKind, ownKind: !!tap, ...(accept ? { accept } : {}) },
  });
  // The first loop stands in for the answer until the search is done.
  const search: RouteSearch | 'busy' = answer === 'busy' && running.plans ? { kind: 'plans', plans: running.plans } : answer;
  const more = answer === 'busy' && !!running.plans;

  const { startOnMap, pickStart, choosePlace, keepPlace, keepPoint, makeHome } = startActions({ locateStop, mounted, setStartPlace, setMapStart, setStartPicked, setAttempt, setPlaces, setSaved, setHomeKept, remember, places, allPlaces, startPlace, hereFound, mode });


  async function choose(next: RouteStartMode) {
    try {
      await withTimeout(grantRouteConsent(), CONSENT_LIMIT_MS);
      await withTimeout(updateSettings({ routeStart: next }), CONSENT_LIMIT_MS);
    } catch {
      // Not saved: the choice does not apply and the panel searches approximately.
    }
    if (mounted.current) setConsent(true);
  }

  const [sender] = useState(routeSender);

  const stage = routeSheetStage({
    // Who taps "Vanaf hier" needs no town: the phone is asked where you are.
    hasPlace: (lat !== undefined && lon !== undefined) || (startPicked === 'here' && mode !== 'approx'),
    consent,
    asked,
    savedKnown: saved !== undefined,
    ask: start.ask !== undefined,
    search,
  });

  const { order, searchedPlans, rawPlans, loopWind, orient, plans, sources, heightFromTiles, heightPairs, okStyles, picked, pickedOutcome, mapRoutes, pickedRoute, pieces } = useShownPlans({ first, search, priority, target, template, sessionLogs, date, exactPoint, lat, lon, settings, weather, searchKeyNow: key, adjust, variant, chosen, ascentLean, hillKind });

  const startAdjust = (next: LoopAdjust, action: AdjustAction, from?: AdjustedFrom) => dispatch({ type: 'adjust', base: adjustBase, attempt, keyBase, next, action, style: picked, ...(from ? { from } : {}) });
  const setAdjustFail = (line: string) => dispatch({ type: 'failLine', line, key });
  // Another loop on the screen: a line about the loop before it no longer holds.
  const showOther = (next: ShownVariant | undefined) => {
    setVariant(next);
    setAdjustFail('');
  };
  const reverse = () => {
    if (!picked) return;
    // With an "Andere route" variant, "Andere kant op" reverses that one, so there is one loop on
    // the map.
    if (variant?.key === key && variant.style === picked) showOther({ ...variant, proposal: renotedProposal(reverseLoop(variant.proposal), target, rawPlans?.found) });
    else dispatch({ type: 'reverse', base: adjustBase, style: picked });
  };
  const stepLength = (dir: 'longer' | 'shorter') => {
    setStepped(tapBase);
    // A walk and a fixed distance step along the lengths and take what is found; only a run on time is judged on the
    // loop on the screen.
    if (!isTimedRun(trainingTarget)) {
      const next = stepDistance(trainingTarget.distanceKm, adjust.deltaKm, dir, trainingTarget.plannedWalk === true);
      return next.ok ? startAdjust({ ...adjust, deltaKm: next.deltaKm }, dir) : setAdjustFail(next.line);
    }
    if (!pickedOutcome?.ok || !rawPlans) return;
    const shown = pickedOutcome.proposal;
    // The first loop of this search, only when you look at something else.
    const aside = okStyles[0] !== picked || (variant?.key === key && variant.style === picked);
    const lead = aside ? rawPlans[okStyles[0]] : undefined;
    const next = loopStep({ training: trainingTarget, deltaKm: adjust.deltaKm, dir, shown, lead: lead?.ok ? lead.proposal : undefined });
    if (next.kind === 'line') return setAdjustFail(next.line);
    if (next.kind === 'lead') {
      setVariant(undefined);
      if (chosen?.here) setTap(undefined);
      setAdjustFail('');
      return;
    }
    const to = { ...adjust, deltaKm: next.deltaKm };
    // Back at a length where you once tapped or took another loop: that no longer decides, the step does.
    if (variant && variant.key === searchKey(keyBase, to)) setVariant(undefined);
    if (tap && !chosen?.here && tap.adjusted === adjustKey(to)) setTap({ ...tap, adjusted: undefined });
    startAdjust(to, dir, { sizeM: loopSize(shown, trainingTarget), trainingM: askedSize(trainingTarget), target: searchTarget(trainingTarget, next.deltaKm), named: chosen?.style ?? (rawPlans.hill ? 'simple' : first), lean: ascentLean, priority });
  };
  const avoidStretch = (piece: LoopPiece) => {
    const start = pickedRoute?.points[0];
    if (!start) return;
    const next = avoidPiece(piece, start, adjust.avoid);
    if (!next.ok) return setAdjustFail(next.line);
    startAdjust({ ...adjust, avoid: [...adjust.avoid, next.area] }, 'avoid');
  };
  const resetAdjust = () => {
    // "Terug naar het voorstel" is also back to climbing or distance as advised.
    setPriorityPick(undefined);
    setStepped(undefined);
    setVariant(undefined);
    setOtherFail(undefined);
    dispatch({ type: 'reset', base: adjustBase });
  };

  // "Andersom" costs no calls; every other choice is one search with the same sources and time
  // limit.
  const otherStyle: RouteStyle | undefined = !more && picked === 'adventure' && pickedOutcome?.ok ? picked : undefined;
  function pickOther(choice: OtherLoopChoice, via?: RoutePoint) {
    if (!otherStyle || !pickedOutcome?.ok || lat === undefined || lon === undefined) return;
    const previous = pickedOutcome.proposal;
    setOtherFail(undefined);
    if (choice === 'reverse') {
      showOther({ key, style: otherStyle, proposal: renotedProposal(reverseLoop(previous), target, rawPlans?.found) });
      return;
    }
    otherStop.current?.abort();
    const stop = new AbortController();
    otherStop.current = stop;
    const forKey = key;
    const had = seen.current.key === key ? seen.current.lines : [];
    seen.current = { key, lines: [...had, previous.points] };
    setOtherBusy(forKey);
    const terrainPoint = terrainLat !== undefined && terrainLon !== undefined ? { lat: terrainLat, lon: terrainLon } : undefined;
    void findOtherLoop({ lat, lon }, target, choice, previous, { signal: stop.signal, terrainAt: terrainPoint, avoidBigRoads, seen: had, ...(via ? { via } : {}), ...(avoid.length > 0 ? { avoid } : {}) }, exactLat !== undefined && exactLon !== undefined ? { lat: exactLat, lon: exactLon } : undefined).then((result) => {
      if (stop.signal.aborted || !mounted.current) return;
      setOtherBusy(undefined);
      // A loop from an older search (longer, another place) does not count.
      if (keyNow.current !== forKey) return;
      if (result.ok) showOther({ key: forKey, style: otherStyle, proposal: choice === 'via' ? result.proposal : orient(result.proposal), ...(result.note ? { note: result.note } : {}), ...(choice === 'via' ? { via: true as const } : {}) });
      else setOtherFail({ key: forKey, line: result.line, choice, ...(result.final ? { final: true as const } : {}) });
    });
  }

  const mapStartPoint = pickedRoute?.points[0] ?? exactPoint ?? (lat !== undefined && lon !== undefined ? roundStart({ lat, lon }) : undefined);

  // Extra climbing: a slope, stair or treadmill from the list, from your position and not the
  // foot of the hill.
  const yourPlace = exactPoint ?? (lat !== undefined && lon !== undefined ? roundStart({ lat, lon }) : undefined);
  const okProposals = plans ? okStyles.flatMap((s) => { const o = plans[s]; return o.ok ? [o.proposal] : []; }) : [];
  // A route over the hill gives the climb that fits in the time, so nothing is asked or added beside it.
  const plusFor = (preferId?: string) => plans && !plans.hill && !more && yourPlace && guide.status !== 'loading'
    ? outdoorPlus({ outdoor: [...okProposals].sort((x, y) => y.ascentM - x.ascentM)[0], target: trainingTarget, from: yourPlace, spots: guide.spots, spotsIncomplete: guide.status === 'failed', driveLimitMin: driveLimit, ...(preferId ? { preferId } : {}) })
    : undefined;
  const plusRow = plusFor();
  const linked = <T extends object>(row: T) => ({ ...row, href: template ? spotsPageFor(template.id) : '/plekken' });
  const plus = plusRow ? linked(plusRow) : undefined;
  const plusAt = (spotId: string) => { const row = plusFor(spotId); return row ? linked(row) : undefined; };
  // A proposal for less climb when the loops do not meet the demand.
  const bestAscentM = !more && okProposals.length > 0 ? Math.max(...okProposals.map((p) => p.ascentM)) : undefined;
  // The flat version asks no climb, so there is nothing to lower.
  const ascentView = plans && !more && sessionId && !isFlatWay(modalityKey)
    ? ascentAsk({ target: trainingTarget, bestAscentM, found: rawPlans?.found, plus: plusRow, ask: ascentChoice, enabled: askOn, overHill: !!plans.hill })
    : undefined;
  const ascent = ascentView && sessionId
    ? {
      view: ascentView,
      accept: () => { if (ascentView.kind === 'offer') void saveAscentAsk(sessionId, { date, lowered: { from: ascentView.from, to: ascentView.to } }); },
      later: () => { if (ascentView.kind === 'offer') void saveAscentAsk(sessionId, declineAscent(date, ascentView.from)); },
      undo: () => void saveAscentAsk(sessionId, undefined),
    }
    : undefined;
  const choiceRows = loopChoiceRows(searchedPlans, trainingTarget, advisedPriority, priority);
  const { showMapRetry, mapRetry } = useMapRetry({ searchKeyNow: key, lat, lon, exactLat, exactLon, terrainLat, terrainLon, mounted, setAttempt, plans, okStyles, target });
  const need = template ? placeNeed(template, trainingTarget) : undefined;
  const nearby: NearbyAsk | undefined = need && need.kind !== 'none' && lat !== undefined && lon !== undefined && showHillsNearby(settings.overviews)
    ? { lat, lon, radiusKm: placeReachKm(need), needsClimb: need.kind === 'ascent', relief: settings.adventureRelief !== false, exclude: [...(guide.own ?? []).map((x) => x.name), ...allPlaces.map((x) => x.name)] }
    : undefined;

  // Only left when you did something with the loop you see: then the better one is offered, never put there.
  const better = !more && search !== 'busy' && search.kind === 'plans' ? search.plans.better : undefined;
  const takeIt = better && (better.proposal ?? picked !== better.style) ? () => {
    setTap(better.proposal ? undefined : { base: tapBase, adjusted, style: better.style });
    if (variant?.style === better.style) setVariant(undefined);
    dispatch({ type: 'take', key });
  } : undefined;

  return {
    stage,
    ...(template ? { templateId: template.id } : {}),
    more,
    ...(takeIt ? { takeBetter: takeIt } : {}),
    ...(running.swapped ? { swapped: true } : {}),
    hold: () => setHeldKey(key),
    ...((stage === 'searching' || more) && running.sketch ? { sketch: running.sketch } : {}),
    locating: locatingHere,
    lat,
    lon,
    target,
    startLine,
    startChips: chips,
    startChip: chipKey,
    savedStarts: savedStartChips(allPlaces),
    savedPlaces: allPlaces,
    placeStart: startPlace && !mapStart ? { name: startPlace.name, point: startPlace.point } : undefined,
    ...(startPlace && !mapStart ? { chosenStart: { name: startPlace.name } } : startPicked === 'home' && saved ? { chosenStart: { name: allPlaces.find((p) => p.home)?.name ?? routeWayText.panel.home } } : startPicked === 'here' ? { chosenStart: {} } : {}),
    homePoint: saved ?? undefined,
    pickStart,
    choosePlace,
    keepName: startPlace?.found && !mapStart ? startPlace.name : undefined,
    keepPlace: startPlace?.found && !mapStart ? keepPlace : undefined,
    mePoint: hereFound?.ok ? hereFound.point : undefined,
    hasHome: !!saved,
    // "Thuis" not read: no "Bewaar als plek", or "Maak dit Thuis" could move an existing one.
    makeHome: homeUnread ? undefined : makeHome,
    // With "Thuis" unread a new place could double it.
    keepPoint: homeUnread ? undefined : keepPoint,
    tapPoint: mapStart,
    choose,
    agree: () => choose(mode),
    order: more ? okStyles : order,
    plans,
    okStyles,
    picked,
    pickedOutcome,
    ...(stepped === tapBase && picked ? { chosenByYou: picked } : tap?.base === tapBase ? { chosenByYou: tap.style } : {}),
    setChosen: (style) => {
      setTap(style && { base: tapBase, adjusted, style });
      // Back to the advice, which looks at the loop of the training and not at a shortened one.
      if (!style && stepped === tapBase) resetAdjust();
      else if (searchState.failLine) setAdjustFail('');
    },
    mapRoutes,
    mapStartPoint,
    searchAt: yourPlace,
    base: resolveMapBase(settings.routeMapBase),
    photo: resolveMapPhoto(settings.routeMapPhoto),
    setPhoto: (v) => void updateSettings({ routeMapPhoto: v }).catch(() => undefined),
    hereMode,
    noMap: noMapKey === key,
    markNoMap: () => setNoMapKey(key),
    startOnMap,
    steps: searchSteps(hereMode),
    currentStep: locatingHere ? 'locate' : running.step ?? 'terrain',
    limitLine: searchLimitLine(hereMode ? START_LOCATE_LIMIT_MS : undefined, PROPOSAL_LIMIT_MS),
    limitMs: (hereMode && hereFound === undefined ? START_LOCATE_LIMIT_MS : 0) + PROPOSAL_LIMIT_MS,
    // Per search of yours (attempt, chip, tapped point), not per step or fallback, so finding
    // your position does not restart the bar.
    searchKey: `${attempt}|${startPicked}|${startPlace?.key}|${startPlace?.point.lat}|${startPlace?.point.lon}|${mapStart?.lat}|${mapStart?.lon}|${adjustKey(adjust)}`,
    foundLines: plans && !more ? searchLines(plans, target) : [],
    // With a missing map the line on top already says so; only an old map is mentioned here.
    mapLine: plans && !more && !showMapRetry ? mapAgeLine(plans) : '',
    sources,
    heightFromTiles,
    heightPairs,
    nearby,
    parts: routeSheetParts(stage, plans ? { anyOk: okStyles.length > 0, anyFailed: !more && order.some((s) => { const o = plans[s]; return !o.ok && !o.unstepped; }), mapMissing: showMapRetry, priority: choiceRows.length > 0, ascent: !!ascent, plus: !!plus } : undefined),
    retry: () => setAttempt((n) => n + 1),
    ask: start.ask,
    askCenter: start.ask ? askMapCenter({ rough: hereFound && !hereFound.ok ? hereFound.rough : undefined, home: saved, town: lat !== undefined && lon !== undefined ? { lat, lon } : undefined }) : undefined,
    retryHere: () => {
      setMapStart(undefined);
      setStartPlace(undefined);
      remember(undefined);
      setStartPicked('here');
      setAttempt((n) => n + 1);
    },
    failLine: search !== 'busy' && search.kind !== 'plans' ? searchFailLine(search.kind, running.step, !isOffline() || (!!yourPlace && phoneCovers([yourPlace]))) : '',
    sender,
    trainingTarget,
    adjust,
    adjustLine: isAdjusted(adjust) ? adjustSummary(adjust, trainingTarget, picked) : '',
    adjustFail: failLineFor(searchState, key),
    canReverse: !!pickedOutcome?.ok && canReverse(pickedOutcome.proposal),
    reverse,
    stepLength,
    avoidStretch,
    resetAdjust,
    pieces,
    other: {
      available: otherStyle !== undefined,
      startKind: planKind,
      windLine: otherStyle && pickedOutcome?.ok ? windLine(pickedOutcome.proposal, loopWind) : '',
      busy: otherBusy === key,
      failLine: otherFail?.key === key ? otherFail.line : '',
      note: variant?.key === key && variant.style === picked ? variant.note ?? '' : '',
      pick: pickOther,
      retry: otherFail?.key === key && !otherFail.final && otherFail.choice !== 'via' ? () => pickOther(otherFail.choice) : undefined,
      choosing: viaChoosingKey === key,
      beginVia: () => setViaChoosingKey(key),
      cancelVia: () => setViaChoosingKey(undefined),
      applyVia: (point) => {
        setViaChoosingKey(undefined);
        pickOther('via', point);
      },
      viaActive: variant?.key === key && variant.style === picked && variant.via === true,
      clearVia: () => showOther(undefined),
    },
    hillChoice: {
      rows: hillChoiceRows(plans, hillKind),
      pick: (kind) => { setAdjustFail(''); takeHill(kind); setTap({ base: tapBase, adjusted, style: 'simple' }); },
    },
    loopChoice: { rows: choiceRows, pick: (next) => { setAdjustFail(''); setPriorityPick(next); } },
    plus,
    plusAt,
    ...(ascent ? { ascent } : {}),
    ...(bestAscentM !== undefined ? { bestAscentM } : {}),
    ...(ascentChoice ? { ascentChoice } : {}),
    mapRetry: more ? undefined : mapRetry,
  };
}

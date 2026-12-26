// The screen before a run outside: it renders what `briefing()` says and plans nothing. The search for
// a loop is the control of the sheet "Route" (`useRouteSearch`), so "Groter" shows the same loop. It
// starts on opening (today and tomorrow, by the setting) or after a tap, and stops on leaving
// "Buiten" or closing the screen.

import { walkHrFromSettings } from '../../../engine/body/walkHeartRate';
import { Fragment, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import type { Program } from '../../../models/program';
import { useAppData } from '../../../state/AppDataContext';
import { briefing, footerNow, placeTransition } from '../../../engine/today/briefing/briefing';
import { BRIEFING_TEXT } from '../../../engine/today/briefing/briefingText';
import type { BriefingRow } from '../../../engine/today/briefing/briefingModel';
import { isSportEnabled } from '../../../engine/history/sports';
import { resolveEffectiveFullDuration } from '../../../engine/planning/substitutions';
import { buildWorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import { treadmillCard } from '../../../engine/history/treadmillCard';
import { TreadmillCardView } from '../../history/TreadmillCardView';
import { isFlatWay, modalitySport } from '../../../data/modalities';
import { footerRoom } from '../../../engine/route/routeSheet';
import { guideDayLabel } from '../../../data/trainingGuide';
import { useTrainingGuide } from '../../../state/useTrainingGuide';
import { useChosenPlace } from './useChosenPlace';
import { watchManualFor } from '../../../engine/integrations/watchWorkout';
import { todayISO } from '../../../utils/dates';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Portal } from '../../core/Portal';
import { breakable } from '../../../utils/breakable';
import { SkyBand } from '../../core/SkyBand';
import { StatusStrip } from '../../core/StatusStrip';
import { Card, Eyebrow, InfoButton, PrimaryButton, SheetGrip, ZoneBar } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { Icon } from '../../core/icons';
import { SheetHeader } from '../../core/SheetHeader';
import { TodaySheet } from '../yourDay/TodaySheet';
import { TrainingGuideSheet } from '../TrainingGuideSheet';
import { spotsPageFor } from '../../../engine/route/trainingSpots';
import { HillsNearbyLine } from '../../route/HillsNearbyLine';
import { WatchSheet } from '../../integrations/WatchSheet';
import { watchText } from '../../../text/watch';
import { useWatchSheet } from '../../integrations/useWatchSheet';
import { useBriefingInput } from '../useBriefingView';
import { usePlaceWeather } from '../../weather/usePlaceWeather';
import { useTestReadiness } from '../../running/useTestReadiness';
import { ShortTestBlock } from '../../running/ShortTestBlock';
import { useShortTestManual } from '../../running/useShortTestManual';
import { shortTestRunMinutes } from '../../../engine/running/shortTest';
import { testReadyLine } from '../../../engine/running/testReadiness';
import { TEST_TEMPLATE_ID } from '../../../engine/running/raceBlock';
import { briefingWeather, placeWeatherTarget, savedRouteWeatherPlace } from '../../../engine/weather/placeWeather';
import { weatherPageLink } from '../../../engine/weather/weatherPageLink';
import type { BriefingOrigin } from '../../../engine/today/briefingReturn';
import { markBriefingReturn } from '../../../utils/briefingReturn';
import { showPlaceWeather } from '../../../engine/settings/overviewSettings';
import { useMotionMode } from '../../core/motion';
import { RoutePanelView, type RouteAdviceUi } from '../../route/RoutePanel';
import { RouteStartScreen } from '../../route/start/RouteStartScreen';
import { PlaceAdviceLine, WhyAdviceSheet } from '../../route/PlaceAdviceLine';
import { LongerForDriveBlock, LongerKeptLine } from '../../route/LongerForDriveBlock';
import { longerForDriveOffer, longerForDriveText } from '../../../engine/route/longerForDrive';
import { savedRouteMismatch } from '../../../engine/running/flatVersion';
import { FlatSaved, FlatVersion } from '../../route/FlatVersion';
import { AnotherChoiceSheet } from '../../planning/AnotherChoiceSheet';
import { usePlaceAdvice } from '../../route/usePlaceAdvice';
import {
  ADVICE_TEXT,
  adviceLineView,
  adviceNote,
  adviceSpot,
  advisedPlaceKey,
  nearbyAllowed,
  ownLoop,
  showsIndoorNote,
  showsLoop,
  showsPlanning,
  usableAdvice,
} from '../../../engine/route/placeAdviceUi';
import { defaultPlace, placeIsOutdoor } from '../../../engine/route/trainingPlace';
import { startWays } from '../../../engine/route/startWays';
import { routeCues } from '../../../integrations/routeCues';
import { openGuidedRun } from '../../../state/guidedRun';
import { guideText } from '../../../text/guide';
import { routeStartText } from '../../../text/routeStart';
import type { SettingsPageId } from '../../../data/settingsLayout';
import { jumpRoute } from '../../settings/jump';
import { ZonesSheet } from '../yourDay/ZonesSheet';
import { ZONE_GUIDE_TEXT } from '../../../engine/body/zoneGuide';
import { useRouteSearch } from '../../route/search/useRouteSearch';
import type { RouteSearchModel } from '../../route/search/routeSearchModel';
import { IntervalProfile, KeyNumbers, StepList } from '../../history/duration/DurationParts';
import { ChevronGlyph, CheckGlyph } from '../yourDay/glyphs';
import { StopSignals } from '../SessionHeader';
import { ZONE_SENTENCE } from '../yourDay/zone';
import { KeptRoute } from './KeptRoute';
import { SavedRouteChoice } from '../../route/SavedRouteChoice';
import { usePlaceStore } from '../../route/usePlaceStore';
import { chooseSavedRoute, keepRouteAtPlace } from '../../../storage/route/places';
import { keptLine, sessionRouteFromSaved } from '../../../engine/route/placeRoutes';
import { makeId } from '../../../utils/id';
import { withTimeout } from '../../../utils/withTimeout';
import { useSessionRoutes } from '../../../state/useSessionRoutes';
import { routeOfSession, ROUTE_STYLE_NAME, sessionRouteFrom, SAVED_ROUTE_TEXT } from '../../../engine/route/sessionRoute';
import { removeSessionRoute, saveSessionRoute } from '../../../storage/route/sessionRoutes';
import { useSendRoute } from './useSendRoute';
import { useHeight } from './useHeight';
import { MapPlace } from './MapPlace';
import { createMapShare } from '../../route/mapShare';
import { FuelDetail, StretchDetail } from './BriefingDetails';

// Keeping the route at the place may take this long at most; after that it stays only with the training.
const PLACE_KEEP_LIMIT_MS = 3000;

export function TrainingBriefing({
  template,
  session,
  date,
  program,
  onClose,
  onManual,
  onLeave,
  origin,
}: {
  template: SessionTemplate;
  session?: PlannedSession;
  date: string;
  program: Program | null;
  onClose: () => void;
  // "Zelf invullen": the screen with the form. When absent, the button is not there.
  onManual?: () => void;
  // Closes the layers below this screen (the sheet in Week) before a row goes to a page.
  onLeave?: () => void;
  // The layer that opened this Briefing, so that coming back from a page ends here again.
  origin?: BriefingOrigin;
}) {
  const { settings, plannedSessions, sessionLogs } = useAppData();
  const readiness = useTestReadiness(template.id === TEST_TEMPLATE_ID && settings.testReadyLine !== false);
  const readyLine = readiness ? testReadyLine(readiness) : undefined;
  const navigate = useNavigate();
  const { pathname, key: entry } = useLocation();
  const motion = useMotionMode();
  const { closing, requestClose } = useSheetClose(onClose);
  const today = todayISO();

  // The stored choice for this one planned training; the engine decides whether it is valid.
  const chosenPlace = useChosenPlace(session, date);
  const { stored, back: backToAdvice } = chosenPlace;

  const guide = useTrainingGuide(template.id);
  // The plan as it goes to the watch; the steps on the screen follow the chosen way (`plan` below).
  const workout = buildWorkoutPlan(template, date, program);
  // The easy run with the short test gets the steps of the test, by the same rule as what is sent to the watch.
  const shortManual = useShortTestManual(template, session);
  const input = useBriefingInput({ template, session, date, program, storedPlace: stored });
  // With the weather of home; the start place is known only after the route control below.
  const homeView = briefing(input);

  // Only outside with a route; "Liever niet" stops the search.
  const [tapped, setTapped] = useState(false);
  const [declined, setDeclined] = useState(false);
  const routeMap = homeView?.map.kind === 'route' ? homeView.map : undefined;
  // With a route already chosen for this training nothing is searched, until "Andere route".
  const sessionRoutes = useSessionRoutes();
  const saved = session && routeMap ? routeOfSession(session, sessionRoutes, plannedSessions) : undefined;
  const [changing, setChanging] = useState(false);
  const [saveState, setSaveState] = useState<'busy' | 'failed' | undefined>();
  const showSaved = !!saved && !changing;
  const searchOn = !!routeMap && !declined && !showSaved && (routeMap.search === 'open' || tapped || changing);
  const searched = useRouteSearch({ template, date, closing, enabled: searchOn, sessionId: session?.id, modalityKey: homeView?.place });
  // The row as stored now: after "Akkoord" on a longer training the open Briefing follows the new length.
  const liveSession = session ? (plannedSessions.find((p) => p.id === session.id) ?? session) : undefined;
  const minutes = liveSession?.plannedMinutes ?? resolveEffectiveFullDuration(template, date, program);
  // A way you chose yourself that is not the default. Then the line does not follow the advice.
  const choosable = homeView?.places.filter((p) => !p.locked && (p.key === homeView.place || isSportEnabled(modalitySport(p.key), settings.enabledSports))) ?? [];
  // Advice to stay home without an indoor way to choose would be a dead end, so then there is no advice. A place of
  // your own with a fitting route can become the advice.
  const placeStore = usePlaceStore(!!routeMap);
  const found = usableAdvice(usePlaceAdvice({ template, session: liveSession, date, minutes, modalityKey: homeView?.place, model: searched, on: searchOn && !!routeMap, ...(placeStore ? { routes: placeStore.routes } : {}) }), choosable.map((p) => p.key));
  const myLoop = ownLoop(found, searched.chosenByYou, searched.picked);
  const advice = myLoop ? undefined : found;
  // With advice for home or a place that fits, the sheet follows the advice and lists no places nearby.
  const model = nearbyAllowed(advice) || !searched.nearby ? searched : { ...searched, nearby: undefined };
  // The stored route at the advised place, when it can serve as the route of this training.
  const adviceRoute = advice?.kind === 'advice' && advice.spot?.routeId && session ? placeStore?.routes.find((r) => r.id === advice.spot?.routeId && !!sessionRouteFromSaved(r, session.id, today)) : undefined;
  // What happened at the place after keeping the route, in one line.
  const [placeNote, setPlaceNote] = useState<string | undefined>();
  const [accepted, setAccepted] = useState(false);
  // The line belongs to this one training: another training in the same sheet starts without it.
  const [noteFor, setNoteFor] = useState(session?.id);
  if (noteFor !== session?.id) {
    setNoteFor(session?.id);
    setPlaceNote(undefined);
  }
  // Every way you chose that is not the advice, including the default outside when the advice is home.
  const advisedKey = advisedPlaceKey(advice, defaultPlace(template)) ?? defaultPlace(template);
  const ownKey = typeof stored === 'string' && choosable.length > 1 && stored !== advisedKey && choosable.some((p) => p.key === stored) ? stored : undefined;
  const adviceLine = adviceLineView(advice, ownKey ? { label: choosable.find((p) => p.key === ownKey)?.label ?? ownKey } : myLoop ? { label: ROUTE_STYLE_NAME[myLoop] } : undefined);
  const showLoop = showsLoop(advice, !!ownKey);
  // Only when the drive factor stopped the trip and you did not choose yourself.
  const longer = !ownKey ? longerForDriveOffer({ advice, session: liveSession, minutes, today, logs: sessionLogs, setting: settings.routeLongerForDrive, driveFactor: settings.routeDriveFactor, declined: settings.routeLongerDeclined }) : undefined;
  // The offer goes away after "Liever niet"; the line with "Begrepen" stays as long as the Briefing is open.
  const [keptLonger, setKeptLonger] = useState<number | undefined>();
  const longerBlock = keptLonger !== undefined ? <LongerKeptLine minutes={keptLonger} /> : longer && advice ? <LongerForDriveBlock key={longer.id} offer={longer} advice={advice} onKept={setKeptLonger} /> : undefined;
  // With advice for home and no choice of your own, the map, the place line, the watch and the main button follow the
  // indoor way.
  const advisedIndoor = !ownKey && advice?.kind === 'advice' && advice.state === 'home' ? advice.indoor?.mainKey : undefined;
  const shownStored = advisedIndoor ?? stored;
  const shownInput = advisedIndoor ? { ...input, storedPlace: advisedIndoor } : input;
  const shownHome = advisedIndoor ? briefing(shownInput) : homeView;
  const watchManual = shortManual ?? watchManualFor(template, workout, shownStored, settings.watchPlaceWorkout, walkHrFromSettings(settings));
  const watchView = useWatchSheet({ template, garmin: watchManual, session, hasZonesNote: !!guide?.watchZones, place: shownHome?.place });

  // The weather of the chosen place, only with a route on the map and a place more than 10 km from home. A stored
  // route uses the weather where it starts.
  const weatherFrom = showSaved && saved ? savedRouteWeatherPlace(saved.points, placeStore?.places ?? []) : model.placeStart;
  const weatherTarget = placeWeatherTarget({ on: showPlaceWeather(settings.overviews) && !!routeMap && !declined && !advisedIndoor, place: weatherFrom, home: model.homePoint, weatherHome: settings.homeLocation });
  // While asking where the loop starts, the weather row says that it is the weather of home.
  const placeWeather = briefingWeather(weatherTarget, usePlaceWeather(weatherTarget), input.forecast, searchOn && model.stage === 'ask');
  const view = placeWeather.place ? briefing({ ...shownInput, forecast: placeWeather.forecast, weatherPlace: placeWeather.place }) : shownHome;

  // The map of this screen and of the route screen over it is one and the same.
  const [mapShare] = useState(createMapShare);
  const [sheet, setSheet] = useState<'info' | 'watch' | 'steps' | 'zones' | 'fuel' | 'stretch' | 'route' | 'routeAll' | 'why' | 'another' | undefined>();
  // A sheet opened from the route screen closes back to it, not to the Briefing.
  const [sheetBack, setSheetBack] = useState<'route' | 'routeAll'>();
  // Back on the route screen from a sheet over it: it stands there, it does not grow again.
  const [again, setAgain] = useState(false);
  const openRoute = () => { setAgain(false); setSheet('route'); };
  const openOver = (next: 'why' | 'another') => { setAgain(true); setSheetBack(sheet === 'route' || sheet === 'routeAll' ? sheet : undefined); setSheet(next); };
  const send = useSendRoute(model, date);
  const [footerRef, footerHeight] = useHeight<HTMLDivElement>();

  if (!view) return null;

  // Closing the screen leaves you with what is kept: a search for another route ends with it.
  function closeRoute() {
    setSheet((now) => (now === 'route' ? undefined : now));
    setChanging(false);
    setSaveState(undefined);
  }

  function choosePlace(key: string) {
    // Choosing the advice is not a choice of your own: the advice applies again.
    if (key === advisedKey) backToAdvice();
    else chosenPlace.choose(key);
  }

  function otherRoute() {
    setDeclined(false);
    setChanging(true);
    setPlaceNote(undefined);
  }

  // To a page: first close all layers, then navigate.
  function toPage(to: string, state?: unknown) {
    // Coming back from the page opens this Briefing again on the page below.
    if (origin) markBriefingReturn({ origin, templateId: template.id, date, sessionId: session?.id, path: pathname, entry });
    onLeave?.();
    requestClose();
    navigate(to, state === undefined ? undefined : { state });
  }

  function openRow(row: BriefingRow) {
    if (!row.opens) return;
    // The chosen place goes along, so that the weather page shows the same weather as this row.
    if (row.id === 'weather') toPage('/weer', weatherPageLink(weatherTarget, template.id, date, minutes));
    else if (row.id === 'watch') { if (watchView.hasWatchSheet) setSheet('watch'); }
    // A page as well, so all layers close first.
    else if (row.id === 'spots') toPage(spotsPageFor(template.id));
    else setSheet(row.id);
  }


  // A place from the advice is already in the line and in "Anders kiezen"; the row with places and the line about the
  // area would put a second place beside it.
  const spotNamed = advice?.kind === 'advice' && advice.state !== 'home' && !!advice.spot;
  const rows = spotNamed ? view.rows.filter((r) => r.id !== 'spots') : view.rows;
  const note = adviceNote(advice);
  // The default way is indoors and you did not choose: without a loop outside there is no advice, so the quiet
  // sentence. A done training gets no planning sentences: the default place says nothing about what you did.
  const resultMode = !showsPlanning(view.state.kind);
  const indoorNote = showsIndoorNote({ resultMode, own: !!ownKey, advised: !!advice || !!adviceLine, savedShown: showSaved, routeMap: view.map.kind === 'route', placeOutdoor: placeIsOutdoor(template.id, view.place), outdoorChoice: choosable.some((p) => placeIsOutdoor(template.id, p.key)), ascentM: model.trainingTarget.ascentM });
  const due = date <= today;
  const manual = due ? onManual : undefined;
  const picked = model.picked && model.pickedOutcome?.ok ? { style: model.picked, proposal: model.pickedOutcome.proposal } : undefined;
  const routeReady = view.footer.kind === 'route' && (showSaved || (!!picked && searchOn && showLoop));
  async function keepLoop(onSaved?: () => void) {
    if (!session || !picked) return;
    setSaveState('busy');
    const ok = await saveSessionRoute(session, sessionRouteFrom(session.id, picked.proposal, today));
    setSaveState(ok ? undefined : 'failed');
    if (!ok) return;
    setChanging(false);
    onSaved?.();
    // Also at the place where it starts. When that fails the route is still with the training, and the line stays
    // away.
    if (settings.routeAtPlace === false) return setPlaceNote(undefined);
    const kept = await withTimeout(keepRouteAtPlace({ proposal: picked.proposal, today, choice: { date, plannedSessionId: session.id }, newId: makeId('route') }), PLACE_KEEP_LIMIT_MS).catch(() => undefined);
    setPlaceNote(keptLine(kept));
  }
  async function chooseAdviceRoute() {
    if (!session || !adviceRoute) return;
    const route = sessionRouteFromSaved(adviceRoute, session.id, today);
    if (!route) return;
    setSaveState('busy');
    const ok = await saveSessionRoute(session, route);
    setSaveState(ok ? undefined : 'failed');
    if (!ok) return;
    setChanging(false);
    setPlaceNote(undefined);
    // Silent on an error: the route is with the training, and only "Gelopen op" on the places page misses this one.
    void withTimeout(chooseSavedRoute(adviceRoute.id, { date, plannedSessionId: session.id }), PLACE_KEEP_LIMIT_MS).catch(() => undefined);
  }
  const places = choosable;
  const proposalBlock = resultMode ? undefined : longerBlock ?? <FlatVersion template={template} sessionId={session?.id} date={date} minutes={minutes} ownKey={ownKey} advice={advice} model={model} onRevealed={accepted ? () => setAccepted(false) : undefined} onAccept={(way) => { setAccepted(true); choosePlace(way); }} onUndo={backToAdvice} />;
  // The one button at the bottom: the route when the loop is there, otherwise filling in by hand, otherwise no bar.
  const footerKind = footerNow(view.footer, routeReady, !!manual);
  const sendable = showSaved && saved ? { style: saved.style, proposal: saved } : picked;
  // Only with more than one way, or a loop with things to adjust.
  const canAnother = !resultMode && (places.length > 1 || (!!routeMap && (showSaved || (!!picked && searchOn && showLoop))));
  const canKeep = !showSaved && !!session && !!routeMap && !!picked && searchOn && showLoop;
  // In the Android app running the route is the main button and the watch the icon beside it; elsewhere sharing is.
  const cues = routeCues();
  const canRun = !!sendable && cues !== null && cues !== 'missing' && sendable.proposal.points.length >= 2;
  // The bar at the bottom runs the route, so the button under the map would be the same one twice.
  const runInBar = canRun && footerKind === 'route';
  const shareLabel = model.sender ? watchText.route.label : 'GPX downloaden';
  const footer = footerKind === 'route' && sendable
    ? canRun
      ? (
        <div className="flex items-stretch gap-2">
          <PrimaryButton onClick={() => openGuidedRun(sendable.proposal.points)}>{guideText.open}</PrimaryButton>
          <button type="button" aria-label={shareLabel} title={shareLabel} disabled={send.busy} onClick={() => void send.go(sendable.style, sendable.proposal, false)} className="flex min-h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border disabled:opacity-40" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}><Icon name="horloge" size={20} /></button>
        </div>
      )
      : <PrimaryButton disabled={send.busy} onClick={() => void send.go(sendable.style, sendable.proposal, false)}>{shareLabel}</PrimaryButton>
    : footerKind === 'manual' && manual
      ? <PrimaryButton onClick={manual}><span className="inline-flex items-center justify-center gap-2"><CheckGlyph size={18} />{BRIEFING_TEXT.doneButton}</span></PrimaryButton>
      : null;
  const { head, heart } = view;
  // The steps as the chosen way names them; the watch sheet keeps the plan itself.
  const plan = heart.plan ?? workout;
  const treadmill = resultMode ? undefined : treadmillCard(workout, view.place, template.name);
  // The other ways to do this training, for the row in the start screen. Choosing one outdoors also starts the search.
  const ways = { ...startWays({ places, chosen: view.place, advised: advisedPlaceKey(advice, defaultPlace(template)) }), onPick: (key: string) => { choosePlace(key); if (placeIsOutdoor(template.id, key)) { setDeclined(false); setTapped(true); } } };
  // The route that is kept with this training, for the start screen: also while another one is looked for.
  const kept = saved && session ? {
    route: saved,
    changing,
    onOther: otherRoute,
    onStay: () => { setChanging(false); setSaveState(undefined); },
    onRemove: () => { setPlaceNote(undefined); return removeSessionRoute(session); },
  } : undefined;
  // One line opens the screen where you choose. With a route to look for, opening it starts the search: a map that
  // waits for a search that never starts is a dead end. A kept route stays, and the screen then only chooses the way.
  const openWhere = () => {
    if (routeMap && !showSaved) { setDeclined(false); setTapped(true); }
    openRoute();
  };

  return (
    <Portal>
      <div className={`fixed inset-0 z-50 overflow-y-auto ${closing ? 'animate-fade-out' : 'animate-fade-in'}`} style={{ background: 'var(--color-bg)' }} data-bar-layer="">
        <StatusStrip />
        {/* With the fixed button at the bottom the page scrolls until the last line is fully above it. */}
        <div className={`mx-auto max-w-md px-4 ${footer ? '' : 'pb-12'}`} style={footer ? { paddingBottom: footerRoom(footerHeight) } : undefined}>
          <SkyBand variant="low" gear={false}>
            <div className="flex items-start gap-2">
              <button type="button" onClick={requestClose} aria-label="Terug" className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
                <Icon name="terug" size={24} />
              </button>
              <div className="min-w-0 flex-1 pt-1">
                <Eyebrow>{head.eyebrow}</Eyebrow>
                <div className="flex items-start justify-between gap-2">
                  <h1 className="min-w-0 break-words font-display text-3xl leading-tight" style={{ color: 'var(--color-ink)' }}>{breakable(template.name)}</h1>
                  {guide && <div className="mt-1 shrink-0" data-sheet-from=""><InfoButton label="Waarom deze training" onClick={() => setSheet('info')} /></div>}
                </div>
                {head.purpose && <p className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{head.purpose}</p>}
                <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{head.dayLine}</p>
              </div>
            </div>
          </SkyBand>

          <div className="flex flex-col gap-3">
            {/* The only place with the zone and the talk test. */}
            <Card className="mt-1 flex flex-col gap-5" role="group" aria-label={heart.label ?? BRIEFING_TEXT.run}>
              <KeyNumbers facts={heart.facts} />
              {heart.paceNote && <p className="-mt-3 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{heart.paceNote}</p>}
              {heart.steps && plan ? (
                <button type="button" data-sheet-from="" onClick={() => setSheet('steps')} aria-label="De stappen van deze training" className="-m-2 rounded-xl p-2 text-left">
                  <IntervalProfile plan={plan} />
                  <span className="mt-1 flex min-h-[44px] items-center gap-1 text-sm font-medium" style={{ color: 'var(--color-ink-dim)' }}>De stappen<Icon name="verder" size={16} /></span>
                </button>
              ) : null}
              {heart.steps && plan && treadmill && <TreadmillCardView card={treadmill} flat />}
              {heart.result ? (
                // After the training the bar is the result, each zone as wide as the time in it.
                <button type="button" data-sheet-from="" onClick={() => setSheet('zones')} aria-label={`${ZONE_GUIDE_TEXT.open}. ${BRIEFING_TEXT.result} ${heart.result.line}`} className="-m-2 flex items-center gap-2 rounded-xl p-2 text-left">
                  <div className="flex min-w-0 flex-1 flex-col gap-3">
                    <ZoneBar share={heart.result.seconds} label={heart.result.line} grow />
                    <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
                      <span className="font-semibold">{BRIEFING_TEXT.result}</span> {heart.result.line}
                    </p>
                  </div>
                  <span aria-hidden="true" className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={20} /></span>
                </button>
              ) : heart.steps && plan ? null : heart.zone ? (
                // The bar and its sentence are one tap target. The heart rate is in the sentence, because the pace is
                // already a key number. The arrow is dim: the button at the bottom is the mint.
                <button type="button" data-sheet-from="" onClick={() => setSheet('zones')} aria-label={`${ZONE_GUIDE_TEXT.open}. Zone ${heart.zone}${heart.zones?.todayBpm ? `, ${heart.zones.todayBpm}` : ''}`} className="-m-2 flex items-center gap-2 rounded-xl p-2 text-left">
                  <div className="flex min-w-0 flex-1 flex-col gap-3">
                    <ZoneBar active={heart.zone} label={`Zone ${heart.zone}`} grow />
                    <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
                      <span className="font-semibold">Zone {heart.zone}{heart.zones?.todayBpm ? `, ${heart.zones.todayBpm}` : ''}.</span> {ZONE_SENTENCE[heart.zone]}
                    </p>
                  </div>
                  <span aria-hidden="true" className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={20} /></span>
                </button>
              ) : null}
              {heart.tomorrow && <p className="-mt-2 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{heart.tomorrow}</p>}
            </Card>

            {/* Only for running. */}
            <ShortTestBlock session={session} minutes={shortTestRunMinutes(session, workout)} place={view.place} />

            {/* The place of the map appears or goes away with another choice, with a short transition in "Vol". */}
            <div key={view.map.kind} style={{ animation: placeTransition(motion) }}>
              {note && !adviceLine && view.map.kind === 'route' && !showSaved && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>}
              {showSaved && saved && session ? (
                <>
                  <FlatSaved template={template} chosen={isFlatWay(view.place)} mismatch={savedRouteMismatch(saved, isFlatWay(view.place), routeMap?.target.ascentM ?? 0)} onUndo={backToAdvice} onOther={() => { otherRoute(); openRoute(); }} />
                  <KeptRoute route={saved} target={routeMap?.target} base={model.base} photo={model.photo} onOpen={openWhere} share={mapShare} noRun={runInBar} />
                  {placeNote && <p role="status" className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{placeNote}</p>}
                </>
              ) : (
                <MapPlace view={view} model={model} searchOn={searchOn} declined={declined} onTap={() => { setDeclined(false); setTapped(true); }} onDecline={() => setDeclined(true)} onBigger={openRoute} onPlace={() => toPage('/weer')} date={date} noRun={runInBar} share={mapShare} advice={{ line: adviceLine, onWhy: () => openOver('why'), showLoop, covered: !!adviceLine?.coversGoal, proposal: proposalBlock }} />
              )}
              {canAnother && <TextButton tone="dim" icon="verder" data-sheet-from="" onClick={openWhere}>{routeStartText.openWhere}</TextButton>}
              {/* Without a loop (indoors chosen) only the line that says you chose it yourself. */}
              {!resultMode && view.map.kind !== 'route' && adviceLine && <PlaceAdviceLine view={adviceLine} onWhy={() => openOver('why')} />}
              {chosenPlace.failLine && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{chosenPlace.failLine}</p>}
              {indoorNote && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{ADVICE_TEXT.indoorDefault}</p>}
              {view.placeLine && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{view.placeLine}</p>}
              {/* After the words about the indoor way, so that those do not read as a comment on the offer. */}
              {view.map.kind !== 'route' && adviceLine && proposalBlock}
              {/* One tap chooses it for this training, without a search. */}
              {!resultMode && adviceRoute && !showSaved && <SavedRouteChoice route={adviceRoute} disabled={saveState === 'busy'} onChoose={() => void chooseAdviceRoute()} />}
              {saveState === 'failed' && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }} data-keep-route="">{SAVED_ROUTE_TEXT.saveFailed}</p>}
            </div>

            {rows.length > 0 && <BriefingRows rows={rows} onOpen={openRow} />}

            {/* Only outside, with the question about OpenStreetMap. */}
            {view.hills && !spotNamed && <HillsNearbyLine template={template} date={date} />}

            {/* The stop rules are always in full on the screen; amber is only the dot before the eyebrow. */}
            {view.stopSignals.length > 0 && (
              <div className="mt-2">
                <span className="flex items-center gap-2">
                  <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />
                  <Eyebrow tone="var(--color-ink-dim)">{BRIEFING_TEXT.stop}</Eyebrow>
                </span>
                <StopSignals signals={view.stopSignals} quiet />
              </div>
            )}
            <div className="flex flex-col items-start">
              {view.state.kind !== 'watch' && view.state.line && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{view.state.line}</p>}
              {/* Only on a test day, and only when something is missing. */}
              {readyLine && <p className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-row="klaar-voor-test">{readyLine}</p>}
              {/* With a watch that ticks off, or without one when the button at the bottom is the route. */}
              {view.state.kind === 'watch' && manual && <TextButton tone="dim" onClick={manual}>{view.state.manualLabel}</TextButton>}
              {view.state.kind === 'manual' && manual && footerKind === 'route' && <TextButton tone="dim" onClick={manual}>{BRIEFING_TEXT.manual}</TextButton>}
            </div>
          </div>
        </div>

        {footer && (
          <div className="fixed inset-x-0 bottom-0 z-10 border-t" ref={footerRef} data-briefing-bar="" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}>
            <div className="mx-auto max-w-md px-4 pt-3" style={{ paddingBottom: 'calc(var(--edge-bottom) + 12px)' }}>
              {footerKind === 'route' && send.line && (
                <p role="status" className="mb-2 text-xs leading-snug" style={{ color: send.line.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{send.line.text}</p>
              )}
              {footer}
            </div>
          </div>
        )}
      </div>

      {sheet === 'info' && guide && (
        <TrainingGuideSheet title={template.name} guide={guide} template={template} dateIso={date} dayLabel={guideDayLabel(template, date)} onClose={() => setSheet(undefined)} />
      )}
      {sheet === 'watch' && watchView.hasWatchSheet && (
        <WatchSheet view={watchView} template={template} session={session} garmin={watchManual} dayLabel={guideDayLabel(template, date)} onClose={() => setSheet(undefined)} onLeave={() => { onLeave?.(); requestClose(); }} />
      )}
      {sheet === 'steps' && plan && (
        <TodaySheet eyebrow={template.name} title="Zo doe je het" onClose={() => setSheet(undefined)}>
          <StepList plan={plan} />
        </TodaySheet>
      )}
      {sheet === 'zones' && heart.zones && (
        <ZonesSheet eyebrow={template.name} guide={heart.zones} onSettings={() => { const r = jumpRoute('lichaam', { jumpTo: 'hartslag' }); toPage(r.to, r.state); }} onClose={() => setSheet(undefined)} />
      )}
      {sheet === 'fuel' && (
        <TodaySheet eyebrow={BRIEFING_TEXT.fuelSheet} title={template.name} onClose={() => setSheet(undefined)}>
          <FuelDetail template={template} date={date} minutes={minutes} outdoor={view.map.kind !== 'place'} forecast={placeWeather.forecast} />
        </TodaySheet>
      )}
      {sheet === 'stretch' && (
        <TodaySheet eyebrow={template.name} title={BRIEFING_TEXT.stretch} onClose={() => setSheet(undefined)}>
          <StretchDetail template={template} />
        </TodaySheet>
      )}
      {(sheet === 'route' || sheet === 'routeAll') && (() => {
        // Where the advice puts the start: a place it names, or where you are when it says stay or the training asks no hill.
        const advisedStart = advice?.kind === 'advice' ? (advice.state !== 'home' && advice.spot ? advice.spot.point : 'origin' as const) : advice?.kind === 'none' && (advice.cause === 'fits' || advice.cause === 'flat') ? 'origin' as const : undefined;
        // Indoors the screen shows what you do there in place of the map.
        const programme = (
          <div className="flex flex-col gap-3 pt-2">
            {plan && <IntervalProfile plan={plan} />}
            {treadmill && <TreadmillCardView card={treadmill} flat />}
          </div>
        );
        const routeAdvice: RouteAdviceUi = { line: adviceLine ? <PlaceAdviceLine view={adviceLine} onWhy={() => openOver('why')} /> : undefined, covered: !!adviceLine?.coversGoal, onAnother: () => openOver('another') };
        return sheet === 'route'
          ? <RouteStartScreen share={mapShare} again={again} template={template} model={model} date={date} onClose={closeRoute} onDecline={() => setDeclined(true)} advice={routeAdvice} allOptions={() => { setAgain(true); setSheet('routeAll'); }} {...(advisedStart ? { advisedSpot: advisedStart } : {})} ways={{ ...ways, programme }} {...(kept ? { kept } : {})} {...(canKeep ? { keep: { busy: saveState === 'busy', failed: saveState === 'failed', onKeep: () => void keepLoop(() => setSheet((now) => (now === 'route' ? undefined : now))) } } : {})} />
          : <BigRouteSheet template={template} model={model} date={date} onClose={() => setSheet('route')} onDecline={() => setDeclined(true)} advice={routeAdvice} />;
      })()}
      {sheet === 'why' && adviceLine && (
        <WhyAdviceSheet eyebrow={template.name} view={adviceLine} {...(longer && advice ? { longer: longerForDriveText(longer, advice).why } : {})} onSettings={(page, row) => { const r = jumpRoute(page as SettingsPageId, { jumpTo: row }); toPage(r.to, r.state); }} onClose={() => setSheet(sheetBack)} />
      )}
      {sheet === 'another' && (
        <AnotherChoiceSheet
          template={template}
          model={model}
          places={places}
          chosenPlace={view.place}
          advisedPlace={advisedPlaceKey(advice, defaultPlace(template))}
          onPickPlace={choosePlace}
          spot={adviceSpot(advice)}
          deviates={!!ownKey || !!myLoop}
          onBack={() => { model.setChosen(undefined); backToAdvice(); }}
          startShown={!!routeMap && !showSaved && searchOn && showLoop && model.stage !== 'ask'}
          gpx={model.sender && sendable && searchOn && !showSaved ? { busy: send.busy, line: send.line?.text, onDownload: () => void send.go(sendable.style, sendable.proposal, true) } : undefined}
          onFull={() => setSheet('route')}
          onClose={() => setSheet(sheetBack)}
        />
      )}
    </Portal>
  );
}

// "Let op" is an amber dot before the fixed word, never an amber word.
function BriefingRows({ rows, onOpen }: { rows: BriefingRow[]; onOpen: (row: BriefingRow) => void }) {
  return (
    <ul className="overflow-hidden rounded-2xl border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      {rows.map((row) => {
        const inner = (
          <>
            <span className="flex w-[88px] shrink-0 items-center gap-2 text-sm" style={{ color: 'var(--color-ink-dim)' }}>
              {row.tone === 'warn' && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
              {row.label}
            </span>
            <span className="min-w-0 flex-1 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
              {/* The watch row holds two sentences: each wraps as a whole, never halfway into the next. */}
              {row.id === 'watch' ? row.line.split(/(?<=\.) /).map((s, i) => <Fragment key={s}>{i > 0 && ' '}<span className="inline-block">{s}</span></Fragment>) : row.line}
            </span>
            {row.opens && <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><ChevronGlyph /></span>}
          </>
        );
        const cls = 'flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left';
        return (
          <li key={row.id} className="border-t first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }} data-briefing-row={row.id}>
            {row.opens ? (
              <button type="button" onClick={() => onOpen(row)} data-sheet-from={row.id === 'weather' || row.id === 'spots' ? undefined : ''} aria-label={`${row.label}: ${row.line}${row.tone === 'warn' ? ', let op' : ''}`} className={cls}>{inner}</button>
            ) : (
              <div className={cls}>{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// The sheet behind "Groter", with the control of the Briefing.
function BigRouteSheet({ template, model, date, onClose, onDecline, advice }: { template: SessionTemplate; model: RouteSearchModel; date: string; onClose: () => void; onDecline: () => void; advice: RouteAdviceUi }) {
  const { closing, requestClose, sheetRef } = useSheetClose(() => {
    // Closing the sheet while choosing a point must not leave "Andere lus" half open.
    model.other.cancelVia();
    onClose();
  });
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex min-h-full flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),32px)]">
            <div className="-mt-2"><SheetHeader eyebrow={template.name} title="Route" onClose={requestClose} /></div>
            <RoutePanelView model={model} date={date} onDecline={() => { onDecline(); requestClose(); }} advice={advice} />
          </Card>
        </div>
      </div>
    </Portal>
  );
}

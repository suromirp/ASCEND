// The screen before a run or a walk: the map with the route fills it and the training lies over it as a panel you pull
// up. It renders what `briefing()` says and plans nothing. The search for a loop is that of the route screen
// (`useRouteSearch`), which a tap on the map opens. It starts on opening (today and tomorrow, by the setting) or after
// a tap, and stops on leaving "Buiten" or closing the screen.

import { walkHrFromSettings } from '../../../engine/body/walkHeartRate';
import { useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import type { Program } from '../../../models/program';
import { useAppData } from '../../../state/AppDataContext';
import { briefing, footerNow } from '../../../engine/today/briefing/briefing';
import { BRIEFING_TEXT } from '../../../engine/today/briefing/briefingText';
import { isSportEnabled } from '../../../engine/history/sports';
import { resolveEffectiveFullDuration } from '../../../engine/planning/substitutions';
import { buildWorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import { treadmillCard } from '../../../engine/history/treadmillCard';
import { TreadmillCardView } from '../../history/TreadmillCardView';
import { isFlatWay, modalitySport } from '../../../data/modalities';
import { guideDayLabel } from '../../../data/trainingGuide';
import { useTrainingGuide } from '../../../state/useTrainingGuide';
import { useChosenPlace } from './useChosenPlace';
import { watchManualFor } from '../../../engine/integrations/watchWorkout';
import { formatShortDayNL, todayISO } from '../../../utils/dates';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Portal } from '../../core/Portal';
import { breakable } from '../../../utils/breakable';
import { Eyebrow, InfoButton, PrimaryButton, SecondaryButton } from '../../core/ui';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { TextButton } from '../../core/TextButton';
import { Icon } from '../../core/icons';
import { StopSignals } from '../SessionHeader';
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
import { useShortTestBriefing } from '../../running/useShortTestBriefing';
import { TEST_PAIN } from '../../../data/sessionStyle';
import { useShortTestManual } from '../../running/useShortTestManual';
import { shortTestRunMinutes } from '../../../engine/running/shortTest';
import { testReadyLine } from '../../../engine/running/testReadiness';
import { TEST_TEMPLATE_ID } from '../../../engine/running/raceBlock';
import { briefingWeather, placeWeatherTarget, savedRouteWeatherPlace } from '../../../engine/weather/placeWeather';
import { weatherPageLink } from '../../../engine/weather/weatherPageLink';
import type { BriefingOrigin } from '../../../engine/today/briefingReturn';
import { markBriefingReturn } from '../../../utils/briefingReturn';
import { showPlaceWeather } from '../../../engine/settings/overviewSettings';
import { useHoldTap } from '../../route/useHoldTap';
import { RouteStartScreen } from '../../route/start/RouteStartScreen';
import { AwayLink } from '../../route/start/AwayLink';
import { useStartPlaces } from '../../route/start/useStartPlaces';
import { PlaceAdviceLine, WhyAdviceSheet } from '../../route/PlaceAdviceLine';
import { LongerForDriveBlock, LongerKeptLine } from '../../route/LongerForDriveBlock';
import { longerForDriveOffer, longerForDriveText } from '../../../engine/route/longerForDrive';
import { savedRouteMismatch } from '../../../engine/running/flatVersion';
import { FlatSaved, FlatVersion } from '../../route/FlatVersion';
import { usePlaceAdvice } from '../../route/usePlaceAdvice';
import { runningPain } from '../../../engine/route/placeAdvice';
import {
  ADVICE_TEXT,
  adviceLineView,
  adviceNote,
  advisedPlaceKey,
  nearbyAllowed,
  ownLoop,
  showsIndoorNote,
  showsLoop,
  showsPlanning,
  usableAdvice,
} from '../../../engine/route/placeAdviceUi';
import { defaultPlace, placeIsOutdoor } from '../../../engine/route/trainingPlace';
import { startWays, switchWays } from '../../../engine/route/startWays';
import { routeCues } from '../../../integrations/routeCues';
import { openGuidedRun } from '../../../state/guidedRun';
import { TurnsAhead } from '../../route/guide/TurnsAhead';
import { RunFreeButton } from '../../route/guide/RunFreeButton';
import { guideText } from '../../../text/guide';
import { routeStartText } from '../../../text/routeStart';
import { routeWayText } from '../../../text/routeWay';
import type { SettingsPageId } from '../../../data/settingsLayout';
import { jumpRoute } from '../../settings/jump';
import { ZonesSheet } from '../yourDay/ZonesSheet';
import { useRouteSearch } from '../../route/search/useRouteSearch';
import { StepList } from '../../history/duration/DurationParts';
import { CheckGlyph } from '../yourDay/glyphs';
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
import type { BriefingRow } from '../../../engine/today/briefing/briefingModel';
import { panelFigures } from '../../../engine/today/briefing/briefingFigures';
import { briefingTiles } from '../../../engine/today/briefing/briefingTiles';
import { briefingText as text } from '../../../text/briefing';
import { MapPanel, type MapPanelHandle } from '../../route/MapPanel';
import { Facts } from '../../route/start/RouteBlock';
import { useWithoutRoute } from './useWithoutRoute';
import { HowSheet, WithoutRouteGround } from './WithoutRoute';
import { IndoorGround, MapGround, PlainGround, WeatherChips } from './BriefingGround';
import { EffortCard, FiguresRow, NoBar, PanelCard, StopTile, TileGrid } from './PanelParts';
import { RouteNotes } from './RouteNotes';
import { StartTile } from './StartTile';
import { IndoorHow, IndoorNumbers } from './IndoorProgramme';
import { createMapShare } from '../../route/mapShare';
import { FuelDetail, StretchDetail } from './BriefingDetails';

// Keeping the route at the place may take this long at most; after that it stays only with the training.
const PLACE_KEEP_LIMIT_MS = 3000;
const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const amber = { color: 'var(--color-warning)' };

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
  // Where you asked for a search yourself: on this screen, or by opening the map.
  const [tapped, setTapped] = useState<'here' | 'map' | undefined>();
  const [declined, setDeclined] = useState(false);
  const routeMap = homeView?.map.kind === 'route' ? homeView.map : undefined;
  // With a route already chosen for this training nothing is searched, until "Andere route".
  const sessionRoutes = useSessionRoutes();
  const saved = session && routeMap ? routeOfSession(session, sessionRoutes, plannedSessions) : undefined;
  const [changing, setChanging] = useState(false);
  const [saveState, setSaveState] = useState<'busy' | 'failed' | undefined>();
  const showSaved = !!saved && !changing;
  const [sheet, setSheet] = useState<'menu' | 'info' | 'watch' | 'steps' | 'zones' | 'fuel' | 'stretch' | 'route' | 'why' | 'how' | 'stop' | undefined>();
  // Your own way: no map and no search for this kind of training. A route you kept with this one training still stands.
  const ownWay = useWithoutRoute(template.id);
  // Not while you look for a route: looking leaves the stored choice alone, only taking a route ends it (`takeRoute`).
  const without = !!routeMap && ownWay.on && !saved && !tapped && !changing;
  const searchOn = !!routeMap && !without && !declined && !showSaved && (routeMap.search === 'open' || !!tapped || changing);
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
  // What the search does by itself under your finger: the programme indoors, a failure with "Opnieuw", the question about
  // the climb and a better route in place of the first. A tap that was already on its way was meant for what stood there.
  const failed = searchOn && (['ask', 'offline', 'timeout'].includes(searched.stage) || (searched.stage === 'plans' && searched.okStyles.length === 0));
  const brought = [advisedIndoor, failed, searched.ascent?.view.kind === 'offer'].join();
  const holdTap = useHoldTap(brought, !!searched.swapped);
  const shownStored = advisedIndoor ?? stored;
  const shownInput = advisedIndoor ? { ...input, storedPlace: advisedIndoor } : input;
  const shownHome = advisedIndoor ? briefing(shownInput) : homeView;
  const watchManual = shortManual ?? watchManualFor(template, workout, shownStored, settings.watchPlaceWorkout, walkHrFromSettings(settings));
  const watchView = useWatchSheet({ template, garmin: watchManual, session, hasZonesNote: !!guide?.watchZones, place: shownHome?.place });

  // The weather of the chosen place, only with a route on the map and a place more than 10 km from home. A stored
  // route uses the weather where it starts.
  const weatherFrom = showSaved && saved ? savedRouteWeatherPlace(saved.points, placeStore?.places ?? []) : model.placeStart;
  const weatherTarget = placeWeatherTarget({ on: showPlaceWeather(settings.overviews) && !!routeMap && !without && !declined && !advisedIndoor, place: weatherFrom, home: model.homePoint, weatherHome: settings.homeLocation });
  // While asking where the loop starts, the weather row says that it is the weather of home.
  const placeWeather = briefingWeather(weatherTarget, usePlaceWeather(weatherTarget), input.forecast, searchOn && model.stage === 'ask');
  const view = placeWeather.place ? briefing({ ...shownInput, forecast: placeWeather.forecast, weatherPlace: placeWeather.place }) : shownHome;

  // The map of this screen and of the route screen over it is one and the same.
  const [mapShare] = useState(createMapShare);
  // The panel goes down first, so the route screen grows out of the whole map.
  const openRoute = () => { panel?.rest(); setSheet('route'); };
  const send = useSendRoute(model, date);
  const [panel, setPanel] = useState<MapPanelHandle | null>(null);

  // Where the advice puts the start: a place it names, or where you are when it says stay or the training asks no hill.
  const advisedStart = advice?.kind === 'advice' ? (advice.state !== 'home' && advice.spot ? advice.spot.point : 'origin' as const) : advice?.kind === 'none' && (advice.cause === 'fits' || advice.cause === 'flat') ? 'origin' as const : undefined;
  // The same places as the start screen, so a place you travel to has the same main button here.
  const { away: wayThere, cards: startCards, pick: pickStart } = useStartPlaces(model, template.id, advisedStart);
  const shortTest = useShortTestBriefing(session, shortTestRunMinutes(session, workout), view?.place);
  if (!view) return null;

  // Closing the screen leaves you with what is kept: a search for another route ends with it.
  function closeRoute() {
    setSheet((now) => (now === 'route' ? undefined : now));
    setChanging(false);
    setSaveState(undefined);
    // What the map found stays in view here. Opened with nothing searched, or left indoors, you are back at your own way.
    if (tapped === 'map') setTapped(searchOn && !['first-question', 'reading', 'no-place'].includes(model.stage) ? 'here' : undefined);
  }

  // "Liever niet" to a search: with your own way as the choice you are back there.
  function decline() {
    setDeclined(true);
    if (ownWay.on) setTapped(undefined);
  }

  function goWithout() {
    ownWay.choose(true);
    setTapped(undefined);
    setChanging(false);
  }

  // You keep, run or send a route you looked for: from then on this kind of training has a route again.
  function takeRoute() {
    if (!showSaved) ownWay.choose(false);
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
  // With the advice to stay in, the map makes place for the programme indoors.
  const outside = !!routeMap && view.map.kind === 'route' && !resultMode;
  const byRoute = outside && !without;
  const ownRound = outside && without;
  const due = date <= today;
  const manual = due ? onManual : undefined;
  const picked = model.picked && model.pickedOutcome?.ok ? { style: model.picked, proposal: model.pickedOutcome.proposal } : undefined;
  const routeReady = view.footer.kind === 'route' && (showSaved || (!!picked && searchOn && showLoop));
  async function keepLoop(onSaved?: () => void) {
    if (!session || !picked) return;
    model.hold?.();
    setSaveState('busy');
    const ok = await saveSessionRoute(session, sessionRouteFrom(session.id, picked.proposal, today));
    setSaveState(ok ? undefined : 'failed');
    if (!ok) return;
    takeRoute();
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
    takeRoute();
    setChanging(false);
    setPlaceNote(undefined);
    // Silent on an error: the route is with the training, and only "Gelopen op" on the places page misses this one.
    void withTimeout(chooseSavedRoute(adviceRoute.id, { date, plannedSessionId: session.id }), PLACE_KEEP_LIMIT_MS).catch(() => undefined);
  }
  const places = choosable;
  const proposalBlock = resultMode ? undefined : longerBlock ?? <FlatVersion template={template} sessionId={session?.id} date={date} minutes={minutes} ownKey={ownKey} advice={advice} model={model} onRevealed={accepted ? () => setAccepted(false) : undefined} onAccept={(way) => { setAccepted(true); choosePlace(way); }} onUndo={backToAdvice} onOther={openRoute} />;
  // The one button at the bottom: the route when the loop is there, otherwise filling in by hand, otherwise no bar.
  const footerKind = footerNow(view.footer, routeReady, !!manual);
  const sendable = showSaved && saved ? { style: saved.style, proposal: saved } : picked;
  // Only with more than one way, or a loop with things to adjust.
  const canAnother = !resultMode && (places.length > 1 || (!!routeMap && (showSaved || (!!picked && searchOn && showLoop))));
  const canKeep = !showSaved && !!session && !!routeMap && !!picked && searchOn && showLoop;
  // In the Android app running the route is the main button and the watch the icon beside it; elsewhere sharing is.
  const cues = routeCues();
  const canRun = !!sendable && cues !== null && cues !== 'missing' && sendable.proposal.points.length >= 2;
  // A place you travel to has its way there as the main button, as on the start screen.
  const away = showSaved ? undefined : wayThere;
  const shareLabel = model.sender ? watchText.route.label : routeStartText.gpx;
  const shareRoute = () => { if (sendable) { model.hold?.(); void send.go(sendable.style, sendable.proposal, false, takeRoute); } };
  const runRoute = () => { if (sendable) { model.hold?.(); takeRoute(); openGuidedRun(sendable.proposal.points, template.id, session?.id); } };
  // Without a watch that ticks off you do it yourself, also beside the route.
  const byHand = view.state.kind === 'manual' ? manual : undefined;
  const doneLabel = <span className="inline-flex items-center justify-center gap-2 whitespace-nowrap"><CheckGlyph size={18} />{BRIEFING_TEXT.doneButton}</span>;
  const doneBeside = byHand && <span className="flex shrink-0"><SecondaryButton tall tone="ink" onClick={byHand}>{doneLabel}</SecondaryButton></span>;
  // With "Gedaan" in the bar, sending the route is behind the three dots, or it would be three buttons on a small phone.
  const shareInBar = !byHand && canRun !== !!away;
  const watchIcon = shareInBar && <button type="button" aria-label={shareLabel} title={shareLabel} disabled={send.busy} onClick={shareRoute} className="flex min-h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border disabled:opacity-40" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}><Icon name="horloge" size={20} /></button>;
  // At the place itself you want to run it: that is the icon then, and sending is behind the three dots.
  const runIcon = !byHand && !!away && canRun && sendable && <button type="button" aria-label={guideText.open} title={guideText.open} onClick={runRoute} className="flex min-h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}><Icon name="lopen" size={20} /></button>;
  const routeButton = away ? <AwayLink away={away} />
    : canRun && sendable ? <PrimaryButton fullWidth={false} onClick={runRoute}>{guideText.open}</PrimaryButton>
    : <PrimaryButton fullWidth={false} disabled={send.busy} onClick={shareRoute}>{shareLabel}</PrimaryButton>;
  // While a route can still come the button is there with its final word and "Gedaan" is quiet, so nothing jumps under the thumb.
  const searching = byRoute && searchOn && view.footer.kind === 'route' && model.stage === 'searching';
  // Without a loop "Gedaan" keeps its place too, so it never lands where your thumb aimed at the route.
  const noLoop = byRoute && searchOn && view.footer.kind === 'route' && !!byHand && model.stage !== 'first-question';
  const footer: ReactNode = footerKind === 'route' && sendable ? <>{canRun && <TurnsAhead points={sendable.proposal.points} search={model} />}{routeButton}{runIcon}{watchIcon}{doneBeside}</>
    : searching || noLoop ? <><PrimaryButton fullWidth={false} disabled>{cues !== null && cues !== 'missing' ? guideText.open : shareLabel}</PrimaryButton>{doneBeside}</>
    : footerKind === 'manual' && manual ? byRoute ? <SecondaryButton tall tone="ink" onClick={manual}>{doneLabel}</SecondaryButton> : ownRound ? <RunFreeButton templateId={template.id} sessionId={session?.id} beside={<span className="flex shrink-0"><SecondaryButton tall tone="ink" onClick={manual}>{doneLabel}</SecondaryButton></span>} otherwise={<PrimaryButton onClick={manual}>{doneLabel}</PrimaryButton>} /> : <PrimaryButton onClick={manual}>{doneLabel}</PrimaryButton>
    : null;
  const { head, heart } = view;
  // The steps as the chosen way names them; the watch sheet keeps the plan itself.
  const plan = heart.plan ?? workout;
  const treadmill = resultMode ? undefined : treadmillCard(workout, view.place, template.name);
  // The other ways to do this training, for the row in the start screen. Choosing one outdoors also starts the search.
  const ways = { ...startWays({ places, chosen: view.place, advised: advisedPlaceKey(advice, defaultPlace(template)) }), onPick: (key: string) => {
    // The way the advice named is the way back to it: a loop you tapped is forgotten too.
    if (key === advisedPlaceKey(found, defaultPlace(template))) { model.setChosen(undefined); backToAdvice(); } else choosePlace(key); if (placeIsOutdoor(template.id, key)) {
      setDeclined(false);
      // Only the map screen needs a search for it: on this screen your own way comes back with the way outdoors.
      if (sheet === 'route' || !ownWay.on) setTapped((now) => now ?? (sheet === 'route' ? 'map' : 'here'));
    } } };
  // The route that is kept with this training, for the start screen: also while another one is looked for.
  const kept = saved && session ? {
    route: saved,
    changing,
    onOther: otherRoute,
    onStay: () => { setChanging(false); setSaveState(undefined); },
    onRemove: () => { setPlaceNote(undefined); if (ownWay.on) { setTapped(undefined); setChanging(false); } return removeSessionRoute(session); },
  } : undefined;
  // One line opens the screen where you choose. With a route to look for, opening it starts the search: a map that
  // waits for a search that never starts is a dead end. A kept route stays, and the screen then only chooses the way.
  const openWhere = () => {
    if (routeMap && !showSaved) { setDeclined(false); setTapped((now) => now ?? 'map'); }
    openRoute();
  };
  // One tap back to a route; it starts where the last search did.
  const search = () => { setDeclined(false); setTapped('here'); };

  const figures = panelFigures(heart.facts);
  // A card that says where its pace comes from does not say it twice; the distance stands in the sheet with all zones.
  const cardNote = heart.aim ? undefined : heart.paceNote;
  // With the blocks in the panel they do not stand above it as well.
  const stepsShown = heart.steps && !!plan;
  const showRoute = showSaved ? saved : searchOn && showLoop && !searching ? picked?.proposal : undefined;
  const indoor = view.map.kind === 'place' && !resultMode;
  const weatherRow = rows.find((r) => r.id === 'weather');
  const weather = weatherRow && !indoor && <WeatherChips row={weatherRow} outside={view.outside} onOpen={() => openRow(weatherRow)} />;
  const toStop = () => setSheet('stop');
  // A run with the short test at the start keeps the sign of pain in view, as every test does.
  const testStops = shortTest?.kind === 'brief' ? [TEST_PAIN] : [];
  const stops = [...testStops, ...view.stopSignals];
  const hasStop = stops.length > 0;
  // The place where the route starts, once there is a search; before that the way to choose how you go.
  const startName = showSaved ? text.changeRoute : searchOn ? startCards.find((c) => c.chosen)?.name ?? model.placeStart?.name : undefined;
  const startChip = byRoute && !(searchOn && model.stage === 'first-question' && !model.chosenStart) ? startName ?? routeStartText.openWhere : undefined;
  const ground = byRoute
    ? <MapGround model={model} kept={showSaved ? saved : undefined} searchOn={searchOn} showLoop={showLoop} share={mapShare} onOpen={openWhere} weather={weather} {...(startChip ? { start: startChip } : {})} onStart={showSaved ? openWhere : () => setSheet('how')} onStop={hasStop ? toStop : undefined} />
    : ownRound ? <WithoutRouteGround heart={heart} figures={figures} plan={plan} weather={weather} label={heart.label ?? BRIEFING_TEXT.run} hill={!!routeMap.target.hillRepeats} onZones={() => setSheet('zones')} onSteps={() => setSheet('steps')} onSearch={search} onStop={hasStop ? toStop : undefined} />
    : indoor ? <IndoorGround ways={switchWays(ways)} onWay={ways.onPick} figures={figures} place={view.place} plan={treadmill || stepsShown ? undefined : plan} onStop={hasStop ? toStop : undefined} />
    : weather || (hasStop && !resultMode) ? <PlainGround weather={weather} onStop={hasStop && !resultMode ? toStop : undefined} />
    : undefined;
  const tiles = briefingTiles(rows, view.outside, { route: outside, done: resultMode });
  const beltLine = indoor && view.place ? routeStartText.belt[view.place] : undefined;
  // What to set on the machine already stands in place of the map.
  const placeLine = beltLine ? view.placeLine?.replace(beltLine, '').trim() : view.placeLine;
  const watchTicks = rows.some((r) => r.id === 'watch' && r.line.includes(BRIEFING_TEXT.watchTicks));
  // What a search brings comes in one time when it is done, under everything you could already tap.
  const searchDone = !byRoute || !searchOn || !(searching || model.stage === 'reading' || model.more || adviceLine?.searching);
  const say = (line: ReactNode, tone = dim) => (line ? <p role="status" className="px-1 text-sm leading-snug" style={tone}>{line}</p> : null);
  // Without a route the pace and the blocks stand where the map was; what the plan adds to them stays in the panel.
  const effort = ownRound ? <>{stepsShown && say(heart.paceNote)}{say(heart.tomorrow)}</> : <EffortCard heart={heart} figures={figures} plan={plan} onZones={() => setSheet('zones')} onSteps={() => setSheet('steps')} extra={(!heart.zones || stepsShown || resultMode || (byRoute && !searchOn && !showSaved)) && cardNote ? <p className="text-xs leading-snug" style={dim}>{cardNote}</p> : undefined} />;
  // Where you train and why, and what is amiss with this route.
  const words = !resultMode && (
    <>
      {/* Indoors the switch above already says what you chose. */}
      {adviceLine && !(indoor && ownKey) && !(byRoute && (showSaved || !searchDone || model.stage === 'first-question')) && <PanelCard><PlaceAdviceLine view={adviceLine} onWhy={() => setSheet('why')} {...(byRoute && model.startLine ? { extra: model.startLine } : {})} /></PanelCard>}
      {byRoute && !adviceLine && !showSaved && say(note)}
      {byRoute && !adviceLine && searchOn && !showSaved && say(model.startLine)}
      {showSaved && say(placeNote)}
      {say(chosenPlace.failLine, amber)}
      {ownWay.failLine && <div className="flex items-center justify-between gap-3">{say(ownWay.failLine, amber)}<TextButton tone="ink" className="shrink-0 whitespace-nowrap" onClick={ownWay.retry}>{routeWayText.panel.again}</TextButton></div>}
      {indoorNote && say(ADVICE_TEXT.indoorDefault)}
      {say(placeLine)}
      {/* One tap chooses it for this training, without a search. */}
      {adviceRoute && !showSaved && <SavedRouteChoice route={adviceRoute} disabled={saveState === 'busy'} onChoose={() => void chooseAdviceRoute()} />}
      {saveState === 'failed' && <div data-keep-route="">{say(SAVED_ROUTE_TEXT.saveFailed, amber)}</div>}
    </>
  );
  // What you chose keeps its way back, also without a search.
  // A question that changes this training stands before the rest; for blocks you see the blocks first.
  const question = showSaved && saved && session
    ? <FlatSaved template={template} chosen={isFlatWay(view.place)} mismatch={savedRouteMismatch(saved, isFlatWay(view.place), routeMap?.target.ascentM ?? 0)} onUndo={backToAdvice} onOther={() => { otherRoute(); openRoute(); }} />
    : (outside && !searchOn && !isFlatWay(ownKey) && keptLonger === undefined) ? undefined : proposalBlock;
  // Its answers change the training, so with a search it comes under the tiles, and only once: nothing moves for it.
  const late = byRoute && !showSaved;
  const heldBack = late && !searchDone && !isFlatWay(ownKey) && keptLonger === undefined;
  const asks = late && !heldBack && !ownKey && keptLonger === undefined && (!!longer || (model.ascent?.view.kind === 'offer' && !runningPain(sessionLogs, today)));
  // The numbers indoors stand where the map was, so there the panel starts with the pace.
  const figuresRow = !indoor && !ownRound && <FiguresRow label={heart.label ?? BRIEFING_TEXT.run} figures={figures} ownRow={byRoute} {...(showRoute && asks ? { onAsk: () => panel?.show('question') } : {})} {...(showRoute ? { route: <Facts proposal={showRoute} target={showSaved ? model.trainingTarget : model.target} calm={showSaved} /> } : {})} />;
  const menu: { key: string; title: string; run: () => void; sheet?: boolean }[] = [
    ...(canAnother ? [{ key: 'where', title: routeStartText.openWhere, run: openWhere, sheet: true }] : []),
    ...(sendable && footerKind === 'route' && !shareInBar && (canRun || away) ? [{ key: 'share', title: shareLabel, run: () => { setSheet(undefined); shareRoute(); } }] : []),
    ...(byHand && away && canRun && sendable ? [{ key: 'run', title: guideText.open, run: () => { setSheet(undefined); runRoute(); } }] : []),
    ...(manual && !resultMode && !byHand ? [{ key: 'manual', title: view.state.kind === 'watch' ? view.state.manualLabel : BRIEFING_TEXT.manual, run: manual }] : []),
    ...(weatherRow ? [{ key: 'weather', title: text.weatherPage, run: () => openRow(weatherRow) }] : []),
  ];

  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex flex-col ${closing ? 'animate-fade-out' : 'animate-fade-in'}`} style={{ background: 'var(--color-bg)', paddingTop: 'var(--edge-top)' }} data-bar-layer="" data-briefing="" onClickCapture={holdTap}>
        <header className="mx-auto flex w-full max-w-md shrink-0 items-center gap-1 px-1 py-1">
          <button type="button" onClick={requestClose} aria-label={text.back} className="flex h-11 w-11 shrink-0 items-center justify-center" style={dim}>
            <Icon name="terug" size={24} />
          </button>
          <div className="min-w-0 flex-1">
            <Eyebrow tone="var(--color-ink-dim)"><span className="block">{[formatShortDayNL(date), head.eyebrow.split(' · ').pop()].filter(Boolean).join(' · ')}</span></Eyebrow>
            <h1 className="line-clamp-2 break-words font-display text-xl leading-tight" style={ink}>{breakable(template.name)}</h1>
          </div>
          {guide && <div className="flex h-11 w-11 shrink-0 items-center justify-center" data-sheet-from=""><InfoButton label={text.why} onClick={() => setSheet('info')} /></div>}
          {menu.length > 0 && <button type="button" data-sheet-from="" onClick={() => setSheet('menu')} aria-label={text.more} className="flex h-11 w-11 shrink-0 items-center justify-center" style={dim}><Icon name="meer" size={22} /></button>}
        </header>

        <MapPanel
          ref={setPanel}
          behind={ground}
          fits={!byRoute}
          moment={[view.place, ownRound, searchOn, showSaved, model.stage === 'first-question'].join()}
          lead={byRoute && !showSaved && <StartTile model={model} line={routeMap.line} eyebrow={template.name} searchOn={searchOn} declined={declined} showLoop={showLoop} onSearch={search} onDecline={decline} onWithout={goWithout} onPlace={() => toPage('/weer')} onRoute={openRoute} />}
        >
          {figuresRow}
          {stepsShown || late ? effort : <>{question}{effort}</>}
          {stepsShown && !late && question}
          {stepsShown && treadmill && <PanelCard><TreadmillCardView card={treadmill} flat /></PanelCard>}
          {!late && words}
          <TileGrid tiles={tiles} onOpen={openRow} />
          {/* Only for running. */}
          <ShortTestBlock view={shortTest} />
          {/* From here on what a search brings: under everything you can tap, so nothing moves under your finger. */}
          {late && !heldBack && question && <div data-panel-block="question" tabIndex={-1} className="outline-none empty:hidden">{question}</div>}
          {late && words}
          {/* The pace belongs to the training as long as there is no loop with numbers of its own. */}
          {late && searchOn && !showRoute && !searching && heart.zones && !stepsShown && say(cardNote)}
          {showRoute && <RouteNotes model={model} route={showRoute} kept={showSaved} date={date} covered={!!adviceLine?.coversGoal} asks={searchDone} />}
          {showRoute && !showSaved && model.more && say(text.better)}
          {/* Only outside, with the question about OpenStreetMap. */}
          {view.hills && !ownRound && !spotNamed && searchDone && <HillsNearbyLine tile template={template} date={date} className="px-1" />}
          <StopTile signals={view.stopBehindButton ? testStops : stops} />
          {!guide && head.purpose && say(head.purpose)}
          {watchTicks && say(`${BRIEFING_TEXT.watchTicks}.`)}
          {view.state.kind !== 'watch' && say(view.state.line)}
          {/* Only on a test day, and only when something is missing. */}
          {readyLine && <PanelCard data-row="klaar-voor-test"><p className="text-sm leading-snug" style={ink}>{readyLine}</p></PanelCard>}
        </MapPanel>

        {footer && (
          <div className="relative z-10 shrink-0 border-t" data-briefing-bar="" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}>
            <div className="mx-auto max-w-md px-4 pt-3" style={{ paddingBottom: 'calc(var(--edge-bottom) + 12px)' }}>
              {footerKind === 'route' && send.line && (
                <p role="status" className="mb-2 text-xs leading-snug" style={send.line.warn ? amber : dim}>{send.line.text}</p>
              )}
              <div className="flex items-stretch gap-2">{footer}</div>
            </div>
          </div>
        )}
        {!footer && <NoBar panel={!!ground} />}
      </div>

      {sheet === 'menu' && (
        <TodaySheet eyebrow={template.name} title={text.more} onClose={() => setSheet((now) => (now === 'menu' ? undefined : now))}>
          <SheetRows label={text.more}>{menu.map((m) => <SheetRow key={m.key} title={m.title} onClick={m.run} {...(m.sheet ? { sheetFrom: true } : {})} />)}</SheetRows>
        </TodaySheet>
      )}
      {sheet === 'how' && (
        <HowSheet eyebrow={template.name} title={text.without.title(date === today)} cards={startCards} model={model} searching={searchOn} onClose={() => setSheet((now) => (now === 'how' ? undefined : now))}
          onPick={(card) => { search(); pickStart(card); }} onFound={(found, how) => { search(); model.choosePlace?.(found, how); }}
          onWithout={goWithout} />
      )}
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
      {sheet === 'stop' && (
        <TodaySheet eyebrow={template.name} title={BRIEFING_TEXT.stop} onClose={() => setSheet(undefined)}><StopSignals signals={stops} quiet /></TodaySheet>
      )}
      {sheet === 'zones' && heart.zones && (
        <ZonesSheet eyebrow={template.name} guide={heart.zones} {...(heart.paceNote ? { note: heart.paceNote } : {})} onSettings={() => { const r = jumpRoute('lichaam', { jumpTo: 'hartslag' }); toPage(r.to, r.state); }} onClose={() => setSheet(undefined)} />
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
      {sheet === 'route' && (
        // Indoors the screen shows what you do there in place of the map.
        <RouteStartScreen sessionId={session?.id} share={mapShare} template={template} model={model} date={date} onClose={closeRoute} onDecline={decline} onWithout={goWithout} onTake={takeRoute} {...(advisedStart ? { advisedSpot: advisedStart } : {})} ways={{ ...ways, programme: <IndoorNumbers facts={heart.facts} plan={plan} />, how: <IndoorHow place={view.place} plan={plan} treadmill={treadmill} /> }} {...(kept ? { kept } : {})} {...(canKeep ? { keep: { busy: saveState === 'busy', failed: saveState === 'failed', onKeep: () => void keepLoop(() => setSheet((now) => (now === 'route' ? undefined : now))) } } : {})} />
      )}
      {sheet === 'why' && adviceLine && (
        <WhyAdviceSheet eyebrow={template.name} view={adviceLine} {...(longer && advice ? { longer: longerForDriveText(longer, advice).why } : {})} onSettings={(page, row) => { const r = jumpRoute(page as SettingsPageId, { jumpTo: row }); toPage(r.to, r.state); }} onClose={() => setSheet(undefined)} />
      )}
    </Portal>
  );
}

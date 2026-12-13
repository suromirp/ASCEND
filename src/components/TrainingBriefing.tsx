// ASCEND: de Briefing, het scherm vooraf voor een loop buiten (spoor 5 en 6 van
// docs/visie/Ontwerp Route en trainingsscherm.md, besluit docs/beslissingen/2026-11-11-briefing.md).
//
// Je horloge logt en vinkt af; dit scherm is de voorbereiding. Van boven naar onder: de lage lucht met
// de naam en de i (Waar om deze training), de adviesregel (engine/placeAdvice.ts: rijden, een heuvel
// dichterbij of thuis, met de i Waarom dit advies), op de plek van de kaart de stille kaart met één lus (of
// bij Loopband wat je op de band instelt), één rij tekstknoppen (Anders kiezen, Bewaar), en vier vakken: wat
// je loopt, je horloge, weer en kleding, eten en drinken. Alle andere keuzes staan in het blad Anders kiezen
// (components/AnotherChoiceSheet.tsx; I-174). Onder de vouw Voor en na, Stop of schakel
// terug als, en de stand (je horloge vinkt af, met Zelf invullen). Onderbalk: Horloge, en de ene mint
// knop Route naar Garmin Connect (of Zelf invullen, of Sluiten).
//
// Rendert alleen wat engine/briefing.ts zegt. De zoektocht is de regie van het blad Route
// (useRouteSearch), met een lagere kaart; Groter opent dat blad met dezelfde regie, dus dezelfde lus.
// Zoeken gebeurt bij het openen (vandaag en morgen, instelling Lus zoeken) of na een tik, en stopt
// zodra je van Buiten weggaat of het scherm sluit. Plant niets.

import { walkHrFromSettings } from '../engine/walkHeartRate';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { PlannedSession, SessionTemplate } from '../models/training';
import type { Program } from '../models/program';
import type { RouteStyle } from '../models/route';
import { useAppData } from '../state/AppDataContext';
import { briefing, footerNow, placeTransition, BRIEFING_TEXT, type BriefingRow, type BriefingView } from '../engine/briefing';
import { isSportEnabled } from '../engine/sports';
import { fuelCardLines, fuelForTraining, fuelOn } from '../engine/fuelOnTheGo';
import { drinkLine } from '../engine/eveningBefore';
import { resolveEffectiveFullDuration } from '../engine/substitutions';
import { buildWorkoutPlan } from '../engine/workoutPlan';
import { treadmillCard, treadmillHint } from '../engine/treadmillCard';
import { TreadmillCardView } from './TreadmillCardView';
import { modalitySport } from '../data/modalities';
import { climbStretch, MIN_ASCENT_TARGET_M, proposalFacts, proposalNotes } from '../engine/routePlanner';
import { BriefingMark, LoopMark } from './LoopMark';
import { BRIEFING_MAP_HEIGHT, briefingRoutes, footerRoom, loopTitle, routeOutcomeLine } from '../engine/routeSheet';
import { gpxCourseName, routeGpx } from '../engine/gpx';
import type { RouteSendOutcome } from '../engine/routeSend';
import { guideDayLabel } from '../data/trainingGuide';
import { useTrainingGuide } from '../state/useTrainingGuide';
import { getTrainingPlace, peekTrainingPlaces } from '../storage/trainingPlace';
import { chooseTrainingPlace, clearTrainingPlaceChoice } from '../storage/watchWorkouts';
import { watchManualFor } from '../engine/watchWorkout';
import { saveRouteGpx, type RouteFileResult } from '../storage/routeFile';
import { sendRouteGpx } from '../storage/routeSend';
import { todayISO } from '../utils/dates';
import { useSheetClose } from '../utils/useSheetClose';
import { Portal } from './Portal';
import { SkyBand } from './SkyBand';
import { Card, Eyebrow, InfoButton, PrimaryButton, SheetGrip, ZoneBar } from './ui';
import { TextButton } from './TextButton';
import { Icon } from './icons';
import { SheetHeader } from './SheetHeader';
import { TodaySheet } from './vandaag/TodaySheet';
import { TrainingGuideSheet } from './TrainingGuideSheet';
import { spotsPageFor } from '../engine/trainingSpots';
import { HillsNearbyLine } from './HillsNearbyLine';
import { WatchSheet } from './WatchSheet';
import { useWatchSheet } from './useWatchSheet';
import { useBriefingInput } from './useBriefingView';
import { usePlaceWeather } from './usePlaceWeather';
import { useTestReadiness } from './useTestReadiness';
import { ShortTestBlock } from './ShortTestBlock';
import { useShortTestManual } from './useShortTestManual';
import { shortTestRunMinutes } from '../engine/shortTest';
import { testReadyLine } from '../engine/testReadiness';
import { TEST_TEMPLATE_ID } from '../engine/raceBlock';
import type { WeatherForecast } from '../models/weather';
import { briefingWeather, placeWeatherTarget, savedRouteWeatherPlace } from '../engine/placeWeather';
import { weatherPageLink } from '../engine/weatherPageLink';
import type { BriefingOrigin } from '../engine/briefingReturn';
import { markBriefingReturn } from '../utils/briefingReturn';
import { showPlaceWeather } from '../engine/overviewSettings';
import { useMotionMode } from './motion';
import { RouteMap } from './RouteMap';
import { RouteSearching } from './RouteSearching';
import { RouteInfo } from './RouteInfo';
import { AskStart, RouteFailure, RouteFirstQuestion, RoutePanelView, StartChips, type RouteAdviceUi } from './RoutePanel';
import { PlaceAdviceLine, WhyAdviceSheet } from './PlaceAdviceLine';
import { LongerForDriveBlock, LongerKeptLine } from './LongerForDriveBlock';
import { longerForDriveOffer, longerForDriveText } from '../engine/longerForDrive';
import { AnotherChoiceSheet } from './AnotherChoiceSheet';
import { usePlaceAdvice } from './usePlaceAdvice';
import { ADVICE_TEXT, adviceLineView, afterBackToAdvice, adviceNote, adviceSpot, advisedPlaceKey, fellBackLine, loopFailures, nearbyAllowed, showsLoop, showsPlanning, splitLoopNotes, usableAdvice, type AdviceLineView } from '../engine/placeAdviceUi';
import { defaultPlace, placeIsOutdoor } from '../engine/trainingPlace';
import type { SettingsPageId } from '../data/settingsLayout';
import { jumpRoute } from './settings/jump';
import { ZonesSheet } from './vandaag/ZonesSheet';
import { ZONE_GUIDE_TEXT } from '../engine/zoneGuide';
import { useRouteSearch, type RouteSearchModel } from './useRouteSearch';
import { IntervalProfile, KeyNumbers, StepList } from './duur/DuurParts';
import { StretchItems } from './StretchList';
import { ChevronGlyph, CheckGlyph } from './vandaag/glyphs';
import { StopSignals } from './SessionHeader';
import { ZONE_SENTENCE } from './vandaag/zone';
import { SavedRouteBlock } from './SavedRouteBlock';
import { SavedRouteChoice } from './SavedRouteChoice';
import { usePlaceStore } from './usePlaceStore';
import { chooseSavedRoute, keepRouteAtPlace } from '../storage/places';
import { keptLine, sessionRouteFromSaved } from '../engine/placeRoutes';
import { makeId } from '../utils/id';
import { withTimeout } from '../utils/withTimeout';
import { useSessionRoutes } from '../state/useSessionRoutes';
import { routeOfSession, sessionRouteFrom, ROUTE_STYLE_NAME, SAVED_ROUTE_TEXT } from '../engine/sessionRoute';
import { removeSessionRoute, saveSessionRoute } from '../storage/sessionRoutes';

// Groter (op de kaart bij de vraag waar de lus begint): het blad Route met de volle kaart en de lange tekst.
const BIGGER = 'Groter';
const SEARCH_LOOP = 'Zoek een lus';
// Bewaren bij de plek mag hoogstens zo lang duren; daarna blijft hij alleen bij de training.
const PLACE_KEEP_LIMIT_MS = 3000;
// Zonder plaats: geen doodlopende zin, maar de weg naar de plaatskeuze op de pagina Weer.
export const NO_PLACE_BRIEFING = 'Een lus begint bij je plaats. Die heb je nog niet gekozen.';
export const CHOOSE_PLACE = 'Kies je plaats';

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
  // Zelf invullen: het bestaande scherm met het formulier. Afwezig: geen Zelf invullen.
  onManual?: () => void;
  // Sluit de lagen onder dit scherm (het blad in Week) voordat een vak naar een pagina gaat.
  onLeave?: () => void;
  // Welke laag deze Briefing opende: dan brengt Terug vanaf een pagina je weer hier (engine/briefingReturn.ts).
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

  // Waar train je? voor deze ene geplande training (storage/trainingPlace.ts); de engine zegt of hij geldt.
  const [stored, setStored] = useState<unknown>(() => (session ? peekTrainingPlaces()?.[session.id] : undefined));
  useEffect(() => {
    if (!session) return;
    let live = true;
    void getTrainingPlace(session.id).then((found) => {
      if (live && found !== undefined) setStored((prev: unknown) => prev ?? found);
    });
    return () => {
      live = false;
    };
  }, [session]);

  const guide = useTrainingGuide(template.id);
  // Het plan zoals het naar je horloge gaat; de stappen op het scherm volgen de gekozen manier (`plan` hieronder).
  const workout = buildWorkoutPlan(template, date, program);
  // Het blad Je horloge: met de StairMaster gekozen de wandelworkout, met de stapnamen van de manier.
  // De rustige loop met de korte test krijgt de stappen van de test (dezelfde regel als wat verstuurd wordt).
  const shortManual = useShortTestManual(template, session);
  const input = useBriefingInput({ template, session, date, program, storedPlace: stored });
  // Met het weer van huis; de plek van Start bij is pas bekend na de regie van de route hieronder.
  const homeView = briefing(input);

  // De zoektocht: alleen bij Buiten met een route, bij het openen of na een tik; Liever niet zet hem stil.
  const [tapped, setTapped] = useState(false);
  const [declined, setDeclined] = useState(false);
  const routeMap = homeView?.map.kind === 'route' ? homeView.map : undefined;
  // De route die al bij deze training hoort (I-160): dan staat hij klaar en wordt er niet gezocht, tot Andere route.
  const sessionRoutes = useSessionRoutes();
  const saved = session && routeMap ? routeOfSession(session, sessionRoutes, plannedSessions) : undefined;
  const [changing, setChanging] = useState(false);
  const [backFailed, setBackFailed] = useState(false);
  const [saveState, setSaveState] = useState<'busy' | 'failed' | undefined>();
  const showSaved = !!saved && !changing;
  const searchOn = !!routeMap && !declined && !showSaved && (routeMap.search === 'open' || tapped || changing);
  const searched = useRouteSearch({ template, date, closing, enabled: searchOn, sessionId: session?.id, modalityKey: homeView?.place });
  // De rij zoals hij nu bewaard is: na een Akkoord (Langer en rijd) volgt de open Briefing de nieuwe lengte.
  const liveSession = session ? (plannedSessions.find((p) => p.id === session.id) ?? session) : undefined;
  const minutes = liveSession?.plannedMinutes ?? resolveEffectiveFullDuration(template, date, program);
  // Je eigen keuze: een manier die je zelf koos en die niet de standaard is. Dan volgt de regel het advies niet meer.
  const choosable = homeView?.places.filter((p) => !p.locked && (p.key === homeView.place || isSportEnabled(modalitySport(p.key), settings.enabledSports))) ?? [];
  // Thuisadvies zonder binnenmanier om te kiezen laat het scherm doodlopen: dan geen advies, de bestaande indeling.
  // Je plekken en hun routes: een eigen plek met een passende route kan het advies worden (engine/placeRoutes.ts).
  const placeStore = usePlaceStore(!!routeMap);
  const advice = usableAdvice(usePlaceAdvice({ template, session: liveSession, date, minutes, modalityKey: homeView?.place, model: searched, on: searchOn && !!routeMap, ...(placeStore ? { routes: placeStore.routes } : {}) }), choosable.map((p) => p.key));
  // Bij advies thuis of een plek die past geen plekken in de buurt in Andere plek (I-222): het blad volgt het advies.
  const model = nearbyAllowed(advice) || !searched.nearby ? searched : { ...searched, nearby: undefined };
  // De bewaarde route bij de voorgestelde plek, als hij als route voor deze training kan (een route uit een voorstel).
  const adviceRoute = advice?.kind === 'advice' && advice.spot?.routeId && session ? placeStore?.routes.find((r) => r.id === advice.spot?.routeId && !!sessionRouteFromSaved(r, session.id, today)) : undefined;
  // Na Bewaar voor deze training: wat er bij de plek gebeurde, in één regel (engine/placeRoutes.ts#keptLine).
  const [placeNote, setPlaceNote] = useState<string | undefined>();
  // De regel hoort bij deze ene training: een andere training in hetzelfde blad begint zonder.
  const [noteFor, setNoteFor] = useState(session?.id);
  if (noteFor !== session?.id) {
    setNoteFor(session?.id);
    setPlaceNote(undefined);
  }
  // Elke manier die je zelf koos en die niet het advies is, ook de standaard buiten als het advies thuis is.
  const advisedKey = advisedPlaceKey(advice, defaultPlace(template)) ?? defaultPlace(template);
  const ownKey = typeof stored === 'string' && choosable.length > 1 && stored !== advisedKey && choosable.some((p) => p.key === stored) ? stored : undefined;
  const adviceLine = adviceLineView(advice, ownKey ? { label: choosable.find((p) => p.key === ownKey)?.label ?? ownKey } : undefined);
  const showLoop = showsLoop(advice, !!ownKey);
  // Maak hem langer en rijd (I-185): alleen als regel 0 de rit tegenhield en je niet zelf koos.
  const longer = !ownKey ? longerForDriveOffer({ advice, session: liveSession, minutes, today, logs: sessionLogs, setting: settings.routeLongerForDrive, driveFactor: settings.routeDriveFactor, declined: settings.routeLongerDeclined }) : undefined;
  // Na Liever niet verdwijnt het aanbod; de regel Begrepen blijft staan zolang de Briefing open is.
  const [keptLonger, setKeptLonger] = useState<number | undefined>();
  const longerBlock = keptLonger !== undefined ? <LongerKeptLine minutes={keptLonger} /> : longer && advice ? <LongerForDriveBlock key={longer.id} offer={longer} advice={advice} onKept={setKeptLonger} /> : undefined;
  // Advies thuis en geen eigen keuze: de kaart, de plekregel, het horloge en de hoofdknop volgen de binnenmanier.
  const advisedIndoor = !ownKey && advice?.kind === 'advice' && advice.stand === 'home' ? advice.indoor?.mainKey : undefined;
  const shownStored = advisedIndoor ?? stored;
  const shownInput = advisedIndoor ? { ...input, storedPlace: advisedIndoor } : input;
  const shownHome = advisedIndoor ? briefing(shownInput) : homeView;
  const watchManual = shortManual ?? watchManualFor(template, workout, shownStored, settings.watchPlaceWorkout, walkHrFromSettings(settings));
  const watchView = useWatchSheet({ template, garmin: watchManual, session, hasZonesNote: !!guide?.garminNote });

  // Het weer van de gekozen plek: alleen bij een route op de kaart en een plek verder dan 10 km van huis.
  // Staat er een bewaarde route bij de training, dan het weer waar die begint.
  const weatherFrom = showSaved && saved ? savedRouteWeatherPlace(saved.points, placeStore?.places ?? []) : model.placeStart;
  const weatherTarget = placeWeatherTarget({ on: showPlaceWeather(settings.overviews) && !!routeMap && !declined && !advisedIndoor, place: weatherFrom, home: model.homePoint, weatherHome: settings.homeLocation });
  // Bij de vraag waar de lus begint (je plek lukte niet) zegt de rij Weer dat het weer van thuis is.
  const placeWeather = briefingWeather(weatherTarget, usePlaceWeather(weatherTarget), input.forecast, searchOn && model.stage === 'ask');
  const view = placeWeather.place ? briefing({ ...shownInput, forecast: placeWeather.forecast, weatherPlace: placeWeather.place }) : shownHome;

  const [sheet, setSheet] = useState<'info' | 'watch' | 'steps' | 'zones' | 'fuel' | 'stretch' | 'route' | 'why' | 'another' | undefined>();
  const send = useSendRoute(model, date);
  const [footerRef, footerHeight] = useHeight<HTMLDivElement>();

  if (!view) return null;

  function choosePlace(key: string) {
    // Het advies kiezen is geen eigen keuze: dan geldt weer het advies.
    if (key === advisedKey) { backToAdvice(); return; }
    setBackFailed(false);
    setStored(key);
    // Eerst bewaren, dan het horloge: een andere soort workout (wandelen op de StairMaster) vervangt de oude.
    if (session) void chooseTrainingPlace(session.id, date, key);
  }

  // Naar een pagina: eerst alle lagen dicht, dan de pagina.
  function toPage(to: string, state?: unknown) {
    // Terug vanaf de pagina opent deze Briefing weer op de pagina eronder.
    if (origin) markBriefingReturn({ origin, templateId: template.id, date, sessionId: session?.id, path: pathname, entry });
    onLeave?.();
    requestClose();
    navigate(to, state === undefined ? undefined : { state });
  }

  function openRow(row: BriefingRow) {
    if (!row.opens) return;
    // De gekozen plek gaat mee: de pagina Weer toont dan hetzelfde weer als deze rij (engine/weatherPageLink.ts).
    if (row.id === 'weather') toPage('/weer', weatherPageLink(weatherTarget, template.id, date, minutes));
    else if (row.id === 'watch') { if (watchView.hasWatchSheet) setSheet('watch'); }
    // Waar kun je dit doen?: een pagina, dus eerst alle lagen dicht.
    else if (row.id === 'spots') toPage(spotsPageFor(template.id));
    else setSheet(row.id);
  }

  // Terug naar het advies: je eigen keuze weg, de standaard geldt weer.
  // Lukt het wissen niet, dan staat je keuze er nog: terug zetten en het zeggen (I-184).
  function backToAdvice() {
    const before = stored;
    setBackFailed(false);
    setStored(undefined);
    if (session) void clearTrainingPlaceChoice(session.id).then((r) => { const out = afterBackToAdvice(r.cleared, before); if (out.failed) { setStored(out.restore); setBackFailed(true); } }).catch(() => undefined);
  }

  // Een plek uit het advies (rijden of dichterbij) staat al in de regel en in Anders kiezen: de rij Plekken en de
  // buurtregel zouden er een tweede plek naast zetten.
  const spotNamed = advice?.kind === 'advice' && advice.stand !== 'home' && !!advice.spot;
  const rows = spotNamed ? view.rows.filter((r) => r.id !== 'spots') : view.rows;
  const note = adviceNote(advice);
  // De standaardmanier is binnen en je koos niet zelf: zonder lus buiten is er geen advies; dan de stille zin.
  // Een gedane training (de uitslag) kent geen planningszinnen: de plek-standaard van de planning zegt niets over wat je deed (I-412).
  const resultMode = !showsPlanning(view.stand.kind);
  const indoorNote = !resultMode && !ownKey && !advice && !adviceLine && !showSaved && view.map.kind !== 'route' && choosable.some((p) => placeIsOutdoor(template.id, p.key)) && model.trainingTarget.ascentM >= MIN_ASCENT_TARGET_M;
  const due = date <= today;
  const manual = due ? onManual : undefined;
  const picked = model.picked && model.pickedOutcome?.ok ? { style: model.picked, proposal: model.pickedOutcome.proposal } : undefined;
  const routeReady = view.footer.kind === 'route' && (showSaved || (!!picked && searchOn && showLoop));
  // Kies deze lus voor deze training: bewaren, en dan staat het blok in de bewaarde stand.
  async function keepLoop() {
    if (!session || !picked) return;
    setSaveState('busy');
    const ok = await saveSessionRoute(session, sessionRouteFrom(session.id, picked.proposal, today));
    setSaveState(ok ? undefined : 'failed');
    if (!ok) return;
    setChanging(false);
    // Ook bij de plek waar hij begint (instelling Route ook bij de plek bewaren); mislukt dat, dan staat hij toch
    // bij de training en zegt de regel niets.
    if (settings.routeAtPlace === false) return setPlaceNote(undefined);
    const kept = await withTimeout(keepRouteAtPlace({ proposal: picked.proposal, today, choice: { date, plannedSessionId: session.id }, newId: makeId('route') }), PLACE_KEEP_LIMIT_MS).catch(() => undefined);
    setPlaceNote(keptLine(kept));
  }
  // De voorgestelde plek met zijn bewaarde route: kiezen voor deze training, dan staat hij klaar voor Garmin Connect.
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
    // Stil bij een fout: de route staat bij de training; alleen "Gelopen op" op Je plekken mist dan deze training.
    void withTimeout(chooseSavedRoute(adviceRoute.id, { date, plannedSessionId: session.id }), PLACE_KEEP_LIMIT_MS).catch(() => undefined);
  }
  const places = choosable;
  // De ene knop onderaan: de route als de lus er is, anders Gedaan (zelf invullen), anders geen onderbalk.
  const footerKind = footerNow(view.footer, routeReady, !!manual);
  const sendable = showSaved && saved ? { style: saved.style, proposal: saved } : picked;
  // Anders kiezen: er is meer dan één manier, of een lus met dingen om bij te stellen.
  const canAnother = !resultMode && (places.length > 1 || (!!routeMap && !showSaved && !!picked && searchOn && showLoop));
  const canKeep = !showSaved && !!session && !!routeMap && !!picked && searchOn && showLoop;
  const footer = footerKind === 'route' && sendable
    ? <PrimaryButton disabled={send.busy} onClick={() => void send.go(sendable.style, sendable.proposal, false)}>{model.sender ? BRIEFING_TEXT.sendRoute : 'GPX downloaden'}</PrimaryButton>
    : footerKind === 'manual' && manual
      ? <PrimaryButton onClick={manual}><span className="inline-flex items-center justify-center gap-2"><CheckGlyph size={18} />{BRIEFING_TEXT.doneButton}</span></PrimaryButton>
      : null;
  const { head, heart } = view;
  // De stappen zoals de gekozen manier ze noemt; het horloge (WatchSheet) houdt het plan zelf.
  const plan = heart.plan ?? workout;
  const treadmill = treadmillCard(workout, view.place, template.name);
  const bandHint = resultMode ? undefined : treadmillHint(workout, view.place, canAnother, changing);

  return (
    <Portal>
      <div className={`fixed inset-0 z-50 overflow-y-auto ${closing ? 'animate-fade-out' : 'animate-fade-in'}`} style={{ background: 'var(--color-bg)' }}>
        {/* Met de vaste knop onderaan scrolt de pagina zo ver dat de laatste regel er volledig boven staat. */}
        <div className={`mx-auto max-w-md px-4 ${footer ? '' : 'pb-12'}`} style={footer ? { paddingBottom: footerRoom(footerHeight) } : undefined}>
          <SkyBand variant="low" gear={false}>
            <div className="flex items-start gap-2">
              <button type="button" onClick={requestClose} aria-label="Terug" className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
                <Icon name="terug" size={24} />
              </button>
              <div className="min-w-0 flex-1 pt-1">
                <Eyebrow>{head.eyebrow}</Eyebrow>
                <div className="flex items-start justify-between gap-2">
                  <h1 className="font-display text-3xl leading-tight" style={{ color: 'var(--color-ink)' }}>{template.name}</h1>
                  {guide && <div className="mt-1 shrink-0" data-sheet-from=""><InfoButton label="Waarom deze training" onClick={() => setSheet('info')} /></div>}
                </div>
                {head.purpose && <p className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{head.purpose}</p>}
                <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{head.dayLine}</p>
              </div>
            </div>
          </SkyBand>

          <div className="flex flex-col gap-3">
            {/* De hartkaart: de kerngetallen en de zonebalk of het profiel. Zone en praattest staan alleen hier. */}
            <Card className="mt-1 flex flex-col gap-5" role="group" aria-label={heart.label ?? BRIEFING_TEXT.run}>
              <KeyNumbers facts={heart.facts} />
              {heart.paceNote && <p className="-mt-3 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{heart.paceNote}</p>}
              {heart.steps && plan ? (
                <button type="button" data-sheet-from="" onClick={() => setSheet('steps')} aria-label="De stappen van deze training" className="-m-2 rounded-xl p-2 text-left">
                  <IntervalProfile plan={plan} />
                  <span className="mt-1 flex min-h-[44px] items-center gap-1 text-sm font-medium" style={{ color: 'var(--color-ink-dim)' }}>De stappen<Icon name="verder" size={16} /></span>
                </button>
              ) : null}
              {/* Op de band: het kaartje staat hier, zonder blad (I-394). */}
              {heart.steps && plan && treadmill && <TreadmillCardView card={treadmill} flat />}
              {heart.result ? (
                // Spoor 9: na de training is de balk je uitslag, elke zone zo breed als de tijd erin; de tik opent hetzelfde blad Zones.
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
                // Spoor 7: de balk en zijn zin zijn één tikvlak naar het blad Zones; de hartslag staat in de zin, het
                // tempo is al een kerngetal. Het pijltje zegt dat je kunt tikken, gedimd: de knop onderaan is het mint.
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

            {/* De korte test (engine/shortTest.ts): het blok op de testdag, of het voorstel met Akkoord; alleen bij hardlopen. */}
            <ShortTestBlock session={session} minutes={shortTestRunMinutes(session, workout)} place={view.place} />

            {/* De plek van de kaart: verschijnt of verdwijnt bij een andere keuze, in Vol met een korte overgang. */}
            <div key={view.map.kind} style={{ animation: placeTransition(motion) }}>
              {note && !adviceLine && view.map.kind === 'route' && !showSaved && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>}
              {showSaved && saved && session ? (
                <>
                  <SavedRouteBlock route={saved} title={template.name} base={model.base} photo={model.photo} onOther={() => { setDeclined(false); setChanging(true); setPlaceNote(undefined); }} onRemove={() => { setPlaceNote(undefined); return removeSessionRoute(session); }} />
                  {placeNote && <p role="status" className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{placeNote}</p>}
                </>
              ) : (
                <MapPlace view={view} model={model} searchOn={searchOn} declined={declined} onTap={() => { setDeclined(false); setTapped(true); }} onDecline={() => setDeclined(true)} onBigger={() => setSheet('route')} onPlace={() => toPage('/weer')} date={date} advice={{ line: adviceLine, onWhy: () => setSheet('why'), showLoop, covered: !!adviceLine?.coversGoal, proposal: longerBlock }} />
              )}
              {/* Zonder lus (binnen gekozen): alleen de regel dat je zelf koos. */}
              {!resultMode && view.map.kind !== 'route' && adviceLine && <PlaceAdviceLine view={adviceLine} onWhy={() => setSheet('why')} />}
              {view.map.kind !== 'route' && adviceLine && longerBlock}
              {backFailed && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{ADVICE_TEXT.backFailed}</p>}
              {indoorNote && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{ADVICE_TEXT.indoorDefault}</p>}
              {/* Wat je op de band of de trap instelt (engine/briefing.ts#placeLine): alleen als de engine het geeft. */}
              {view.placeLine && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{view.placeLine}</p>}
              {/* De bewaarde route bij de voorgestelde plek: één tik kiest hem voor deze training, zonder zoektocht. */}
              {adviceRoute && !showSaved && <SavedRouteChoice route={adviceRoute} disabled={saveState === 'busy'} onChoose={() => void chooseAdviceRoute()} />}
              {bandHint && (
                <TextButton tone="dim" icon="verder" data-sheet-from="" onClick={() => setSheet('another')}>{bandHint}</TextButton>
              )}
              {/* Eén rij tekstknoppen: Anders kiezen, en Bewaar bij deze training (I-160); bij Andere route kan Annuleren terug naar de bewaarde. */}
              {(canAnother || canKeep || (changing && !!saved)) && (
                <div className="flex flex-col items-start" data-keep-route="">
                  <div className="flex flex-wrap gap-x-4">
                    {canAnother && <TextButton tone="dim" icon="verder" data-sheet-from="" onClick={() => setSheet('another')}>{ADVICE_TEXT.another}</TextButton>}
                    {canKeep && <TextButton tone="dim" icon="verder" disabled={saveState === 'busy'} onClick={() => void keepLoop()}>{SAVED_ROUTE_TEXT.save}</TextButton>}
                    {changing && saved && <TextButton tone="dim" onClick={() => { setChanging(false); setSaveState(undefined); }}>Annuleren</TextButton>}
                  </div>
                  {saveState === 'failed' && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{SAVED_ROUTE_TEXT.saveFailed}</p>}
                </div>
              )}
            </div>

            {rows.length > 0 && <BriefingRows rows={rows} onOpen={openRow} />}

            {/* Heuvels en trappen in de buurt, met de vraag om OpenStreetMap: alleen buiten (engine/briefing.ts#hills). */}
            {view.hills && !spotNamed && <HillsNearbyLine template={template} date={date} />}

            {/* De stopregels: volledig op het scherm, zonder kaart; amber is alleen de stip voor het kopje. */}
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
              {view.stand.kind !== 'watch' && view.stand.line && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{view.stand.line}</p>}
              {/* Klaar voor je test (engine/testReadiness.ts): alleen op een testdag, alleen als er iets mist. */}
              {readyLine && <p className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-row="klaar-voor-test">{readyLine}</p>}
              {/* Zelf invullen: met een horloge dat afvinkt, of zonder als de knop onderaan de route is. */}
              {view.stand.kind === 'watch' && manual && <TextButton tone="dim" onClick={manual}>{view.stand.manualLabel}</TextButton>}
              {view.stand.kind === 'manual' && manual && footerKind === 'route' && <TextButton tone="dim" onClick={manual}>{BRIEFING_TEXT.manual}</TextButton>}
            </div>
          </div>
        </div>

        {footer && (
          <div className="fixed inset-x-0 bottom-0 z-10 border-t" ref={footerRef} style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}>
            <div className="mx-auto max-w-md px-4 pt-3" style={{ paddingBottom: 'max(var(--rand-onder), 12px)' }}>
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
      {sheet === 'route' && (
        <BigRouteSheet template={template} model={model} date={date} onClose={() => setSheet(undefined)} onDecline={() => setDeclined(true)} advice={{ line: adviceLine ? <PlaceAdviceLine view={adviceLine} onWhy={() => setSheet('why')} /> : undefined, covered: !!adviceLine?.coversGoal, onAnother: () => setSheet('another') }} />
      )}
      {sheet === 'why' && adviceLine && (
        <WhyAdviceSheet eyebrow={template.name} view={adviceLine} {...(longer && advice ? { longer: longerForDriveText(longer, advice).why } : {})} onSettings={(page, row) => { const r = jumpRoute(page as SettingsPageId, { jumpTo: row }); toPage(r.to, r.state); }} onClose={() => setSheet(undefined)} />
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
          deviates={!!ownKey}
          onBack={backToAdvice}
          startShown={!!routeMap && !showSaved && searchOn && showLoop && model.stage !== 'ask'}
          gpx={model.sender && sendable && searchOn && !showSaved ? { busy: send.busy, line: send.line?.text, onDownload: () => void send.go(sendable.style, sendable.proposal, true) } : undefined}
          onFull={() => setSheet('route')}
          onClose={() => setSheet(undefined)}
        />
      )}
    </Portal>
  );
}

// De lijst zonder kopje: links het vaste woord gedempt, rechts de waarde in gewone inkt, en een pijltje
// als de rij een blad of pagina opent. Let op is een amber stip voor het vaste woord, nooit een amber
// woord. Dezelfde vorm als het blok Stand en morgen op Vandaag.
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
            <span className="min-w-0 flex-1 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{row.line}</span>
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

// Het blad achter Voor en na: opwarmen en rekken onder elkaar.
function StretchDetail({ template }: { template: SessionTemplate }) {
  return (
    <div className="flex flex-col gap-5">
      {template.warmup && template.warmup.length > 0 && (
        <div>
          <Eyebrow tone="var(--color-ink-dim)">{BRIEFING_TEXT.warmup}</Eyebrow>
          <StretchItems stretches={template.warmup} />
        </div>
      )}
      {template.cooldown && template.cooldown.length > 0 && (
        <div>
          <Eyebrow tone="var(--color-ink-dim)">{BRIEFING_TEXT.cooldown}</Eyebrow>
          <StretchItems stretches={template.cooldown} />
        </div>
      )}
    </div>
  );
}

// Wat MapPlace van het advies weet: de regel (of niets: dan de bestaande indeling), de i, of de lus op de pagina
// staat (bij binnen advies niet) en of de adviesregel het niet gehaalde doel al zegt.
export interface MapAdvice {
  line: AdviceLineView | undefined;
  onWhy: () => void;
  showLoop: boolean;
  covered: boolean;
  // Het voorstel Langer en rijd, direct onder de regel (alleen in de Briefing, niet in het routeblad).
  proposal?: ReactNode;
}

// Op de plek van de kaart, per stand van de engine en van de zoektocht.
export function MapPlace({ view, model, searchOn, declined, onTap, onDecline, onBigger, onPlace, date, advice }: {
  view: BriefingView;
  model: RouteSearchModel;
  searchOn: boolean;
  declined: boolean;
  onTap: () => void;
  onDecline: () => void;
  onBigger: () => void;
  // Nog geen plaats: naar de pagina Weer, waar je hem kiest (dezelfde weg als op de missiekaart).
  onPlace?: () => void;
  // De dag van de training, voor de regels bij de lus (RouteInfo).
  date?: string;
  advice?: MapAdvice;
}) {
  const dim = { color: 'var(--color-ink-dim)' };
  const map = view.map;
  // Loopband of binnen: geen kaart; wat je instelt staat in de regel onder de chips.
  if (map.kind !== 'route') return null;

  // Je training in één regel: ook zonder lus weet je wat je zoekt.
  const targetLine = <p className="text-sm leading-snug" style={dim}>Je training: {map.line}.</p>;
  const searchRow = (
    <div className="flex flex-col items-start">
      {targetLine}
      <TextButton tone="dim" icon="verder" onClick={onTap}>{SEARCH_LOOP}</TextButton>
    </div>
  );
  const { stage } = model;
  if (stage === 'no-place') {
    return (
      <div className="flex flex-col items-start">
        <p className="text-sm leading-snug" style={dim}>{NO_PLACE_BRIEFING}</p>
        {onPlace && <TextButton tone="dim" icon="verder" onClick={onPlace}>{CHOOSE_PLACE}</TextButton>}
      </div>
    );
  }
  // Na Liever niet, na een tik (later dan morgen, of de instelling Na een tik): eerst Zoek een lus,
  // en pas daarna de eerste vraag; zo is één tik genoeg en gaat er tot dan niets de deur uit.
  if (declined || !searchOn) return stage === 'reading' ? <div className="min-h-[44px]" /> : searchRow;
  if (stage === 'first-question') return <RouteFirstQuestion model={model} onDecline={onDecline} />;
  // De adviesregel bovenaan (engine/placeAdvice.ts). Zonder regel (een vlakke training, geen startpunt, geen
  // kaart of hoogte) valt het scherm terug op de bestaande indeling met Start bij; nooit een leeg scherm en
  // nooit een stille Thuis.
  const line = advice?.line;
  const lead = line && advice ? <><PlaceAdviceLine view={line} onWhy={advice.onWhy} extra={model.startLine || undefined} />{advice.proposal}</> : null;
  const chips = (
    <>
      <StartChips model={model} />
      {model.startLine ? <p role="status" className="text-sm leading-snug" style={dim}>{model.startLine}</p> : null}
    </>
  );
  // Tijdens het lezen staat er een vaste hoogte: niets verspringt als de regel er is.
  if (stage === 'reading') return <div className="min-h-[44px]" />;
  if (stage === 'searching') {
    return (
      <div className="flex flex-col gap-2">
        {lead ?? chips}
        <RouteSearching key={model.searchKey} steps={model.steps} current={model.currentStep} limitLine={model.limitLine} limitMs={model.limitMs} height={BRIEFING_MAP_HEIGHT} />
        <div className="min-h-[64px]">{targetLine}</div>
      </div>
    );
  }
  // Je plek lukte niet: de vraag waar de lus begint, op de plek van de kaart; er wordt niet gezocht. De chips
  // Start bij blijven hier op de hoofdpagina (besluit 2026-11-14-geen-stille-thuis.md).
  if (stage === 'ask') {
    return (
      <div className="flex flex-col gap-2">
        {lead}
        {chips}
        <AskStart model={model} height={BRIEFING_MAP_HEIGHT} />
        {/* De kaart hier is stil (een veeg scrolt de pagina); slepen en knijpen in het blad en Hele kaart. */}
        {model.askCenter && <div><TextButton tone="dim" icon="verder" onClick={onBigger} data-sheet-from="">{BIGGER}</TextButton></div>}
        {targetLine}
      </div>
    );
  }
  if (stage === 'offline' || stage === 'timeout') {
    return (
      <div className="flex flex-col gap-2">
        <RouteFailure kind={stage} onRetry={model.retry} height={BRIEFING_MAP_HEIGHT} line={model.failLine} model={model} />
        {targetLine}
      </div>
    );
  }
  // Binnen is het advies: de regel, en de lus staat er niet (Anders kiezen heeft hem).
  if (advice && !advice.showLoop) return <div className="flex flex-col gap-2">{lead}</div>;
  return (
    <div className="flex flex-col gap-2">
      {lead ?? chips}
      <LoopPlace model={model} target={map.target} onBigger={onBigger} date={date} covered={advice?.covered ?? false} />
    </div>
  );
}

// De amberregels (veiligheid, niet gehaald doel), de stille kaart met één lus, en één bijschrift. Alles anders
// (de andere lus, de vorm, Bijsturen) staat in het blad Anders kiezen.
function LoopPlace({ model, target, onBigger, date, covered }: { model: RouteSearchModel; target: RouteSearchModel['target']; onBigger: () => void; date?: string; covered: boolean }) {
  const dim = { color: 'var(--color-ink-dim)' };
  const { plans, order, okStyles, picked, pickedOutcome } = model;
  if (!plans) return null;
  if (okStyles.length === 0) {
    return (
      <div className="flex flex-col items-start gap-1">
        {loopFailures(plans, order, target.ascentM < MIN_ASCENT_TARGET_M, target).map((f) => (
          <p key={f.style ?? 'search'} className="text-sm leading-snug" style={dim}>{f.style ? `${ROUTE_STYLE_NAME[f.style]}: ${f.text}` : f.text}</p>
        ))}
        <TextButton tone="dim" onClick={model.retry}>Opnieuw zoeken</TextButton>
      </div>
    );
  }
  const proposal = pickedOutcome?.ok ? pickedOutcome.proposal : undefined;
  const notes = proposal ? proposalNotes(proposal, target) : [];
  // Viel de eerste lus weg (bij een heuveltraining Heen en weer), dan zegt de regel dat het een andere is.
  const fellBack = fellBackLine(order[0], picked, plans[order[0]].ok, ROUTE_STYLE_NAME);
  const amber = proposal ? splitLoopNotes(proposal, target, notes, { covered }).amber : [];
  return (
    <div className="flex flex-col gap-2">
      {fellBack && <p className="text-sm leading-snug" style={dim}>{fellBack}</p>}
      {amber.map((note) => <p key={note} className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{note}</p>)}
      {model.mapStartPoint && (
        // De stille kaart: alleen de gekozen lus met de ring bij de start, geen knoppen; een tik opent Groter,
        // waar Kaart of Luchtfoto en de bronnen staan (besluit 2026-11-12-route-blok.md).
        <RouteMap
          routes={briefingRoutes(model.mapRoutes, picked)}
          chosen={picked}
          start={model.mapStartPoint}
          base={model.base}
          onChoose={model.setChosen}
          onStart={model.startOnMap}
          onNoMap={model.markNoMap}
          height={BRIEFING_MAP_HEIGHT}
          photo={model.photo}
          piece={proposal ? climbStretch(proposal) : undefined}
          onOpen={onBigger}
        />
      )}
      {proposal && picked && (
        <div>
          <Eyebrow tone="var(--color-ink-dim)">{ROUTE_STYLE_NAME[picked]}</Eyebrow>
          <p className="text-sm tabular-nums leading-snug" style={{ color: 'var(--color-ink)' }}>{loopTitle(proposal, target, notes)} · {proposalFacts(proposal, target)}<LoopMark proposal={proposal} target={target} /><BriefingMark proposal={proposal} noMap={!!model.mapRetry} onNoMap={onBigger} /></p>
        </div>
      )}
      {date && proposal && <RouteInfo proposal={proposal} target={target} paceSecKm={model.paceSecKm} date={date} compact />}
      {/* Ontbrak de kaart van de omgeving, dan staat dat als pictogram naast de afstand; de uitleg, Opnieuw en de
          ouderdom van de kaart staan in het blad Route (I-160, besluit 2026-12-01-echte-lus.md). */}
    </div>
  );
}

// Het blad Route achter Groter: de volle kaart en de lange tekst, met de regie van de Briefing.
function BigRouteSheet({ template, model, date, onClose, onDecline, advice }: { template: SessionTemplate; model: RouteSearchModel; date: string; onClose: () => void; onDecline: () => void; advice: RouteAdviceUi }) {
  const { closing, requestClose, sheetRef } = useSheetClose(() => {
    // Sluit het blad midden in het kiezen van een punt, dan blijft Andere lus niet half open staan.
    model.other.cancelVia();
    onClose();
  });
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex min-h-full flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--rand-onder),32px)]">
            <div className="-mt-2"><SheetHeader eyebrow={template.name} title="Route" onClose={requestClose} /></div>
            <RoutePanelView model={model} date={date} onDecline={() => { onDecline(); requestClose(); }} advice={advice} />
          </Card>
        </div>
      </div>
    </Portal>
  );
}

// Het blad achter Eten en drinken: de regel over drinken (zoals De avond ervoor) en Eten onderweg.
// `forecast` is de voorspelling die de lijst ook leest: van huis, of van de gekozen plek ver weg.
function FuelDetail({ template, date, minutes, outdoor, forecast }: { template: SessionTemplate; date: string; minutes: number; outdoor: boolean; forecast: WeatherForecast | undefined }) {
  const { settings, sessionLogs } = useAppData();
  const drink = outdoor ? drinkLine({ template, minutes, forecast, logs: sessionLogs, date, now: new Date(), sweatEntries: settings.sweatEntries }) : undefined;
  const fuel = fuelOn(settings) ? fuelForTraining(template, minutes) : undefined;
  return (
    <div className="flex flex-col gap-2">
      {drink && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{drink}</p>}
      {fuel && fuelCardLines(fuel).map((line, i) => (
        <p key={line} className={i === 0 ? 'text-sm leading-relaxed' : 'text-xs leading-relaxed'} style={{ color: i === 0 ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{line}</p>
      ))}
    </div>
  );
}

// Route naar Garmin Connect voor de gekozen lus, of het bestand downloaden: één uitkomst onder de knop,
// en nooit langer bezig dan de grens.
function useSendRoute(model: RouteSearchModel, date: string) {
  const [done, setDone] = useState<{ send: RouteSendOutcome } | { file: RouteFileResult } | 'busy' | undefined>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // `file`: altijd het bestand (GPX downloaden als tekstknop in Anders kiezen), ook met een koppeling.
  async function go(style: RouteStyle, proposal: { points: Parameters<typeof routeGpx>[0]; distanceM: number }, file: boolean) {
    setDone('busy');
    const gpx = routeGpx(proposal.points, gpxCourseName(style, proposal.distanceM));
    // Versturen en downloaden hebben elk een grens in tijd (storage/routeSend.ts, storage/routeFile.ts)
    // en geven altijd een uitkomst: de knop blijft nooit op bezig staan.
    const result: { send: RouteSendOutcome } | { file: RouteFileResult } = model.sender && !file
      ? { send: await sendRouteGpx(gpx, style, date, model.sender) }
      : { file: await saveRouteGpx(gpx, style, date) };
    if (mounted.current) setDone(result);
  }
  return {
    busy: done === 'busy',
    line: routeOutcomeLine(!!model.sender && !(typeof done === 'object' && 'file' in done), done === 'busy' ? undefined : done),
    go,
  };
}

// De hoogte van een element, ook als hij verandert (een uitkomstregel boven de knop).
function useHeight<T extends HTMLElement>(): [(el: T | null) => void, number | undefined] {
  const [height, setHeight] = useState<number | undefined>();
  const observer = useRef<ResizeObserver | undefined>(undefined);
  // Eén functie voor het hele leven van de pagina: React roept hem alleen bij erbij komen en weggaan.
  const ref = useCallback((el: T | null) => {
    observer.current?.disconnect();
    observer.current = undefined;
    if (!el) return;
    const measure = () => setHeight((h) => (h === el.offsetHeight ? h : el.offsetHeight));
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      observer.current = new ResizeObserver(measure);
      observer.current.observe(el);
    }
  }, []);
  return [ref, height];
}

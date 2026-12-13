// ASCEND: de regie van Route voorstellen, los van wat er getekend wordt. De eerste vraag, het startpunt
// (de chips Start bij: Waar je nu bent, Thuis, je bewaarde plekken of Andere plek; Ongeveer uit de instelling; een getikt punt op de kaart), de zoektocht met zijn grens in tijd en
// de gekozen lus. Stond eerst in components/RoutePanel.tsx; nu delen het blad Route en de Briefing
// (components/TrainingBriefing.tsx, spoor 5) dezelfde regie, en het blad achter Groter in de Briefing
// dezelfde staat: de lus die je daar kiest, is de lus in de Briefing, zonder tweede zoektocht.
//
// `enabled`: of er gezocht mag worden. De Briefing zet hem pas aan bij het openen (instelling Lus
// zoeken, vandaag en morgen) of na een tik; tot dan gaat er niets de deur uit, ook geen vraag om je
// plek. `closing`: het blad of scherm gaat dicht; dan stopt het zoeken meteen.
// Een tik op een chip, een gezochte plek of Start hier geldt voor deze training; alleen Maak dit Thuis
// en Bewaar als plek bewaren een plek (besluiten 2026-11-11-route-start.md en 2026-11-12-andere-plek.md).
// Een gekozen plek blijft wel per geplande training staan tot de dag voorbij is
// (2026-11-15-avond-ervoor-kent-de-plek.md). Plant niets en bewaart geen lus.
// `walk`: een wandeling die je zelf plant (Wandeling plannen op Vandaag, engine/walkPlan.ts#walkPlanTarget)
// in plaats van een training; dezelfde zoektocht met dat doel, zonder geplande training en zonder plek per training.

import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { SessionTemplate } from '../models/training';
import type { RoutePoint, RouteProposal, RouteStyle, RouteTarget } from '../models/route';
import { useAppData } from '../state/AppDataContext';
import { judgmentOptions, pacesFromLogs } from '../engine/testJudgment';
import { loadBodyKg } from '../engine/weightTrend';
import { firstLoopStyle, roundStart, routeTarget, runPaceSecKm, walkKind } from '../engine/routeTarget';
import { mapAgeLine, plansWithPriority, renotedProposal, searchLines, type LoopPriority, type PlanOutcome } from '../engine/routePlanner';
import { driveLimitMinutes, loopChoiceRows, outdoorPlus, ascentLengthFor, resolveAscentLean, resolveDriveLimit, resolveLoopPriority, type LoopChoiceRow, type OutdoorPlus } from '../engine/routeClimbPlan';
import { loopShapeOf, mapMissing, mapRetryLine, repeatPercent, type MapRetryState } from '../engine/routeSheet';
import { retryRouteMap } from '../storage/routeMapRetry';
import type { TerrainFailure } from '../models/nearbyTerrain';
import { TRAINING_SPOTS } from '../data/trainingSpots';
import { spotsPageFor } from '../engine/trainingSpots';
import { findOtherLoop, findRoutes, grantRouteConsent, hasRouteConsent, PROPOSAL_LIMIT_MS, type RouteSearch, type RouteSearchStep } from '../storage/routeProposal';
import { askMapCenter, locateAnswerCounts, locateNow, maySearch, planStart, startView, resolveRouteStart, type AskMapCenter, roundExact, roundHere, startFailureReason, type RouteStartMode, type StartPick } from '../engine/routeStart';
import { getRouteStartPoint, locateStartHere, saveRouteStartPoint, START_LOCATE_LIMIT_MS, startFromMap, type StartLocation } from '../storage/routeStart';
import { homeFromStartPoint, placeNeed, placeReachKm, savedStartChips, startChoices, type StartChip } from '../engine/places';
import { showHillsNearby } from '../engine/overviewSettings';
import type { NearbyAsk } from './NearbyPlaces';
import { placeLabel, placeToSave, savedAt, type FoundPlace } from '../engine/placeSearch';
import { readPlaceStore, savePlace } from '../storage/places';
import { readStartPlaceChoices, saveStartPlaceChoice } from '../storage/startPlaceChoice';
import { peekAscentAsks, readAscentAsks, saveAscentAsk, subscribeAscentAsks } from '../storage/ascentAsk';
import { ascentAsk, askFor, loweredAscent, type AscentAskView } from '../engine/ascentAsk';
import { choiceFor, restoredStart } from '../engine/startPlaceChoice';
import type { Place } from '../models/place';
import { makeId } from '../utils/id';
import { todayISO } from '../utils/dates';
import { searchLimitLine, searchSteps, type SearchStep } from '../engine/routeSearchSteps';
import { loadMapLibre } from '../integrations/mapLibre';
import { isOffline } from '../integrations/routing';
import { routeSender } from '../storage/routeSend';
import type { FileSender } from '../integrations/fileSender';
import { withTimeout } from '../utils/withTimeout';
import { resolveMapBase, resolveMapPhoto, type MapBase, type MapPhoto, type MapRoute } from '../engine/routeMap';
import { routeSheetParts, routeSheetStage, searchFailLine, type RouteSheetPart, type RouteSheetStage } from '../engine/routeSheet';
import { INITIAL_SEARCH_STATE, answerFor, currentAdjust, failLineFor, needsSearch, pendingStale, searchKey, searchReducer } from '../engine/routeSearchState';
import { adjustKey, adjustSummary, avoidPiece, canReverse, isAdjusted, loopPieces, reverseProposal, searchTarget, stepDistance, type AdjustAction, type LoopAdjust, type LoopPiece } from '../engine/routeAdjust';

import { reverseLoop, type OtherLoopChoice } from '../engine/routeOtherLoop';
import { orientByWind, pinWind, windForStart, windLine, type WindPin } from '../engine/routeWind';
import { usualStartHour } from '../engine/weather';
import { heightPairs as pairsOf, type HeightPair } from '../engine/heightCalibration';
import { resolveHeightCheckMode } from '../engine/routeClimbPlan';

const CONSENT_LIMIT_MS = 3000;
export const SOURCE_NAME = { brouter: 'BRouter', valhalla: 'Valhalla' } as const;

type StartAnswer = { ok: true; point: RoutePoint } | { ok: false; line: string };

export interface RouteSearchModel {
  stage: RouteSheetStage;
  lat: number | undefined;
  lon: number | undefined;
  target: RouteTarget;
  // Alleen bij een terugval of een afwijking van de chip (Thuis ontbreekt, je plek lukte niet, Ongeveer, een getikt punt); anders leeg.
  startLine: string;
  // De chips Start bij (engine/places.ts#startChoices) en welke gekozen is; een tik geldt voor deze training.
  startChips: StartChip[];
  // De gekozen chip: `here`, `home`, `other` of het id van een bewaarde plek (zie chipKey).
  startChip: string;
  // De bewaarde plekken voor het blad Andere plek: Thuis bovenaan, dan de rest (engine/places.ts#savedStartChips).
  savedStarts: StartChip[];
  // Je bewaarde plekken, Thuis erbij (voor de plekregel, engine/placeAdvice.ts).
  savedPlaces?: Place[];
  // De plek die nu bij Start bij gekozen is (een bewaarde of gezochte plek, geen getikt punt), en Thuis
  // als die gelezen is: voor het weer van de gekozen plek in de Briefing (engine/placeWeather.ts).
  placeStart: { name: string; point: RoutePoint } | undefined;
  homePoint: RoutePoint | undefined;
  pickStart: (chip: StartChip) => void;
  // Andere plek: een treffer uit het blad Nieuwe plek geldt voor deze training, zoals Start hier.
  choosePlace?: (found: FoundPlace) => void;
  // Bewaar als plek bij een gezochte plek die nog niet bewaard is; undefined als dat niet kan.
  keepName?: string;
  keepPlace?: () => Promise<boolean>;
  // Je eigen plek als stip: alleen de precieze plek die de zoektocht al vond (50 m of beter).
  mePoint: RoutePoint | undefined;
  // Maak dit Thuis bij een getikt punt: het enige dat hier iets bewaart.
  hasHome: boolean;
  makeHome: ((point: RoutePoint) => Promise<boolean>) | undefined;
  // Het getikte punt waar de lus nu begint (Start hier), voor Bewaar als plek.
  tapPoint: RoutePoint | undefined;
  // De eerste vraag.
  choose: (next: RouteStartMode) => Promise<void>;
  // De lussen, als ze er zijn.
  order: RouteStyle[];
  plans: Record<RouteStyle, PlanOutcome> | undefined;
  okStyles: RouteStyle[];
  picked: RouteStyle | undefined;
  pickedOutcome: PlanOutcome | undefined;
  setChosen: (style: RouteStyle) => void;
  // De kaart.
  mapRoutes: MapRoute[];
  mapStartPoint: RoutePoint | undefined;
  base: MapBase;
  // Kaart of Luchtfoto (de stand Luchtfoto van de instelling Ondergrond, engine/routeMap.ts#resolveMapGround); setPhoto bewaart de keuze van de schakelaar op de kaart.
  photo: MapPhoto;
  setPhoto: (v: MapPhoto) => void;
  hereMode: boolean;
  noMap: boolean;
  markNoMap: () => void;
  startOnMap: (from: { tap: RoutePoint }) => Promise<StartAnswer>;
  // Tijdens het zoeken. `searchKey` wisselt bij elke nieuwe zoektocht (ook na een tik op een chip): de balk begint dan opnieuw.
  steps: ReturnType<typeof searchSteps>;
  currentStep: SearchStep;
  limitLine: string;
  limitMs: number;
  searchKey: string;
  // Na het zoeken.
  foundLines: string[];
  // Eén regel als de kaart van de omgeving ontbrak of oud was; anders leeg (engine/routePlanner.ts#mapAgeLine).
  mapLine: string;
  sources: string[];
  // De hoogte van een getoonde lus kwam uit de tegels van Mapterhorn (integrations/elevationTiles.ts).
  heightFromTiles?: boolean;
  // De ijkparen voor de marge bij de stijging (engine/heightCalibration.ts); undefined als Hoogte ijken geen marge toont.
  heightPairs?: HeightPair[];
  // Plekken in de buurt voor het blad Andere plek (I-216): alleen bij een training die om een plek vraagt (hoogte of lang).
  nearby?: NearbyAsk;
  parts: RouteSheetPart[];
  retry: () => void;
  // Je plek lukte niet: de reden, en of er een Thuis is om te kiezen. Geen zoektocht tot een tik.
  ask: { line: string; homeOffered: boolean } | undefined;
  // Bij de vraag: het midden van de kaart zonder lus (engine/routeStart.ts#askMapCenter); nooit een startpunt.
  askCenter?: AskMapCenter;
  // Opnieuw: één nieuwe vraag om je plek (een nieuwe poging).
  retryHere: () => void;
  // De regel als zoeken niet lukte: geen verbinding, of welke stap niet op tijd was.
  failLine: string;
  // De weg naar de app van je horloge op dit toestel; null: alleen GPX downloaden.
  sender: FileSender | null;
  // Wat de training vraagt; `target` is wat er nu gezocht wordt (na Langer of Korter).
  trainingTarget: RouteTarget;
  // Het tempo waarop de afstand van een looptraining is bepaald, voor de tijd van de lus (engine/routeInfo.ts); niet bij wandelen.
  paceSecKm?: number;
  // Bijsturen (engine/routeAdjust.ts): geldt voor deze lus zolang het blad open is, plant en bewaart niets.
  adjust: LoopAdjust;
  adjustLine: string;
  // De regel als bijsturen niet lukte (de lus bleef zoals hij was), anders leeg.
  adjustFail: string;
  canReverse: boolean;
  reverse: () => void;
  stepLength: (dir: 'longer' | 'shorter') => void;
  avoidStretch: (piece: LoopPiece) => void;
  resetAdjust: () => void;
  // De gekozen lus in stukken, met afstand en hoogtemeters.
  pieces: LoopPiece[];
  // Andere lus (engine/routeOtherLoop.ts): een eenmalige afwijking van de lus die nu staat, zonder de instelling Soort lus te raken.
  other: {
    // Alleen bij een lus over paden; heen en terug over hetzelfde pad heeft geen andere kant.
    available: boolean;
    // Eén regel over de wind bij de lus die nu staat (engine/routeWind.ts#windLine); leeg bij zwakke of onbekende wind of de instelling uit.
    windLine: string;
    busy: boolean;
    // De regel als het niet lukte (de lus bleef zoals hij was); leeg als alles goed ging.
    failLine: string;
    // Wat er anders is aan de lus die nu staat (bijvoorbeeld dat er die kant op niets ligt); leeg als niets.
    note: string;
    pick: (choice: OtherLoopChoice) => void;
    retry: (() => void) | undefined;
    // Via een punt: de kaart staat in kiesstand tot er een punt is of je annuleert. Het punt staat alleen in het geheugen.
    choosing: boolean;
    beginVia: () => void;
    cancelVia: () => void;
    applyVia: (point: RoutePoint) => void;
    // De lus die nu staat gaat langs een punt; Zonder punt brengt hem terug naar de gewone lus.
    viaActive: boolean;
    clearVia: () => void;
  };
  // I-160: Hoogtemeters halen of Afstand houden (leeg als er niets te kiezen is); een tik wisselt Simpel
  // zonder nieuwe zoektocht en verandert de training niet.
  loopChoice?: { rows: LoopChoiceRow[]; pick: (p: LoopPriority) => void };
  // De derde rij als buiten te weinig hoogte geeft: een helling of trap uit de gids, of de loopband.
  plus?: OutdoorPlus & { href: string };
  // Het voorstel Minder hoogtemeters (engine/ascentAsk.ts): Akkoord verlaagt de vraag van deze training, Niet nu laat hem
  // staan en het voorstel komt er niet terug. Na Akkoord: Terugzetten.
  ascent?: { view: AscentAskView; accept: () => void; later: () => void; undo: () => void };
  // De kaart van de omgeving ontbrak: de regel bovenaan en Opnieuw proberen (alleen de kaart, dan opnieuw zoeken).
  mapRetry?: { line: string; busy: boolean; run: () => void };
}

export type RouteSearchFor = { template: SessionTemplate; walk?: undefined } | { template?: undefined; walk: RouteTarget };

export function useRouteSearch({ template, walk, date, closing = false, enabled = true, sessionId, modalityKey }: RouteSearchFor & { date: string; closing?: boolean; enabled?: boolean; sessionId?: string; modalityKey?: string }): RouteSearchModel {
  const { settings, program, sessionLogs, updateSettings, weather, templates: allTemplates } = useAppData();
  const place = settings.homeLocation;
  const lat = place?.lat;
  const lon = place?.lon;
  const [consent, setConsent] = useState<boolean | undefined>();
  // De gelukte antwoorden per sleutel, het mislukte antwoord van nu, de bijsturing en wat nog zoekt
  // (engine/routeSearchState.ts): nooit zoeken voor een sleutel die er al is, nooit vanzelf opnieuw.
  const [searchState, dispatch] = useReducer(searchReducer, INITIAL_SEARCH_STATE);
  const [attempt, setAttempt] = useState(0);
  // Het eigen startpunt (de plek Thuis): undefined zolang we lezen, null als er geen is, 'unread' als
  // de opslag niet op tijd of met een fout antwoordde (dan nooit raden dat er geen Thuis is).
  const [stored, setSaved] = useState<RoutePoint | null | 'unread' | undefined>();
  const homeUnread = stored === 'unread';
  const saved = stored === 'unread' ? null : stored;
  // Een tik op een chip Start bij: voor deze training, niet bewaard.
  const [startPicked, setStartPicked] = useState<StartPick | undefined>();
  // Start hier: een getikt punt, alleen voor deze zoektocht; niet bewaard.
  const [mapStart, setMapStart] = useState<RoutePoint | undefined>();
  // Een bewaarde plek (chip) of een gezochte plek (Andere plek), voor deze training. Met een geplande training
  // en de instelling Gekozen plek onthouden blijft hij staan tot de dag voorbij is (storage/startPlaceChoice.ts).
  // `key` is het id van de bewaarde plek, of `other` bij een treffer die nog niet bewaard is.
  // `saveId` blijft bij een treffer gelijk: een tweede tik op Bewaar als plek na een trage opslag overschrijft dezelfde plek.
  const [startPlace, setStartPlace] = useState<{ key: string; name: string; point: RoutePoint; found?: FoundPlace; saveId?: string } | undefined>();
  // Je bewaarde plekken behalve Thuis (Plekken spoor 1); leeg als de opslag niet antwoordt.
  const [places, setPlaces] = useState<Place[]>([]);
  // De lus die je op de kaart koos; zonder keuze de eerste.
  const [chosen, setChosen] = useState<RouteStyle | undefined>();
  // Waar je nu bent: de plek van deze poging (één vraag per zoektocht), of de reden dat het niet lukte.
  const [here, setHere] = useState<{ attempt: number; found: StartLocation } | undefined>();
  // De stap die nu loopt, voor RouteSearching; hoort bij één zoektocht (de sleutel).
  const [step, setStep] = useState<{ key: string; step: RouteSearchStep } | undefined>();
  // De kaart kon bij deze zoektocht niet tekenen: de rijen zeggen dan niet doorgetrokken of gestreept.
  const [noMapKey, setNoMapKey] = useState<string | undefined>();
  // Andere lus: de gekozen variant (geldt voor één zoektocht, de sleutel), of hij zoekt, en de regel als het niet lukte.
  const [variant, setVariant] = useState<{ key: string; style: RouteStyle; proposal: RouteProposal; note?: string; via?: true } | undefined>();
  // Het punt kiezen geldt voor één zoektocht (de sleutel): een nieuwe zoektocht wist het.
  const [viaChoosingKey, setViaChoosingKey] = useState<string | undefined>();
  const [otherBusy, setOtherBusy] = useState<string | undefined>();
  const [otherFail, setOtherFail] = useState<{ key: string; line: string; choice: OtherLoopChoice } | undefined>();
  const otherStop = useRef<AbortController | undefined>(undefined);
  const mounted = useRef(true);
  const locateStop = useRef(new AbortController());
  // De poging waarvoor je plek al gevraagd is: nooit een tweede vraag in dezelfde poging, ook niet na een tik op een chip.
  const askedFor = useRef<number | undefined>(undefined);
  useEffect(() => {
    mounted.current = true;
    // Een nieuwe controller per mount: in StrictMode draait dit twee keer, en een afgebroken signaal van de
    // eerste ronde zou elke locatievraag en Start hier daarna weggooien (Warden).
    const stop = new AbortController();
    locateStop.current = stop;
    return () => {
      mounted.current = false;
      stop.abort();
      otherStop.current?.abort();
    };
  }, []);
  // Grote wegen mijden in de aanvraag aan de routeplanner (standaard aan).
  const avoidBigRoads = settings.routeAvoidBigRoads !== false;
  // Een wandeltraining rekent met je lichaamsgewicht voor de rugzak op je eigen klimtempo (engine/hikeTarget.ts).
  // Eén keer per training, logs of instellingen: het klimtempo en de testtempo's lopen alle logs door.
  // De keuze Minder hoogtemeters van deze geplande training (storage/ascentAsk.ts), gelezen en gevolgd.
  const [asks, setAsks] = useState(() => peekAscentAsks());
  useEffect(() => {
    let alive = true;
    void withTimeout(readAscentAsks(), CONSENT_LIMIT_MS).then((m) => alive && setAsks(m), () => undefined);
    const stop = subscribeAscentAsks(() => setAsks(peekAscentAsks()));
    return () => {
      alive = false;
      stop();
    };
  }, []);
  const askOn = settings.routeAscentAsk !== false;
  const ascentChoice = askOn && !walk ? askFor(asks ?? {}, sessionId, date, todayISO()) : undefined;
  const lowered = loweredAscent(ascentChoice);
  const trainingTarget = useMemo(
    () => {
      const base = walk ?? routeTarget({ template, date, program, logs: sessionLogs, testPace: pacesFromLogs(sessionLogs, judgmentOptions(settings, allTemplates)).paces?.easy, bodyKg: loadBodyKg(settings), ...(modalityKey ? { modalityKey } : {}), runOver: settings.routeRunOver, ...(lowered !== undefined ? { loweredAscentM: lowered } : {}) });
      // Een looptraining krijgt zijn grens van routeTarget; Wandeling plannen (walk) is een wandeling en houdt de zijne.
      // Rondje: de ruimte in de lengte en het dubbel lopen (besluit 2026-12-01-echte-lus.md), voor lopen en wandelen.
      return { ...base, ...(settings.routeLoopBand !== undefined ? { loopBand: settings.routeLoopBand } : {}), ...(settings.routeLoopRepeat !== undefined ? { loopRepeat: settings.routeLoopRepeat } : {}) };
    },
    [walk, template, date, program, sessionLogs, settings, allTemplates, modalityKey, lowered],
  );
  // De eerste lus volgt de training: Heen en weer bij herhalingen op een helling, anders de instelling Soort lus.
  const first = firstLoopStyle(trainingTarget, settings.routeStyle);

  const paceSecKm = useMemo(
    () => (walk || !template || walkKind(template) ? undefined : runPaceSecKm(sessionLogs, template.id, date, pacesFromLogs(sessionLogs, judgmentOptions(settings, allTemplates)).paces?.easy)),
    [walk, template, date, sessionLogs, settings, allTemplates],
  );

  useEffect(() => {
    let alive = true;
    // Hangt de opslag, dan komt na een paar seconden gewoon de vraag.
    void withTimeout(hasRouteConsent(), CONSENT_LIMIT_MS).catch(() => false).then((ok) => {
      if (alive) setConsent(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  // De plek die je eerder voor deze geplande training koos (instelling Gekozen plek onthouden): hij staat
  // er weer bij het openen, voordat er gezocht wordt (engine/startPlaceChoice.ts).
  const rememberOn = !!sessionId && settings.rememberStartPlace !== false;
  // Een tik voordat de opslag antwoordde gaat voor: dan wordt er niets teruggezet.
  const touched = useRef(false);
  useEffect(() => {
    let alive = true;
    const home = withTimeout(getRouteStartPoint(), CONSENT_LIMIT_MS).then((p) => p ?? null, () => 'unread' as const);
    const back = rememberOn
      ? withTimeout(Promise.all([readStartPlaceChoices(), readPlaceStore()]), CONSENT_LIMIT_MS).then(
        ([map, read]) => restoredStart(choiceFor(map, sessionId, date, todayISO()), read.ok ? read.places : undefined),
        () => undefined,
      )
      : Promise.resolve(undefined);
    void Promise.all([home, back]).then(([p, again]) => {
      if (!alive) return;
      if (again && !touched.current) setStartPlace({ key: again.placeId ?? 'other', name: again.name, point: again.point, ...(again.found ? { found: again.found, saveId: makeId('place') } : {}) });
      // Trage of kapotte opslag: Thuis is onbekend, niet afwezig. De regel zegt dat; Maak dit Thuis staat er dan niet.
      setSaved(p);
    });
    return () => {
      alive = false;
    };
    // Eén keer bij het openen: een latere keuze staat al in de regie.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Onthoud of wis de plek van deze training. Mislukt bewaren is niet erg: dan begint de lus de volgende keer zoals vroeger.
  function remember(choice: { name: string; lat: number; lon: number; placeId?: string; found?: FoundPlace } | undefined) {
    touched.current = true;
    if (!rememberOn || !sessionId) return;
    void saveStartPlaceChoice(sessionId, choice ? { ...choice, date } : undefined);
  }

  useEffect(() => {
    let alive = true;
    void withTimeout(readPlaceStore(), CONSENT_LIMIT_MS).then((read) => {
      if (alive && read.ok) setPlaces(read.places.filter((p) => !p.home));
    }, () => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const mode = resolveRouteStart(settings.routeStart);
  // Wie al ja zei voor er een keuze voor het startpunt was, krijgt de vraag nog één keer: zonder keuze
  // zou de lus stil op Ongeveer blijven en zie je Thuis, vanaf je deur nooit.
  const asked = consent === true && settings.routeStart !== undefined;
  const homePlace = saved ? homeFromStartPoint(saved, todayISO()) : undefined;
  const allPlaces = homePlace ? [homePlace, ...places] : places;
  // Je plek van deze poging (één vraag per poging), of de reden dat het niet lukte.
  const hereFound = here?.attempt === attempt ? here.found : undefined;
  const plan = stored === undefined ? undefined : planStart({ mode, home: saved, homeUnread, picked: startPicked, tap: mapStart, place: startPlace?.point, found: hereFound });
  const chipKey = startPlace?.key ?? plan?.chip ?? (mode === 'exact' && saved ? 'home' : 'here');
  const chips = startChoices(mode, allPlaces, undefined, chipKey, startPlace?.key === 'other' ? startPlace.name : undefined).chips;
  // Wat het plan betekent (engine/routeStart.ts#startView): mag er gezocht worden, de vraag als je plek
  // niet lukte, de regel, en of Je plek bepalen een stap is (alleen bij een verse plek van deze poging).
  const start = startView(plan);
  const hereMode = start.hereMode;
  const planKind = plan?.kind;
  const locatingHere = planKind === 'locate';
  const exactPoint = plan && 'point' in plan ? plan.point : undefined;
  const exactLat = exactPoint?.lat;
  const exactLon = exactPoint?.lon;
  // Heuvels rond je plek van nu op ongeveer 100 m; rond Thuis of een getikt punt op dat punt.
  const terrainAt = plan?.kind === 'here' ? roundHere(plan.point) : undefined;
  const terrainLat = terrainAt?.lat;
  const terrainLon = terrainAt?.lon;
  // Je plek lukte niet: vragen, niet zoeken (nooit stil terug op Thuis, besluit 2026-11-14-geen-stille-thuis.md).
  const ready = start.ready;
  // Een gekozen andere plek (bewaard of gezocht) staat met haar naam in de vaste regel onder de chips, niet in
  // een eigen regel die verspringt (review 14 november).
  const startLine = plan?.kind === 'place' && startPlace ? `Bij ${startPlace.name}.` : start.line;
  // Bijsturen hoort bij dit startpunt en deze training.
  const adjustBase = `${lat}|${lon}|${exactLat}|${exactLon}|${trainingTarget.distanceKm}|${trainingTarget.ascentM}`;
  const adjust = currentAdjust(searchState, adjustBase);
  // Een bijsturing die nog zoekt bij een ander startpunt of een andere poging vervalt.
  if (pendingStale(searchState, adjustBase, attempt)) dispatch({ type: 'drop' });
  // Het hele doel, ook de duur en wat de training aan hoogtemeters vraagt: de zinnen van de planner lezen ze.
  // Stabiel op de inhoud, met elk veld: een gelijk doel uit nieuwe logs breekt een lopende zoektocht nooit af,
  // en een nieuw veld van het doel gaat vanzelf mee naar findRoutes.
  const trainingSig = JSON.stringify(trainingTarget);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableTraining = useMemo(() => trainingTarget, [trainingSig]);
  const target: RouteTarget = useMemo(() => searchTarget(stableTraining, adjust.deltaKm), [stableTraining, adjust.deltaKm]);
  const { ascentM } = target;
  const avoid = adjust.avoid;

  // Sluiten stopt ook een vraag om je plek die nog loopt: daarna gaat er niets meer uit.
  useEffect(() => {
    if (closing) locateStop.current.abort();
  }, [closing]);
  // Sluiten stopt ook een Andere lus die nog zoekt.
  useEffect(() => {
    if (closing) otherStop.current?.abort();
  }, [closing]);

  useEffect(() => {
    if (closing || !enabled || !asked || !locateNow(planKind, askedFor.current, attempt)) return;
    askedFor.current = attempt;
    const closed = locateStop.current.signal;
    // Eén vraag om de plek, met dezelfde grens van 50 m als Thuis; er wordt niets bewaard. Een tik op een
    // chip breekt deze vraag niet af: het antwoord blijft voor deze poging, zodat terug naar Waar je nu bent geen tweede vraag is.
    void locateStartHere({ persist: false, signal: closed }).then((result) => {
      // Alleen voor de poging die hem stelde: een laat antwoord van een oude poging overschrijft het nieuwe nooit.
      if (!closed.aborted && mounted.current && locateAnswerCounts(askedFor.current, attempt)) setHere({ attempt, found: result });
    });
  }, [closing, enabled, asked, planKind, attempt]);

  // Eén zoektocht per plek, training en poging; zolang het antwoord van deze sleutel er niet is, zoekt het paneel.
  // Simpel met een keuze (I-160): de zoektocht geeft beide; welke eerst staat volgt de instelling of je tik.
  const advisedPriority = resolveLoopPriority(settings.routeLoopPriority, trainingTarget);
  const driveLimit = driveLimitMinutes(resolveDriveLimit(settings.routeDriveMinutes));
  const lengthFactor = ascentLengthFor(settings.routeAscentLength, !walk && !!template && !walkKind(template));
  const ascentLean = resolveAscentLean(settings.routeAscentLean);
  const [priorityPick, setPriorityPick] = useState<LoopPriority | undefined>();
  const priority = priorityPick ?? advisedPriority;
  const keyBase = `${attempt}|${lat}|${lon}|${exactLat}|${exactLon}|${terrainLat}|${terrainLon}|${trainingTarget.distanceKm}|${ascentM}|${advisedPriority}|${driveLimit ?? 'free'}|${lengthFactor}|${ascentLean}`;
  const key = searchKey(keyBase, adjust);
  const search: RouteSearch | 'busy' = answerFor(searchState, key);
  const searchNeeded = needsSearch(searchState, key);
  // De sleutel die nu geldt, voor een antwoord dat binnenkomt: een laat antwoord telt niet.
  const keyNow = useRef(key);
  useEffect(() => {
    keyNow.current = key;
  });

  useEffect(() => {
    if (!maySearch({ closing, enabled, asked, ready, searchNeeded, hasPlace: lat !== undefined && lon !== undefined }) || lat === undefined || lon === undefined) return;
    const stop = new AbortController();
    // De kaartcode alvast laden, zodat de kaart er meteen is als de lussen er zijn. Een fout zegt de kaart zelf.
    void loadMapLibre().catch(() => undefined);
    const onStep = (s: RouteSearchStep) => {
      if (!stop.signal.aborted) setStep({ key, step: s });
    };
    const terrainPoint = terrainLat !== undefined && terrainLon !== undefined ? { lat: terrainLat, lon: terrainLon } : undefined;
    // findRoutes heeft zelf een grens in tijd en gooit nooit: "Lussen zoeken" blijft nooit staan.
    void findRoutes({ lat, lon }, target, { signal: stop.signal, onStep, terrainAt: terrainPoint, loop: { priority: advisedPriority, maxLengthFactor: lengthFactor, ascentLean, ...(driveLimit !== undefined ? { driveLimitMin: driveLimit } : {}) }, avoidBigRoads, ...(avoid.length > 0 ? { avoid } : {}) }, exactLat !== undefined && exactLon !== undefined ? { lat: exactLat, lon: exactLon } : undefined).then((result) => {
      if (!stop.signal.aborted) dispatch({ type: 'answer', key, answer: result, currentKey: keyNow.current });
    });
    // Sluit het paneel of begint een nieuwe zoektocht, dan gaat er voor deze geen aanroep meer de deur uit.
    return () => stop.abort();
    // De sleutel bevat het punt; de afhankelijkheden zijn dezelfde getallen.
  }, [closing, enabled, asked, ready, searchNeeded, lat, lon, exactLat, exactLon, terrainLat, terrainLon, target, avoid, avoidBigRoads, key, advisedPriority, driveLimit, lengthFactor, ascentLean]);

  // Start hier: het getikte punt geldt voor deze zoektocht en wordt niet bewaard; Thuis verschuift niet.
  async function startOnMap(from: { tap: RoutePoint }): Promise<StartAnswer> {
    const found = await startFromMap(from, { signal: locateStop.current.signal });
    if (!found.ok) return { ok: false, line: startFailureReason(found.reason) };
    if (mounted.current) {
      // Het getikte punt is nu de start: de chip van een gekozen plek staat dan niet meer gekozen.
      setStartPlace(undefined);
      setMapStart(found.point);
      remember(undefined);
    }
    return found;
  }

  // Een chip: voor deze training. Een getikt punt vervalt; de zoektocht die liep stopt (nieuwe sleutel).
  // Andere plek opent het blad Nieuwe plek (StartChips); hier verandert die chip niets.
  function pickStart(chip: StartChip) {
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
    remember(undefined);
    const next: StartPick = chip.kind === 'home' ? 'home' : 'here';
    setStartPicked(next);
    // Waar je nu bent na een mislukte plek: een tik is een nieuwe poging, met één nieuwe vraag om je plek.
    if (next === 'here' && hereFound && !hereFound.ok && mode !== 'approx') setAttempt((n) => n + 1);
  }

  // Een treffer uit Nieuwe plek: ligt er al een bewaarde plek, dan is het die chip (Thuis ook); anders
  // staat zijn naam op Andere plek. Geldt voor deze training, bewaart niets.
  function choosePlace(found: FoundPlace) {
    const known = savedAt(found, allPlaces);
    if (known?.home) return pickStart({ kind: 'home', label: known.name, placeId: known.id });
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

  // Bewaar als plek bij een gezochte plek: via de bestaande opslag (storage/places.ts#savePlace), nooit dubbel.
  // Daarna is het een chip zoals de andere bewaarde plekken.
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

  // Maak dit Thuis: bewust, bij een getikt punt. Thuis verhuist (naam en routes blijven); de instelling blijft.
  async function makeHome(point: RoutePoint): Promise<boolean> {
    const ok = await withTimeout(saveRouteStartPoint(point, 'map'), START_LOCATE_LIMIT_MS).catch(() => false);
    if (ok && mounted.current) setSaved(roundExact(point));
    return ok;
  }

  async function choose(next: RouteStartMode) {
    try {
      await withTimeout(grantRouteConsent(), CONSENT_LIMIT_MS);
      await withTimeout(updateSettings({ routeStart: next }), CONSENT_LIMIT_MS);
    } catch {
      // Niet bewaard: de keuze geldt dan niet en het paneel zoekt ongeveer.
    }
    if (mounted.current) setConsent(true);
  }

  const [sender] = useState(routeSender);

  const stage = routeSheetStage({
    hasPlace: lat !== undefined && lon !== undefined,
    consent,
    asked,
    savedKnown: saved !== undefined,
    ask: start.ask !== undefined,
    search,
  });

  const order: RouteStyle[] = first === 'simple' ? ['simple', 'adventure'] : ['adventure', 'simple'];
  const searchedPlans = search !== 'busy' && search.kind === 'plans' ? search.plans : undefined;
  // Hoogtemeters halen of Afstand houden: Simpel uit dezelfde zoektocht (engine/routePlanner.ts#plansWithPriority).
  const rawPlans = useMemo(() => (searchedPlans ? plansWithPriority(searchedPlans, priority, target) : undefined), [searchedPlans, priority, target]);

  // Wind (engine/routeWind.ts): de lus begint tegen de wind in, uit het weer dat er al is; zwak of onbekend is niets.
  // De wind van het uur waarop je meestal begint; een wandeling die je zelf plant begint nu.
  const startHour = template ? usualStartHour(template, sessionLogs, date).hour : undefined;
  const windStart = exactPoint ?? (lat !== undefined && lon !== undefined ? { lat, lon } : undefined);
  const liveWind = settings.routeWind !== false ? windForStart(weather.forecast, date, startHour, new Date(), windStart) : undefined;
  // De wind staat vast per zoektocht (engine/routeWind.ts#pinWind): komt er onder je hand een nieuwe voorspelling, dan draait de lus niet om.
  const [windPin, setWindPin] = useState<WindPin | undefined>();
  const pinned = pinWind(windPin, key, liveWind, weather.forecast !== undefined);
  if (rawPlans && pinned !== windPin) setWindPin(pinned);
  const loopWind = settings.routeWind === false ? undefined : pinned?.key === key ? pinned.wind : liveWind;
  // Een omgedraaide lus telt zijn stijgen opnieuw: de amber regel wordt voor de lus zoals hij nu staat uitgerekend (renotedProposal).
  const renote = (before: RouteProposal, after: RouteProposal) => (after === before ? after : renotedProposal(after, target, rawPlans?.found));
  const orient = (p: RouteProposal) => renote(p, orientByWind(p, loopWind));
  const windPlans: typeof rawPlans = rawPlans && loopWind && rawPlans.adventure.ok
    ? { ...rawPlans, adventure: { ok: true, proposal: orient(rawPlans.adventure.proposal) } }
    : rawPlans;

  // Andere kant op: dezelfde punten achterstevoren, zonder nieuwe zoektocht.
  const reversedPlans: typeof rawPlans = windPlans && adjust.reversed.length > 0
    ? { ...windPlans, ...Object.fromEntries(adjust.reversed.map((st) => { const o = windPlans[st]; return [st, o.ok && canReverse(o.proposal) ? { ok: true, proposal: renotedProposal(reverseProposal(o.proposal), target, rawPlans?.found) } : o]; })) }
    : windPlans;
  // Andere lus: de gekozen variant staat op de plek van de lus waar hij bij hoort.
  const plans: typeof rawPlans = reversedPlans && variant?.key === key && reversedPlans[variant.style].ok
    ? { ...reversedPlans, [variant.style]: { ok: true, proposal: variant.proposal } }
    : reversedPlans;
  const sources = plans ? [...new Set(order.flatMap((s) => { const o = plans[s]; return o.ok ? [SOURCE_NAME[o.proposal.source]] : []; }))] : [];
  const heightFromTiles = !!plans && order.some((s) => { const o = plans[s]; return o.ok && o.proposal.height?.source === 'mapterhorn'; });
  const heightMode = resolveHeightCheckMode(settings.routeHeightCheck);
  const heightPairs = useMemo(() => (heightMode === 'on' ? pairsOf(sessionLogs) : undefined), [heightMode, sessionLogs]);
  const okStyles = plans ? order.filter((s) => plans[s].ok) : [];
  const picked = chosen && okStyles.includes(chosen) ? chosen : okStyles[0];
  const pickedOutcome = plans && picked ? plans[picked] : undefined;
  // Bij een Rondje het stuk dat je twee keer loopt, buiten de aanloop, gestippeld (besluit 2026-12-01-echte-lus.md).
  const mapRoutes = plans ? okStyles.flatMap((s) => { const o = plans[s]; if (!o.ok) return []; const repeat = repeatPercent(o.proposal) >= 1 ? loopShapeOf(o.proposal).pieces : undefined; return [{ style: s, points: o.proposal.points, ...(repeat ? { repeat } : {}) }]; }) : [];
  const pickedRoute = mapRoutes.find((r) => r.style === picked);
  const pieces = pickedOutcome?.ok ? loopPieces(pickedOutcome.proposal.points, pickedOutcome.proposal.height?.kind) : [];

  const startAdjust = (next: LoopAdjust, action: AdjustAction) => dispatch({ type: 'adjust', base: adjustBase, attempt, keyBase, next, action, style: picked });
  const setAdjustFail = (line: string) => dispatch({ type: 'failLine', line, key });
  const reverse = () => {
    if (!picked) return;
    // Staat er een variant van Andere lus, dan draait Andere kant op die om: één lus op de kaart.
    if (variant?.key === key && variant.style === picked) setVariant({ ...variant, proposal: renotedProposal(reverseLoop(variant.proposal), target, rawPlans?.found) });
    else dispatch({ type: 'reverse', base: adjustBase, style: picked });
  };
  const stepLength = (dir: 'longer' | 'shorter') => {
    const next = stepDistance(trainingTarget.distanceKm, adjust.deltaKm, dir, trainingTarget.plannedWalk === true);
    if (!next.ok) return setAdjustFail(next.line);
    startAdjust({ ...adjust, deltaKm: next.deltaKm }, dir);
  };
  const avoidStretch = (piece: LoopPiece) => {
    const start = pickedRoute?.points[0];
    if (!start) return;
    const next = avoidPiece(piece, start, adjust.avoid);
    if (!next.ok) return setAdjustFail(next.line);
    startAdjust({ ...adjust, avoid: [...adjust.avoid, next.area] }, 'avoid');
  };
  const resetAdjust = () => {
    setVariant(undefined);
    setOtherFail(undefined);
    dispatch({ type: 'reset', base: adjustBase });
  };

  // Andere lus. Andersom is nul aanroepen; elke andere keuze is één zoektocht met dezelfde bronnen en grens in tijd.
  const otherStyle: RouteStyle | undefined = picked === 'adventure' && pickedOutcome?.ok ? picked : undefined;
  function pickOther(choice: OtherLoopChoice, via?: RoutePoint) {
    if (!otherStyle || !pickedOutcome?.ok || lat === undefined || lon === undefined) return;
    const previous = pickedOutcome.proposal;
    setOtherFail(undefined);
    if (choice === 'reverse') {
      setVariant({ key, style: otherStyle, proposal: renotedProposal(reverseLoop(previous), target, rawPlans?.found) });
      return;
    }
    otherStop.current?.abort();
    const stop = new AbortController();
    otherStop.current = stop;
    const forKey = key;
    setOtherBusy(forKey);
    const terrainPoint = terrainLat !== undefined && terrainLon !== undefined ? { lat: terrainLat, lon: terrainLon } : undefined;
    void findOtherLoop({ lat, lon }, target, choice, previous, { signal: stop.signal, terrainAt: terrainPoint, avoidBigRoads, ...(via ? { via } : {}), ...(avoid.length > 0 ? { avoid } : {}) }, exactLat !== undefined && exactLon !== undefined ? { lat: exactLat, lon: exactLon } : undefined).then((result) => {
      if (stop.signal.aborted || !mounted.current) return;
      setOtherBusy(undefined);
      // Een lus die bij een andere zoektocht hoort (intussen Langer of een andere plek) telt niet.
      if (keyNow.current !== forKey) return;
      if (result.ok) setVariant({ key: forKey, style: otherStyle, proposal: choice === 'via' ? result.proposal : orient(result.proposal), ...(result.note ? { note: result.note } : {}), ...(choice === 'via' ? { via: true as const } : {}) });
      else setOtherFail({ key: forKey, line: result.line, choice });
    });
  }

  const mapStartPoint = pickedRoute?.points[0] ?? exactPoint ?? (lat !== undefined && lon !== undefined ? roundStart({ lat, lon }) : undefined);

  // Buiten plus een helling, trap of de loopband: vanaf je plek (niet de voet van de helling), uit de gids.
  const yourPlace = exactPoint ?? (lat !== undefined && lon !== undefined ? roundStart({ lat, lon }) : undefined);
  const okProposals = plans ? okStyles.flatMap((s) => { const o = plans[s]; return o.ok ? [o.proposal] : []; }) : [];
  const plusRow = plans && yourPlace
    ? outdoorPlus({ outdoor: [...okProposals].sort((x, y) => y.ascentM - x.ascentM)[0], target: trainingTarget, from: yourPlace, spots: TRAINING_SPOTS, driveLimitMin: driveLimit })
    : undefined;
  const plus = plusRow ? { ...plusRow, href: template ? spotsPageFor(template.id) : '/plekken' } : undefined;
  // Minder hoogtemeters: een voorstel voor deze training als de lussen de vraag niet halen (engine/ascentAsk.ts).
  const ascentView = plans && sessionId
    ? ascentAsk({ target: trainingTarget, bestAscentM: okProposals.length > 0 ? Math.max(...okProposals.map((p) => p.ascentM)) : undefined, found: rawPlans?.found, plus: plusRow, ask: ascentChoice, enabled: askOn })
    : undefined;
  const ascent = ascentView && sessionId
    ? {
      view: ascentView,
      accept: () => { if (ascentView.kind === 'offer') void saveAscentAsk(sessionId, { date, lowered: { from: ascentView.from, to: ascentView.to } }); },
      later: () => { if (ascentView.kind === 'offer') void saveAscentAsk(sessionId, { date, declined: ascentView.from }); },
      undo: () => void saveAscentAsk(sessionId, undefined),
    }
    : undefined;
  const choiceRows = loopChoiceRows(searchedPlans, trainingTarget, advisedPriority, priority);
  // Opnieuw proberen bij een ontbrekende kaart: hoort bij deze zoektocht; een nieuwe zoektocht begint weer leeg.
  const [mapTry, setMapTry] = useState<{ key: string; state: MapRetryState; tries: number; failure?: TerrainFailure } | undefined>();
  const mapState: MapRetryState = mapTry?.key === key ? mapTry.state : 'idle';
  const runMapRetry = () => {
    if (lat === undefined || lon === undefined || mapState === 'busy') return;
    const forKey = key;
    const tries = (mapTry?.key === forKey ? mapTry.tries : 0) + 1;
    setMapTry({ key: forKey, state: 'busy', tries });
    const exact = exactLat !== undefined && exactLon !== undefined ? { lat: exactLat, lon: exactLon } : undefined;
    const at = terrainLat !== undefined && terrainLon !== undefined ? { lat: terrainLat, lon: terrainLon } : undefined;
    void retryRouteMap({ lat, lon }, exact, at).then((outcome) => {
      if (!mounted.current) return;
      if (outcome.ok) {
        setMapTry(undefined);
        setAttempt((n) => n + 1);
      } else setMapTry({ key: forKey, state: 'failed', tries, ...(outcome.failure ? { failure: outcome.failure } : {}) });
    });
  };
  const showMapRetry = mapMissing(plans) && okStyles.length > 0;
  const need = template ? placeNeed(template, trainingTarget) : undefined;
  const nearby: NearbyAsk | undefined = need && need.kind !== 'none' && lat !== undefined && lon !== undefined && showHillsNearby(settings.overviews)
    ? { lat, lon, radiusKm: placeReachKm(need), needsClimb: need.kind === 'ascent', relief: settings.adventureRelief !== false, exclude: [...TRAINING_SPOTS.map((x) => x.name), ...allPlaces.map((x) => x.name)] }
    : undefined;

  return {
    stage,
    lat,
    lon,
    target,
    startLine,
    startChips: chips,
    startChip: chipKey,
    savedStarts: savedStartChips(allPlaces),
    savedPlaces: allPlaces,
    placeStart: startPlace && !mapStart ? { name: startPlace.name, point: startPlace.point } : undefined,
    homePoint: saved ?? undefined,
    pickStart,
    choosePlace,
    keepName: startPlace?.found && !mapStart ? startPlace.name : undefined,
    keepPlace: startPlace?.found && !mapStart ? keepPlace : undefined,
    mePoint: hereFound?.ok ? hereFound.point : undefined,
    hasHome: !!saved,
    // Thuis niet gelezen: geen Bewaar als plek, want Maak dit Thuis zou een bestaand Thuis zonder zin verhuizen.
    makeHome: homeUnread ? undefined : makeHome,
    tapPoint: mapStart,
    choose,
    order,
    plans,
    okStyles,
    picked,
    pickedOutcome,
    setChosen,
    mapRoutes,
    mapStartPoint,
    base: resolveMapBase(settings.routeMapBase),
    photo: resolveMapPhoto(settings.routeMapPhoto),
    setPhoto: (v) => void updateSettings({ routeMapPhoto: v }).catch(() => undefined),
    hereMode,
    noMap: noMapKey === key,
    markNoMap: () => setNoMapKey(key),
    startOnMap,
    steps: searchSteps(hereMode),
    currentStep: locatingHere ? 'locate' : step?.key === key ? step.step : 'terrain',
    limitLine: searchLimitLine(hereMode ? START_LOCATE_LIMIT_MS : undefined, PROPOSAL_LIMIT_MS),
    limitMs: (hereMode && hereFound === undefined ? START_LOCATE_LIMIT_MS : 0) + PROPOSAL_LIMIT_MS,
    // Per zoektocht van jou (poging, getikte chip, getikt punt), niet per stap of terugval: je plek vinden begint geen nieuwe balk.
    searchKey: `${attempt}|${startPicked}|${startPlace?.key}|${startPlace?.point.lat}|${startPlace?.point.lon}|${mapStart?.lat}|${mapStart?.lon}|${adjustKey(adjust)}`,
    foundLines: plans ? searchLines(plans, target) : [],
    // Ontbrak de kaart, dan zegt de regel bovenaan het al (mapRetry); hier alleen een oude kaart.
    mapLine: plans && !showMapRetry ? mapAgeLine(plans) : '',
    sources,
    heightFromTiles,
    heightPairs,
    nearby,
    parts: routeSheetParts(stage, plans ? { anyOk: okStyles.length > 0, anyFailed: order.some((s) => !plans[s].ok), mapMissing: showMapRetry, priority: choiceRows.length > 0, ascent: !!ascent, plus: !!plus } : undefined),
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
    failLine: search !== 'busy' && search.kind !== 'plans' ? searchFailLine(search.kind, step?.key === key ? step.step : undefined, !isOffline()) : '',
    sender,
    trainingTarget,
    paceSecKm,
    adjust,
    adjustLine: isAdjusted(adjust) ? adjustSummary(adjust, trainingTarget.distanceKm, picked) : '',
    adjustFail: failLineFor(searchState, key),
    canReverse: !!pickedOutcome?.ok && canReverse(pickedOutcome.proposal),
    reverse,
    stepLength,
    avoidStretch,
    resetAdjust,
    pieces,
    other: {
      available: otherStyle !== undefined,
      windLine: otherStyle && pickedOutcome?.ok ? windLine(pickedOutcome.proposal, loopWind) : '',
      busy: otherBusy === key,
      failLine: otherFail?.key === key ? otherFail.line : '',
      note: variant?.key === key && variant.style === picked ? variant.note ?? '' : '',
      pick: pickOther,
      retry: otherFail?.key === key && otherFail.choice !== 'via' ? () => pickOther(otherFail.choice) : undefined,
      choosing: viaChoosingKey === key,
      beginVia: () => setViaChoosingKey(key),
      cancelVia: () => setViaChoosingKey(undefined),
      applyVia: (point) => {
        setViaChoosingKey(undefined);
        pickOther('via', point);
      },
      viaActive: variant?.key === key && variant.style === picked && variant.via === true,
      clearVia: () => setVariant(undefined),
    },
    loopChoice: { rows: choiceRows, pick: setPriorityPick },
    plus,
    ...(ascent ? { ascent } : {}),
    mapRetry: showMapRetry ? { line: mapRetryLine(mapState, mapTry?.key === key ? mapTry.tries : 1, mapTry?.key === key && mapTry.state === 'failed' ? mapTry.failure : plans?.mapFailure), busy: mapState === 'busy', run: runMapRetry } : undefined,
  };
}

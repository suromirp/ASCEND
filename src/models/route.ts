// ASCEND: een voorgestelde lus voor een training (engine/routePlanner.ts). Provider-neutraal: de
// bron staat in `source`, geen veld draagt de naam van een leverancier (integrations/brouter.ts en
// integrations/valhalla.ts vullen deze vormen). Een route wordt nergens bewaard: hij bestaat alleen
// zolang het blad open is, en als GPX-bestand dat je zelf downloadt.

export interface RoutePoint {
  lat: number;
  lon: number;
  // Hoogte in meters boven zeeniveau; ontbreekt als de bron geen hoogte gaf.
  ele?: number;
  // Dit punt ligt op een grote weg (de bron zegt welke weg; nu alleen BRouter). Een stap telt in
  // engine/routeGeometry.ts#bigRoadMeters alleen als beide punten het hebben. Alleen in het geheugen: een
  // bewaarde route en het GPX-bestand nemen alleen plek en hoogte mee.
  bigRoad?: true;
  // De ondergrond van het stuk dat op dit punt eindigt, als de bron die zei (nu alleen BRouter, uit
  // dezelfde WayTags). Afwezig: onbekend. Alleen in het geheugen, net als `bigRoad`.
  surface?: 'paved' | 'unpaved';
}

export type RouteSource = 'brouter' | 'valhalla';

// Waar de hoogte van een lijn vandaan komt als het niet de routeplanner zelf is (stap 2 van Hoogtemeters met
// precisie, integrations/elevationTiles.ts). `kind` zegt welke drempel de teller neemt (engine/elevation.ts):
// 'lidar' een fijn maaiveld (2 m na gladmaken), 'model30' een model van 30 m (5 m, in de bergen 10 m).
// `checked`: in Nederland nagemeten bij PDOK op de top en de voet van de lijn. Alleen in het geheugen.
export type HeightSource = 'mapterhorn';
export type LineHeightKind = 'lidar' | 'model30';
export interface LineHeight {
  source: HeightSource;
  kind: LineHeightKind;
  checked?: 'pdok';
}

// Een lijn van de routeplanner tussen een rij punten. Zonder `height` komt de hoogte van de routeplanner.
export interface RoutedLine {
  source: RouteSource;
  points: RoutePoint[];
  height?: LineHeight;
}

// De hoogte langs een lijn uit een andere bron dan de routeplanner. Gooit nooit: een lijn met hoogte, of een reden.
export type HeightAnswer = { ok: true; points: RoutePoint[]; height: LineHeight } | { ok: false; reason: RouteFailure | 'missing' | 'untrusted' };
export type HeightFn = (points: RoutePoint[]) => Promise<HeightAnswer>;

export type RouteFailure = 'offline' | 'timeout' | 'error' | 'unmapped';

export type RouteAnswer =
  | { ok: true; line: RoutedLine }
  // `waypoint`: bij 'unmapped' de index van het punt waar geen pad in de buurt ligt, als de bron dat zegt.
  | { ok: false; reason: RouteFailure; waypoint?: number };

// Een stuk dat de routeplanner moet mijden (Vermijd dit stuk, engine/routeAdjust.ts): een cirkel.
export interface AvoidArea {
  lat: number;
  lon: number;
  radiusM: number;
}

export interface RouteOptions {
  avoid?: AvoidArea[];
}

// De routeplanner zoals de engine hem ziet: een rij punten erin, een lijn eruit. Gooit nooit.
// `options.avoid`: cirkels die de lijn niet mag raken; elke bron vertaalt ze naar haar eigen vorm.
export type RouteFn = (waypoints: RoutePoint[], options?: RouteOptions) => Promise<RouteAnswer>;

export type RouteStyle = 'simple' | 'adventure';

// Wat de training vraagt. Een looptraining: alleen afstand en hoogtemeters. Een wandeltraining
// (engine/hikeTarget.ts) ook de duur, de rugzak en wat hij aan hoogtemeters vraagt; `ascentM` is dan wat
// in de duur past. Een bewaarde route bewaart geen doel, dus deze velden vragen geen migratie.
export interface RouteTarget {
  distanceKm: number;
  ascentM: number;
  // De duur van een wandeltraining in minuten; afwezig: een looptraining.
  minutes?: number;
  // De rugzak in kilo's, als de training er een vraagt.
  packKg?: number;
  // De hoogtemeters die de training vraagt, als hij die vraagt (ook als ze niet in de duur passen).
  askedAscentM?: number;
  // Het tempo waarmee de tijd van een lus gerekend wordt (engine/hikeTarget.ts#walkRates); alleen bij een
  // wandeltraining, alleen in het geheugen.
  rates?: WalkRates;
  // Een wandeling die je zelf plant (Wandeling plannen, engine/walkPlan.ts), geen training: de zinnen van de
  // planner zeggen dan "je wandeling". Alleen in het geheugen.
  plannedWalk?: boolean;
  // Vlak gekozen bij Wandeling plannen: de stijging telt mee in de keuze van de lus (routePlanner.ts#missScore).
  flat?: boolean;
  // Is dit een heuveltraining (engine/routeTarget.ts#hillRepeatsFor)? true: Heen en weer herhaalt de helling en
  // staat eerst. false: een gewone training met hoogtemeters; Heen en weer is dan heen en terug over hetzelfde pad,
  // zonder herhalingen op een helling, en het Rondje staat eerst (I-173). Afwezig: zonder hoogtemeters, of een doel
  // van voor dit veld; dan de oude regel. Alleen in het geheugen.
  hillRepeats?: boolean;
  // Hoeveel een lus bij een looptraining langer dan de afstand mag zijn (0,03 is 3 procent; instelling Lus mag langer
  // zijn, engine/routeClimbPlan.ts#resolveRunOver). Afwezig: CLOSE_ENOUGH. Een wandeling houdt CLOSE_ENOUGH, de duur
  // zegt daar de rest. Alleen in het geheugen.
  overLimit?: number;
  // Rondje (besluit 2026-12-01-echte-lus.md): zoveel korter of langer mag een lus zijn voor het verschil erbij staat
  // (instelling Ruimte in de lengte, engine/routePlanner.ts#resolveLoopBand), en zoveel buiten de aanloop mag dubbel
  // (instelling Dubbel lopen, #resolveLoopRepeat). Afwezig: het advies, 10 procent. Alleen in het geheugen.
  loopBand?: number;
  loopRepeat?: number;
}

// Het wandeltempo van een lus: vlak, omhoog en omlaag, op je eigen klimtempo of op de wandelnorm.
export interface WalkRates {
  flatKmh: number;
  upMph: number;
  downMph: number;
  // Waar het op rust: je eigen klimtempo of de wandelnorm.
  basis: 'own' | 'norm';
  // De rugzak die is meegerekend; alleen op je eigen tempo met een bekend gewicht op je klimmen en een
  // bekend lichaamsgewicht. Afwezig: de tijd rekent zonder rugzak.
  packKg?: number;
}

export interface RouteProposal {
  style: RouteStyle;
  source: RouteSource;
  // Waar de hoogte vandaan komt, als het niet de routeplanner is (RoutedLine.height). Alleen in het geheugen.
  height?: LineHeight;
  points: RoutePoint[];
  distanceM: number;
  ascentM: number;
  // Simpel: hoe vaak dezelfde helling, en hoe hoog en lang die is. Zonder: heen en terug over vlak terrein.
  repeats?: number;
  climbM?: number;
  climbLengthM?: number;
  // Avontuurlijk: langs hoeveel verschillende hellingen de lus gaat.
  hills?: number;
  // Welk deel van de lus je twee keer loopt (0 tot 1).
  repeatedShare: number;
  // Hoe ver het dichtstbijzijnde pad van het startpunt ligt, als dat ver is; dat stuk is een rechte lijn.
  startGapM?: number;
  // Wat de training aan hoogtemeters vraagt, als ze die vraagt. Dan staat het getal van de lus er
  // altijd bij, ook onder de grens van vrijwel vlak.
  targetAscentM?: number;
  // Hoeveel doodlopende stukken de lus heeft (engine/routeGeometry.ts#deadEnds): een stuk dat je in en
  // weer uit loopt. Heen en terug heeft er één; een echte lus geen.
  deadEnds?: number;
  // Meters langs een grote weg, als de bron dat zei en het er zijn.
  bigRoadM?: number;
  // Simpel met herhalingen: waar de helling ligt, in meters langs de lus (de eerste keer omhoog).
  climbFromM?: number;
  climbToM?: number;
  // Simpel begint op de voet van de helling, niet bij je plek (engine/routePlanner.ts#composeSimple): de afstand
  // hemelsbreed van je plek tot die voet. Je gaat er zelf heen; alleen in het geheugen.
  footStartM?: number;
  // Hoogtemeters halen werd afgekapt omdat de lus anders langer werd dan de grens keer de training (I-163), en die
  // grens (instelling Langer voor hoogtemeters, standaard 1,3, I-164). Alleen in het geheugen.
  ascentCapped?: boolean;
  ascentCapFactor?: number;
  // Afgekapt op het hoogste aantal herhalingen (routePlanner.ts#MAX_REPEATS) en niet op de afstand (I-165).
  ascentCapRepeats?: number;
  // Een melding bij deze lus: het droge feit en wat wel kan (bijvoorbeeld geen heuvels in de buurt).
  notice?: string;
}

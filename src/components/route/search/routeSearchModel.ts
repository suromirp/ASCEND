// What useRouteSearch gives the sheet and the Briefing.

import type { SessionTemplate } from '../../../models/training';
import type { HillChoiceRow } from '../../../engine/route/hillChoice';
import type { HillKind, RoutePoint, RouteStyle, RouteTarget } from '../../../models/route';
import type { LoopPriority, PlanOutcome } from '../../../engine/route/planner/planInput';
import type { LoopChoiceRow, OutdoorPlus } from '../../../engine/route/routeClimbPlan';
import type { RouteSheetPart, RouteSheetStage } from '../../../engine/route/routeSheet';
import type { AskMapCenter, RouteStartMode, StartFailure, StartPlan } from '../../../engine/route/routeStart';
import type { StartChip } from '../../../engine/route/places';
import type { NearbyAsk } from '../NearbyPlaces';
import type { FoundPlace } from '../../../engine/route/placeSearch';
import type { AscentAsk, AscentAskView } from '../../../engine/running/ascentAsk';
import type { Place } from '../../../models/place';
import type { RouteSketch } from '../../../storage/route/routeProposal';
import type { searchSteps, SearchStep } from '../../../engine/route/routeSearchSteps';
import type { FileSender } from '../../../integrations/fileSender';
import type { MapBase, MapPhoto, MapRoute } from '../../../engine/route/routeMap';
import type { LoopAdjust, LoopPiece } from '../../../engine/route/routeAdjust';
import type { OtherLoopChoice } from '../../../engine/route/routeOtherLoop';
import type { HeightPair } from '../../../engine/route/heightCalibration';

export type StartAnswer = { ok: true; point: RoutePoint } | { ok: false; line: string };

// `kept`: it was just saved as this place.
export type ChoosePlace = (found: FoundPlace, how?: { kept?: Place }) => void;

export interface RouteSearchModel {
  /** Absent for a loop without a training. */
  templateId?: string;
  stage: RouteSheetStage;
  // The first loop is there and the search goes on.
  more?: boolean;
  // Shows the loop that fits better than the one on the screen; absent when there is none.
  takeBetter?: () => void;
  // The better loop just took the place of the first one by itself.
  swapped?: boolean;
  // You run or send the loop on the screen: from now on it stays there.
  hold?: () => void;
  // What the map shows while the search runs.
  sketch?: RouteSketch;
  // Your position is still being asked: there is no start point to show yet.
  locating?: boolean;
  lat: number | undefined;
  lon: number | undefined;
  target: RouteTarget;
  // Only on a fallback or a deviation from the chip; otherwise empty.
  startLine: string;
  // The start chips and which is chosen; a tap holds for this training.
  startChips: StartChip[];
  // The chosen chip: `here`, `home`, `other` or the id of a saved place.
  startChip: string;
  // The saved places for the sheet "Andere plek", "Thuis" on top.
  savedStarts: StartChip[];
  // Your saved places including "Thuis", for the place advice line.
  savedPlaces?: Place[];
  // The place chosen at the start chips (saved or searched, not a tapped point) and "Thuis" once
  // read, for the weather of the chosen place.
  placeStart: { name: string; point: RoutePoint } | undefined;
  homePoint: RoutePoint | undefined;
  pickStart: (chip: StartChip) => void;
  // A hit from the new place sheet holds for this training, like "Start hier".
  choosePlace?: ChoosePlace;
  // "Bewaar als plek" for a searched place not saved yet; undefined when impossible.
  keepName?: string;
  keepPlace?: () => Promise<boolean>;
  // Your position as a dot: only the precise one the search already found (50 m or better).
  mePoint: RoutePoint | undefined;
  // "Maak dit Thuis" at a tapped point: the only thing here that saves.
  hasHome: boolean;
  makeHome: ((point: RoutePoint) => Promise<boolean>) | undefined;
  // A point of your own as a place in the row, under your name.
  keepPoint?: (point: RoutePoint, name: string, source: 'here' | 'map') => Promise<boolean>;
  // The tapped point where the loop starts now, for "Bewaar als plek".
  tapPoint: RoutePoint | undefined;
  // The first question.
  choose: (next: RouteStartMode) => Promise<void>;
  /** The start you chose by hand, a place by its name or where you are. Absent as long as only the setting decides. */
  chosenStart?: { name?: string };
  /** Yes to the map services without a new answer to where you start: a setting you made before stays. */
  agree: () => Promise<void>;
  // The loops, once there are any.
  order: RouteStyle[];
  plans: Record<RouteStyle, PlanOutcome> | undefined;
  okStyles: RouteStyle[];
  picked: RouteStyle | undefined;
  pickedOutcome: PlanOutcome | undefined;
  // The loop you tapped; absent as long as the first one simply shows.
  chosenByYou?: RouteStyle;
  // Without a loop the first one shows again.
  setChosen: (style: RouteStyle | undefined) => void;
  // The map.
  mapRoutes: MapRoute[];
  mapStartPoint: RoutePoint | undefined;
  // The start this search asks from; a loop may begin a little further on.
  searchAt?: RoutePoint;
  base: MapBase;
  // "Kaart" or "Luchtfoto" from the setting; setPhoto saves the choice of the switch on the map.
  photo: MapPhoto;
  setPhoto: (v: MapPhoto) => void;
  hereMode: boolean;
  noMap: boolean;
  markNoMap: () => void;
  startOnMap: (from: { tap: RoutePoint }) => Promise<StartAnswer>;
  // While searching. `searchKey` changes with each new search, so the bar restarts.
  steps: ReturnType<typeof searchSteps>;
  currentStep: SearchStep;
  limitLine: string;
  limitMs: number;
  searchKey: string;
  // After searching.
  foundLines: string[];
  // One line when the area map was missing or old; otherwise empty.
  mapLine: string;
  sources: string[];
  // The height of a shown loop came from the Mapterhorn tiles.
  heightFromTiles?: boolean;
  // The calibration pairs for the climb margin; undefined when height calibration shows none.
  heightPairs?: HeightPair[];
  // Places nearby for the sheet "Andere plek", only for a training that asks for a place (height
  // or long).
  nearby?: NearbyAsk;
  parts: RouteSheetPart[];
  retry: () => void;
  // Your position failed: the reason, and whether there is a "Thuis" to choose. No search until
  // a tap.
  ask: { line: string; homeOffered: boolean; reason?: StartFailure } | undefined;
  // The centre of the map without a loop at the question; never a start point.
  askCenter?: AskMapCenter;
  // "Opnieuw": one new request for your position.
  retryHere: () => void;
  // The line when searching failed: no connection, or which step timed out.
  failLine: string;
  // The way to your watch app on this device; null means GPX download only.
  sender: FileSender | null;
  // What the training asks; `target` is what is searched now (after longer or shorter).
  trainingTarget: RouteTarget;
  // Adjustment holds for this loop while the sheet is open and plans or saves nothing.
  adjust: LoopAdjust;
  adjustLine: string;
  // The line when adjusting failed and the loop stayed as it was.
  adjustFail: string;
  canReverse: boolean;
  reverse: () => void;
  stepLength: (dir: 'longer' | 'shorter') => void;
  avoidStretch: (piece: LoopPiece) => void;
  resetAdjust: () => void;
  // The chosen loop in pieces with distance and climb.
  pieces: LoopPiece[];
  // "Andere route": a one-off deviation from the current loop, without touching the loop kind
  // setting.
  other: {
    // Only for a loop over paths; out and back on the same path has no other side.
    available: boolean;
    // Where the loop starts, for the sentence about what a new search sends.
    startKind: StartPlan['kind'] | undefined;
    // One line about the wind on the current loop; empty with weak or unknown wind or the
    // setting off.
    windLine: string;
    busy: boolean;
    // Why it failed (the loop stayed as it was); empty when fine.
    failLine: string;
    // What differs about the current loop, for example that nothing lies that way; empty when
    // nothing.
    note: string;
    pick: (choice: OtherLoopChoice) => void;
    retry: (() => void) | undefined;
    // "Via een punt": the map is in pick mode until there is a point or you cancel. The point
    // stays in memory only.
    choosing: boolean;
    beginVia: () => void;
    cancelVia: () => void;
    applyVia: (point: RoutePoint) => void;
    // The current loop runs via a point; "Zonder punt" brings back the normal one.
    viaActive: boolean;
    clearVia: () => void;
  };
  // The two routes over the hill at the start (empty when there is nothing to choose); a tap switches without a new
  // search and is remembered for next time.
  hillChoice?: { rows: HillChoiceRow[]; pick: (kind: HillKind) => void };
  // Height or distance (empty when there is nothing to choose); a tap switches "Simpel" without
  // a new search and does not change the training.
  loopChoice?: { rows: LoopChoiceRow[]; pick: (p: LoopPriority) => void };
  // The third row when outdoors gives too little climb: a slope or stair from the list, or the
  // treadmill.
  plus?: OutdoorPlus & { href: string };
  // The same, about the place that is offered as a tile.
  plusAt?: (spotId: string) => (OutdoorPlus & { href: string }) | undefined;
  // What the flat version reads: the most climb a found loop has, and your answer about the climb of this training.
  bestAscentM?: number;
  ascentChoice?: AscentAsk;
  // The proposal "Minder hoogtemeters": Akkoord lowers the demand of this training, "Niet nu"
  // keeps it and it does not return.
  ascent?: { view: AscentAskView; accept: () => void; later: () => void; undo: () => void };
  // The area map was missing: the line and "Opnieuw proberen" (only the map, then search again).
  /** `calm`: you have no internet and nothing to do about it, so no amber. */
  mapRetry?: { line: string; calm: boolean; busy: boolean; run: () => void };
}

export type RouteSearchFor = { template: SessionTemplate; walk?: undefined } | { template?: undefined; walk: RouteTarget };

// What goes into the Briefing and what comes out of it.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import type { ZoneResult } from '../../history/hrTime';
import type { Program } from '../../../models/program';
import type { WeatherForecast } from '../../../models/weather';
import type { SweatEntry } from '../../../models/sweat';
import type { RouteTarget } from '../../../models/route';
import type { EasyAim, MeasuredEasy } from '../../running/easyAim';
import type { PaceRange, RacePaces } from '../../running/racePaces';
import type { HeartRateSettings } from '../../body/heartRateZones';
import type { ZoneGuide } from '../../body/zoneGuide';
import type { WatchStatus } from '../../integrations/watchStatus';
import type { WatchSheetInput } from '../../integrations/watchSheet';
import type { SourceWatchInput, WatchLink } from '../../integrations/sourceWatch';
import type { LeavePeriod } from '../../../models/leave';
import type { PlaceChoice } from '../../route/trainingPlace';
import type { BriefFact } from '../sessionBrief';
import type { WorkoutPlan } from '../../forge/session/workoutPlan';
import type { Intensity } from '../../../data/workoutStructure';
import type { AscentAsks } from '../../running/ascentAsk';
import type { BriefingOutside } from './briefingOutside';

// Why the user fills it in: no connection (or not read yet), the setting off, no activities from the watch, a silent
// connection, or a test run or race.
type ManualReason = 'unlinked' | 'unknown' | 'autoTickOff' | 'noActivities' | 'silent' | 'testOrRace';

export type BriefingState =
  | { kind: 'watch'; line: string; manualLabel: string }
  | { kind: 'manual'; reason: ManualReason; line?: string }
  | { kind: 'done'; line: string };

export type BriefingMap =
  // `search`: whether the screen searches on opening or only after a tap.
  | { kind: 'route'; target: RouteTarget; line: string; search: 'open' | 'tap' }
  // Treadmill or indoors: no map and no network.
  | { kind: 'place' }
  // Outdoors without a loop of the planner: the places nearby.
  | { kind: 'nearby' }
  // The setting "Route voorstellen" is off, or the training is already done.
  | { kind: 'none' };

export type BriefingRowId = 'watch' | 'weather' | 'fuel' | 'stretch' | 'spots';

export interface BriefingRow {
  id: BriefingRowId;
  label: string;
  // The long form stands in the sheet or page behind it.
  line: string;
  // The word on its tile and the few words below it, when they are not the label and the line.
  title?: string;
  sub?: string;
  // Something to pay attention to: an amber dot, never a second mint.
  tone?: 'warn';
  // The row "Horloge" without a watch sheet opens nothing.
  opens: boolean;
}

export interface BriefingHead {
  eyebrow: string;
  purpose: string;
  dayLine: string;
}

// Zone and talk test stand only here, in the sentence below the bar.
export interface BriefingHeart {
  // For a screen reader. Absent: "Wat je loopt".
  label?: string;
  facts: BriefFact[];
  zone?: Intensity;
  steps: boolean;
  // The hiking day before a mountain trek: what tomorrow asks.
  tomorrow?: string;
  // Which test run the pace comes from and the distance that duration and pace give together. The pace itself is a
  // fact in `facts`. Without a test run only the distance, or nothing.
  paceNote?: string;
  // Only for an easy run that is still to come: what leads on its card and where the pace comes from.
  aim?: EasyAim;
  // The steps as the chosen place names them; the watch reads the plan itself.
  plan?: WorkoutPlan;
  // The sheet behind the zone bar, only with a zone. The pace is left out of the sentence because it is already a key
  // number.
  zones?: ZoneGuide;
  // The zone bar as a result, for a finished training whose log has `hrTime`. Every zone is as wide as the time in
  // it.
  result?: ZoneResult;
}

// One button, or no bar at all (the back button closes). `fallback` is the button as long as there is no loop.
export type BriefingFooter =
  | { kind: 'route'; label: string; fallback: { kind: 'manual'; label: string } | { kind: 'none' } }
  | { kind: 'manual'; label: string }
  | { kind: 'none' };

export interface BriefingView {
  head: BriefingHead;
  heart: BriefingHeart;
  state: BriefingState;
  // With no choice or one choice there is no row; that one or outdoors then holds.
  places: PlaceChoice[];
  place: string | undefined;
  // Only with another choice than the default: the verdict and what you do differently.
  placeLine?: string;
  map: BriefingMap;
  rows: BriefingRow[];
  // The weather of the training and what to wear; only outdoors, before the training, and with a forecast.
  outside?: BriefingOutside;
  // The line about hills nearby: only outdoors and before the training is done. Whether there is anything to say is
  // up to the line itself.
  hills: boolean;
  // Complete and without a card; empty means no block.
  stopSignals: string[];
  // Not in the panel, only behind "Wanneer stoppen?" (data/sessionStyle.ts).
  stopBehindButton: boolean;
  footer: BriefingFooter;
}

export interface BriefingInput {
  template: SessionTemplate;
  // Absent for a loose training: then there is no watch state and no stored choice.
  session?: PlannedSession;
  date: string;
  now: Date;
  program?: Program | null;
  logs: SessionLog[];
  // The stored choice where to train, unparsed. Absent on a device without one or after an old backup: then the
  // default.
  storedPlace?: unknown;
  routeOn: boolean;
  // The paces from the test run and the real pace of recent easy runs. Absent: no pace.
  paces?: RacePaces;
  recentPace?: { range: PaceRange; runs: number };
  // Your pace at zone 2 on the road. Absent with too few runs.
  measured?: MeasuredEasy;
  // Unparsed. Absent is the advice: search on opening.
  routeSearch?: unknown;
  easyPace?: PaceRange;
  // For the pack of a hike at your own climbing pace. Absent: no conversion.
  bodyKg?: number;
  // Unparsed. Absent is the advice: a recovery walk only searches after a tap.
  walkRoute?: unknown;
  // Unparsed; absent is the advice.
  runOver?: unknown;
  // The distance of the race on this day, if a race goal knows it.
  raceKm?: number;
  // The accepted reductions of the climb. Absent: none.
  ascentAsks?: AscentAsks;
  // No loop on a trek day. Absent: none.
  leavePeriods?: LeavePeriod[];
  // Absent while it is being read. That takes the safe side: fill it in yourself.
  watchLink?: WatchLink;
  // intervals.icu only; the Briefing adds Health Connect. Absent counts as no silence.
  watchSource?: SourceWatchInput;
  // Without the training and its state, which this function fills in.
  watch: Omit<WatchSheetInput, 'template' | 'status' | 'statusText' | 'garmin'>;
  watchStatus?: WatchStatus;
  // The heart rate settings when "Hartslag bij wandelen" is on. For a walking workout the row "Horloge" then says
  // which bpm. Absent: no line.
  walkHr?: HeartRateSettings;
  // For the heart rate at the zone bar. Absent: only the zone number and the sentence.
  heartRate?: HeartRateSettings;
  // "Eigen workout bij een andere manier"; absent means on.
  placeWorkout?: boolean;
  // Absent without a network or a place.
  forecast?: WeatherForecast;
  // The chosen place is far from home. 'shown': `forecast` is the weather of that place. 'failed': it did not load
  // and `forecast` is still the weather of home. 'home': locating failed and no place is chosen yet, so the row says
  // it is the weather of home.
  weatherPlace?: { name: string; state: 'shown' | 'failed' | 'home' };
  weatherOn: boolean;
  // UV and altitude in the weather row. Absent means on.
  uvAltitudeOn?: boolean;
  clothingOn: boolean;
  clothingAdjust?: number;
  sweatEntries?: SweatEntry[];
  fuelOn: boolean;
}

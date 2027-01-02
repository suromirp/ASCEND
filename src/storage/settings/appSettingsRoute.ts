// The settings of routes, places, the weather outside and treks.
// AppSettings joins them with the other groups, and its head says what an absent field means.

import type { ClothingAdjust } from '../../engine/weather/clothingFeedback';
import type { JourneyState } from '../../engine/goals/journey';
import type { StageRouteAnswer } from '../../engine/route/trekStages';
import type { PackListState } from '../../engine/goals/packList';
import type { CueChoice } from '../../engine/route/turns/cueChoice';

export interface RouteSettings {
  // The next trek you set up as a goal of your own, on Vandaag. Absent = on.
  showNextTrek?: boolean;
  // Breaking in mountain boots (engine/body/bootBreakIn.ts): the target in kilometres (absent = 100) and whether a
  // long trek reminds you (absent = on). The date and the name are in `journey.boots`.
  bootBreakInKm?: number;
  bootBreakInReminder?: boolean;
  // The button for a route on a running session (engine/route/planner/). Absent = on.
  routeProposal?: boolean;
  // A proposed route avoids big roads. Absent = on.
  routeAvoidBigRoads?: boolean;
  // Off the route during a guided run a new route is asked by itself, from your own place. Undefined: on.
  routeNewWay?: boolean;
  // The loop starts against the wind (engine/route/routeWind.ts). Absent = on.
  routeWind?: boolean;
  // A line at the loop with when you are back compared with sunset. Absent = on.
  routeBackBeforeDark?: boolean;
  // Proposes fewer metres of climb when the surroundings cannot give those of the training. Absent = on.
  routeAscentAsk?: boolean;
  // The chosen start place stays with a planned training until its day is over. Absent = on.
  rememberStartPlace?: boolean;
  // Keeps a route with its place too. Absent = on.
  routeAtPlace?: boolean;
  // The altitude of places nearby, one tile per place. Absent = on.
  adventureRelief?: boolean;
  // On or absent keeps the map of the surroundings for 90 days and 30 places, off for 30 days and six places. A cache
  // on this device, not in the backup.
  terrainKeepLong?: boolean;
  // Fetches the map of the surroundings beforehand for a saved place. Absent = on.
  terrainPrefetch?: boolean;
  // Which loop comes first: one long loop past different hills ('adventure', absent = adventure) or the same hill up
  // and down ('simple').
  routeStyle?: 'simple' | 'adventure';
  // The distance a planned walk starts with (engine/route/walkPlan.ts#resolveWalkKm). Absent = 5 km.
  walkPlanKm?: 3 | 5 | 8 | 12;
  // What goes first in a loop with one hill (engine/route/routeClimbPlan.ts#resolveLoopPriority). 'auto' (absent, the
  // advice) takes the climb when the training asks for it, and otherwise the distance.
  routeLoopPriority?: 'auto' | 'ascent' | 'distance';
  // The most driving minutes to hills (engine/route/routeClimbPlan.ts#resolveDriveLimit): 0 is no driving, 'free' no
  // limit. Absent = 30.
  routeDriveMinutes?: 0 | 15 | 30 | 45 | 'free';
  // The drive is only advised when the training takes this many times the one-way driving time
  // (engine/route/placeAdvice.ts#resolveDriveFactor). Absent = 3.
  routeDriveFactor?: 2 | 3 | 4 | 'never';
  // The proposal to make a training longer for the drive (engine/route/longerForDrive.ts#resolveLongerForDrive).
  // Absent = 'on'.
  routeLongerForDrive?: 'on' | 'off';
  // The ids of the planned trainings where you said Liever niet to that proposal. Only added to, 200 at most; cleaned
  // on import (migrationsSettings.ts#migrateLongerDeclines).
  routeLongerDeclined?: string[];
  // The kinds of training (template ids) you do without a route (engine/route/withoutRoute.ts): the Briefing then shows no
  // map and searches nothing. Absent = none.
  withoutRoute?: string[];
  // How many times the distance a loop may be to reach its climb (engine/route/routeClimbPlan.ts#resolveAscentLength).
  // Absent = 1 for running and 1.3 for walking.
  routeAscentLength?: 1 | 1.2 | 1.3 | 1.5 | 2;
  // How much longer than the distance a loop may be for a run (engine/route/routeClimbPlan.ts#resolveRunOver). Absent
  // = 0.03; a walk always has 0.12.
  routeRunOver?: 0.03 | 0.08 | 0.12;
  // How much shorter or longer a loop may be before the difference is named, and how much of it outside the approach
  // may go over the same stretch (engine/route/planner/loopBand.ts#resolveLoopBand and #resolveLoopRepeat). Absent = 0.1.
  routeLoopBand?: 0.05 | 0.1 | 0.15;
  routeLoopRepeat?: 0.05 | 0.1 | 0.2;
  // To which side a loop may differ when it does not reach the climb exactly
  // (engine/route/routeClimbPlan.ts#resolveAscentLean). Absent = 'more'.
  routeAscentLean?: 'more' | 'exact' | 'less';
  // Lays the altitude map next to a run with a track (engine/route/routeClimbPlan.ts#resolveHeightCheckMode), with the
  // line in the profile and the margin in the route sheet. Absent = 'on'.
  routeHeightCheck?: 'on' | 'noMargin' | 'off';
  // Reads after a run from the map how much was paved and unpaved (storage/running/runGround.ts). Absent = on.
  runGround?: boolean;
  // Asks where you ran when the surface is not known. Absent = on.
  askGround?: boolean;
  // Where a proposed loop starts (engine/route/routeStart.ts): where you are now, asked once per search ('here',
  // absent = here), your own fixed point ('exact'), or your place rounded to a kilometre ('approx'). The fixed point
  // itself is never a setting (storage/route/routeStart.ts).
  routeStart?: 'here' | 'approx' | 'exact';
  // What lies under the loops on the map (engine/route/routeMap.ts): a dark street map ('dark', absent = dark), a
  // light one, or nothing ('none': no tiles).
  routeMapBase?: 'dark' | 'light' | 'none';
  // An aerial photo instead of the map, read together with routeMapBase by engine/route/routeMap.ts#resolveMapGround.
  // The switch on the map only sets this field. Absent = 'map'.
  routeMapPhoto?: 'map' | 'photo';
  // The route over a hill you took last (engine/route/hillChoice.ts#resolveHillKind), from its tile. Absent = 'varied'.
  routeHillKind?: 'varied' | 'steepest';
  // What you hear at a turn of a guided run (engine/route/turns/cueChoice.ts#resolveCueChoice), chosen on its start
  // screen. Absent = the advice.
  routeCues?: Partial<CueChoice>;
  // Looks for a loop when the Briefing opens (absent, the advice; only today and tomorrow) or only after a tap.
  routeSearch?: 'open' | 'tap';
  // The rest after a mountain trek: 'soft' (absent = soft) lets the short version of a heavy leg day stand 48 hours
  // after it, 'strict' keeps 72 hours.
  trekLegRest?: 'soft' | 'strict';
  // The descent clock (engine/route/descentClock.ts): after 21 days without a descent it proposes a short stairs
  // session. 'advies' (absent) is on with a mountain goal or mountain trek, 'altijd' with every goal, 'uit' never.
  descentClock?: 'advies' | 'altijd' | 'uit';
  // The calibration hike (engine/route/calibrationTrek.ts): the same route with the same pack, proposed every six weeks
  // ('zes', absent = zes) or eight weeks with a mountain goal or mountain trek, or never.
  calibrationHike?: 'zes' | 'acht' | 'uit';
  // The water per stage. Absent = on.
  showStageWater?: boolean;
  // A line below the weather of a hard outdoor training when the European air quality index is poor
  // (engine/weather/airQuality.ts). Asks air-quality-api.open-meteo.com with the same rounded place as the forecast.
  // Absent = on.
  airQuality?: boolean;
  // The weather at the highest point on a day of a mountain or snow trek, while the weather follows your location
  // (engine/weather/mountainWeather.ts). Asks Open-Meteo with the same rounded place as the forecast, once an hour at
  // most. Absent = on.
  mountainWeather?: boolean;
  // Thunder, heavy gusts or heat on the day of a trek or a long outdoor training, or the day before
  // (engine/weather/weatherWarnings.ts). Asks Open-Meteo with a rounded place, once an hour at most. Never changes the
  // planning. Absent = on.
  weatherWarnings?: boolean;
  // The EAWS avalanche danger level near a mountain or snow trek with a place, in the snow season
  // (engine/route/avalanche.ts). Never changes the planning. Absent = on.
  avalancheBulletin?: boolean;
  // One line in the travel planner in the last three weeks before a departure from June to September
  // (engine/body/heatAcclimation.ts). Absent = on.
  heatAcclimation?: boolean;
  // The time of a stage as a band of hours at your own climbing pace, once there are enough climbs
  // (engine/running/climbPace.ts#stageTimeEstimate). Absent = on.
  stageOwnPace?: boolean;
  // Which tasks for the trek are ticked off (engine/goals/journey.ts, read with normalizeJourneyState).
  journey?: JourneyState;
  // The packing list with weights (engine/goals/packList.ts). Absent = the example list from data/packList.ts.
  packList?: PackListState;
  // The ids of the goals for which the question about huts was already asked
  // (engine/route/trekShelter.ts#needsShelterCheck). Only added to; read with readShelterAsked.
  shelterAsked?: string[];
  // Per goal your own answer to which route the trek follows, the GR5 or another one
  // (engine/route/trekStages.ts#stageRouteOf). Absent = the name and the numbers of the goal decide.
  stageRoutes?: Record<string, StageRouteAnswer>;
  // The place for the weather and for distances to training spots (engine/route/trainingSpots.ts). Travels in a backup
  // like the other settings.
  homeLocation?: { name: string; lat: number; lon: number };
  // Degrees to dress lighter (plus) or warmer (minus) per sport, 4 at most (engine/weather/clothingFeedback.ts).
  // Absent = 0.
  clothingAdjust?: ClothingAdjust;
}

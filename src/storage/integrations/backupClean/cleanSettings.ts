// Checks every setting of a backup before it can reach storage. A value that ASCEND does not know is dropped and
// normally counted in `skipped`, never written; a key that is not in the file is left out of the result.

import { isReentryWeek } from '../../../engine/body/reentry';
import type { AppSettings } from '../../core/database';
import { isWeeklyIntention } from '../../../engine/week/weeklyQuestion';
import { isRecord } from '../../../utils/guards';
import { hasId, isDate, cleanList } from './cleanRecords';
import type { Counter } from './cleanRecords';
import { cleanWeekSettings } from './cleanWeekSettings';
import { cleanBodySettings } from './cleanBodySettings';
import { cleanRunningSettings } from './cleanRunningSettings';
import { cleanRouteSettings } from './cleanRouteSettings';
import { cleanDataSettings } from './cleanDataSettings';
import { cleanAppSettings } from './cleanAppSettings';
import { cleanPlanningSettings } from './cleanPlanningSettings';
import { cleanPlainSettings } from './cleanPlainSettings';

export function cleanSettings(raw: unknown, skipped: Counter): Partial<AppSettings> | undefined {
  if (!isRecord(raw)) {
    if (raw !== undefined && raw !== null) skipped.n++;
    return undefined;
  }
  // The app empties a setting by storing its key with undefined, and only the copy taken before an import can hold
  // that. No check sees it, and it goes back at the end: undoing an import has to empty the setting again.
  const s: Record<string, unknown> = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== undefined));
  const lists: [string, (v: unknown) => boolean][] = [
    ['weightEntries', (e) => isRecord(e) && isDate(e.date) && typeof e.kg === 'number' && Number.isFinite(e.kg) && (e.basis === undefined || e.basis === 'trend' || e.basis === 'scale') && (e.scaleKg === undefined || (typeof e.scaleKg === 'number' && Number.isFinite(e.scaleKg)))],
    ['illnessEpisodes', (e) => hasId(e) && isDate(e.startDate) && typeof e.kind === 'string'],
    ['reentryWeeks', isReentryWeek],
    ['morningCheckIns', (e) => isRecord(e) && isDate(e.date)],
    ['weeklyHealthChecks', (e) => isRecord(e) && isDate(e.weekStart) && typeof e.trouble === 'string'],
    ['weeklyIntentions', isWeeklyIntention],
  ];
  for (const [key, valid] of lists) {
    if (!(key in s)) continue;
    const cleaned = cleanList(s[key], valid, skipped);
    if (cleaned === undefined) {
      delete s[key];
      if (raw[key] === null) skipped.n++;
    } else {
      s[key] = cleaned;
    }
  }
  for (const key of ['showWatchStatus', 'showWatchStatusOnWeek', 'watchRemoveDone', 'watchPlaceWorkout', 'watchWalkBpm', 'stravaText', 'watchFieldsShown', 'routeProposal', 'runGround', 'askGround', 'routeAvoidBigRoads', 'routeNewWay', 'routeWind', 'routeBackBeforeDark', 'routeAscentAsk', 'rememberStartPlace', 'routeAtPlace', 'adventureRelief', 'askShortNight', 'sleepPattern', 'sleepProposals', 'askSweat', 'askDoubtTest', 'newTestOnStops', 'testWhenOld', 'restDayBack', 'fullWeekAsk', 'floorLong', 'missedLink', 'weekFixProposal', 'dragWeek', 'longRunThenLegs', 'forgeSwipeDelete', 'haptics', 'locationOn', 'proposeTargetTime', 'keepStreams', 'streamsInBackup', 'morningInBackup', 'watchSilence', 'watchKindCheck', 'illnessSigns', 'illnessSignsOneMorning', 'heatPace', 'weekdayPattern', 'airQuality', 'morningRule', 'restNotice', 'weekNotice', 'eveningBefore', 'eveningNotice', 'autoUpdate', 'morningProposal', 'mountainWeather', 'weatherWarnings', 'avalancheBulletin', 'heatAcclimation', 'paceCurve', 'weightCard', 'stageOwnPace', 'climbPace', 'zonesAfterTest', 'testReadyLine', 'shortTest', 'shortTestWatch', 'tempoStablePieces', 'easyJudgeFeel', 'easyJudgeDrift', 'fuelOnTheGo', 'raceDay', 'reentryCatchUp', 'restDayFollows', 'restDayRhythm', 'firstAdviceSheet', 'doneScreenOpens'] as const) {
    if (key in s && typeof s[key] !== 'boolean') {
      delete s[key];
      skipped.n++;
    }
  }
  cleanPlainSettings(s, skipped);
  // A key that is deleted and written back moves to the end, so this order decides the order of the keys.
  cleanWeekSettings(s, skipped);
  cleanBodySettings(s, skipped);
  cleanRunningSettings(s, skipped);
  cleanRouteSettings(s, skipped);
  cleanDataSettings(s, skipped);
  cleanAppSettings(s, skipped);
  cleanPlanningSettings(s, skipped);
  for (const key of Object.keys(raw)) if (raw[key] === undefined && !(key in s)) s[key] = undefined;
  return s as Partial<AppSettings>;
}

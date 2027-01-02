// The part of cleanSettings that checks the settings of routes and treks.

import { cleanClothingAdjust } from '../../../engine/weather/clothingFeedback';
import { BREAKIN_KM_OPTIONS } from '../../../engine/body/bootBreakIn';
import { migrateLongerForDrive, migrateWithoutRoute } from '../../core/migrations';
import { normalizeJourneyState } from '../../../engine/goals/journey';
import { normalizePackList } from '../../../engine/goals/packList';
import { knownCueChoice } from '../../../engine/route/turns/cueChoice';
import type { Counter } from './cleanRecords';

export function cleanRouteSettings(s: Record<string, unknown>, skipped: Counter): void {
  if ('showStageWater' in s && typeof s.showStageWater !== 'boolean') {
    delete s.showStageWater;
    skipped.n++;
  }
  if ('showNextTrek' in s && typeof s.showNextTrek !== 'boolean') {
    delete s.showNextTrek;
    skipped.n++;
  }
  if ('bootBreakInKm' in s && !(BREAKIN_KM_OPTIONS as readonly unknown[]).includes(s.bootBreakInKm)) {
    delete s.bootBreakInKm;
    skipped.n++;
  }
  if ('bootBreakInReminder' in s && typeof s.bootBreakInReminder !== 'boolean') {
    delete s.bootBreakInReminder;
    skipped.n++;
  }
  if ('routeStyle' in s && s.routeStyle !== 'simple' && s.routeStyle !== 'adventure') {
    delete s.routeStyle;
    skipped.n++;
  }
  if ('walkPlanKm' in s && ![3, 5, 8, 12].includes(s.walkPlanKm as number)) {
    delete s.walkPlanKm;
    skipped.n++;
  }
  if ('routeLoopPriority' in s && s.routeLoopPriority !== 'auto' && s.routeLoopPriority !== 'ascent' && s.routeLoopPriority !== 'distance') {
    delete s.routeLoopPriority;
    skipped.n++;
  }
  if ('routeDriveMinutes' in s && ![0, 15, 30, 45, 'free'].includes(s.routeDriveMinutes as number | string)) {
    delete s.routeDriveMinutes;
    skipped.n++;
  }
  if ('routeDriveFactor' in s && ![2, 3, 4, 'never'].includes(s.routeDriveFactor as number | string)) {
    delete s.routeDriveFactor;
    skipped.n++;
  }
  if ('routeLongerForDrive' in s || 'routeLongerDeclined' in s) {
    const longer = migrateLongerForDrive({ routeLongerForDrive: s.routeLongerForDrive, routeLongerDeclined: s.routeLongerDeclined });
    if (longer.value.routeLongerForDrive === undefined) delete s.routeLongerForDrive;
    else s.routeLongerForDrive = longer.value.routeLongerForDrive;
    if (longer.value.routeLongerDeclined === undefined) delete s.routeLongerDeclined;
    else s.routeLongerDeclined = longer.value.routeLongerDeclined;
    skipped.n += longer.skipped;
  }
  if ('withoutRoute' in s) {
    const kinds = migrateWithoutRoute(s.withoutRoute);
    if (kinds.value === undefined) delete s.withoutRoute;
    else s.withoutRoute = kinds.value;
    skipped.n += kinds.skipped;
  }
  if ('routeAscentLength' in s && ![1, 1.2, 1.3, 1.5, 2].includes(s.routeAscentLength as number)) {
    delete s.routeAscentLength;
    skipped.n++;
  }
  if ('routeRunOver' in s && ![0.03, 0.08, 0.12].includes(s.routeRunOver as number)) {
    delete s.routeRunOver;
    skipped.n++;
  }
  if ('routeLoopBand' in s && ![0.05, 0.1, 0.15].includes(s.routeLoopBand as number)) {
    delete s.routeLoopBand;
    skipped.n++;
  }
  if ('routeLoopRepeat' in s && ![0.05, 0.1, 0.2].includes(s.routeLoopRepeat as number)) {
    delete s.routeLoopRepeat;
    skipped.n++;
  }
  if ('routeAscentLean' in s && !['more', 'exact', 'less'].includes(s.routeAscentLean as string)) {
    delete s.routeAscentLean;
    skipped.n++;
  }
  if ('routeHeightCheck' in s && !['on', 'noMargin', 'off'].includes(s.routeHeightCheck as string)) {
    delete s.routeHeightCheck;
    skipped.n++;
  }
  // The point itself is never in a backup.
  if ('routeStart' in s && s.routeStart !== 'here' && s.routeStart !== 'approx' && s.routeStart !== 'exact') {
    delete s.routeStart;
    skipped.n++;
  }
  if ('routeSearch' in s && s.routeSearch !== 'open' && s.routeSearch !== 'tap') {
    delete s.routeSearch;
    skipped.n++;
  }
  if ('routeMapBase' in s && s.routeMapBase !== 'dark' && s.routeMapBase !== 'light' && s.routeMapBase !== 'none') {
    delete s.routeMapBase;
    skipped.n++;
  }
  if ('routeMapPhoto' in s && s.routeMapPhoto !== 'map' && s.routeMapPhoto !== 'photo') {
    delete s.routeMapPhoto;
    skipped.n++;
  }
  if ('routeHillKind' in s && s.routeHillKind !== 'varied' && s.routeHillKind !== 'steepest') {
    delete s.routeHillKind;
    skipped.n++;
  }
  // The old key `routeStartPoint` is never taken from a file; "Thuis" travels as a place. The choice for a fixed point
  // stays, and without a point on this device the panel asks for one.
  if ('routeStartPoint' in s) {
    delete s.routeStartPoint;
    skipped.n++;
  }
  if ('descentClock' in s && s.descentClock !== 'advies' && s.descentClock !== 'altijd' && s.descentClock !== 'uit') {
    delete s.descentClock;
    skipped.n++;
  }
  if ('calibrationHike' in s && s.calibrationHike !== 'zes' && s.calibrationHike !== 'acht' && s.calibrationHike !== 'uit') {
    delete s.calibrationHike;
    skipped.n++;
  }
  // Known sports with a finite number within plus or minus 4 degrees.
  if ('clothingAdjust' in s) {
    const cleaned = cleanClothingAdjust(s.clothingAdjust);
    skipped.n += cleaned.skipped;
    if (Object.keys(cleaned.value).length > 0) s.clothingAdjust = cleaned.value;
    else delete s.clothingAdjust;
  }
  if ('routeCues' in s) {
    // An unknown sound goes, so the advice counts for it; the rest of the choice stays.
    const known = knownCueChoice(s.routeCues);
    if (!known || Object.keys(known).length < Object.keys(s.routeCues as object).length) skipped.n++;
    if (known) s.routeCues = known;
    else delete s.routeCues;
  }
  if ('journey' in s) {
    const { state, skipped: n } = normalizeJourneyState(s.journey);
    skipped.n += n;
    if (state) s.journey = state;
    else delete s.journey;
  }
  if ('packList' in s) {
    const { state, skipped: n } = normalizePackList(s.packList);
    skipped.n += n;
    if (state) s.packList = state;
    else delete s.packList;
  }
}

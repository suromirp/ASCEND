// The part of cleanSettings that checks the settings of the week: free days, its shape, a missed training and a choice of yours.

import { LEAVE_BACKFILL_CHOICES } from '../../../engine/week/leave';
import { migrateLeavePeriods, migrateSportRestOffers, migrateSportRestKeep, readWeekShape, migrateHolidaySettings } from '../../core/migrations';
import type { Counter } from './cleanRecords';

export function cleanWeekSettings(s: Record<string, unknown>, skipped: Counter): void {
  // A file from before schema 5 has no periods; the key then stays absent, which means "not in this backup".
  if ('leavePeriods' in s) {
    const leave = migrateLeavePeriods(s.leavePeriods);
    if (leave.periods === undefined) delete s.leavePeriods;
    else s.leavePeriods = leave.periods;
    skipped.n += leave.skipped;
  }
  if ('publicHolidayOffers' in s || 'publicHolidayCountry' in s) {
    const holidays = migrateHolidaySettings(s);
    delete s.publicHolidayOffers;
    delete s.publicHolidayCountry;
    Object.assign(s, holidays.value);
    skipped.n += holidays.skipped;
  }
  if ('sportRestOffers' in s) {
    const offers = migrateSportRestOffers(s.sportRestOffers);
    if (offers.list === undefined) delete s.sportRestOffers;
    else s.sportRestOffers = offers.list;
    skipped.n += offers.skipped;
  }
  if ('sportRestKeep' in s) {
    const keep = migrateSportRestKeep(s.sportRestKeep);
    if (keep.value === undefined) delete s.sportRestKeep;
    else s.sportRestKeep = keep.value;
    skipped.n += keep.skipped;
  }
  if ('weekShape' in s) {
    const shape = readWeekShape(s.weekShape);
    if (shape === undefined) {
      delete s.weekShape;
      skipped.n++;
    } else {
      // A training with a day that cannot be read drops out of the shape, and so does such a day in `allowed`.
      const { days, allowed } = s.weekShape as { days: Record<string, unknown>; allowed?: unknown };
      const wrongDay = (v: unknown) => !(typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 7);
      if (Object.values(days).some(wrongDay) || (allowed != null && (!Array.isArray(allowed) || allowed.some(wrongDay)))) skipped.n++;
      s.weekShape = shape;
    }
  }
  if ('missedTraining' in s && s.missedTraining !== 'ask' && s.missedTraining !== 'auto' && s.missedTraining !== 'off') {
    delete s.missedTraining;
    skipped.n++;
  }
  if ('missedTrainingDays' in s && s.missedTrainingDays !== 1 && s.missedTrainingDays !== 2 && s.missedTrainingDays !== 3) {
    delete s.missedTrainingDays;
    skipped.n++;
  }
  if ('floorStrength' in s && s.floorStrength !== 'plan' && s.floorStrength !== 0 && s.floorStrength !== 1 && s.floorStrength !== 2 && s.floorStrength !== 3) {
    delete s.floorStrength;
    skipped.n++;
  }
  if ('trekLegRest' in s && s.trekLegRest !== 'soft' && s.trekLegRest !== 'strict') {
    delete s.trekLegRest;
    skipped.n++;
  }
  if ('leaveCrowding' in s && s.leaveCrowding !== 'drop' && s.leaveCrowding !== 'shift') {
    delete s.leaveCrowding;
    skipped.n++;
  }
  if ('sportDurationChange' in s && s.sportDurationChange !== 'propose' && s.sportDurationChange !== 'auto') {
    delete s.sportDurationChange;
    skipped.n++;
  }
  if ('leaveAround' in s && s.leaveAround !== 'wide' && s.leaveAround !== 'little') {
    delete s.leaveAround;
    skipped.n++;
  }
  if ('leaveBackfill' in s && !LEAVE_BACKFILL_CHOICES.some((c) => c === s.leaveBackfill)) {
    delete s.leaveBackfill;
    skipped.n++;
  }
  if ('noGymStrength' in s && s.noGymStrength !== 'bodyweight' && s.noGymStrength !== 'drop') {
    delete s.noGymStrength;
    skipped.n++;
  }
  if ('dropOnTraining' in s && s.dropOnTraining !== 'swap' && s.dropOnTraining !== 'together') {
    delete s.dropOnTraining;
    skipped.n++;
  }
  if ('weekAfterChoice' in s && s.weekAfterChoice !== 'mine' && s.weekAfterChoice !== 'plain') {
    delete s.weekAfterChoice;
    skipped.n++;
  }
}

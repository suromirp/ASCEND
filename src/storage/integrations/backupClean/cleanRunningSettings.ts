// The part of cleanSettings that checks the settings of running: tests, heart rate and the verdict on a run.

import { cleanRunInsight } from '../../../engine/running/runInsightSettings';
import { migrateTestJudgments, migrateZoneAnswers, migrateStrapWorn, migrateShortTestSeries, migrateHeartRateHistory, migrateHeartRateValues } from '../../core/migrations';
import { readSaidRaceTime } from '../../../engine/running/saidRaceTime';
import { birthYearFits } from '../../../engine/body/ageMax';
import { todayISO } from '../../../utils/dates';
import type { Counter } from './cleanRecords';

export function cleanRunningSettings(s: Record<string, unknown>, skipped: Counter): void {
  if ('testJudgments' in s) {
    const tests = migrateTestJudgments(s.testJudgments);
    if (tests.list === undefined) delete s.testJudgments;
    else s.testJudgments = tests.list;
    skipped.n += tests.skipped;
  }
  if ('saidRaceTime' in s) {
    const said = readSaidRaceTime(s.saidRaceTime);
    delete s.saidRaceTime;
    if (said) s.saidRaceTime = said;
    else skipped.n++;
  }
  if ('zoneAnswers' in s) {
    const zones = migrateZoneAnswers(s.zoneAnswers);
    if (zones.list === undefined) delete s.zoneAnswers;
    else s.zoneAnswers = zones.list;
    skipped.n += zones.skipped;
  }
  // The history of threshold and maximum, line by line, and the numbers themselves against their limits.
  if ('heartRateHistory' in s) {
    const history = migrateHeartRateHistory(s.heartRateHistory);
    if (history.list === undefined) delete s.heartRateHistory;
    else s.heartRateHistory = history.list;
    skipped.n += history.skipped;
  }
  if ('anchorLines' in s && typeof s.anchorLines !== 'boolean') {
    delete s.anchorLines;
    skipped.n++;
  }
  if ('ownMaxHr' in s && s.ownMaxHr !== 'auto' && s.ownMaxHr !== 'show' && s.ownMaxHr !== 'off') {
    delete s.ownMaxHr;
    skipped.n++;
  }
  if ('heartRate' in s) {
    const values = migrateHeartRateValues(s.heartRate);
    if (values.value === undefined) delete s.heartRate;
    else s.heartRate = values.value;
    skipped.n += values.skipped;
  }
  if ('birthYear' in s && !birthYearFits(s.birthYear, todayISO())) {
    delete s.birthYear;
    skipped.n++;
  }
  if ('strapWorn' in s) {
    const worn = migrateStrapWorn(s.strapWorn);
    if (worn.list === undefined) delete s.strapWorn;
    else s.strapWorn = worn.list;
    skipped.n += worn.skipped;
  }
  if ('shortTestSeries' in s) {
    const series = migrateShortTestSeries(s.shortTestSeries);
    if (series.value === undefined) delete s.shortTestSeries;
    else s.shortTestSeries = series.value;
    skipped.n += series.skipped;
  }
  if ('testStops' in s && s.testStops !== 'skip' && s.testStops !== 'count') {
    delete s.testStops;
    skipped.n++;
  }
  if ('lthrFactor' in s && s.lthrFactor !== 'careful' && s.lthrFactor !== 'friel') {
    delete s.lthrFactor;
    skipped.n++;
  }
  if ('noStrapTest' in s && s.noStrapTest !== 'skip' && s.noStrapTest !== 'margin') {
    delete s.noStrapTest;
    skipped.n++;
  }
  if ('afterRunQuestions' in s && s.afterRunQuestions !== 'short' && s.afterRunQuestions !== 'all') {
    delete s.afterRunQuestions;
    skipped.n++;
  }
  if ('hrTimeMaxGapSec' in s && s.hrTimeMaxGapSec !== 5 && s.hrTimeMaxGapSec !== 10 && s.hrTimeMaxGapSec !== 30) {
    delete s.hrTimeMaxGapSec;
    skipped.n++;
  }
  if ('intensityCounting' in s && s.intensityCounting !== 'heartrate' && s.intensityCounting !== 'plan') {
    delete s.intensityCounting;
    skipped.n++;
  }
  if ('easyJudgeMargin' in s && s.easyJudgeMargin !== 0 && s.easyJudgeMargin !== 3 && s.easyJudgeMargin !== 5) {
    delete s.easyJudgeMargin;
    skipped.n++;
  }
  if ('longRunGrowth' in s && s.longRunGrowth !== 'weekly' && s.longRunGrowth !== 'biweekly' && s.longRunGrowth !== 'wave' && s.longRunGrowth !== 'firm' && s.longRunGrowth !== 'fast') {
    delete s.longRunGrowth;
    skipped.n++;
  }
  if ('testRest' in s && s.testRest !== 48 && s.testRest !== 72) {
    delete s.testRest;
    skipped.n++;
  }
  if ('runInsight' in s) {
    const cleaned = cleanRunInsight(s.runInsight);
    skipped.n += cleaned.dropped;
    if (cleaned.value) s.runInsight = cleaned.value;
    else delete s.runInsight;
  }
}

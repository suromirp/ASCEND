// The part of cleanSettings that checks the settings of the planning: goals, sports and a plan without a goal.

import { parseTrekPhasesFrom } from '../../../engine/planning/trekPhases';
import { migrateDirection, migrateGoalWithoutDate, migrateWaveSettings, migrateStartChoices, migrateCalmStart, migrateRaceLeadIn, migrateSessionCap, migrateSportHandling, migrateSportCounting, migrateKindAmount, migrateCustomSports } from '../../core/migrations';
import { parseCalmLadder, parseHikePeriods } from '../../../engine/today/calmStart';
import type { Counter } from './cleanRecords';

export function cleanPlanningSettings(s: Record<string, unknown>, skipped: Counter): void {
  if ('readinessWeighting' in s && s.readinessWeighting !== 'speed' && s.readinessWeighting !== 'equal') {
    delete s.readinessWeighting;
    skipped.n++;
  }
  if ('goalGrowth' in s && s.goalGrowth !== 'average' && s.goalGrowth !== 'careful') {
    delete s.goalGrowth;
    skipped.n++;
  }
  if ('gapMoments' in s && s.gapMoments !== 'moments' && s.gapMoments !== 'setting' && s.gapMoments !== 'never') {
    delete s.gapMoments;
    skipped.n++;
  }
  if ('limitMargin' in s && s.limitMargin !== 'ten' && s.limitMargin !== 'five' && s.limitMargin !== 'none') {
    delete s.limitMargin;
    skipped.n++;
  }
  if ('direction' in s || 'directionStart' in s || 'weekBudget' in s) {
    const clean = migrateDirection({ direction: s.direction, directionStart: s.directionStart, weekBudget: s.weekBudget });
    delete s.direction;
    delete s.directionStart;
    delete s.weekBudget;
    Object.assign(s, clean.value);
    skipped.n += clean.skipped;
  }
  if ('sportHandling' in s) {
    const clean = migrateSportHandling(s.sportHandling);
    delete s.sportHandling;
    if (clean.value) s.sportHandling = clean.value;
    skipped.n += clean.skipped;
  }
  if ('customSports' in s) {
    const clean = migrateCustomSports(s.customSports);
    delete s.customSports;
    if (clean.value) s.customSports = clean.value;
    skipped.n += clean.skipped;
  }
  if ('kindAmount' in s) {
    const clean = migrateKindAmount(s.kindAmount);
    delete s.kindAmount;
    if (clean.value) s.kindAmount = clean.value;
    skipped.n += clean.skipped;
  }
  if ('sportCounting' in s) {
    const clean = migrateSportCounting(s.sportCounting);
    delete s.sportCounting;
    if (clean.value) s.sportCounting = clean.value;
    skipped.n += clean.skipped;
  }
  if ('strengthTraining' in s && s.strengthTraining !== false) {
    delete s.strengthTraining;
    skipped.n++;
  }
  if ('startChoices' in s) {
    const clean = migrateStartChoices(s.startChoices);
    delete s.startChoices;
    if (clean.value) s.startChoices = clean.value;
    skipped.n += clean.skipped;
  }
  if ('calmStart' in s) {
    const clean = migrateCalmStart(s.calmStart);
    delete s.calmStart;
    if (clean.value) s.calmStart = clean.value;
    skipped.n += clean.skipped;
  }
  if ('calmLadder' in s && !parseCalmLadder(s.calmLadder)) {
    delete s.calmLadder;
    skipped.n++;
  }
  if ('calmStrength' in s && s.calmStrength !== 'full') {
    delete s.calmStrength;
    skipped.n++;
  }
  if ('raceBuildUp' in s && s.raceBuildUp !== 'agreed') {
    delete s.raceBuildUp;
    skipped.n++;
  }
  if ('calmGoalDays' in s && s.calmGoalDays !== 'agreed') {
    delete s.calmGoalDays;
    skipped.n++;
  }
  if ('trekRoute' in s && s.trekRoute !== 'agreed') {
    delete s.trekRoute;
    skipped.n++;
  }
  if ('walkBeforeMain' in s && s.walkBeforeMain !== 'agreed') {
    delete s.walkBeforeMain;
    skipped.n++;
  }
  if ('trekPhases' in s && s.trekPhases !== 'agreed') {
    delete s.trekPhases;
    skipped.n++;
  }
  if ('trekPhasesFrom' in s && !parseTrekPhasesFrom(s.trekPhasesFrom)) {
    delete s.trekPhasesFrom;
    skipped.n++;
  }
  if ('calmHikes' in s && !parseHikePeriods(s.calmHikes)) {
    delete s.calmHikes;
    skipped.n++;
  }
  if ('raceLeadIn' in s) {
    const clean = migrateRaceLeadIn(s.raceLeadIn);
    delete s.raceLeadIn;
    if (clean.value) s.raceLeadIn = clean.value;
    skipped.n += clean.skipped;
  }
  if ('raceLeadInMode' in s && s.raceLeadInMode !== 'drempel' && s.raceLeadInMode !== 'plan') {
    delete s.raceLeadInMode;
    skipped.n++;
  }
  if ('sessionCap' in s) {
    const clean = migrateSessionCap(s.sessionCap);
    delete s.sessionCap;
    if (clean.value) s.sessionCap = clean.value;
    skipped.n += clean.skipped;
  }
  if ('goalWithoutDate' in s) {
    const clean = migrateGoalWithoutDate(s.goalWithoutDate);
    delete s.goalWithoutDate;
    if (clean.value) s.goalWithoutDate = clean.value;
    skipped.n += clean.skipped;
  }
  if ('beginnerStart' in s || 'beginnerBuild' in s || 'beginnerLadder' in s || 'waves' in s || 'waveReviewDone' in s || 'noGoalWaves' in s) {
    const clean = migrateWaveSettings({ beginnerStart: s.beginnerStart, beginnerBuild: s.beginnerBuild, beginnerLadder: s.beginnerLadder, waves: s.waves, waveReviewDone: s.waveReviewDone, noGoalWaves: s.noGoalWaves });
    delete s.beginnerStart;
    delete s.beginnerBuild;
    delete s.beginnerLadder;
    delete s.waves;
    delete s.waveReviewDone;
    delete s.noGoalWaves;
    Object.assign(s, clean.value);
    skipped.n += clean.skipped;
  }
}

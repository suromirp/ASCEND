// The part of cleanSettings that checks the settings about your body: the morning, weight, legs and notes.

import type { WeeklyHealthCheck } from '../../../models/checkIn';
import type { WeightEntry } from '../../../models/metrics';
import { cleanMorningNotice } from '../../../engine/body/morningNotice';
import { migrateInfluences, migrateLegEaseDays, migrateWeeklyHealthCheck, migrateNightJudgments, migrateSweatEntries, migrateSweatPre, migrateWeightEntries, migrateLegAnswers, migrateLegFactorLog } from '../../core/migrations';
import type { Counter } from './cleanRecords';

export function cleanBodySettings(s: Record<string, unknown>, skipped: Counter): void {
  // The day of "Niet nu" on the card "Hoe voelt je lijf?" is kept only as a date.
  if (Array.isArray(s.weeklyHealthChecks)) s.weeklyHealthChecks = (s.weeklyHealthChecks as WeeklyHealthCheck[]).map(migrateWeeklyHealthCheck);
  if ('nightJudgments' in s) {
    const nights = migrateNightJudgments(s.nightJudgments);
    if (nights.list === undefined) delete s.nightJudgments;
    else s.nightJudgments = nights.list;
    skipped.n += nights.skipped;
  }
  if ('legEaseDays' in s) {
    const eased = migrateLegEaseDays(s.legEaseDays);
    if (eased.list === undefined) delete s.legEaseDays;
    else s.legEaseDays = eased.list;
    skipped.n += eased.skipped;
  }
  if ('legAnswers' in s) {
    const answers = migrateLegAnswers(s.legAnswers);
    if (answers.list === undefined) delete s.legAnswers;
    else s.legAnswers = answers.list;
    skipped.n += answers.skipped;
  }
  if ('legFactorLog' in s) {
    const factors = migrateLegFactorLog(s.legFactorLog);
    if (factors.list === undefined) delete s.legFactorLog;
    else s.legFactorLog = factors.list;
    skipped.n += factors.skipped;
  }
  if ('legIndexLearning' in s && s.legIndexLearning !== 'aan' && s.legIndexLearning !== 'uit') {
    delete s.legIndexLearning;
    skipped.n++;
  }
  if ('sweatEntries' in s) {
    const sweat = migrateSweatEntries(s.sweatEntries);
    if (sweat.list === undefined) delete s.sweatEntries;
    else s.sweatEntries = sweat.list;
    skipped.n += sweat.skipped;
  }
  if ('sweatPre' in s) {
    const pre = migrateSweatPre(s.sweatPre);
    if (pre.list === undefined) delete s.sweatPre;
    else s.sweatPre = pre.list;
    skipped.n += pre.skipped;
  }
  if ('influences' in s) {
    const notes = migrateInfluences(s.influences);
    if (notes.list === undefined) delete s.influences;
    else s.influences = notes.list;
    skipped.n += notes.skipped;
  }
  if (Array.isArray(s.weightEntries)) {
    const weights = migrateWeightEntries(s.weightEntries as WeightEntry[]);
    s.weightEntries = weights.entries;
    skipped.n += weights.skipped;
  }
  if ('showBodyFat' in s && typeof s.showBodyFat !== 'boolean') {
    delete s.showBodyFat;
    skipped.n++;
  }
  for (const key of ['influenceSign', 'influenceOverview', 'influenceTestMove', 'influenceNames']) {
    if (key in s && typeof s[key] !== 'boolean') {
      delete s[key];
      skipped.n++;
    }
  }
  if ('influenceCause' in s && s.influenceCause !== 'uit' && s.influenceCause !== 'weet' && s.influenceCause !== 'patroon') {
    delete s.influenceCause;
    skipped.n++;
  }
  if ('weightForLoad' in s && s.weightForLoad !== 'trend' && s.weightForLoad !== 'latest') {
    delete s.weightForLoad;
    skipped.n++;
  }
  if ('weightRange' in s && s.weightRange !== '4w' && s.weightRange !== '3m' && s.weightRange !== '1y') {
    delete s.weightRange;
    skipped.n++;
  }
  for (const key of ['weightFromMacroFactor', 'weightFromHealthConnect', 'weightTrend', 'guideOpen']) {
    if (key in s && typeof s[key] !== 'boolean') {
      delete s[key];
      skipped.n++;
    }
  }
  if ('sleepNeedMinutes' in s && s.sleepNeedMinutes !== 420 && s.sleepNeedMinutes !== 390) {
    delete s.sleepNeedMinutes;
    skipped.n++;
  }
  if ('morningNotice' in s) {
    const cleaned = cleanMorningNotice(s.morningNotice);
    skipped.n += cleaned.dropped;
    if (cleaned.value) s.morningNotice = cleaned.value;
    else delete s.morningNotice;
  }
}

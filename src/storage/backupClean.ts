// Back-up inlezen: elk record nakijken en de instellingen opschonen voordat iets
// de opslag bereikt.

import { isReentryWeek } from '../engine/reentry';
import { LEAVE_BACKFILL_CHOICES } from '../engine/leave';
import { cleanCardOrder } from '../engine/cardOrder';
import type { PlannedSession } from '../models/training';
import type { WeeklyHealthCheck } from '../models/checkIn';
import type { WeightEntry } from '../models/metrics';
import type { AppSettings } from './database';
import { isWeeklyIntention } from '../engine/weeklyQuestion';
import { normalizeStrengthSettings } from '../engine/strengthSettings';
import { cleanClothingAdjust } from '../engine/clothingFeedback';
import { cleanRunInsight } from '../engine/runInsightSettings';
import { cleanMorningNotice } from '../engine/morningNotice';
import { cleanWeekNoticeTime } from '../engine/deviceNotices';
import { cleanEveningTime } from '../engine/eveningBefore';
import { BREAKIN_KM_OPTIONS } from '../engine/bootBreakIn';
import { cleanNavigationSettings, migrateCardsAboveMission, migrateDirection, migrateGoalWithoutDate, migrateWaveSettings, migrateStartChoices, migrateCalmStart, migrateRaceLeadIn, migrateSessionCap, migrateSportHandling, migrateSportCounting, migrateKindAmount, migrateCustomSports, migrateExternalOneRm, migrateInfluences, migrateLeavePeriods, migrateLegEaseDays, migrateTestJudgments, migrateZoneAnswers, migrateStrapWorn, migrateShortTestSeries, migrateFirstSheet, migrateWeeklyHealthCheck, migrateNightJudgments, migrateSweatEntries, migrateSweatPre, migrateSportRestOffers, migrateSportRestKeep, migrateWeightEntries, readWeekShape, migrateDataSettings, migrateAutoBackupSettings, migrateHolidaySettings, migrateLegAnswers, migrateLegFactorLog, migrateLongerForDrive, migrateOldRunsMonths, migrateHeartRateHistory, migrateHeartRateValues } from './migrations';
import { normalizeJourneyState } from '../engine/journey';
import { readApplied } from '../engine/sourceAnchors';
import { normalizePackList } from '../engine/packList';
import { validCatchUp } from '../engine/catchUp';
import { validForgeAdd, validMergedInto } from '../engine/sessionMerge';
import { BREAK_ASK_OPTIONS, LEFT_AFTER_OPTIONS } from '../engine/forgeSession';
import { TIME_CAP_OPTIONS } from '../engine/forgeTimeCap';
import { isRecord } from '../utils/guards';
import { FORGE_SLIM_FIELDS, migrateForgeSlim } from './migrationsSettings';
import { cleanWatchFieldStore } from '../engine/watchFields';
import { WATCH_MODELS } from '../data/watchModels';

// --- import direction: normalize ---------------------------------------------

// A file can be hand-edited, cut off or simply from somewhere else. Every
// record is checked for the fields the app relies on before it can reach
// storage; anything incomplete is dropped and counted, never written —
// one broken log used to crash the Today screen for good.
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;
export const hasId = (v: unknown): v is Record<string, unknown> & { id: string } => isRecord(v) && typeof v.id === 'string' && v.id.length > 0;
const isDate = (v: unknown): boolean => typeof v === 'string' && DATE_RE.test(v);

export const isTemplate = (v: unknown) => hasId(v) && typeof v.name === 'string' && typeof v.type === 'string';
export const isPlanned = (v: unknown) => hasId(v) && typeof v.templateId === 'string' && isDate(v.scheduledDate) && isDate(v.weekStartDate) && typeof v.status === 'string';
export const isLog = (v: unknown) => hasId(v) && typeof v.templateId === 'string' && isDate(v.completedDate) && typeof v.completedAt === 'string';

// Een inhaal (PlannedSession.catchUp) die niet klopt, valt weg; de rij blijft.
export function cleanPlannedCatchUp(s: PlannedSession): PlannedSession {
  if (s.catchUp === undefined || validCatchUp(s.catchUp)) return s;
  const { catchUp: _drop, ...rest } = s;
  return rest;
}

// Samenvoegen en bijvullen (I-382, engine/sessionMerge.ts): een kapotte `forgeAdd` of `mergedInto` (onbekende soort,
// geen rij waar het voor is, een toevoeging zonder sets, een lege verwijzing) valt weg; de rij blijft. Of de verwijzing
// wederkerig klopt, toetst de afleiding (engine/sessionMerge.ts#mergeHostOf), niet de import: zo verdwijnt er geen
// spoor als een back-up alleen een deel van de rijen heeft.
export function cleanPlannedMerge(s: PlannedSession): PlannedSession {
  const badAdd = 'forgeAdd' in s && !validForgeAdd(s.forgeAdd);
  const badInto = 'mergedInto' in s && !validMergedInto(s.mergedInto);
  if (!badAdd && !badInto) return s;
  const out: Record<string, unknown> = { ...s };
  if (badAdd) delete out.forgeAdd;
  if (badInto) delete out.mergedInto;
  return out as unknown as PlannedSession;
}

export interface Counter { n: number }

export function cleanList<T>(raw: unknown, valid: (v: unknown) => boolean, skipped: Counter): T[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter((v) => {
    if (valid(v)) return true;
    skipped.n++;
    return false;
  }) as T[];
}

export function cleanSettings(raw: unknown, skipped: Counter): Partial<AppSettings> | undefined {
  if (!isRecord(raw)) return undefined;
  const s: Record<string, unknown> = { ...raw };
  const lists: [string, (v: unknown) => boolean][] = [
    ['weightEntries', (e) => isRecord(e) && isDate(e.date) && typeof e.kg === 'number' && Number.isFinite(e.kg) && (e.basis === undefined || e.basis === 'trend' || e.basis === 'scale') && (e.scaleKg === undefined || (typeof e.scaleKg === 'number' && Number.isFinite(e.scaleKg)))],
    ['illnessEpisodes', (e) => hasId(e) && isDate(e.startDate) && typeof e.kind === 'string'],
    // Rustiger instap na een pauze (engine/reentry.ts): een beschadigde rij valt weg, de rest blijft.
    ['reentryWeeks', isReentryWeek],
    ['morningCheckIns', (e) => isRecord(e) && isDate(e.date)],
    ['weeklyHealthChecks', (e) => isRecord(e) && isDate(e.weekStart) && typeof e.trouble === 'string'],
    ['weeklyIntentions', isWeeklyIntention],
  ];
  // Free days, holidays and treks (backup schema 5). A file from before that
  // simply has none: the key stays absent, which means "not in this backup".
  if ('leavePeriods' in s) {
    const leave = migrateLeavePeriods(s.leavePeriods);
    if (leave.periods === undefined) delete s.leavePeriods;
    else s.leavePeriods = leave.periods;
    skipped.n += leave.skipped;
  }
  for (const [key, valid] of lists) {
    if (!(key in s)) continue;
    const cleaned = cleanList(s[key], valid, skipped);
    if (cleaned === undefined) {
      delete s[key];
      skipped.n++;
    } else {
      s[key] = cleaned;
    }
  }
  // The day of "Niet nu" on the card "Hoe voelt je lijf?" is kept only as a date.
  if (Array.isArray(s.weeklyHealthChecks)) s.weeklyHealthChecks = (s.weeklyHealthChecks as WeeklyHealthCheck[]).map(migrateWeeklyHealthCheck);
  // Your verdicts on short nights: read record by record, a damaged one is
  // dropped and counted, an older file has none and leaves the verdicts on the
  // device alone (storage/migrations.ts#migrateNightJudgments).
  if ('nightJudgments' in s) {
    const nights = migrateNightJudgments(s.nightJudgments);
    if (nights.list === undefined) delete s.nightJudgments;
    else s.nightJudgments = nights.list;
    skipped.n += nights.skipped;
  }
  // What you chose on days with tired legs: record by record, a damaged one is dropped and counted
  // (storage/migrations.ts#migrateLegEaseDays).
  if ('legEaseDays' in s) {
    const eased = migrateLegEaseDays(s.legEaseDays);
    if (eased.list === undefined) delete s.legEaseDays;
    else s.legEaseDays = eased.list;
    skipped.n += eased.skipped;
  }
  // Je eigen beenindex: de benenantwoorden en de besluiten over de factor, rij voor rij; een kapotte rij valt weg en
  // telt (storage/migrations.ts#migrateLegAnswers, #migrateLegFactorLog). Zonder de velden: factor 1.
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
  // Your verdicts on test runs: record by record, a damaged one is dropped and counted, an
  // older file has none and leaves the verdicts on the device alone
  // (storage/migrations.ts#migrateTestJudgments).
  if ('testJudgments' in s) {
    const tests = migrateTestJudgments(s.testJudgments);
    if (tests.list === undefined) delete s.testJudgments;
    else s.testJudgments = tests.list;
    skipped.n += tests.skipped;
  }
  // Je antwoorden op Zones bijwerken na een test (storage/migrations.ts#migrateZoneAnswers).
  if ('zoneAnswers' in s) {
    const zones = migrateZoneAnswers(s.zoneAnswers);
    if (zones.list === undefined) delete s.zoneAnswers;
    else s.zoneAnswers = zones.list;
    skipped.n += zones.skipped;
  }
  // Het verloop van drempel en maximum, regel voor regel, en de getallen zelf op de grenzen (I-423,
  // storage/migrationsHeartAnchors.ts). Een kapotte regel of een getal buiten de grenzen valt weg en telt.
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
  // "Getallen van je bronnen" en de geziene melding (I-424 stap 2): een onbekende waarde valt weg.
  if ('sourceAnchors' in s && s.sourceAnchors !== 'auto' && s.sourceAnchors !== 'show' && s.sourceAnchors !== 'off') {
    delete s.sourceAnchors;
    skipped.n++;
  }
  if ('sourceMaxApplied' in s) {
    const raw = s.sourceMaxApplied;
    const ok = !!raw && typeof raw === 'object' && !Array.isArray(raw);
    const kept = readApplied(raw);
    if (!ok || Object.keys(kept).length === 0) delete s.sourceMaxApplied;
    else s.sourceMaxApplied = kept;
    if (!ok || Object.keys(kept).length !== Object.keys(raw as object).length) skipped.n++;
  }
  if ('ownMaxHr' in s && s.ownMaxHr !== 'auto' && s.ownMaxHr !== 'show' && s.ownMaxHr !== 'off') {
    delete s.ownMaxHr;
    skipped.n++;
  }
  if ('anchorNoticeSeen' in s && typeof s.anchorNoticeSeen !== 'string') {
    delete s.anchorNoticeSeen;
    skipped.n++;
  }
  if ('heartRate' in s) {
    const values = migrateHeartRateValues(s.heartRate);
    if (values.value === undefined) delete s.heartRate;
    else s.heartRate = values.value;
    skipped.n += values.skipped;
  }
  // "Ik had hem wel om" per test (storage/migrationsLogs.ts#migrateStrapWorn).
  if ('strapWorn' in s) {
    const worn = migrateStrapWorn(s.strapWorn);
    if (worn.list === undefined) delete s.strapWorn;
    else s.strapWorn = worn.list;
    skipped.n += worn.skipped;
  }
  // Je antwoord op de korte test met het testtempo (storage/migrationsSettings.ts#migrateShortTestSeries).
  if ('shortTestSeries' in s) {
    const series = migrateShortTestSeries(s.shortTestSeries);
    if (series.value === undefined) delete s.shortTestSeries;
    else s.shortTestSeries = series.value;
    skipped.n += series.skipped;
  }
  // Feestdagen voorstellen en het land (storage/migrationsSettings.ts#migrateHolidaySettings).
  if ('publicHolidayOffers' in s || 'publicHolidayCountry' in s) {
    const holidays = migrateHolidaySettings(s);
    delete s.publicHolidayOffers;
    delete s.publicHolidayCountry;
    Object.assign(s, holidays.value);
    skipped.n += holidays.skipped;
  }
  // Welk belangrijk advies al als blad kwam (storage/migrationsSettings.ts#migrateFirstSheet).
  if ('firstSheet' in s) {
    const first = migrateFirstSheet(s.firstSheet);
    if (first.value === undefined) delete s.firstSheet;
    else s.firstSheet = first.value;
    skipped.n += first.skipped;
  }
  // Your own weighings for sweat loss: record by record, a damaged one is dropped and
  // counted, an older file has none and leaves the weighings on the device alone
  // (storage/migrations.ts#migrateSweatEntries).
  if ('sweatEntries' in s) {
    const sweat = migrateSweatEntries(s.sweatEntries);
    if (sweat.list === undefined) delete s.sweatEntries;
    else s.sweatEntries = sweat.list;
    skipped.n += sweat.skipped;
  }
  // Your weight before a training, kept until its log is there: record by record, a damaged
  // one is dropped and counted; an older file has none (storage/migrations.ts#migrateSweatPre).
  if ('sweatPre' in s) {
    const pre = migrateSweatPre(s.sweatPre);
    if (pre.list === undefined) delete s.sweatPre;
    else s.sweatPre = pre.list;
    skipped.n += pre.skipped;
  }
  // Een voorstel na een zware sport: regel voor regel, een kapotte valt weg en telt mee; een ouder bestand heeft
  // er geen en laat de lijst op het toestel met rust (storage/migrations.ts#migrateSportRestOffers).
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
  // The switch for water per stage: a yes or a no, or not there.
  if ('showStageWater' in s && typeof s.showStageWater !== 'boolean') {
    delete s.showStageWater;
    skipped.n++;
  }
  // Your notes of "Wat speelde er": record by record, a damaged one is dropped and
  // counted, an older file has none and leaves the notes on the device alone
  // (storage/migrations.ts#migrateInfluences).
  if ('influences' in s) {
    const notes = migrateInfluences(s.influences);
    if (notes.list === undefined) delete s.influences;
    else s.influences = notes.list;
    skipped.n += notes.skipped;
  }
  // The shape of your week: known templates on a day from 1 to 7, or not there
  // (storage/migrations.ts#readWeekShape).
  if ('weekShape' in s) {
    const shape = readWeekShape(s.weekShape);
    if (shape === undefined) {
      delete s.weekShape;
      skipped.n++;
    } else {
      s.weekShape = shape;
    }
  }
  // The fat percentage on a weigh-in: a number between 3 and 60 or not there; the
  // weigh-in itself stays (storage/migrations.ts#migrateWeightEntries).
  if (Array.isArray(s.weightEntries)) {
    const weights = migrateWeightEntries(s.weightEntries as WeightEntry[]);
    s.weightEntries = weights.entries;
    skipped.n += weights.skipped;
  }
  // The switch for showing the fat percentage: a yes or a no, or not there.
  if ('showBodyFat' in s && typeof s.showBodyFat !== 'boolean') {
    delete s.showBodyFat;
    skipped.n++;
  }
  // The switches of "Wat speelde er": a yes or a no, and the cause one of three words, or not there.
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
  // The 1RM per exercise from MacroFactor: read series by series, a damaged
  // reading is dropped and counted, an older file has none and leaves the
  // readings on the device alone (storage/migrations.ts#migrateExternalOneRm).
  if ('externalOneRm' in s) {
    const oneRm = migrateExternalOneRm(s.externalOneRm);
    if (oneRm.series === undefined) delete s.externalOneRm;
    else s.externalOneRm = oneRm.series;
    skipped.n += oneRm.skipped;
  }
  // The switches for weight from MacroFactor and from Health Connect, "Gewichtstrend
  // gebruiken" and "Uitleg standaard uitgeklapt": a yes or a no, or not there.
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
  // The switches for the next tocht on Vandaag and the rest after a bergtocht:
  // a yes or a no, or one of two words, or not there.
  if ('showNextTrek' in s && typeof s.showNextTrek !== 'boolean') {
    delete s.showNextTrek;
    skipped.n++;
  }
  if ('showSeasonStrip' in s && typeof s.showSeasonStrip !== 'boolean') {
    delete s.showSeasonStrip;
    skipped.n++;
  }
  if ('showSkillGoals' in s && typeof s.showSkillGoals !== 'boolean') {
    delete s.showSkillGoals;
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
  // Snelknoppen tonen bestaat niet meer (docs/beslissingen/2026-11-02-forge-herinrichting.md): een oude
  // waarde wordt stil genegeerd, het is geen fout in het bestand.
  delete s.forgeQuickButtons;
  for (const key of ['showWatchStatus', 'showWatchStatusOnWeek', 'watchRemoveDone', 'watchPlaceWorkout', 'watchWalkBpm', 'stravaText', 'watchFieldsShown', 'routeProposal', 'routeAvoidBigRoads', 'routeWind', 'routeBackBeforeDark', 'routeAscentAsk', 'rememberStartPlace', 'routeAtPlace', 'adventureRelief', 'askShortNight', 'sleepPattern', 'askSweat', 'askDoubtTest', 'newTestOnStops', 'restDayBack', 'fullWeekAsk', 'missedLink', 'weekFixProposal', 'dragWeek', 'longRunThenLegs', 'forgeSwipeDelete', 'haptics', 'locationOn', 'proposeTargetTime', 'keepStreams', 'streamsInBackup', 'morningInBackup', 'watchSilence', 'watchKindCheck', 'illnessSigns', 'illnessSignsOneMorning', 'heatPace', 'weekdayPattern', 'airQuality', 'morningRule', 'restNotice', 'weekNotice', 'eveningBefore', 'eveningNotice', 'autoUpdate', 'morningProposal', 'mountainWeather', 'weatherWarnings', 'avalancheBulletin', 'heatAcclimation', 'paceCurve', 'weightCard', 'stageOwnPace', 'climbPace', 'zonesAfterTest', 'testReadyLine', 'shortTest', 'shortTestWatch', 'tempoStablePieces', 'easyJudgeFeel', 'easyJudgeDrift', 'fuelOnTheGo', 'raceDay', 'reentryCatchUp', 'restDayFollows', 'restDayRhythm', 'firstAdviceSheet'] as const) {
    if (key in s && typeof s[key] !== 'boolean') {
      delete s[key];
      skipped.n++;
    }
  }
  // Reeksen in back-up als keuze en het opruimen van oude voorstellen
  // (storage/migrations.ts#migrateDataSettings).
  {
    const data = migrateDataSettings(s);
    delete s.streamsBackup;
    delete s.proposalTidyMonths;
    Object.assign(s, data.value);
    skipped.n += data.skipped;
  }
  // Oudere lopen ophalen: hoe ver terug (storage/migrations.ts#migrateOldRunsMonths).
  if ('oldRunsMonths' in s) {
    const old = migrateOldRunsMonths(s.oldRunsMonths);
    if (old.value === undefined) delete s.oldRunsMonths;
    skipped.n += old.skipped;
  }
  // Automatische back-up: hoe vaak en hoeveel bestanden blijven (storage/migrations.ts#migrateAutoBackupSettings).
  {
    const auto = migrateAutoBackupSettings(s);
    delete s.autoBackup;
    delete s.autoBackupKeep;
    Object.assign(s, auto.value);
    skipped.n += auto.skipped;
  }
  // Training die niet doorging: een van de drie keuzes en 1, 2 of 3 dagen, of niet daar.
  if ('missedTraining' in s && s.missedTraining !== 'ask' && s.missedTraining !== 'auto' && s.missedTraining !== 'off') {
    delete s.missedTraining;
    skipped.n++;
  }
  // Kaarten boven de missie: 1, 2 of alles, of niet daar (storage/migrations.ts#migrateCardsAboveMission).
  if ('cardsAboveMission' in s) {
    const above = migrateCardsAboveMission(s.cardsAboveMission);
    if (above === undefined) {
      delete s.cardsAboveMission;
      skipped.n++;
    }
  }
  if ('missedTrainingDays' in s && s.missedTrainingDays !== 1 && s.missedTrainingDays !== 2 && s.missedTrainingDays !== 3) {
    delete s.missedTrainingDays;
    skipped.n++;
  }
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
  if ('sleepNeedMinutes' in s && s.sleepNeedMinutes !== 420 && s.sleepNeedMinutes !== 390) {
    delete s.sleepNeedMinutes;
    skipped.n++;
  }
  if ('limitMargin' in s && s.limitMargin !== 'ten' && s.limitMargin !== 'five' && s.limitMargin !== 'none') {
    delete s.limitMargin;
    skipped.n++;
  }
  if ('forgeLayout' in s && s.forgeLayout !== 'scherm' && s.forgeLayout !== 'lijst') {
    delete s.forgeLayout;
    skipped.n++;
  }
  if ('forgeLogView' in s && s.forgeLogView !== 'wijzigingen' && s.forgeLogView !== 'alle') {
    delete s.forgeLogView;
    skipped.n++;
  }
  if ('forgeLongBreak' in s && !(BREAK_ASK_OPTIONS as readonly number[]).includes(s.forgeLongBreak as number)) {
    delete s.forgeLongBreak;
    skipped.n++;
  }
  if ('forgeLeftAfter' in s && !(LEFT_AFTER_OPTIONS as readonly number[]).includes(s.forgeLeftAfter as number)) {
    delete s.forgeLeftAfter;
    skipped.n++;
  }
  // Hoogstens per krachttraining (engine/forgeTimeCap.ts): een van de vaste keuzes, of niet daar.
  for (const key of ['forgeCapStrength', 'forgeCapLegs'] as const) {
    if (key in s && !(TIME_CAP_OPTIONS as readonly number[]).includes(s[key] as number)) {
      delete s[key];
      skipped.n++;
    }
  }
  if ('exerciseArt' in s && s.exerciseArt !== 'beide' && s.exerciseArt !== 'spierkaart' && s.exerciseArt !== 'uit') {
    delete s.exerciseArt;
    skipped.n++;
  }
  if ('testStops' in s && s.testStops !== 'skip' && s.testStops !== 'count') {
    delete s.testStops;
    skipped.n++;
  }
  // Drempel uit je test en Test zonder borstband (engine/thresholdEstimate.ts): een van de keuzes, of niet daar.
  if ('lthrFactor' in s && s.lthrFactor !== 'careful' && s.lthrFactor !== 'friel') {
    delete s.lthrFactor;
    skipped.n++;
  }
  if ('noStrapTest' in s && s.noStrapTest !== 'skip' && s.noStrapTest !== 'margin') {
    delete s.noStrapTest;
    skipped.n++;
  }
  // Minder tijd vandaag (engine/shorterToday.ts): een van de drie keuzes, of niet daar.
  if ('shorterToday' in s && s.shorterToday !== 'kern' && s.shorterToday !== 'volume' && s.shorterToday !== 'off') {
    delete s.shorterToday;
    skipped.n++;
  }
  // Reistaak op Vandaag (engine/yourDay.ts): een van de drie keuzes, of niet daar.
  if ('journeyOnToday' in s && s.journeyOnToday !== 'last-week' && s.journeyOnToday !== 'every-week' && s.journeyOnToday !== 'never') {
    delete s.journeyOnToday;
    skipped.n++;
  }
  // Vragen na je loop (engine/afterRun.ts): Kort of Alles, of niet daar.
  if ('afterRunQuestions' in s && s.afterRunQuestions !== 'short' && s.afterRunQuestions !== 'all') {
    delete s.afterRunQuestions;
    skipped.n++;
  }
  // Gat in je hartslag (engine/hrTime.ts): 5, 10 of 30 seconden.
  if ('hrTimeMaxGapSec' in s && s.hrTimeMaxGapSec !== 5 && s.hrTimeMaxGapSec !== 10 && s.hrTimeMaxGapSec !== 30) {
    delete s.hrTimeMaxGapSec;
    skipped.n++;
  }
  if ('intensityCounting' in s && s.intensityCounting !== 'heartrate' && s.intensityCounting !== 'plan') {
    delete s.intensityCounting;
    skipped.n++;
  }
  // Marge bij te hard (engine/easyRunVerdict.ts): 0, 3 of 5 slagen.
  if ('easyJudgeMargin' in s && s.easyJudgeMargin !== 0 && s.easyJudgeMargin !== 3 && s.easyJudgeMargin !== 5) {
    delete s.easyJudgeMargin;
    skipped.n++;
  }
  // Tekst voor Strava: alleen de titel, of titel en regel; iets anders is niet van ASCEND.
  if ('stravaTextParts' in s && s.stravaTextParts !== 'title' && s.stravaTextParts !== 'title-line') {
    delete s.stravaTextParts;
    skipped.n++;
  }
  // Datavelden voor je horloge: een model dat ASCEND kent, en alleen versies in de vorm van ASCEND.
  // Een kapotte versie valt weg en telt één keer; een veld dat het model niet kent blijft staan en
  // wordt bij het lezen vervangen (engine/watchFields.ts#resolveVersion).
  if ('watchModel' in s && !(typeof s.watchModel === 'string' && Object.hasOwn(WATCH_MODELS, s.watchModel))) {
    delete s.watchModel;
    skipped.n++;
  }
  if ('watchFieldVersions' in s) {
    const { store, dropped } = cleanWatchFieldStore(s.watchFieldVersions);
    if (store) s.watchFieldVersions = store;
    else delete s.watchFieldVersions;
    if (dropped) skipped.n++;
  }
  // Route voorstellen: Simpel of Avontuurlijk; iets anders is niet van ASCEND.
  if ('routeStyle' in s && s.routeStyle !== 'simple' && s.routeStyle !== 'adventure') {
    delete s.routeStyle;
    skipped.n++;
  }
  // Afstand van een wandeling: 3, 5, 8 of 12 km; iets anders valt weg (het advies geldt dan).
  if ('walkPlanKm' in s && ![3, 5, 8, 12].includes(s.walkPlanKm as number)) {
    delete s.walkPlanKm;
    skipped.n++;
  }
  // Wat gaat voor in een lus en Rijtijd naar heuvels (I-160): iets anders valt weg, dan geldt het advies.
  if ('routeLoopPriority' in s && s.routeLoopPriority !== 'auto' && s.routeLoopPriority !== 'ascent' && s.routeLoopPriority !== 'distance') {
    delete s.routeLoopPriority;
    skipped.n++;
  }
  if ('routeDriveMinutes' in s && ![0, 15, 30, 45, 'free'].includes(s.routeDriveMinutes as number | string)) {
    delete s.routeDriveMinutes;
    skipped.n++;
  }
  // Wanneer adviseert de app de rit (I-173): 2, 3, 4 of 'never'; iets anders valt weg, dan geldt het advies.
  if ('routeDriveFactor' in s && ![2, 3, 4, 'never'].includes(s.routeDriveFactor as number | string)) {
    delete s.routeDriveFactor;
    skipped.n++;
  }
  // Langer maken voor de rit (I-185): 'on' of 'off', en Liever niet per training; iets anders valt weg.
  if ('routeLongerForDrive' in s || 'routeLongerDeclined' in s) {
    const longer = migrateLongerForDrive({ routeLongerForDrive: s.routeLongerForDrive, routeLongerDeclined: s.routeLongerDeclined });
    if (longer.value.routeLongerForDrive === undefined) delete s.routeLongerForDrive;
    else s.routeLongerForDrive = longer.value.routeLongerForDrive;
    if (longer.value.routeLongerDeclined === undefined) delete s.routeLongerDeclined;
    else s.routeLongerDeclined = longer.value.routeLongerDeclined;
    skipped.n += longer.skipped;
  }
  // Langer voor hoogtemeters (I-164): 1, 1.2, 1.3, 1.5 of 2; iets anders valt weg, dan geldt het advies.
  if ('routeAscentLength' in s && ![1, 1.2, 1.3, 1.5, 2].includes(s.routeAscentLength as number)) {
    delete s.routeAscentLength;
    skipped.n++;
  }
  // Lus mag langer zijn (I-232): 0.03, 0.08 of 0.12; iets anders valt weg, dan geldt het advies.
  if ('routeRunOver' in s && ![0.03, 0.08, 0.12].includes(s.routeRunOver as number)) {
    delete s.routeRunOver;
    skipped.n++;
  }
  // Rondje: ruimte in de lengte 0.05, 0.1 of 0.15 en dubbel lopen 0.05, 0.1 of 0.2; iets anders valt weg (het advies).
  if ('routeLoopBand' in s && ![0.05, 0.1, 0.15].includes(s.routeLoopBand as number)) {
    delete s.routeLoopBand;
    skipped.n++;
  }
  if ('routeLoopRepeat' in s && ![0.05, 0.1, 0.2].includes(s.routeLoopRepeat as number)) {
    delete s.routeLoopRepeat;
    skipped.n++;
  }
  // Hoogtemeters bij twijfel: more, exact of less; iets anders valt weg, dan geldt het advies.
  if ('routeAscentLean' in s && !['more', 'exact', 'less'].includes(s.routeAscentLean as string)) {
    delete s.routeAscentLean;
    skipped.n++;
  }
  // Hoogte ijken: on, noMargin of off; iets anders valt weg, dan geldt het advies (Aan).
  if ('routeHeightCheck' in s && !['on', 'noMargin', 'off'].includes(s.routeHeightCheck as string)) {
    delete s.routeHeightCheck;
    skipped.n++;
  }
  // Startpunt van je lus: Waar je nu bent, Vast punt ('exact') of Ongeveer. Iets anders valt weg, en
  // dan geldt de standaard (Waar je nu bent). Het punt zelf staat nooit in een back-up.
  if ('routeStart' in s && s.routeStart !== 'here' && s.routeStart !== 'approx' && s.routeStart !== 'exact') {
    delete s.routeStart;
    skipped.n++;
  }
  // Lus zoeken: Bij het openen of Na een tik; iets anders valt weg en dan geldt het advies.
  if ('routeSearch' in s && s.routeSearch !== 'open' && s.routeSearch !== 'tap') {
    delete s.routeSearch;
    skipped.n++;
  }
  // Ondergrond van de kaart: Donker, Licht of Geen.
  if ('routeMapBase' in s && s.routeMapBase !== 'dark' && s.routeMapBase !== 'light' && s.routeMapBase !== 'none') {
    delete s.routeMapBase;
    skipped.n++;
  }
  // Luchtfoto aan of uit (de stand Luchtfoto van Ondergrond): iets anders valt weg, dan geldt de kaart.
  if ('routeMapPhoto' in s && s.routeMapPhoto !== 'map' && s.routeMapPhoto !== 'photo') {
    delete s.routeMapPhoto;
    skipped.n++;
  }
  // Vast punt blijft Vast punt: het was je eigen keuze. Staat er op dit toestel geen punt, dan vraagt
  // het paneel eerst om een punt (besluit 2026-11-11-route-kaart-2.md; je plek is geen ontwerpgrens meer).
  if ('routeStartPoint' in s) {
    delete s.routeStartPoint;
    skipped.n++;
  }
  if ('watchNamePrefix' in s && s.watchNamePrefix !== 'short' && s.watchNamePrefix !== 'long' && s.watchNamePrefix !== 'none') {
    delete s.watchNamePrefix;
    skipped.n++;
  }
  if ('watchHeartRate' in s && s.watchHeartRate !== 'ascend' && s.watchHeartRate !== 'intervals') {
    delete s.watchHeartRate;
    skipped.n++;
  }
  if ('watchCalmRun' in s && typeof s.watchCalmRun !== 'boolean') {
    delete s.watchCalmRun;
    skipped.n++;
  }
  if ('longRunGrowth' in s && s.longRunGrowth !== 'weekly' && s.longRunGrowth !== 'biweekly' && s.longRunGrowth !== 'wave' && s.longRunGrowth !== 'firm' && s.longRunGrowth !== 'fast') {
    delete s.longRunGrowth;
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
  if ('trekLegRest' in s && s.trekLegRest !== 'soft' && s.trekLegRest !== 'strict') {
    delete s.trekLegRest;
    skipped.n++;
  }
  // Rust voor een test: 48 of 72 uur, of niet aanwezig (72, het advies).
  if ('testRest' in s && s.testRest !== 48 && s.testRest !== 72) {
    delete s.testRest;
    skipped.n++;
  }
  if ('leaveCrowding' in s && s.leaveCrowding !== 'drop' && s.leaveCrowding !== 'shift') {
    delete s.leaveCrowding;
    skipped.n++;
  }
  // Duur aanpassen na een sport: een voorstel (het advies) of vanzelf.
  if ('sportDurationChange' in s && s.sportDurationChange !== 'propose' && s.sportDurationChange !== 'auto') {
    delete s.sportDurationChange;
    skipped.n++;
  }
  if ('leaveAround' in s && s.leaveAround !== 'wide' && s.leaveAround !== 'little') {
    delete s.leaveAround;
    skipped.n++;
  }
  // Periode achteraf vastleggen: alleen een bekende keuze, anders het advies.
  if ('leaveBackfill' in s && !LEAVE_BACKFILL_CHOICES.some((c) => c === s.leaveBackfill)) {
    delete s.leaveBackfill;
    skipped.n++;
  }
  // Kracht zonder sportschool: eigen gewicht of laten vervallen, of niet aanwezig (het advies).
  if ('noGymStrength' in s && s.noGymStrength !== 'bodyweight' && s.noGymStrength !== 'drop') {
    delete s.noGymStrength;
    skipped.n++;
  }
  // Loslaten op een training in Week: ruilen of samen, of niet aanwezig (het advies).
  if ('dropOnTraining' in s && s.dropOnTraining !== 'swap' && s.dropOnTraining !== 'together') {
    delete s.dropOnTraining;
    skipped.n++;
  }
  // Melding na jouw keuze in Week: jouw keuze of gewoon, of niet aanwezig (het advies).
  if ('weekAfterChoice' in s && s.weekAfterChoice !== 'mine' && s.weekAfterChoice !== 'plain') {
    delete s.weekAfterChoice;
    skipped.n++;
  }
  // Back button and resuming after a restart: known values stay, the rest goes.
  if ('tabBack' in s || 'resumeMinutes' in s) {
    const nav = cleanNavigationSettings({ tabBack: s.tabBack, resumeMinutes: s.resumeMinutes });
    delete s.tabBack;
    delete s.resumeMinutes;
    Object.assign(s, nav.value);
    skipped.n += nav.skipped;
  }
  // Zonder doel: the direction, its start and your weekly budget; known values stay.
  if ('direction' in s || 'directionStart' in s || 'weekBudget' in s) {
    const clean = migrateDirection({ direction: s.direction, directionStart: s.directionStart, weekBudget: s.weekBudget });
    delete s.direction;
    delete s.directionStart;
    delete s.weekBudget;
    Object.assign(s, clean.value);
    skipped.n += clean.skipped;
  }
  // Sporten die meetellen: known sports with a role they know, and real fixed appointments.
  if ('sportHandling' in s) {
    const clean = migrateSportHandling(s.sportHandling);
    delete s.sportHandling;
    if (clean.value) s.sportHandling = clean.value;
    skipped.n += clean.skipped;
  }
  // Je eigen sporten: a type, a feel and a role.
  if ('customSports' in s) {
    const clean = migrateCustomSports(s.customSports);
    delete s.customSports;
    if (clean.value) s.customSports = clean.value;
    skipped.n += clean.skipped;
  }
  // Hoeveel per soort: known kinds with Minder or Meer.
  if ('kindAmount' in s) {
    const clean = migrateKindAmount(s.kindAmount);
    delete s.kindAmount;
    if (clean.value) s.kindAmount = clean.value;
    skipped.n += clean.skipped;
  }
  // Hoe sporten meetellen: known choices only.
  if ('sportCounting' in s) {
    const clean = migrateSportCounting(s.sportCounting);
    delete s.sportCounting;
    if (clean.value) s.sportCounting = clean.value;
    skipped.n += clean.skipped;
  }
  // Krachttraining: only `false` (off) is stored; anything else is the advice (on).
  if ('strengthTraining' in s && s.strengthTraining !== false) {
    delete s.strengthTraining;
    skipped.n++;
  }
  // The answers from the start that set a setting with an advice: known keys and values only.
  if ('startChoices' in s) {
    const clean = migrateStartChoices(s.startChoices);
    delete s.startChoices;
    if (clean.value) s.startChoices = clean.value;
    skipped.n += clean.skipped;
  }
  // De rustige instap met een doel (I-242): only a real Monday stays.
  if ('calmStart' in s) {
    const clean = migrateCalmStart(s.calmStart);
    delete s.calmStart;
    if (clean.value) s.calmStart = clean.value;
    skipped.n += clean.skipped;
  }
  // De aanloop naar het wedstrijdblok (I-450): only a whole register stays.
  if ('raceLeadIn' in s) {
    const clean = migrateRaceLeadIn(s.raceLeadIn);
    delete s.raceLeadIn;
    if (clean.value) s.raceLeadIn = clean.value;
    skipped.n += clean.skipped;
  }
  if ('raceLeadInMode' in s && s.raceLeadInMode !== 'drempel' && s.raceLeadInMode !== 'plan') delete s.raceLeadInMode;
  // De tijd per training (I-247): only a known number of minutes stays.
  if ('sessionCap' in s) {
    const clean = migrateSessionCap(s.sessionCap);
    delete s.sessionCap;
    if (clean.value) s.sessionCap = clean.value;
    skipped.n += clean.skipped;
  }
  // Doel zonder datum (I-427): only a known value stays.
  if ('goalWithoutDate' in s) {
    const clean = migrateGoalWithoutDate(s.goalWithoutDate);
    delete s.goalWithoutDate;
    if (clean.value) s.goalWithoutDate = clean.value;
    skipped.n += clean.skipped;
  }
  // Zonder doel: the choices around waves; known values stay.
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
  // The switches of "Overzichten en vragen": a record or not there; the engine
  // reads every key defensively (engine/overviewSettings.ts#resolveOverviews).
  if ('overviews' in s && !isRecord(s.overviews)) {
    delete s.overviews;
    skipped.n++;
  }
  // De volgorde van de blokken op Je stand: een record van lijsten tekst, anders weg.
  if ('cardOrder' in s) {
    const clean = cleanCardOrder(s.cardOrder);
    if (clean) s.cardOrder = clean;
    else {
      delete s.cardOrder;
      skipped.n++;
    }
  }
  // Forge (Kracht meerekenen): only valid values stay; rubbish is dropped.
  if ('strengthModel' in s) {
    // Forge slim (forgeMode, strengthAim, forgeWhenStuck, forgePlan, budgetChanges, en de vijf voorkeuren van de Krachtblok-wizard): per veld en per kapotte rij geteld, zoals
    // migrateLongerForDrive. Daarna zijn die velden al schoon en telt normalize alleen de rest.
    if (isRecord(s.strengthModel)) {
      const model: Record<string, unknown> = { ...s.strengthModel };
      const slim = migrateForgeSlim(model);
      for (const key of FORGE_SLIM_FIELDS) {
        if (slim.value[key] === undefined) delete model[key];
        else model[key] = slim.value[key];
      }
      s.strengthModel = model;
      skipped.n += slim.skipped;
    }
    const clean = normalizeStrengthSettings(s.strengthModel);
    if (!clean) {
      delete s.strengthModel;
      skipped.n++;
    } else {
      // Alleen een echt weggevallen of verbeterde waarde telt, niet een andere volgorde van de sleutels.
      if (sortedJson(clean) !== sortedJson(s.strengthModel)) skipped.n++;
      s.strengthModel = clean;
    }
  }
  // Your nudge of the clothing advice: only known sports with a finite number
  // within plus or minus 4 degrees; the rest is dropped and counted.
  if ('clothingAdjust' in s) {
    const cleaned = cleanClothingAdjust(s.clothingAdjust);
    skipped.n += cleaned.skipped;
    if (Object.keys(cleaned.value).length > 0) s.clothingAdjust = cleaned.value;
    else delete s.clothingAdjust;
  }
  // Loopinzicht: only valid switches stay; the rest is dropped and counted.
  if ('runInsight' in s) {
    const cleaned = cleanRunInsight(s.runInsight);
    skipped.n += cleaned.dropped;
    if (cleaned.value) s.runInsight = cleaned.value;
    else delete s.runInsight;
  }
  // Ochtendmelding: a valid switch and time stay, the rest is dropped and counted.
  if ('morningNotice' in s) {
    const cleaned = cleanMorningNotice(s.morningNotice);
    skipped.n += cleaned.dropped;
    if (cleaned.value) s.morningNotice = cleaned.value;
    else delete s.morningNotice;
  }
  // De tijd van De avond ervoor: alleen een van de vaste tijden blijft staan.
  if ('eveningBeforeTime' in s) {
    const time = cleanEveningTime(s.eveningBeforeTime);
    if (time) s.eveningBeforeTime = time;
    else {
      delete s.eveningBeforeTime;
      skipped.n++;
    }
  }
  // De tijd van de weekmelding: alleen een van de vaste tijden blijft staan.
  if ('weekNoticeTime' in s) {
    const time = cleanWeekNoticeTime(s.weekNoticeTime);
    if (time) s.weekNoticeTime = time;
    else {
      delete s.weekNoticeTime;
      skipped.n++;
    }
  }
  // Reisplanner and paklijst: kept readable or dropped, never stored half.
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
  return s as Partial<AppSettings>;
}

// JSON met de sleutels op alfabet, zodat twee gelijke objecten met een andere volgorde gelijk zijn.
function sortedJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

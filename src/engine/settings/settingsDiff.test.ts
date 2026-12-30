import { describe, expect, it } from 'vitest';
import type { AppSettings } from '../../storage/core/database';
import { ADVICE_SPECS, adviceDifferences, countDifferences, differenceIdsOnPage, resetPatch } from './settingsDiff';
import { SETTINGS_INDEX } from '../../data/settingsIndex';
import { placementOf } from '../../data/settingsLayout';
import { resolveStrengthSettings } from '../forge/program/strengthSettings/strengthSettings';

const base: AppSettings = { strengthTrackedExternally: false, introSoundEnabled: true };
const apply = (s: AppSettings, patch: Partial<AppSettings>): AppSettings => ({ ...s, ...patch });

// A phone where nearly everything differs from the advice.
const everything: AppSettings = {
  ...base,
  cardOrder: { stand: ['doel', 'lopen', 'invloed', 'kracht', 'benen', 'belasting', 'vier-regels'] },
  reentryCatchUp: false,
  routeLoopPriority: 'distance',
  routeDriveMinutes: 45,
  routeDriveFactor: 'never',
  routeLongerForDrive: 'off',
  routeAscentLength: 2,
  routeRunOver: 0.12,
  routeLoopBand: 0.15,
  routeLoopRepeat: 0.2,
  routeAscentLean: 'less',
  routeHeightCheck: 'off',
  changeApplyMode: 'always_ask',
  ambition: 'stevig',
  restDayMode: 'active',
  hardSameDay: true,
  sportRestKeep: 'vanzelf',
  longRunThenLegs: true,
  weekendBlock: false,
  testRest: 48,
  longSundaySession: 'run',
  afterMainGoal: 'maintain',
  goalWithoutDate: 'steer',
  showNextTrek: false,
  showSeasonStrip: false,
  showSkillGoals: false,
  showStageWater: false,
  askSweat: false,
  askGround: false,
  firstAdviceSheet: false,
  doneScreenOpens: false,
  trekLegRest: 'strict',
  descentClock: 'uit',
  calibrationHike: 'uit',
  leaveCrowding: 'shift',
  sportDurationChange: 'auto',
  leaveAround: 'little',
  leaveBackfill: 'off',
  noGymStrength: 'drop',
  longRunGrowth: 'wave',
  raceLeadInMode: 'plan',
  bootBreakInKm: 150,
  bootBreakInReminder: false,
  strengthModel: {
    enabled: false, progression: 'reps_first', workSets: 'equal', warmup: 'off', warmupScope: 'exercise', widenRange: false,
    estimateUpTo: 12, restAuto: false, restAlert: 'off', restLength: 'longer', restSwitch: 'none', restSound: 'templebell', restVolume: 'clear', restPreTick: true, restNextExercise: false, keepScreenOn: false, carryMode: 'off', showPlates: true, warmupMuted: false, quickRir: false, quickRirMode: 'uit', ladderRow: false, askClean: false, askBand: false, stepProposal: false, mergeMissed: false, mergeCap: 75, topUpMissed: false, topUpExtra: 30, topUpAbove: 'alles', leftOutMode: 'off', calibration: false, knowsYou: false,
    showOneRm: false, oneRmView: 'work_weight', showMacroFactorOneRm: false, compareWeeks: '2_4', listSort: 'name', words: 'jargon', showExtras: false,
    showTrendLines: false, stackWeights: 'used_only', lighterAfterBreak: false, forgeTrimOrder: 'vulgraad', dumbbellLog: 'total', warmupTimer: 'uit', fatigue: 'fixed', showComparison: true,
    adjustLive: false, adjustHeavier: false, gymMarginPct: 20, reckon: false, learnStands: false, assumedCounts: false, leftCounts: false, crossFatigue: false, noSpotter: false, mountainMuscles: false, mountainBalance: false, rirPrefill: 'target',
    focusPlaces: 2, setsPerSession: 14, spareLegs: false, fewerPlacesWhenRunning: true, repsFollowAim: false, levelMode: 'onderdeel', lightWeek: false, lightWeekMax: 12, lightWeekSets: 0.33, lightWithPlan: '2026-10-19', restartAfterBreak: false, restartDays: 14, blockVariety: false, rampOn: false, rampStep: 0.1,
  },
  showBodyFat: false,
  exerciseArt: 'uit',
  guideOpen: true,
  figure: 'vrouw',
  bodyCheck: 'uit',
  legEase: 'uit',
  legEaseHow: 'extra',
  influenceSign: false,
  influenceCause: 'uit',
  influenceOverview: false,
  influenceTestMove: false,
  influenceNames: false,
  intensityCounting: 'plan',
  easyJudgeMargin: 5,
  easyJudgeFeel: false,
  anchorLines: false,
  sourceAnchors: 'show',
  ownMaxHr: 'show',
  easyJudgeDrift: false,
  hrTimeMaxGapSec: 30,
  overviews: {
    morningCheckIn: false, morningCard: false, legsAfterEffort: false, morningCardFrom: '7', weekReview: false, weekReviewDay: 'sunday',
    dayWeather: false, weatherLine: false, weatherSwap: false, bestMoment: false, placeWeather: false, rainSoon: false, hillsNearby: false, moonLine: false, uvAltitude: false, clothingAdvice: false, completionMoment: false,
  },
  askShortNight: false,
  sleepPattern: false,
  sleepNeedMinutes: 390,
  journeyOnToday: 'never',
  afterRunQuestions: 'all',
  askDoubtTest: false,
  newTestOnStops: false, testWhenOld: false,
  restDayBack: false,
  restDayFollows: false,
  restDayRhythm: false,
  publicHolidayOffers: false,
  publicHolidayCountry: 'BE',
  fullWeekAsk: false,
  floorStrength: 2,
  floorLong: false,
  sleepProposals: false,
  missedTraining: 'off',
  reentry: 'off',
  missedTrainingDays: 3,
  cardsAboveMission: 'all',
  missedLink: false,
  weekFixProposal: false,
  dragWeek: false,
  dropOnTraining: 'together',
  weekAfterChoice: 'plain',
  forgeSwipeDelete: false,
  forgeLayout: 'lijst',
  forgeLogView: 'alle',
  forgeLongBreak: 90,
  forgeLeftAfter: 4,
  forgeCapStrength: 45,
  forgeCapLegs: 90,
  haptics: false,
  restNotice: false,
  forgeOnLock: false,
  weekNotice: false,
  weekNoticeTime: '21:00',
  creatineReminder: 'daily',
  creatineTime: '21:00',
  eveningBefore: false,
  eveningBeforeTime: '22:00',
  eveningNotice: true,
  autoUpdate: false,
  testStops: 'count',
  lthrFactor: 'friel',
  noStrapTest: 'margin',
  testReadyLine: false,
  shortTest: false,
  shortTestWatch: false,
  shorterToday: 'volume',
  zonesAfterTest: false,
  readinessWeighting: 'equal',
  goalGrowth: 'careful',
  gapMoments: 'never',
  limitMargin: 'none',
  proposeTargetTime: true,
  weekBudget: { minutes: 105, strength: 3, doubleHard: false },
  beginnerStart: 'nee',
  beginnerBuild: 'gewoon',
  strengthTraining: false,
  waves: { length: 6, lightWeek: false, review: false },
  sportCounting: { askNew: false, askFelt: false },
  introSoundEnabled: false,
  motion: 'off',
  quoteLanguage: 'en',
  sky: 'night',
  skyNightFrom: '22:00',
  runInsight: { enabled: false, weather: false, chestStrap: false, topics: { efficiency: false, longDays: false, climbing: false, form: false }, detail: { show: false, patterns: false, advice: false, form: { cadence: false, stanceTimeMs: false, stepLengthM: false, oscillationMm: false, stanceBalanceLeftPct: true } } },
  tabBack: 'previous',
  resumeMinutes: 0,
  watchRemoveDone: false,
  watchPlaceWorkout: false,
  watchWalkBpm: false,
  showWatchStatus: false,
  showWatchStatusOnWeek: false,
  watchNamePrefix: 'none',
  watchHeartRate: 'intervals',
  watchCalmRun: true,
  weightFromMacroFactor: false,
  weightFromHealthConnect: false,
  weightTrend: false,
  weightForLoad: 'latest',
  weightRange: '1y',
  weightCard: false,
  stravaText: false,
  watchFieldsShown: false,
  stravaTextParts: 'title',
  routeProposal: false,
  routeAvoidBigRoads: false,
  routeNewWay: false,
  routeWind: false,
  runGround: false,
  routeBackBeforeDark: false,
  routeAscentAsk: false,
  rememberStartPlace: false,
  routeAtPlace: false,
  adventureRelief: false,
  terrainKeepLong: false,
  terrainPrefetch: false,
  routeStyle: 'simple',
  walkPlanKm: 8,
  routeStart: 'exact',
  routeMapBase: 'none',
  routeMapPhoto: 'photo',
  routeSearch: 'tap',
  keepStreams: false,
  tempoStablePieces: false,
  fuelOnTheGo: false,
  raceDay: false,
  morningInBackup: false,
  watchSilence: false,
  watchKindCheck: false,
  illnessSigns: false,
  illnessSignsOneMorning: false,
  heatPace: false,
  weekdayPattern: false,
  airQuality: false,
  morningRule: false,
  morningProposal: false,
  mountainWeather: false,
  weatherWarnings: false,
  avalancheBulletin: false,
  heatAcclimation: false,
  paceCurve: false,
  stageOwnPace: false,
  climbPace: false,
  legIndexLearning: 'uit',
  streamsInBackup: false,
  locationOn: true,
  proposalTidyMonths: 12,
  oldRunsMonths: 24,
  autoBackup: 'daily',
  autoBackupKeep: 16,
};

describe('adviceDifferences', () => {
  it('a fresh phone is on the advice everywhere', () => {
    expect(adviceDifferences(base)).toEqual([]);
    expect(adviceDifferences({ ...base, strengthModel: {}, overviews: {}, runInsight: {} })).toEqual([]);
  });

  it('names what you chose differently yourself, with the current value and that of the advice', () => {
    const s = apply(base, { ambition: 'stevig', overviews: { weekReview: false }, strengthModel: { restSound: 'templebell' } });
    const found = adviceDifferences(s);
    expect(found.map((d) => d.id)).toEqual(['ambitie', 'forge-geluid', 'weekterugblik']);
    expect(found.find((d) => d.id === 'ambitie')).toEqual({ id: 'ambitie', title: 'Ambitie', page: 'planning', value: 'Stevig', advice: 'Standaard', plan: true });
    expect(found.find((d) => d.id === 'weekterugblik')).toMatchObject({ value: 'Uit', advice: 'Aan', plan: false, page: 'laat-zien' });
    expect(found.find((d) => d.id === 'forge-geluid')).toMatchObject({ page: 'forge', plan: false });
  });

  it('a value equal to the advice does not count, also if it is stored', () => {
    const s = apply(base, { ambition: 'standaard', overviews: { weekReview: true }, strengthModel: { restSound: 'clearbell', progression: 'weight_first' } });
    expect(adviceDifferences(s)).toEqual([]);
  });

  it('an order of Je stand of your own counts, the default and a damaged one do not', () => {
    const own = apply(base, { cardOrder: { stand: ['kracht', 'benen', 'belasting', 'vier-regels', 'lopen', 'invloed', 'doel'] } });
    expect(adviceDifferences(own).map((d) => d.id)).toEqual(['volgorde-stand']);
    expect(adviceDifferences(apply(base, { cardOrder: { stand: ['benen', 'belasting', 'kracht', 'vier-regels', 'lopen', 'invloed', 'doel'] } }))).toEqual([]);
    expect(adviceDifferences({ ...base, cardOrder: 'rommel' } as unknown as AppSettings)).toEqual([]);
  });

  it('a damaged value counts as the advice', () => {
    const s = { ...base, motion: 'rommel', sky: 5, overviews: { morningCardFrom: 'x' } } as unknown as AppSettings;
    expect(adviceDifferences(s)).toEqual([]);
  });

  it('only what affects the planning is marked', () => {
    const planIds = adviceDifferences(everything).filter((d) => d.plan).map((d) => d.id).sort();
    expect(planIds).toEqual(['aanloop-wedstrijd', 'ambitie', 'beenindex-leert', 'beginnersstart', 'doel-zonder-datum', 'golven', 'krachttraining', 'lange-loop', 'lange-loop-benen', 'lange-zondag', 'na-hoofddoel', 'opbouw-start', 'rust-na-tocht', 'rustdag-doen', 'sport-duur', 'test-rust', 'vakantie-opzij', 'vakantie-schuiven', 'weekendblok', 'zware-dingen']);
  });

  it('every setting in the list is in the index and has a place', () => {
    const ids = new Set(SETTINGS_INDEX.map((i) => i.id));
    for (const spec of ADVICE_SPECS) {
      expect(ids.has(spec.id), `${spec.id} staat niet in de index`).toBe(true);
      expect(placementOf(spec.id), spec.id).toBeDefined();
    }
    expect(new Set(ADVICE_SPECS.map((s) => s.id)).size).toBe(ADVICE_SPECS.length);
  });

  it('if everything is different, every setting in the list points out a difference', () => {
    const found = new Set(adviceDifferences(everything).map((d) => d.id));
    const missing = ADVICE_SPECS.filter((spec) => !found.has(spec.id)).map((spec) => spec.id);
    // The 1RM of MacroFactor and the options with a list are set differently; only Forge itself remains when it is
    // off.
    expect(missing).toEqual([]);
  });
});

describe('resetPatch', () => {
  it('forge-niveau-stand only resets levelMode and leaves the series', () => {
    const levelHistory = [{ level: 'gevorderd' as const, from: '2026-12-03', source: 'voorstel' as const, part: 'boven' as const }];
    const levelAsked = { boven: '2026-12-03' };
    const s = { ...everything, strengthModel: { ...everything.strengthModel, levelMode: 'onderdeel' as const, levelHistory, levelAsked } } as AppSettings;
    const { now } = resetPatch(s, ['forge-niveau-stand']);
    expect(now.strengthModel?.levelHistory).toEqual(levelHistory);
    expect(now.strengthModel?.levelAsked).toEqual(levelAsked);
    expect(now.strengthModel?.levelMode).toBeUndefined();
  });

  it('resets everything to the advice, in two parts: what can be done at once and what affects the planning', () => {
    const all = adviceDifferences(everything).map((d) => d.id);
    const { now, plan, planTitles } = resetPatch(everything, all);
    expect(Object.keys(plan).sort()).toEqual(['afterMainGoal', 'ambition', 'beginnerBuild', 'beginnerLadder', 'beginnerStart', 'goalWithoutDate', 'hardSameDay', 'leaveAround', 'leaveCrowding', 'legIndexLearning', 'longRunGrowth', 'longRunThenLegs', 'longSundaySession', 'raceLeadInMode', 'restDayMode', 'sportDurationChange', 'strengthTraining', 'testRest', 'trekLegRest', 'waves', 'weekendBlock']);
    expect(planTitles).toHaveLength(20);
    expect(Object.keys(now)).not.toContain('ambition');
    const after = apply(apply(everything, now), plan);
    expect(adviceDifferences(after)).toEqual([]);
  });

  it('without the planning part the planning stays', () => {
    const { now } = resetPatch(everything, adviceDifferences(everything).map((d) => d.id));
    const half = apply(everything, now);
    expect(adviceDifferences(half).map((d) => d.id).sort()).toEqual(['aanloop-wedstrijd', 'ambitie', 'beenindex-leert', 'beginnersstart', 'doel-zonder-datum', 'golven', 'krachttraining', 'lange-loop', 'lange-loop-benen', 'lange-zondag', 'na-hoofddoel', 'opbouw-start', 'rust-na-tocht', 'rustdag-doen', 'sport-duur', 'test-rust', 'vakantie-opzij', 'vakantie-schuiven', 'weekendblok', 'zware-dingen']);
    expect(half.ambition).toBe('stevig');
  });

  it('a setting that is already on the advice does not take part', () => {
    const s = apply(base, { motion: 'calm' });
    const { now, plan } = resetPatch(s, ['beweging', 'lucht']);
    expect(now).toEqual({ motion: undefined });
    expect(plan).toEqual({});
  });

  it('leaves the rest of the strength model and the gym', () => {
    const s = apply(base, { strengthModel: { restSound: 'templebell', restAuto: false, activeProfileId: 'a', restSeconds: { squat: 120 } } });
    const { now } = resetPatch(s, ['forge-geluid']);
    expect(now.strengthModel).toEqual({ restAuto: false, activeProfileId: 'a', restSeconds: { squat: 120 } });
    const after = apply(s, now);
    expect(resolveStrengthSettings(after.strengthModel).restSound).toBe('clearbell');
    expect(resolveStrengthSettings(after.strengthModel).restAuto).toBe(false);
  });

  it('the old keys of an older backup go along too, otherwise the old behaviour came back', () => {
    const s = apply(base, { strengthModel: { carryWeights: false, learnStacks: false } });
    expect(adviceDifferences(s).map((d) => d.id)).toEqual(['forge-leren', 'forge-doorvoeren']);
    const { now } = resetPatch(s, ['forge-doorvoeren', 'forge-leren']);
    expect(adviceDifferences(apply(s, now))).toEqual([]);
  });

  it('the sound switch goes back to on, not to empty', () => {
    expect(resetPatch(apply(base, { introSoundEnabled: false }), ['geluid']).now).toEqual({ introSoundEnabled: true });
  });

  it('Status van het versturen also sets the mark on Week back', () => {
    const s = apply(base, { showWatchStatus: false, showWatchStatusOnWeek: false });
    const { now } = resetPatch(s, ['horloge-status']);
    expect(now).toEqual({ showWatchStatus: undefined, showWatchStatusOnWeek: undefined });
  });

  it('only the mark on Week off counts as a deviation of Status van het versturen', () => {
    const s = apply(base, { showWatchStatusOnWeek: false });
    expect(adviceDifferences(s).map((d) => d.id)).toEqual(['horloge-status']);
    expect(adviceDifferences(s)[0].value).toBe('Uit');
    expect(resetPatch(s, ['horloge-status']).now).toEqual({ showWatchStatus: undefined, showWatchStatusOnWeek: undefined });
  });

  it('the topics of the run insight go back each on its own', () => {
    const s = apply(base, { runInsight: { topics: { efficiency: false, form: false }, weather: false } });
    expect(adviceDifferences(s).map((d) => d.id)).toEqual(['loop-efficientie', 'loop-vorm', 'loopweer']);
    const { now } = resetPatch(s, ['loop-vorm']);
    expect(apply(s, now).runInsight).toEqual({ topics: { efficiency: false }, weather: false });
  });
});

describe('the questions about a sport and the review after a wave', () => {
  it('are differences, and go back without touching the rest', () => {
    const s = apply(base, { sportCounting: { askNew: false, askFelt: false, rest: 'ruim' }, waves: { review: false } });
    expect(adviceDifferences(s).map((d) => d.id)).toEqual(['golf-terugblik', 'sport-vragen', 'sport-zwaarte']);
    const { now } = resetPatch(s, ['sport-vragen', 'golf-terugblik']);
    expect(now).toEqual({ sportCounting: { askFelt: false, rest: 'ruim' }, waves: undefined });
  });

  it('putting the waves back keeps the review off', () => {
    const s = apply(base, { waves: { length: 6, review: false } });
    expect(resetPatch(s, ['golven']).plan).toEqual({ waves: { review: false } });
  });

  it('both waves rules together end on the advice', () => {
    const s = apply(base, { waves: { length: 6, lightWeek: false, review: false } });
    const { now, plan } = resetPatch(s, ['golven', 'golf-terugblik']);
    expect(apply(apply(s, now), plan).waves).toBeUndefined();
    expect(apply(s, now).waves).toEqual({ length: 6, lightWeek: false });
  });
});

describe('countDifferences and the groups', () => {
  it('counts what is different in a sheet and knows the differences per group', () => {
    const s = apply(base, { strengthModel: { fatigue: 'fixed', widenRange: false, restSound: 'templebell' } });
    expect(countDifferences(['forge-sets', 'forge-vermoeidheid', 'forge-pauze', 'forge-bereik', 'forge-schatting', 'forge-leren'], s)).toBe(2);
    expect(countDifferences(['forge-sets'], base)).toBe(0);
    expect(differenceIdsOnPage(s, 'forge')).toEqual(['forge-vermoeidheid', 'forge-bereik', 'forge-geluid']);
    expect(differenceIdsOnPage(s, 'app')).toEqual([]);
  });
});

describe('an answer from the start is your choice, not a deviation', () => {
  it('Beginnersstart Nee from the start does not count as adjusted and does not go back', async () => {
    const { buildFirstPlan, defaultAnswers } = await import('../planning/firstPlan');
    const { buildDefaultProgramData } = await import('../../data/defaultProgram');
    const setup = buildFirstPlan({ ...defaultAnswers('fit'), beginner: false }, buildDefaultProgramData().templates, '2026-11-24');
    expect(setup.settings.startChoices).toEqual({ beginnerStart: 'nee' });
    const s = apply(base, setup.settings);
    expect(adviceDifferences(s)).toEqual([]);
    expect(countDifferences(['beginnersstart'], s)).toBe(0);
    // Putting everything back leaves this one alone, so there is no proposal about your planning either.
    expect(resetPatch(s, ['beginnersstart'])).toEqual({ now: {}, plan: {}, planTitles: [] });
  });

  it('if you later choose something other than the advice and then your answer, it does count', () => {
    const s = apply(base, { beginnerStart: 'ja', startChoices: { beginnerStart: 'nee' } });
    expect(adviceDifferences(s).map((d) => d.id)).toEqual(['beginnersstart']);
    expect(resetPatch(s, ['beginnersstart']).planTitles).toEqual(['Beginnersstart']);
    // Back on the advice: no difference either.
    expect(adviceDifferences(apply(s, { beginnerStart: undefined }))).toEqual([]);
  });

  it('without an answer from the start Nee stays a deviation, as before', () => {
    expect(adviceDifferences(apply(base, { beginnerStart: 'nee' })).map((d) => d.id)).toEqual(['beginnersstart']);
    expect(adviceDifferences(apply(base, { beginnerStart: 'nee', startChoices: {} })).map((d) => d.id)).toEqual(['beginnersstart']);
  });

  it('a start without the beginner question leaves no old answer', async () => {
    const { buildFirstPlan, defaultAnswers } = await import('../planning/firstPlan');
    const { buildDefaultProgramData } = await import('../../data/defaultProgram');
    const setup = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: '2027-07-01' }, buildDefaultProgramData().templates, '2026-11-24');
    expect(setup.settings.startChoices).toEqual({});
  });

  it('resetting: the sentence at Liever niet says what did go back', async () => {
    const { resetDeclinedNote, RESET_NOW_NOTE } = await import('./settingsDiff');
    expect(resetDeclinedNote(false)).toBe('Je instellingen en je planning blijven zoals ze waren.');
    expect(resetDeclinedNote(true)).toBe('Wat je planning raakt, blijft zoals het was. De andere instellingen staan weer op het advies.');
    expect(RESET_NOW_NOTE).toBe('Terug naar het advies. Je planning verandert hier niet door.');
  });
});

// The title and the group in the list of adjusted settings come from the definitions.
describe('ADVICE_SPECS and the declarations', () => {
  it('every rule has a declaration, with the same title and group', async () => {
    const { DEFS } = await import('./settingsDefs/index');
    for (const spec of ADVICE_SPECS) {
      const def = DEFS[spec.id];
      expect(def, spec.id).toBeDefined();
      expect(spec.title, spec.id).toBe(def.adviceTitle ?? def.title);
      expect(spec.page, spec.id).toBe(def.page);
    }
  });
});

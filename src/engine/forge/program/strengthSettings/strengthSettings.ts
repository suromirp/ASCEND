// The settings of "Kracht meerekenen" and the gym profile. Every value is optional and a missing one means the
// advice, so an older backup imports as before. A backup can be damaged: `resolveStrengthSettings` reads defensively,
// and `normalizeStrengthSettings` is what the import stores, only values that make sense.

import { FORGE_WORDS, FORGE_WORDS_ADVICE } from '../../session/forgeWords';
import { normalizeStrengthProgram } from '../strengthProgramStore';
import { isRecord, isNum } from '../../../../utils/guards';
import { normalizeAddedExercises } from '../../session/addedExercises';
import { normalizeSupersets } from '../../session/supersetStore';
import { normalizeExerciseSwaps } from '../../session/exerciseSwaps';
import { normalizeStepSwaps } from '../../../goals/stepSwaps';
import { DEFAULT_REST_SOUND, DEFAULT_REST_VOLUME, readRestSound, readRestVolume } from '../../../settings/restSounds';
import { MERGE_CAPS, MERGE_CAP_ADVICE, TOP_UP_EXTRAS, TOP_UP_EXTRA_ADVICE, TOP_UP_ABOVES, TOP_UP_ABOVE_ADVICE, LEFT_OUT_MODES, LEFT_OUT_ADVICE, FOCUS_PLACES, FOCUS_PLACES_ADVICE, SETS_PER_SESSION, SETS_PER_SESSION_ADVICE, readStrengthAim, FORGE_MODE_ADVICE, STRENGTH_AIM_ADVICE, type ProgressionFirst, type WorkSetsMode, type WarmupMode, type WarmupScope, type RestAlert, type RestLength, type RestSwitch, type OneRmView, type DumbbellLog, type FatigueMode, type StackWeights, type CompareWeeks, type ForgeSort, type RirPrefill, type QuickRirMode, type CalibrationMode, type WarmupTimer, type HeavierMode, type ForgeMode, type ForgeWhenStuck, type ForgeTrimOrder, type CarryMode } from './strengthChoices';
import { LIGHT_PLAN_OFF, RAMP_STEPS, RAMP_STEP_ADVICE, LIGHT_WEEK_SETS, LIGHT_WEEK_SETS_ADVICE, LIGHT_WEEK_MAX, LIGHT_WEEK_MAX_ADVICE, RESTART_DAYS, RESTART_DAYS_ADVICE, cleanForgePlan } from './forgePlan';
import { isRealDay } from './storedValues';
import { DEFAULT_PROFILE, normalizeProfile, type GymProfile } from './gymProfile';
import type { StrengthSettings, ResolvedStrengthSettings } from './strengthSettingsShape';
import { LEVEL_MODES, cleanLevelHistory, cleanLevelAsked } from './levelHistory';
import { cleanBudgetChanges } from './budgetChange';

// The choices of "Veilige marge in een andere sportschool", in percent.
const GYM_MARGINS = [0, 5, 10, 15, 20] as const;
const GYM_MARGIN_ADVICE = 10;

/** The day the quiet measuring began. */
export const DEFAULT_CHECK_FROM = '2026-10-24';

const PROGRESSIONS: ProgressionFirst[] = ['weight_first', 'reps_first'];
const WORK_SETS: WorkSetsMode[] = ['descending', 'equal'];
const WARMUPS: WarmupMode[] = ['smart', 'scheme', 'off'];
const WARMUP_SCOPES: WarmupScope[] = ['group', 'exercise'];
const ONE_RM_VIEWS: OneRmView[] = ['one_rm', 'work_weight'];
const COMPARE_WEEKS: CompareWeeks[] = ['4_8', '2_4', '8_12', '12_26'];
const FORGE_SORTS: ForgeSort[] = ['most', 'recent', 'name'];
const CARRY_MODES: CarryMode[] = ['equal', 'shift', 'off'];
const RIR_PREFILLS: RirPrefill[] = ['hint', 'target'];
const QUICK_RIR_MODES: QuickRirMode[] = ['twijfel', 'vaker', 'uit'];
const CALIBRATION_MODES: CalibrationMode[] = ['vragen', 'automatisch', 'uit'];
const WARMUP_TIMERS: WarmupTimer[] = ['zelf', 'vanzelf', 'uit'];
const HEAVIER_MODES: HeavierMode[] = ['zelf', 'vragen', 'uit'];
const DUMBBELL_LOGS: DumbbellLog[] = ['auto', 'each', 'total'];
const FATIGUE_MODES: FatigueMode[] = ['learned', 'fixed'];
const STACK_WEIGHTS: StackWeights[] = ['learned', 'used_only', 'profile'];
const FORGE_MODES: ForgeMode[] = ['slim', 'vast'];
const FORGE_WHEN_STUCK: ForgeWhenStuck[] = ['tijd', 'minimum'];
const FORGE_WHEN_STUCK_ADVICE: ForgeWhenStuck = 'tijd';
const FORGE_TRIM_ORDER: ForgeTrimOrder[] = ['rendement', 'vulgraad'];
const FORGE_TRIM_ORDER_ADVICE: ForgeTrimOrder = 'rendement';
const REST_ALERTS: RestAlert[] = ['sound_vibrate', 'vibrate', 'sound', 'off'];
const REST_LENGTHS: RestLength[] = ['shorter', 'advice', 'longer'];
const REST_SWITCHES: RestSwitch[] = ['next', 'previous', 'none'];
export const REST_LIMITS = { min: 15, max: 600 };
export const EXERCISE_NOTE_MAX = 200;
const MAX_PER_EXERCISE_ENTRIES = 300;
// Above what a screen lets you add (exercises/machineWeights.ts), because an import can join the gyms of two devices.
const MAX_GYMS = 30;

// A record keyed by exercise id, with only the entries that make sense.
function perExercise<T>(raw: unknown, keep: (v: unknown) => T | undefined): Record<string, T> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, T> = {};
  let n = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (key.length === 0 || key.length > 60 || n >= MAX_PER_EXERCISE_ENTRIES) continue;
    const kept = keep(value);
    if (kept === undefined) continue;
    out[key] = kept;
    n++;
  }
  return n > 0 ? out : undefined;
}

const restValue = (v: unknown): number | undefined => (isNum(v) && v >= REST_LIMITS.min && v <= REST_LIMITS.max ? Math.round(v) : undefined);
const noteValue = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, EXERCISE_NOTE_MAX) : undefined);
const ESTIMATE_UP_TO_OPTIONS = [12, 15, 20];

/** What a backup import keeps of the block: only valid values. Undefined when the block is not a record at all. */
export function normalizeStrengthSettings(raw: unknown): StrengthSettings | undefined {
  if (!isRecord(raw)) return undefined;
  const out: StrengthSettings = {};
  if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled;
  if (typeof raw.widenRange === 'boolean') out.widenRange = raw.widenRange;
  const progression = PROGRESSIONS.find((p) => p === raw.progression);
  if (progression) out.progression = progression;
  const workSets = WORK_SETS.find((p) => p === raw.workSets);
  if (workSets) out.workSets = workSets;
  const warmup = WARMUPS.find((p) => p === raw.warmup);
  if (warmup) out.warmup = warmup;
  const warmupScope = WARMUP_SCOPES.find((p) => p === raw.warmupScope);
  if (warmupScope) out.warmupScope = warmupScope;
  if (typeof raw.warmupMuted === 'boolean') out.warmupMuted = raw.warmupMuted;
  const upTo = ESTIMATE_UP_TO_OPTIONS.find((n) => n === raw.estimateUpTo);
  if (upTo) out.estimateUpTo = upTo;
  if (Array.isArray(raw.profiles)) {
    const seen = new Set<string>();
    const profiles = raw.profiles
      .map(normalizeProfile)
      .filter((p): p is GymProfile => !!p && !seen.has(p.id) && !!seen.add(p.id))
      .slice(0, MAX_GYMS);
    if (profiles.length > 0) out.profiles = profiles;
  }
  if (typeof raw.activeProfileId === 'string' && raw.activeProfileId.length <= 40) out.activeProfileId = raw.activeProfileId;
  if (typeof raw.restAuto === 'boolean') out.restAuto = raw.restAuto;
  if (typeof raw.keepScreenOn === 'boolean') out.keepScreenOn = raw.keepScreenOn;
  if (typeof raw.carryWeights === 'boolean') out.carryWeights = raw.carryWeights;
  const carryMode = CARRY_MODES.find((v) => v === raw.carryMode);
  if (carryMode) out.carryMode = carryMode;
  if (typeof raw.showPlates === 'boolean') out.showPlates = raw.showPlates;
  if (typeof raw.quickRir === 'boolean') out.quickRir = raw.quickRir;
  const quickRirMode = QUICK_RIR_MODES.find((v) => v === raw.quickRirMode);
  if (quickRirMode) out.quickRirMode = quickRirMode;
  if (typeof raw.ladderRow === 'boolean') out.ladderRow = raw.ladderRow;
  if (typeof raw.askClean === 'boolean') out.askClean = raw.askClean;
  if (typeof raw.askBand === 'boolean') out.askBand = raw.askBand;
  if (typeof raw.stepProposal === 'boolean') out.stepProposal = raw.stepProposal;
  if (typeof raw.mergeMissed === 'boolean') out.mergeMissed = raw.mergeMissed;
  const mergeCap = MERGE_CAPS.find((v) => v === raw.mergeCap);
  if (mergeCap !== undefined) out.mergeCap = mergeCap;
  if (typeof raw.topUpMissed === 'boolean') out.topUpMissed = raw.topUpMissed;
  const topUpExtra = TOP_UP_EXTRAS.find((v) => v === raw.topUpExtra);
  if (topUpExtra !== undefined) out.topUpExtra = topUpExtra;
  const topUpAbove = TOP_UP_ABOVES.find((v) => v === raw.topUpAbove);
  if (topUpAbove !== undefined) out.topUpAbove = topUpAbove;
  const leftOutMode = LEFT_OUT_MODES.find((v) => v === raw.leftOutMode);
  if (leftOutMode) out.leftOutMode = leftOutMode;
  if (typeof raw.calibration === 'boolean') out.calibration = raw.calibration;
  const calibrationMode = CALIBRATION_MODES.find((v) => v === raw.calibrationMode);
  if (calibrationMode) out.calibrationMode = calibrationMode;
  const warmupTimer = WARMUP_TIMERS.find((v) => v === raw.warmupTimer);
  if (warmupTimer) out.warmupTimer = warmupTimer;
  if (typeof raw.knowsYou === 'boolean') out.knowsYou = raw.knowsYou;
  if (typeof raw.calibratedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.calibratedAt)) out.calibratedAt = raw.calibratedAt;
  if (typeof raw.showOneRm === 'boolean') out.showOneRm = raw.showOneRm;
  const oneRmView = ONE_RM_VIEWS.find((v) => v === raw.oneRmView);
  if (oneRmView) out.oneRmView = oneRmView;
  if (typeof raw.showMacroFactorOneRm === 'boolean') out.showMacroFactorOneRm = raw.showMacroFactorOneRm;
  const compareWeeks = COMPARE_WEEKS.find((v) => v === raw.compareWeeks);
  if (compareWeeks) out.compareWeeks = compareWeeks;
  const listSort = FORGE_SORTS.find((v) => v === raw.listSort);
  if (listSort) out.listSort = listSort;
  const words = FORGE_WORDS.find((v) => v === raw.words);
  if (words) out.words = words;
  if (typeof raw.showExtras === 'boolean') out.showExtras = raw.showExtras;
  if (typeof raw.showTrendLines === 'boolean') out.showTrendLines = raw.showTrendLines;
  const stackWeights = STACK_WEIGHTS.find((v) => v === raw.stackWeights);
  if (stackWeights) out.stackWeights = stackWeights;
  else if (raw.learnStacks === false) out.stackWeights = 'profile';
  if (typeof raw.lighterAfterBreak === 'boolean') out.lighterAfterBreak = raw.lighterAfterBreak;
  const dumbbellLog = DUMBBELL_LOGS.find((v) => v === raw.dumbbellLog);
  if (dumbbellLog) out.dumbbellLog = dumbbellLog;
  const fatigue = FATIGUE_MODES.find((v) => v === raw.fatigue);
  if (fatigue) out.fatigue = fatigue;
  if (typeof raw.adjustLive === 'boolean') out.adjustLive = raw.adjustLive;
  if (typeof raw.adjustHeavier === 'boolean') out.adjustHeavier = raw.adjustHeavier;
  const heavierMode = HEAVIER_MODES.find((v) => v === raw.heavierMode);
  if (heavierMode) out.heavierMode = heavierMode;
  if (typeof raw.gymMarginPct === 'number' && (GYM_MARGINS as readonly number[]).includes(raw.gymMarginPct)) out.gymMarginPct = raw.gymMarginPct;
  if (typeof raw.reckon === 'boolean') out.reckon = raw.reckon;
  if (typeof raw.learnStands === 'boolean') out.learnStands = raw.learnStands;
  if (typeof raw.assumedCounts === 'boolean') out.assumedCounts = raw.assumedCounts;
  if (typeof raw.leftCounts === 'boolean') out.leftCounts = raw.leftCounts;
  if (typeof raw.leftNoticeSeen === 'boolean') out.leftNoticeSeen = raw.leftNoticeSeen;
  if (typeof raw.crossFatigue === 'boolean') out.crossFatigue = raw.crossFatigue;
  if (typeof raw.noSpotter === 'boolean') out.noSpotter = raw.noSpotter;
  if (typeof raw.mountainMuscles === 'boolean') out.mountainMuscles = raw.mountainMuscles;
  if (typeof raw.mountainBalance === 'boolean') out.mountainBalance = raw.mountainBalance;
  const added = normalizeAddedExercises(raw.addedExercises);
  if (added) out.addedExercises = added;
  const supersets = normalizeSupersets(raw.supersets);
  if (supersets) out.supersets = supersets;
  const stepSwaps = normalizeStepSwaps(raw.stepSwaps);
  if (stepSwaps) out.stepSwaps = stepSwaps;
  const exerciseSwaps = normalizeExerciseSwaps(raw.exerciseSwaps);
  if (exerciseSwaps) out.exerciseSwaps = exerciseSwaps;
  const rirPrefill = RIR_PREFILLS.find((v) => v === raw.rirPrefill);
  if (rirPrefill) out.rirPrefill = rirPrefill;
  if (typeof raw.showComparison === 'boolean') out.showComparison = raw.showComparison;
  if (typeof raw.checkFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.checkFrom)) out.checkFrom = raw.checkFrom;
  const alert = REST_ALERTS.find((a) => a === raw.restAlert);
  if (alert) out.restAlert = alert;
  const restLength = REST_LENGTHS.find((v) => v === raw.restLength);
  if (restLength) out.restLength = restLength;
  const restSwitch = REST_SWITCHES.find((v) => v === raw.restSwitch);
  if (restSwitch) out.restSwitch = restSwitch;
  const sound = readRestSound(raw.restSound);
  if (sound) out.restSound = sound;
  const volume = readRestVolume(raw.restVolume);
  if (volume) out.restVolume = volume;
  if (typeof raw.restPreTick === 'boolean') out.restPreTick = raw.restPreTick;
  if (typeof raw.restNextExercise === 'boolean') out.restNextExercise = raw.restNextExercise;
  const rest = perExercise(raw.restSeconds, restValue);
  if (rest) out.restSeconds = rest;
  const notes = perExercise(raw.exerciseNotes, noteValue);
  if (notes) out.exerciseNotes = notes;
  const program = normalizeStrengthProgram(raw.program);
  if (program) out.program = program;
  const forgeMode = FORGE_MODES.find((v) => v === raw.forgeMode);
  if (forgeMode) out.forgeMode = forgeMode;
  const strengthAim = readStrengthAim(raw.strengthAim);
  if (strengthAim) out.strengthAim = strengthAim;
  const forgeWhenStuck = FORGE_WHEN_STUCK.find((v) => v === raw.forgeWhenStuck);
  if (forgeWhenStuck) out.forgeWhenStuck = forgeWhenStuck;
  const forgeTrimOrder = FORGE_TRIM_ORDER.find((v) => v === raw.forgeTrimOrder);
  if (forgeTrimOrder) out.forgeTrimOrder = forgeTrimOrder;
  const forgePlan = cleanForgePlan(raw.forgePlan);
  if (forgePlan) out.forgePlan = forgePlan;
  const budgetChanges = cleanBudgetChanges(raw.budgetChanges);
  if (budgetChanges) out.budgetChanges = budgetChanges;
  const focusPlaces = FOCUS_PLACES.find((v) => v === raw.focusPlaces);
  if (focusPlaces !== undefined) out.focusPlaces = focusPlaces;
  const setsPerSession = SETS_PER_SESSION.find((v) => v === raw.setsPerSession);
  if (setsPerSession !== undefined) out.setsPerSession = setsPerSession;
  if (typeof raw.spareLegs === 'boolean') out.spareLegs = raw.spareLegs;
  if (typeof raw.fewerPlacesWhenRunning === 'boolean') out.fewerPlacesWhenRunning = raw.fewerPlacesWhenRunning;
  if (typeof raw.repsFollowAim === 'boolean') out.repsFollowAim = raw.repsFollowAim;
  if (typeof raw.lightWeek === 'boolean') out.lightWeek = raw.lightWeek;
  const lightWeekMax = LIGHT_WEEK_MAX.find((v) => v === raw.lightWeekMax);
  if (lightWeekMax !== undefined) out.lightWeekMax = lightWeekMax;
  const lightWeekSets = LIGHT_WEEK_SETS.find((v) => v === raw.lightWeekSets);
  if (lightWeekSets !== undefined) out.lightWeekSets = lightWeekSets;
  if (raw.lightWithPlan === LIGHT_PLAN_OFF || isRealDay(raw.lightWithPlan)) out.lightWithPlan = raw.lightWithPlan;
  if (typeof raw.restartAfterBreak === 'boolean') out.restartAfterBreak = raw.restartAfterBreak;
  if (typeof raw.blockVariety === 'boolean') out.blockVariety = raw.blockVariety;
  const restartDays = RESTART_DAYS.find((v) => v === raw.restartDays);
  if (restartDays !== undefined) out.restartDays = restartDays;
  if (typeof raw.rampOn === 'boolean') out.rampOn = raw.rampOn;
  const rampStep = RAMP_STEPS.find((v) => v === raw.rampStep);
  if (rampStep !== undefined) out.rampStep = rampStep;
  const levelHistory = cleanLevelHistory(raw.levelHistory);
  if (levelHistory) out.levelHistory = levelHistory;
  const levelAsked = cleanLevelAsked(raw.levelAsked);
  if (levelAsked) out.levelAsked = levelAsked;
  const levelMode = LEVEL_MODES.find((v) => v === raw.levelMode);
  if (levelMode) out.levelMode = levelMode;
  return out;
}

export function resolveStrengthSettings(raw: StrengthSettings | undefined | null): ResolvedStrengthSettings {
  const s = normalizeStrengthSettings(raw) ?? {};
  const profile = s.profiles?.find((p) => p.id === s.activeProfileId) ?? s.profiles?.[0] ?? DEFAULT_PROFILE;
  return {
    enabled: s.enabled ?? true,
    progression: s.progression ?? 'weight_first',
    workSets: s.workSets ?? 'descending',
    warmup: s.warmup ?? 'smart',
    warmupScope: s.warmupScope ?? 'group',
    warmupMuted: s.warmupMuted ?? true,
    widenRange: s.widenRange ?? true,
    estimateUpTo: s.estimateUpTo ?? 20,
    profile,
    profiles: s.profiles ?? [profile],
    restAuto: s.restAuto ?? true,
    restAlert: s.restAlert ?? 'sound_vibrate',
    restLength: s.restLength ?? 'advice',
    restSwitch: s.restSwitch ?? 'next',
    restSound: s.restSound ?? DEFAULT_REST_SOUND,
    restVolume: s.restVolume ?? DEFAULT_REST_VOLUME,
    restPreTick: s.restPreTick ?? false,
    restNextExercise: s.restNextExercise ?? true,
    keepScreenOn: s.keepScreenOn ?? true,
    carryMode: s.carryMode ?? (s.carryWeights === false ? 'off' : 'equal'),
    showPlates: s.showPlates ?? false,
    quickRir: (s.quickRirMode ?? (s.quickRir === false ? 'uit' : 'twijfel')) !== 'uit',
    quickRirMode: s.quickRirMode ?? (s.quickRir === false ? 'uit' : 'twijfel'),
    ladderRow: s.ladderRow ?? true,
    askClean: s.askClean ?? true,
    askBand: s.askBand ?? true,
    stepProposal: s.stepProposal ?? true,
    mergeMissed: s.mergeMissed ?? true,
    mergeCap: s.mergeCap ?? MERGE_CAP_ADVICE,
    topUpMissed: s.topUpMissed ?? true,
    topUpExtra: s.topUpExtra ?? TOP_UP_EXTRA_ADVICE,
    topUpAbove: s.topUpAbove ?? TOP_UP_ABOVE_ADVICE,
    leftOutMode: s.leftOutMode ?? LEFT_OUT_ADVICE,
    calibration: (s.calibrationMode ?? (s.calibration === false ? 'uit' : 'vragen')) !== 'uit',
    calibrationMode: s.calibrationMode ?? (s.calibration === false ? 'uit' : 'vragen'),
    warmupTimer: s.warmupTimer ?? 'zelf',
    ...(s.calibratedAt ? { calibratedAt: s.calibratedAt } : {}),
    knowsYou: s.knowsYou ?? true,
    showOneRm: s.showOneRm ?? true,
    oneRmView: s.oneRmView ?? 'one_rm',
    showMacroFactorOneRm: s.showMacroFactorOneRm ?? true,
    compareWeeks: s.compareWeeks ?? '4_8',
    listSort: s.listSort ?? 'most',
    words: s.words ?? FORGE_WORDS_ADVICE,
    showExtras: s.showExtras ?? true,
    showTrendLines: s.showTrendLines ?? true,
    restSeconds: s.restSeconds ?? {},
    exerciseNotes: s.exerciseNotes ?? {},
    learnStacks: (s.stackWeights ?? 'learned') !== 'profile',
    stackWeights: s.stackWeights ?? 'learned',
    lighterAfterBreak: s.lighterAfterBreak ?? true,
    dumbbellLog: s.dumbbellLog ?? 'auto',
    fatigue: s.fatigue ?? 'learned',
    showComparison: s.showComparison ?? false,
    checkFrom: s.checkFrom ?? DEFAULT_CHECK_FROM,
    adjustLive: s.adjustLive ?? true,
    adjustHeavier: (s.heavierMode ?? (s.adjustHeavier === false ? 'uit' : 'zelf')) !== 'uit',
    heavierMode: s.heavierMode ?? (s.adjustHeavier === false ? 'uit' : 'zelf'),
    gymMarginPct: s.gymMarginPct ?? GYM_MARGIN_ADVICE,
    reckon: s.reckon ?? true,
    learnStands: s.learnStands ?? true,
    assumedCounts: s.assumedCounts ?? true,
    leftCounts: s.leftCounts ?? true,
    crossFatigue: s.crossFatigue ?? true,
    noSpotter: s.noSpotter ?? true,
    rirPrefill: s.rirPrefill ?? 'hint',
    mountainMuscles: s.mountainMuscles ?? true,
    mountainBalance: s.mountainBalance ?? true,
    forgeMode: s.forgeMode ?? FORGE_MODE_ADVICE,
    strengthAim: s.strengthAim ?? STRENGTH_AIM_ADVICE,
    forgeWhenStuck: s.forgeWhenStuck ?? FORGE_WHEN_STUCK_ADVICE,
    forgeTrimOrder: s.forgeTrimOrder ?? FORGE_TRIM_ORDER_ADVICE,
    focusPlaces: s.focusPlaces ?? FOCUS_PLACES_ADVICE,
    setsPerSession: s.setsPerSession ?? SETS_PER_SESSION_ADVICE,
    spareLegs: s.spareLegs ?? true,
    fewerPlacesWhenRunning: s.fewerPlacesWhenRunning ?? false,
    repsFollowAim: s.repsFollowAim ?? true,
    lightWeek: s.lightWeek ?? true,
    lightWeekMax: s.lightWeekMax ?? LIGHT_WEEK_MAX_ADVICE,
    lightWeekSets: s.lightWeekSets ?? LIGHT_WEEK_SETS_ADVICE,
    ...(s.lightWithPlan ? { lightWithPlan: s.lightWithPlan } : {}),
    restartAfterBreak: s.restartAfterBreak ?? true,
    restartDays: s.restartDays ?? RESTART_DAYS_ADVICE,
    blockVariety: s.blockVariety ?? true,
    ...(s.exerciseSwaps ? { exerciseSwaps: s.exerciseSwaps } : {}),
    rampOn: s.rampOn ?? true,
    rampStep: s.rampStep ?? RAMP_STEP_ADVICE,
  };
}

export const strengthModelOn = (raw: StrengthSettings | undefined): boolean => resolveStrengthSettings(raw).enabled;

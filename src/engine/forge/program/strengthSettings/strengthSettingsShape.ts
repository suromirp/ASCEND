import type { ForgeWords } from '../../session/forgeWords';
import type { StoredStrengthProgram } from '../strengthProgramStore';
import type { AddedExercises } from '../../session/addedExercises';
import type { Supersets } from '../../session/supersetStore';
import type { ExerciseSwaps } from '../../session/exerciseSwaps';
import type { StepSwaps } from '../../../goals/stepSwaps';
import type { RestSound, RestVolume } from '../../../settings/restSounds';
import type { ProgressionFirst, WorkSetsMode, WarmupMode, WarmupScope, RestAlert, RestLength, RestSwitch, OneRmView, DumbbellLog, FatigueMode, StackWeights, CompareWeeks, ForgeSort, RirPrefill, QuickRirMode, CalibrationMode, WarmupTimer, HeavierMode, ForgeMode, StrengthAim, ForgeWhenStuck, ForgeTrimOrder, MergeCap, TopUpExtra, TopUpAbove, LeftOutMode, FocusPlaces, CarryMode } from './strengthChoices';
import type { ForgePlanEntry } from './forgePlan';
import type { BudgetChange } from './budgetChange';
import type { GymProfile } from './gymProfile';
import type { LevelMode, LevelEntry } from './levelHistory';

export interface StrengthSettings {
  /** "Kracht meerekenen". */
  enabled?: boolean;
  progression?: ProgressionFirst;
  workSets?: WorkSetsMode;
  warmup?: WarmupMode;
  warmupScope?: WarmupScope;
  /**
   * A build-up set on a pattern that is already warm is dimmed, with one sentence why (warmupLater.ts). Absent: on.
   */
  warmupMuted?: boolean;
  /** Widen the rep range for a while when the step of the machine is too coarse. */
  widenRange?: boolean;
  /** Up to how many reps to failure a set counts for the estimate (12, 15 or 20). */
  estimateUpTo?: number;
  /**
   * A machine without trainings here gets a starting estimate from the other gym, this many percent lighter
   * (gymDevice.ts). 0, 5, 10, 15 or 20; absent: 10.
   */
  gymMarginPct?: number;
  activeProfileId?: string;
  profiles?: GymProfile[];
  /** The rest timer starts by itself after a working set and after the last warm-up set. */
  restAuto?: boolean;
  restAlert?: RestAlert;
  /**
   * Shorter, the advice (default) or longer than the estimate per exercise; the rest at a new exercise follows the
   * next one (default), the previous one, or there is no timer. Another or missing value reads as the advice.
   */
  restLength?: RestLength;
  restSwitch?: RestSwitch;
  /** An old value (chime, bell, beep, boxing, whistle, gong) reads as the nearest new one (`readRestSound`). */
  restSound?: RestSound;
  restVolume?: RestVolume;
  /** A soft tick 10 seconds before the end of the rest (off by default). */
  restPreTick?: boolean;
  /** Another sound when the next thing is a new exercise rather than the next set (on by default). */
  restNextExercise?: boolean;
  /** Keep the screen on while the workout screen is open. */
  keepScreenOn?: boolean;
  /** An older setting that is only read, as the answer for `carryMode` when that is absent. */
  carryWeights?: boolean;
  /**
   * A change of a working set goes on to later open sets: those that were exactly the same take the new value
   * ('equal', the advice), the weights shift by the same difference ('shift'), or nothing ('off').
   */
  carryMode?: CarryMode;
  /**
   * A small line "per kant 15 + 2,5" under a working set of a barbell exercise. Absent = off; the line that a weight
   * does not fit exactly stays regardless.
   */
  showPlates?: boolean;
  /**
   * After ticking a top set or the last set of an exercise, the quick question "Hoeveel over?" in the row. Absent =
   * on.
   */
  quickRir?: boolean;
  /** When the question comes (QuickRirMode); absent: 'twijfel', or 'uit' when quickRir is false (old backups). */
  quickRirMode?: QuickRirMode;
  /**
   * "Stappen bij calisthenics": the step, the test and the buttons for a lighter or harder step on a ladder exercise.
   * Absent = on.
   */
  ladderRow?: boolean;
  /** "Ging het netjes?" after a working set on a ladder step that reaches the floor (SetLog.clean). Absent = on. */
  askClean?: boolean;
  /** "Band bij optrekken en dip": the band choice on Pull-Up and Dip (SetLog.band). Absent = on. */
  askBand?: boolean;
  /**
   * "Stap voorstellen": a step up or down on a ladder as a proposal with Akkoord in Forge. Absent = on. Never plans
   * anything by itself.
   */
  stepProposal?: boolean;
  /**
   * "Gemiste training samenvoegen": a missed strength training together with another one of the same week, as a
   * proposal with Akkoord. Absent = on. Never plans by itself.
   */
  mergeMissed?: boolean;
  /** The most minutes when merging. Absent = your time limit. */
  mergeCap?: MergeCap;
  /**
   * "Gemiste sets bijvullen": sets of a missed strength training in a later one of the same week, as a proposal with
   * Akkoord. Absent = on. Never plans by itself.
   */
  topUpMissed?: boolean;
  /** At most this many percent extra sets when filling up. Absent = 20. */
  topUpExtra?: TopUpExtra;
  /** Which part of the shortfall above your core comes back. Absent = half. */
  topUpAbove?: TopUpAbove;
  /**
   * "Overgeslagen oefening": an exercise left out of a finished strength training comes back later in the same week.
   * Absent = by itself, with a notice. The one addition that needs no Akkoord.
   */
  leftOutMode?: LeftOutMode;
  /**
   * The calibration set: once per four weeks a card in Forge that proposes one set of a main exercise as far as it
   * goes with good form. Absent = on.
   */
  calibration?: boolean;
  /**
   * Ask first (the advice), add it automatically, or off. Absent: 'vragen', or 'uit' when `calibration` is false (old
   * backups).
   */
  calibrationMode?: CalibrationMode;
  /** The timer of the warm-up: start it yourself (the advice), the next one by itself after a tick, or no timer. */
  warmupTimer?: WarmupTimer;
  /** The day of the last Akkoord on a calibration set (yyyy-mm-dd); then nothing for four weeks. */
  calibratedAt?: string;
  /**
   * "Hoe goed kent Forge je": the block on Forge with how well the prediction was, how often you adjusted it and
   * whether you get stronger. Absent = on. Only text.
   */
  knowsYou?: boolean;
  /** The block "Geschatte 1RM" with a trend on the Forge page. */
  showOneRm?: boolean;
  /**
   * The choice between the 1RM and the working weight on the cards of Forge, one for all cards (the switch on a card
   * sets it). Only matters while showOneRm is on.
   */
  oneRmView?: OneRmView;
  /** The 1RM from the MacroFactor export, as a line next to the estimate of ASCEND. */
  showMacroFactorOneRm?: boolean;
  /** The moments the numbers on Forge are set against ("4 en 8 weken geleden"). */
  compareWeeks?: CompareWeeks;
  /** The order of the list on Forge. */
  listSort?: ForgeSort;
  /** The words in Forge: plain ("Plan", "Over") or technical ("Voorschrift", "RIR"). Only what you see. */
  words?: ForgeWords;
  /** The small lines next to the number: reps at the same weight, top weight, volume. */
  showExtras?: boolean;
  /** A small line per exercise in the list on Forge, and the chart when a row opens. */
  showTrendLines?: boolean;
  /** Your own rest per exercise (by exercise id), in seconds, over the estimate. */
  restSeconds?: Record<string, number>;
  /** A pinned note per exercise (by exercise id): seat position, grip. */
  exerciseNotes?: Record<string, string>;
  /**
   * Older backups: "Gewichten van toestellen leren" as a switch. Read as `stackWeights` ('profile' for false, the
   * advice otherwise); never written.
   */
  learnStacks?: boolean;
  stackWeights?: StackWeights;
  /** After more than four weeks without the exercise the proposal starts a little lighter (default on). */
  lighterAfterBreak?: boolean;
  dumbbellLog?: DumbbellLog;
  /** Fatigue per working set: learned per exercise (default) or a fixed 3%. */
  fatigue?: FatigueMode;
  /** Show the block "ASCEND naast MacroFactor" at the bottom of Forge (default off). */
  showComparison?: boolean;
  /** The day the quiet measuring began (ISO), to see the weeks since apart. */
  checkFrom?: string;
  /**
   * During the training Forge proposes a lighter weight after a set that was too heavy (default on). Always a
   * proposal, never by itself.
   */
  adjustLive?: boolean;
  /**
   * Older setting for a heavier weight after a set that went better than asked (default on). It follows
   * `heavierMode`: on unless that is 'uit'.
   */
  adjustHeavier?: boolean;
  /**
   * 'zelf' applies the heavier weight at once (with "Ongedaan maken"), 'vragen' makes it a proposal, 'uit' does
   * nothing. Absent: 'uit' when `adjustHeavier` is false, otherwise 'zelf'.
   */
  heavierMode?: HeavierMode;
  /**
   * "Forge rekent mee" (default on): another weight in an open working set gets the reps you will probably reach with
   * it; after a ticked set that went differently than asked the next open set is adjusted; and whoever reached the
   * top of the range with the RIR asked gets the smallest step heavier next time.
   */
  reckon?: boolean;
  /**
   * "Standen onthouden" (default on): Forge keeps the weights you tick on a cable or stack machine as stands
   * (learnedWeights.ts). Off: no stands are added or read in; existing ones keep working.
   */
  learnStands?: boolean;
  /**
   * "Afvinken telt als het doel" (default on): a working set you ticked without a RIR and that went as asked counts
   * with the RIR of the target (assumedSets.ts). In doubt Forge asks "Hoeveel over?".
   */
  assumedCounts?: boolean;
  /**
   * "Gelaten doel telt als antwoord" (default on): a ticked working set that you touched (other reps or another
   * weight than Forge asked), while the target stayed standing as RIR, counts as your own RIR. Only a rule when
   * reading; a log never changes.
   */
  leftCounts?: boolean;
  /** The message about "Gelaten doel telt als antwoord" was seen. Touches no number. */
  leftNoticeSeen?: boolean;
  /**
   * "Vermoeidheid tussen oefeningen" (default on): with more hard sets for the same muscles before an exercise than
   * you usually did, the first set starts a little lighter (forgeCrossFatigue.ts). Off: only the fatigue within an
   * exercise counts.
   */
  crossFatigue?: boolean;
  /**
   * Without a spotter Forge prescribes at least 1 rep in reserve on a barbell exercise where failing is dangerous,
   * unless the gym has safety arms (default on). Never a block: you can always fill in 0 (spotter.ts).
   */
  noSpotter?: boolean;
  /** The RIR field of a working set: empty with the aim as a hint (default), or the aim as value. */
  rirPrefill?: RirPrefill;
  /**
   * The strength program read in from MacroFactor, after Akkoord: it fills the strength templates. Absent: those of
   * ASCEND.
   */
  program?: StoredStrengthProgram;
  /**
   * "Spieren voor de berg" (default on): with a mountain goal a message in the weekly review when calves, shins or
   * glutes got little, and such an exercise first at Ruilen when equal. Never plans by itself.
   */
  mountainMuscles?: boolean;
  /** Ankle and balance: also a proposal for work on one leg (default on). */
  mountainBalance?: boolean;
  /** Exercises you added to a training after such a proposal with Akkoord (addedExercises.ts). */
  addedExercises?: AddedExercises;
  /** The supersets you made in Forge, per training (supersetStore.ts). */
  supersets?: Supersets;
  /** Ladder steps you put in a training after a proposal with Akkoord (stepSwaps.ts). */
  stepSwaps?: StepSwaps;
  /** Other exercises for this block, after a proposal with Akkoord at the end of the last one (exerciseSwaps.ts). */
  exerciseSwaps?: ExerciseSwaps;
  /** An old backup does not have it and stays on 'vast'. */
  forgeMode?: ForgeMode;
  strengthAim?: StrengthAim;
  /**
   * When it does not fit: 'tijd' (the advice) lets a muscle go below its minimum when the limit cannot be met
   * otherwise; 'minimum' keeps every minimum, also when the training then takes longer.
   */
  forgeWhenStuck?: ForgeWhenStuck;
  /**
   * The order when a training gets shorter: 'rendement' (the advice) first takes a set from the muscle that already
   * gets the most this week; 'vulgraad' from the muscle that is fullest against its target. A surplus goes first with
   * both.
   */
  forgeTrimOrder?: ForgeTrimOrder;
  /** Per strategy id. Empty is valid. */
  forgePlan?: Record<string, ForgePlanEntry>;
  /** The history of budget changes. A row is never rewritten. */
  budgetChanges?: BudgetChange[];
  /** Places for emphasis and sets per training of 60 minutes. Absent: the advice. */
  focusPlaces?: FocusPlaces;
  setsPerSession?: number;
  /** Legs and glutes not on Meer with two or more running days that are heavy for the legs (advice on). */
  spareLegs?: boolean;
  /** A place less with three or more running days that are heavy for the legs (advice off). */
  fewerPlacesWhenRunning?: boolean;
  /** "Herhalingen volgen je doel" for trainings the app puts together (advice on). */
  repsFollowAim?: boolean;
  /**
   * Your level with weights. A list that only grows, never rewritten: the level now is the last entry without `part`
   * (strengthLevel.ts).
   */
  levelHistory?: LevelEntry[];
  /** Per milestone (the id of its row) the day of Liever niet on the proposal. */
  levelAsked?: Record<string, string>;
  /** One level or a level per part. Absent or unknown means one level. */
  levelMode?: LevelMode;
  /**
   * The light week at the end of a block (advice on), at most this many weeks between two (advice 8) and how many
   * sets stay (advice half).
   */
  lightWeek?: boolean;
  lightWeekMax?: number;
  lightWeekSets?: number;
  /**
   * The Monday from which every rest week of your plan is a light week in Forge too. Absent means off, and the app
   * asks once; `LIGHT_PLAN_OFF` means that you said no. Weeks before it keep counting as they did.
   */
  lightWithPlan?: string;
  /** After a pause a proposal for fewer sets (advice on), after this many days without a strength log (advice 28). */
  restartAfterBreak?: boolean;
  restartDays?: number;
  /** At the end of a block a proposal for other exercises in a training that looks like another one (advice on). */
  blockVariety?: boolean;
  /** A new block starts at your real volume (advice on) and grows at most this much per week (advice 0.2). */
  rampOn?: boolean;
  rampStep?: number;
}

export interface ResolvedStrengthSettings {
  enabled: boolean;
  progression: ProgressionFirst;
  workSets: WorkSetsMode;
  warmup: WarmupMode;
  warmupScope: WarmupScope;
  warmupMuted: boolean;
  widenRange: boolean;
  estimateUpTo: number;
  profile: GymProfile;
  /** All gyms, to find the one of a log's own training. */
  profiles: GymProfile[];
  restAuto: boolean;
  restAlert: RestAlert;
  restLength: RestLength;
  restSwitch: RestSwitch;
  restSound: RestSound;
  restVolume: RestVolume;
  restPreTick: boolean;
  restNextExercise: boolean;
  keepScreenOn: boolean;
  carryMode: CarryMode;
  showPlates: boolean;
  quickRir: boolean;
  quickRirMode: QuickRirMode;
  ladderRow: boolean;
  askClean: boolean;
  askBand: boolean;
  stepProposal: boolean;
  mergeMissed: boolean;
  mergeCap: MergeCap;
  topUpMissed: boolean;
  topUpExtra: TopUpExtra;
  topUpAbove: TopUpAbove;
  leftOutMode: LeftOutMode;
  calibration: boolean;
  calibrationMode: CalibrationMode;
  warmupTimer: WarmupTimer;
  calibratedAt?: string;
  knowsYou: boolean;
  showOneRm: boolean;
  oneRmView: OneRmView;
  showMacroFactorOneRm: boolean;
  compareWeeks: CompareWeeks;
  listSort: ForgeSort;
  words: ForgeWords;
  showExtras: boolean;
  showTrendLines: boolean;
  restSeconds: Record<string, number>;
  exerciseNotes: Record<string, string>;
  /** True unless the steps of the profile are chosen (derived from `stackWeights`). */
  learnStacks: boolean;
  stackWeights: StackWeights;
  lighterAfterBreak: boolean;
  dumbbellLog: DumbbellLog;
  fatigue: FatigueMode;
  showComparison: boolean;
  checkFrom: string;
  adjustLive: boolean;
  adjustHeavier: boolean;
  heavierMode: HeavierMode;
  gymMarginPct: number;
  reckon: boolean;
  learnStands: boolean;
  assumedCounts: boolean;
  leftCounts: boolean;
  crossFatigue: boolean;
  noSpotter: boolean;
  rirPrefill: RirPrefill;
  mountainMuscles: boolean;
  mountainBalance: boolean;
  forgeMode: ForgeMode;
  strengthAim: StrengthAim;
  forgeWhenStuck: ForgeWhenStuck;
  forgeTrimOrder: ForgeTrimOrder;
  focusPlaces: FocusPlaces;
  setsPerSession: number;
  spareLegs: boolean;
  fewerPlacesWhenRunning: boolean;
  repsFollowAim: boolean;
  lightWeek: boolean;
  lightWeekMax: number;
  lightWeekSets: number;
  lightWithPlan?: string;
  restartAfterBreak: boolean;
  restartDays: number;
  blockVariety: boolean;
  exerciseSwaps?: ExerciseSwaps;
  rampOn: boolean;
  rampStep: number;
}

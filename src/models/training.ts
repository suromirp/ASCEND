// A SessionTemplate defines a workout, a PlannedSession puts it on a date, a SessionLog records what happened. Logs
// are append-only: a change of the plan never rewrites one. The few exceptions keep what they replaced and can be
// undone: `manualMeasured`, `trim`, `sourceSync`, `linkedLater`, `exerciseCorrections`, `gymCorrection`,
// `dayCorrection` and `valueCorrection`.

import type { CountedSportId, SportId } from '../data/sports';
import type { TrainingKindId } from '../data/trainingKinds';
import type { SessionStressProfile } from './prescription';
import type { PainReport } from './checkIn';
import type { PlannedLeaveMark } from './leave';
import type { ActivityDetail } from './activityDetail';
import type { ForgeEvent } from './forgeLog';
import type { RunDetail } from './runDetail';
import type { HrTime } from './hrTime';
import type { HeightCheck } from './heightCheck';
import type { GroundAnswer, RunGround } from './runGround';
import type { Zone2Pieces } from './zone2Pieces';
import type { MetricSource, ExerciseSetLog, CardioMetric, OutdoorMetric, ManualMeasured, SessionTrim, SourceSync, GymCorrection, DayCorrection, ValueCorrection, ExerciseCorrection, BestEffort } from './sessionMeasures';

export type SessionType = 'strength' | 'cardio' | 'hiking' | 'recovery' | 'adventure';

export type ExercisePriority = 'core' | 'accessory' | 'optional';

export interface ExercisePrescription {
  id: string;
  exerciseName: string;
  sets: number;
  /** For example "8" or "8-10". */
  reps: string;
  targetWeightKg?: number;
  rpe?: number;
  priority: ExercisePriority;
  notes?: string;
  /** Range and reps in reserve per set, from a MacroFactor program. Absent: `sets` x `reps`. */
  setTargets?: SetTarget[];
}

export interface SetTarget {
  repsLow: number;
  repsHigh: number;
  rir: number;
  /** A set to failure ("9+"): at least `repsLow`, nothing left. */
  failure?: boolean;
  /**
   * Without a spotter a set to failure becomes an open set with reserve: "7+ met 1 over", at least `repsLow` and stop
   * with `rir` left. Only for the words; the numbers treat it as a normal set of `repsLow`.
   */
  open?: boolean;
  restSec?: number;
}

interface DurationVariants {
  full: number;
  short?: number;
  minimum?: number;
}

interface CardioTarget {
  /** For example "Zone 2". */
  zone?: string;
  targetDurationMin?: number;
  targetDistanceKm?: number;
}

interface OutdoorTarget {
  targetDistanceKm?: number;
  targetElevationM?: number;
  backpackWeightKg?: number;
}

/**
 * The length per week for a session that follows the wave of a block. `weekInPhase` is that of
 * `ResolvedProgramPosition`.
 */
export interface WeeklyProgressionStep {
  weekInPhase: number;
  targetMinutes: number;
  /** For example "Wennen" or "Deload". */
  note?: string;
  /**
   * For a step of one phase only, such as the climb and backpack ladder of the mountain hike. It matches the exact
   * week in that phase and is never scaled per cycle.
   */
  phaseId?: string;
  /** What the session asks besides time. */
  elevationGainM?: number;
  backpackKg?: number;
}

/** A warm-up move or a static stretch. `durationSec` is per side when the stretch is one-sided. */
export interface Stretch {
  name: string;
  durationSec?: number;
  note?: string;
  /** A short video that only shows the movement; watching is optional. */
  videoUrl?: string;
}

/**
 * What a template is for in the planning rules: a rule asks for a role and not for a template id. Absent on a stored
 * template means the default roles of its id (data/templateRoles.ts), so old backups work.
 */
export type TemplateRole =
  // The one long session of a week.
  | 'long'
  // On the built-in templates always together with 'long'. The key session of a goal is something else
  // (engine/planning/keySession.ts).
  | 'key'
  | 'test'
  | 'race'
  // Run at the easy pace.
  | 'easy_pace'
  // Counts as a hard run for the order of the day.
  | 'hard_run'
  // Counts as hard in the load picture.
  | 'hard_load'
  // Counts as hard effort in the intensity of the week.
  | 'hard_effort'
  // Asks how the legs feel before it starts.
  | 'ask_legs'
  // Comes out of the days before a race.
  | 'before_race_out'
  // The descent is walked, not run.
  | 'walked_down'
  // Has blocks (tempo, intervals) whose pace the run insight compares.
  | 'blocks'
  // A hill session that can wear down the long run after it.
  | 'hills'
  // An extra session the planner may add to a week.
  | 'extra'
  // A sport the app does not plan but that counts. Never stored.
  | 'counted_sport'
  // Counts as strength for "Hoeveel per soort".
  | 'strength'
  // A walk with a backpack, for "Hoeveel per soort".
  | 'ruck'
  // The session itself trains descending.
  | 'descent'
  // The fixed calibration trek: only an accepted proposal puts it on the plan.
  | 'calibration'
  // A normal walk of type recovery: it is called Wandelen, not Herstel.
  | 'plain_walk'
  // Only the beginner start plans it.
  | 'start_only';

/** What a session is, apart from when it happens. */
export interface SessionTemplate {
  id: string;
  name: string;
  type: SessionType;
  /**
   * The endurance sport when `type` does not tell: a ride is 'cardio' like a run. Absent: cardio is running, hiking
   * is hiking.
   */
  sport?: SportId;
  /** Only on the derived template of a sport that counts; never stored. */
  countedSport?: CountedSportId;
  /** Only on the derived template of a sport of your own; never stored. */
  customSport?: string;
  /** The step of the light start with strength (engine/planning/strengthStart.ts); only derived, never stored. */
  startStage?: 1 | 2 | 3;
  /** Only derived: the day the light start's step before this one ended. Your time counts from the trainings after it. */
  stageAfter?: string;
  /**
   * Only on a derived sport day, never stored: the hours the legs stay free of the next heavy leg day, and whether
   * "Rust na een zware sport" is on Korter.
   */
  legRestHours?: number;
  restShort?: boolean;
  /** Absent falls back to the defaults of the id. */
  roles?: TemplateRole[];
  /** For example "Borst • Rug • Schouders". */
  focus?: string;
  durationVariants: DurationVariants;
  weeklyProgression?: WeeklyProgressionStep[];
  exercises?: ExercisePrescription[];
  cardioTarget?: CardioTarget;
  outdoorTarget?: OutdoorTarget;
  notes?: string;
  /** 1 is Monday, 7 is Sunday. Only used for seeding. */
  defaultDayOfWeek?: number;
  /** Shown for reference; logging never asks for them. */
  warmup?: Stretch[];
  cooldown?: Stretch[];
  /**
   * The default for this workout. A prescription can lay a partial override over it, so read it through
   * `resolveEffectiveStressProfile`. Absent falls back to a profile derived from the id.
   */
  baseStressProfile?: SessionStressProfile;
  /**
   * An exception to the load rule of engine/planning/concurrentTraining.ts for one named pair. It says nothing about
   * the other direction: look up both templates when that matters.
   */
  pairingOverride?: { withTemplateId: string; verdict: 'prefer' | 'avoid' }[];
}

type PlannedSessionStatus = 'planned' | 'moved' | 'skipped' | 'optional';

export interface MadeShort {
  minutes: number; for: string; was?: number;
  /** Fresh legs for a test or race: that measure differs per day, so it stays short as long as that test or race stands. */
  fresh?: true;
}

/**
 * A template on a date. Done is not stored: it follows from a SessionLog with this id, so plan and history cannot
 * drift apart.
 */
export interface PlannedSession {
  id: string;
  templateId: string;
  /** ISO date. */
  scheduledDate: string;
  /** ISO date of the Monday of that week. */
  weekStartDate: string;
  status: PlannedSessionStatus;
  movedFromDate?: string;
  order: number;
  /** A fixed length for this session instead of the length of its week. */
  plannedMinutes?: number;
  /**
   * Set when the race block swapped this session to keep hard runs away from heavy legs, so it can swap back when the
   * run moves. `short`: it also got the short version.
   */
  raceBlock?: { pair: string; from: string; to: string; short?: boolean };
  /**
   * The race block made this session a quiet run with strides because the week has only three runs. It becomes the
   * quality session again when a fourth run joins or the goal goes.
   */
  blockQuiet?: true;
  /**
   * The days around a race of a beginner made this session lighter: what it was. The race block puts that back when the
   * race moves or goes.
   */
  raceEase?: { templateId: string; plannedMinutes?: number };
  /**
   * Another day gave this session its short version: how short, for which day (the race, the end of the trek or the
   * other long training), and the fixed length it had (engine/week/madeShort.ts). Every planning run decides again
   * until that day is behind you.
   */
  madeShort?: MadeShort;
  /**
   * You placed this session or accepted a proposal for it: the automatic planning never moves, swaps, shortens or
   * replaces it.
   */
  lock?: PlanLock;
  /**
   * A fixed appointment of a sport the app does not plan, always with a lock of yours. `day` is the weekday it was
   * chosen for. `week` is the Monday it was set for, so a row you move to another week stays of that week. A damaged
   * value is dropped on import and the row stays.
   */
  fixed?: { sport: CountedSportId; day: number; intensity: 'low' | 'moderate' | 'high'; week?: string };
  /**
   * "Hoeveel per soort": an extra training for "Meer", or one left out (skipped) for "Minder". "Normaal" puts it
   * back. A damaged value is dropped on import.
   */
  amount?: { kind: TrainingKindId; change: 'extra' | 'left_out' };
  /** Planned to walk with poles. Absent: the last log of the same training decides. */
  poles?: boolean;
  /** A period of free days or a holiday placed, moved or let go of this session. */
  leave?: PlannedLeaveMark;
  /**
   * The recovery after a goal made this hard training an easy run: the template it had and the date of the goal. The
   * week check puts the template back when that recovery is gone or has moved.
   */
  afterGoal?: { templateId: string; date: string };
  /** A missed training you caught up: the id and day of the old row, which stays as skipped. */
  catchUp?: { fromId: string; fromDate: string };
  /**
   * Merging and topping up are plan, not history, and touch no log. `forgeAdd` is on the row that gets more (the
   * host), `mergedInto` on the missed row that went into it (the guest). Whether a guest really merged is derived
   * (`mergedGuestIds`). A damaged value is dropped on import and the row stays.
   */
  forgeAdd?: ForgeAdd;
  mergedInto?: MergedInto;
  /**
   * You changed the kind of this run yourself: what the row had before, for "Terug naar het plan". Plan, not history.
   * A damaged value is dropped on import and the row stays.
   */
  kindFrom?: KindFrom;
}

/** What a planning run remembers on a row (engine/planning/rowMarks.ts). */
export type RowMarks = Pick<PlannedSession, 'blockQuiet' | 'raceEase' | 'raceBlock' | 'afterGoal'>;

/**
 * What a row had before "Andere soort": the template, when you changed it, and what belonged to the old kind.
 * "Terug naar het plan" puts all of it back.
 */
export interface KindFrom {
  templateId: string;
  at: string;
  plannedMinutes?: number;
  blockQuiet?: true;
  afterGoal?: { templateId: string; date: string };
  lock?: PlanLock;
}

/** What Forge does differently on this one row, fixed at Akkoord. */
export type ForgeAddItem =
  // Merge: a slot of the guest. Catch-up: the exercise you left out, with `fromId` the log it was left out of.
  // `minutes` is how much longer the training gets by it, only for a catch-up.
  | { slot: string; templateId: string; sets: number; fromId?: string; minutes?: number }
  // Top-up: more sets on a slot that exists. Catch-up: the same exercise already stands in this training.
  | { slot: string; plus: number; fromId?: string; minutes?: number }
  // Top-up: a new isolation exercise, slot `budget:<id>`.
  | { exerciseId: string; sets: number };

export interface ForgeAdd {
  /** `catchup`: an exercise left out of a finished training, added by itself with a notice. */
  kind: 'merge' | 'topup' | 'catchup';
  /** The accepted proposal, also named in the lock of the row. For a catch-up the id of the change. */
  proposalId: string;
  /** ISO time of Akkoord, or of the change. */
  at: string;
  /** The ids of the missed rows it is for. For a catch-up the ids of the logs with an exercise left out. */
  from: string[];
  /** Only for a merge: the own exercises of this row that are not compound are left out. */
  keepOnly?: 'compound';
  add: ForgeAddItem[];
  /** Only for the text. */
  minutes?: { before: number; after: number };
}

export interface MergedInto {
  hostId: string;
  at: string;
  proposalId: string;
}

export interface PlanLock {
  by: 'user' | 'proposal';
  proposalId?: string;
  at: string;
  /**
   * The lock is now of a proposal, but the row was yours, so the step that removes replaced rows leaves it
   * (engine/forge/program/replacedRows.ts). "Toch doen" on a row the plan had removed sets it on your own lock too, and
   * so does moving a row that was already fixed on its own day: back there it is fixed again.
   * Absent on older locks.
   */
  wasYours?: true;
  /**
   * You took back what the week check did to this row, so it stays as it was. That is no choice of yours for this day:
   * nothing else arranges itself around it (engine/planning/yourMoves.ts).
   */
  undone?: true;
}

/** One exercise you left out: its slot in Forge, and the name the plan had, also when you swapped it. */
export interface LeftOutFact {
  slot: string;
  name: string;
}

export type SessionVariant = 'full' | 'short' | 'minimum' | 'custom';

/** What really happened. Append-only, with the exceptions named at the top of this file. */
export interface SessionLog {
  id: string;
  /** Absent for a loose session. */
  plannedSessionId?: string;
  templateId: string;
  type: SessionType;
  /**
   * The endurance sport when `type` does not tell: a ride is 'cardio' like a run. Older logs are read through their
   * modality (`logSport`).
   */
  sport?: SportId;
  /** ISO date. */
  completedDate: string;
  /** ISO date-time. */
  completedAt: string;
  variant: SessionVariant;
  durationMinutes: number;
  rpe?: number;
  /**
   * The RPE was filled in beforehand and you did not touch it, so it counts a little more carefully. Absent on older
   * logs, which read as chosen.
   */
  rpeAssumed?: true;
  /**
   * A sport the app does not plan but that counts. The log hangs on the derived template of that sport. An unknown
   * value is dropped on import.
   */
  countedSport?: CountedSportId;
  /** A sport of your own, "custom_<type>". */
  customSport?: string;
  notes?: string;
  strengthData?: ExerciseSetLog[];
  cardioData?: CardioMetric;
  outdoorData?: OutdoorMetric;
  /**
   * How it felt against normal. Two long runs in a row that felt worse are a sign to lighten the hill session before
   * them (engine/body/recoveryCheck.ts).
   */
  subjectiveFeel?: SubjectiveFeel;
  /** Where it hurt during or after; free text is allowed. */
  painAreas?: string[];
  /** Pain on a spot with a score. `painAreas` stays filled for older readers. */
  painReports?: PainReport[];
  /** What the hard part of an interval, hill or tempo session was. */
  workout?: WorkoutDetails;
  /** Reps left in the hardest (leg) sets, 0 to 4. */
  strengthRir?: number;
  /**
   * The gym profile this strength training was done in, set when the log is made. Absent on older logs and when the
   * gym is unknown. Never written onto a log that exists: read it through `effectiveGymProfileId`.
   */
  gymProfileId?: string;
  /** The course of a strength training in Forge. Only added when the log is made. */
  forgeLog?: ForgeEvent[];
  /**
   * The exercises Forge asked in this training of which no set was ticked. Only added when the log is made; absent on
   * older logs, which therefore never bring anything back.
   */
  leftOut?: LeftOutFact[];
  /** How your legs felt at the warm-up of a hard run or test, held against the leg index. */
  legsAtStart?: 'fris' | 'normaal' | 'zwaar';
  /** The id of this activity at its source, so it is never imported twice. Absent on logs made by hand. */
  externalId?: string;
  /** The hand-made numbers of a log that took over those of the watch. */
  manualMeasured?: ManualMeasured;
  /**
   * Minutes according to the file of a MacroFactor workout whose clock was left running; `durationMinutes` was then
   * set by hand.
   */
  fileDurationMinutes?: number;
  /** Only on a watch activity you cut at the end or the beginning. */
  trim?: SessionTrim;
  /** Only on a log tied to an intervals.icu activity. */
  sourceSync?: SourceSync;
  /**
   * The compact profile of a run or trek: pieces, climbs, descents and conditions. Derived from the series of the
   * watch and added after the log is made, only when it has none. A field like this does not move the schema number
   * of the backup.
   */
  detail?: ActivityDetail;
  /**
   * Only on a test run: the fastest unbroken stretch of the test distance. Derived and added once after the log is
   * made; it never changes a measured number.
   */
  bestEffort?: BestEffort;
  /**
   * The totals of a test run whose series gave no usable best 5 km (treadmill, holes, another distance), so it is not
   * fetched again for the same numbers.
   */
  bestEffortTried?: string;
  /**
   * A new reading of an accepted best effort from before stops were told apart. The old one keeps counting; this one
   * waits for your Akkoord, or until counting it changes no pace (`effortOffer`).
   */
  bestEffortReread?: BestEffort;
  /**
   * The kilometres and laps, worked out from the full series. Derived and added once, tied to the totals it was read
   * for. A damaged one is dropped and the log stays whole.
   */
  runDetail?: RunDetail;
  /** The totals for which the series gave no usable `runDetail`, so it is not fetched again for the same numbers. */
  runDetailTried?: string;
  /**
   * The stable, flat pieces of a run for "tempo bij zone 2". Derived, tied to the totals; zones are applied on
   * reading and never stored.
   */
  zone2Pieces?: Zone2Pieces;
  /** The totals whose series could not be read into pieces, so it is not tried again for the same numbers. */
  zone2PiecesTried?: string;
  /**
   * Seconds per heart rate, for the zone bar. Derived, tied to the totals; zones are applied on reading and never
   * stored.
   */
  hrTime?: HrTime;
  /** The totals whose kept series gave no heart rate, so it is not tried again for the same numbers. */
  hrTimeTried?: string;
  /**
   * The climb of the watch and that of the elevation map along the track, worked out while the track was in memory.
   * Derived, tied to the totals; the track is never stored.
   */
  heightCheck?: HeightCheck;
  /**
   * How much of a run was paved and unpaved, worked out while the track was in memory. Derived, tied to the totals; no
   * place, and the track is never stored.
   */
  ground?: RunGround;
  /** The totals of a run without a usable track, so it is not fetched again for the same numbers. */
  groundTried?: string;
  /** Your own answer to "Waar liep je?". Goes before `ground` and is never overwritten by it. */
  groundAnswer?: GroundAnswer;
  /** The source called it a trail run. */
  trailRun?: true;
  /**
   * Linked after your Akkoord: a loose log later got its `plannedSessionId`. Undo removes exactly that reference and
   * this field.
   */
  linkedLater?: { at: string };
  /**
   * "Dit was eigenlijk": a layer over `strengthData`, which stays as it was. Read the log through
   * `effectiveStrengthData`; `undoExerciseCorrection` removes the layer.
   */
  exerciseCorrections?: ExerciseCorrection[];
  /**
   * "Sportschool wijzigen": a layer over `gymProfileId`, which stays as it was. Read it through
   * `effectiveGymProfileId`; `undoGymCorrection` removes the layer.
   */
  gymCorrection?: GymCorrection;
  /**
   * "Dag wijzigen": `completedDate` and `completedAt` were replaced and this keeps the old ones;
   * `undoDayCorrection` puts them back.
   */
  dayCorrection?: DayCorrection;
  /**
   * The duration or the rating of a log made by hand was corrected: the log holds the new numbers and this keeps the
   * first ones; `undoValueCorrection` puts them back.
   */
  valueCorrection?: ValueCorrection;
  source: MetricSource;
}

export interface WorkoutDetails {
  reps?: number;
  /** Length of one hard repeat. */
  repSeconds?: number;
  /** One continuous hard block, such as a tempo or a steady end. */
  blockMinutes?: number;
  peakHeartRate?: number;
  /** Average heart rate in the block. */
  blockHeartRate?: number;
}

export type SubjectiveFeel = 'better' | 'normal' | 'worse';

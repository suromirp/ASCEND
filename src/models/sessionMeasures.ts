// What a SessionLog holds of a training that happened: the sets, the numbers of a run or hike, and the corrections
// that lie over them. A correction keeps what it replaced and can be undone.

import type { ActivityDetail, RunDynamics } from './activityDetail';

export type MetricSource = 'manual' | 'garmin' | 'health-connect' | 'macrofactor' | 'import';

export type SetKind = 'warmup' | 'work';

/** How strong the band of a set was. */
export const SET_BANDS = ['licht', 'middel', 'zwaar'] as const;
export type SetBand = (typeof SET_BANDS)[number];

export interface SetLog {
  reps: number;
  weightKg?: number;
  rpe?: number;
  /** Reps in reserve: how many were left, 0 (to failure) to 10. Absent when unknown. */
  rir?: number;
  /** Absent means a work set, as in every older log. */
  kind?: SetKind;
  /**
   * The set was ticked without touching the field, so `rir` is the aim of the plan and not what you felt. Absent
   * means measured.
   */
  rirAssumed?: boolean;
  /**
   * What Forge asked for this set. Absent on older logs, which then read with the bottom of the range. The two are not
   * always one question: after a weight you typed, `repsAsked` is what Forge expected at that weight, while
   * `weightKgAsked` stays the weight of the prescription. `weightKg` differs from `forgeKg` (else `weightKgAsked`) then.
   */
  repsAsked?: number;
  weightKgAsked?: number;
  /**
   * The weight Forge put in the row after an adjustment during the training, only when it differs from
   * `weightKgAsked`. Absent: compare with `weightKgAsked`.
   */
  forgeKg?: number;
  /**
   * The reps in reserve Forge asked for. With `repsAsked`, `weightKgAsked` and `forgeKg` it compares the prescription
   * with what happened (engine/forge/session/forgeCalibration.ts). Older logs have these only next to `rirAssumed`; a
   * damaged value is dropped on reading.
   */
  rirAsked?: number;
  /**
   * The measuring set: the first work set on a machine Forge only had an estimate for. What it asked there is no
   * prediction, so the set stays out of the hit rate. Written at Afronden; absent on older logs, which are not guessed.
   */
  measure?: true;
  /** How long a hold lasted. `reps` is then 1, so everything that counts reps keeps working. */
  seconds?: number;
  /** The band that helped; a band is never a negative weight. */
  band?: SetBand;
  /** "Ging het netjes?" false is not clean. Absent is unknown and counts as clean for the test. */
  clean?: boolean;
  /**
   * The row in Forge this set came from, so an event in `forgeLog` stays linked to it when the numbers shift. Older
   * logs lack it and link by number.
   */
  rowId?: string;
  /**
   * The id of the exercise this set was done in turns with, in a superset. Written at Afronden; absent for an ordinary
   * set and on older logs.
   */
  superset?: string;
  /** ISO time at which the set was ticked; absent on older logs. */
  at?: string;
}

export interface ExerciseSetLog {
  exerciseId: string;
  exerciseName: string;
  sets: SetLog[];
}

/**
 * A treadmill and the outdoors are not interchangeable: climb from GPS only means something outdoors, the estimate
 * from the incline only on a treadmill.
 */
export type TrainingEnvironment = 'treadmill' | 'outdoor';

// A key of data/modalities.ts, such as 'run_outdoor'. A plain string on purpose: ways of training are content, so a
// new one needs no change of the model.
type ActivityModality = string;

/**
 * How the target was decided: by the plan, by the Daily Suggested Workout of a Garmin watch (chosen by hand, no
 * supported API gives it), or not at all.
 */
export type GuidanceMode = 'ascend_guided' | 'garmin_suggested' | 'free';

export interface CardioMetric {
  durationMinutes: number;
  distanceKm?: number;
  /** Climb on an incline treadmill counts too. */
  elevationGainM?: number;
  /** Only when a wearable measured it. */
  elevationLossM?: number;
  /** See `OutdoorMetric.estimatedElevation`. */
  estimatedElevation?: boolean;
  environment?: TrainingEnvironment;
  modality?: ActivityModality;
  guidanceMode?: GuidanceMode;
  /** For example 'Base' or 'Tempo', only with 'garmin_suggested'. */
  garminSuggestedType?: string;
  avgHeartRate?: number;
  /** Highest heart rate of the whole activity. */
  maxHeartRate?: number;
  hrZones?: number[];
  paceMinPerKm?: number;
  cadence?: number;
  power?: number;
  /** Averages, when a device measured them. */
  dynamics?: RunDynamics;
  source: MetricSource;
}

export interface OutdoorMetric {
  durationMinutes: number;
  distanceKm?: number;
  elevationGainM?: number;
  elevationLossM?: number;
  environment?: TrainingEnvironment;
  modality?: ActivityModality;
  guidanceMode?: GuidanceMode;
  garminSuggestedType?: string;
  /**
   * The climb comes from the treadmill estimate (distance x incline) and not from GPS or an altimeter. A treadmill
   * does not change your altitude, so what a wearable reports there is not to be trusted. Never show it as measured.
   */
  estimatedElevation?: boolean;
  avgHeartRate?: number;
  /** Highest heart rate of the whole activity. */
  maxHeartRate?: number;
  cadence?: number;
  /** For example of a bike ride. */
  power?: number;
  /** Averages, when a device measured them. */
  dynamics?: RunDynamics;
  maxElevationM?: number;
  backpackWeightKg?: number;
  /** Walked with poles, which lowers the descent load in the leg index. */
  poles?: boolean;
  terrain?: string;
  weatherNotes?: string;
  technicalDifficulty?: string;
  /**
   * Only for a stair machine: its own count and vertical. Never add it to `elevationGainM`, because no GPS or
   * barometer measured it.
   */
  steps?: number;
  machineVerticalM?: number;
  source: MetricSource;
}

/**
 * The numbers typed in by hand before those of the watch replaced them, so "Terugzetten" can put them back. A key is
 * present only for a field the watch changed or added; `null` means there was no value, so putting back removes the
 * field.
 */
export type MeasuredField = 'durationMinutes' | 'distanceKm' | 'elevationGainM' | 'elevationLossM' | 'avgHeartRate' | 'maxHeartRate' | 'cadence' | 'estimatedElevation';

export interface ManualMeasured {
  /** ISO time at which the numbers of the watch took over. */
  at: string;
  values: Partial<Record<MeasuredField, number | boolean | null>>;
  /**
   * The block with the measured fields. `blockAdded`: the replacement made the block, so putting back removes it.
   * Absent on a strength log MacroFactor took over.
   */
  block?: 'cardioData' | 'outdoorData';
  blockAdded?: true;
  /** The source the block had before. */
  blockSource?: MetricSource;
  /** Milestones this replacement cleared: putting back removes exactly those. */
  clearedProgressIds?: string[];
  /**
   * A strength log made by hand that took over the numbers of MacroFactor. The duration is in
   * `values.durationMinutes`, the rest here. `null` means there was no value, so putting back removes the field.
   */
  strength?: ManualStrength;
}

export interface ManualStrength {
  /** The MacroFactor workout that took over: it is never offered again. */
  workoutId: string;
  strengthData?: ExerciseSetLog[] | null;
  strengthRir?: number | null;
  /** The log had no id and source of its own and got those of the workout; this is the source it had. */
  tied?: { source: MetricSource };
}

/**
 * The numbers a trim replaced, for example when the watch stayed on during the drive home. `original` holds exactly
 * the overwritten fields, so undoing gives the log back exactly. A trim never adds a field, so there is no mark for
 * an empty one.
 */
export type TrimField = 'distanceKm' | 'elevationGainM' | 'elevationLossM' | 'avgHeartRate' | 'maxHeartRate';

export interface SessionTrim {
  /** ISO time of the trim. */
  at: string;
  /** What was kept, in seconds on the clock of the activity (pauses included), and how long that clock ran in all. */
  startSec: number;
  endSec: number;
  totalSec: number;
  /** The block with the measured fields. */
  block: 'cardioData' | 'outdoorData';
  original: {
    /** `SessionLog.durationMinutes` before the trim. */
    durationMinutes: number;
    /** The duration of the block, only when it was another number. */
    blockDurationMinutes?: number;
    /** The profile that was replaced or dropped. Absent: the log had none. */
    detail?: ActivityDetail;
  } & Partial<Record<TrimField, number>>;
}

/**
 * Corrections at the source of a watch activity. `seen` is the fingerprint: the numbers the source gave last time, so
 * a change there differs from something the app did. `updated` keeps the numbers of the log from before the last
 * update, for undo. `offered` holds new numbers for a log you trimmed: they are never written over the trim, only
 * offered.
 */
export type SourceField = Exclude<MeasuredField, 'estimatedElevation'>;
export type SourceNumbers = Partial<Record<SourceField, number>>;

export interface SourceUpdate {
  /** ISO time of the update. */
  at: string;
  /** The block with the measured fields. */
  block: 'cardioData' | 'outdoorData';
  /**
   * The numbers before the update, only for replaced fields; `null` means there was no value, so putting back removes
   * the field.
   */
  previous: Partial<Record<SourceField, number | null>>;
  /** The duration of the block, only when it differed from that of the log. */
  blockDurationMinutes?: number;
}

export interface SourceSync {
  /** Empty counts as missing: the next round makes a new baseline. */
  seen: SourceNumbers;
  /**
   * The activity the fingerprint belongs to; another id means a new baseline. An older fingerprint lacks it and is
   * trusted.
   */
  externalId?: string;
  updated?: SourceUpdate;
  offered?: SourceNumbers;
}

/**
 * `wasGymProfileId` is the fingerprint: the correction holds only while `gymProfileId` of the log is still that.
 * Absent counts too: the gym was unknown.
 */
export interface GymCorrection {
  wasGymProfileId?: string;
  nowGymProfileId: string;
  /** ISO time of the correction. */
  at: string;
}

/**
 * "Dag wijzigen": the day and the time the log was made with. `completedDate` and `completedAt` of the log hold the
 * chosen day, and undo puts these back.
 */
export interface DayCorrection {
  /** ISO date. */
  wasDate: string;
  /** ISO date-time. */
  wasAt: string;
  /** ISO time of the correction. */
  at: string;
}

/**
 * The duration and the rating a log made by hand began with, before the owner corrected them. Only what was corrected
 * is here, and undo puts exactly that back.
 */
export interface ValueCorrection {
  wasDurationMinutes?: number;
  /** Only when the block of measured numbers held another duration than the log. */
  wasBlockMinutes?: number;
  /** Null when no rating was given. */
  wasRpe?: number | null;
  wasRpeAssumed?: true;
  /** ISO time of the correction. */
  at: string;
}

/**
 * `wasExerciseId` is the fingerprint: the correction holds only while `strengthData[entryIndex]` is still that
 * exercise, because MacroFactor can take over the sets later. Otherwise it is ignored and can still be undone.
 */
export interface ExerciseCorrection {
  /** The place in `strengthData`, from 0. At most one correction per place. */
  entryIndex: number;
  wasExerciseId: string;
  nowExerciseId: string;
  /** ISO time of the correction. */
  at: string;
}

/** The fastest `km` of a run, in minutes. */
export interface BestEffort {
  km: number;
  minutes: number;
  /**
   * The totals of the log it was read for. When the source corrects them, the best effort is ignored until it is read
   * again.
   */
  wholeKm?: number;
  wholeMinutes?: number;
  /**
   * The test counts with this stretch. Set at once when that changes no pace or the test is new, else only after your
   * Akkoord.
   */
  accepted?: boolean;
  /**
   * How it was read (EFFORT_VERSION). Absent: read before stops were told apart, so an unaccepted one is read once
   * more.
   */
  v?: number;
  /**
   * Stops inside the stretch, such as a traffic light, and their seconds, which `minutes` leaves out. Only when stops
   * are skipped (a setting).
   */
  stops?: number;
  stoppedSec?: number;
  /** Minutes of the reading this one replaced or may replace, so the text can name the change. */
  prevMinutes?: number;
}

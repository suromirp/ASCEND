// A week is not stored: which phase and week a Monday belongs to follows from `startDate` and `weekCount`
// (`resolveProgramWeek`). A stored week could drift from the calendar.

/** The wave in every phase is three weeks up and one light week. It stands here because utils/dates.ts needs it too. */
export const WAVE_LENGTH = 4;
export const PHASE_TAPER = 'phase_taper';

export interface Phase {
  id: string;
  /** For example "FOUNDATION". */
  name: string;
  order: number;
  weekCount: number;
  description?: string;
  /**
   * Only in a wave without a goal: its length and whether the last week is light. Absent: waves of four with a rest
   * week. Set again at every planning round.
   */
  wave?: { length: number; light: boolean };
  /**
   * For display only, never stored: neighbouring phases with the same shown name form one group. `weeks` is the
   * length of the group, `offset` the weeks before this phase.
   */
  group?: { weeks: number; offset: number };
  /** For display only, never stored: which name of a plan with a race is shown (engine/planning/phaseNames.ts). */
  racePhase?: 'basis' | 'calm' | 'aanloop' | 'blok' | 'afbouw';
}

export function phaseWaveLength(phase: Pick<Phase, 'wave'>): number {
  const n = phase.wave?.length;
  return typeof n === 'number' && Number.isInteger(n) && n >= 2 && n <= 8 ? n : WAVE_LENGTH;
}

export function isLightWeekOf(phase: Pick<Phase, 'id' | 'wave'>, weekInPhase: number): boolean {
  if (phase.id === PHASE_TAPER || phase.wave?.light === false) return false;
  const len = phaseWaveLength(phase);
  return ((weekInPhase - 1) % len) + 1 === len;
}

export interface Program {
  id: string;
  name: string;
  /** ISO date, Monday of program week 1. */
  startDate: string;
  phases: Phase[];
  /** Mondays (ISO) of rest weeks you train through: they count as a normal build week. */
  skippedRestWeeks?: string[];
  /**
   * Mondays (ISO) of weeks that repeat the load of the week before. The rest of that wave runs one step behind; the
   * rest week and later waves stay on the calendar.
   */
  repeatedWeeks?: string[];
  /**
   * After a change in the middle of a week the days before `until` keep how the week stood, so a done or past
   * training never changes.
   */
  heldWeekDays?: HeldWeekDays[];
  /** Backpack target in kg, copied from the main goal by `syncProgramHorizon`. Absent means the default with a tent. */
  packTargetKg?: number;
  /**
   * The next running race of a 'top' or 'voortop' goal, copied by `syncProgramHorizon`. Until then the long run grows
   * every `stepWeeks` weeks instead of once per wave. Absent means the usual build-up.
   */
  runBuild?: {
    raceDate: string; stepWeeks: number; peakMinutes: number;
    /**
     * Per choice of "Groei van de lange loop". Absent: 10% a step, an alternating peak and a cap of 110% of your
     * longest run in 30 days.
     */
    stepPercent?: number; alternatePeak?: boolean; spikeLimit?: number;
    /** "Heel rustig": only the taper before the race, no gradual growth. */
    taperOnly?: boolean;
    /** The most minutes of the long run between those days, with your Akkoord on engine/running/calmGoalDays.ts. */
    longCap?: { minutes: number; after?: string; until: string };
    /**
     * Every race ahead the long run tapers for, with your Akkoord on engine/running/raceBuildUp.ts. `raceDate` is then
     * the longest of them, so a shorter race on the way does not end the build-up. Absent: only `raceDate`.
     */
    races?: { date: string; peakMinutes: number; easeDays: number; share: number; minutes: number }[];
  };
  /**
   * The days of your treks, copied by `syncProgramHorizon`. Nothing stands on them, and when a trek moves the days it
   * had fill up again. Those behind you stay, because the long training of a beginner grows from the weeks around them.
   */
  trekDays?: string[];
  /**
   * The day of the main goal, where the plan ends, copied by `syncProgramHorizon`. The days from there on had no
   * rows, so when the goal moves to a later day the rest of that week fills up. Absent: a plan that rolls, or one
   * from before this field.
   */
  planEnd?: string;
  /**
   * Your longest run in minutes when the plan began (`from`, a Monday), from your answer at the start
   * (engine/running/ownRunStart.ts). Absent: the runs start where the plan starts.
   */
  ownRun?: { from: string; longest: number };
  /** The Monday the plan began when you said that an hour of running is no trouble. It changes nothing in the plan, but a run of long ago is then no limit. */
  hourRunFrom?: string;
  /**
   * The weekends of two hiking days grow in small steps from the hikes before them (engine/planning/weekendHikes.ts).
   * `longest` is your longest logged hike in minutes when you agreed (`from`, a Monday), 0 without one. Absent: a plan
   * from before that keeps its own weekends.
   */
  weekendStep?: { from: string; longest: number };
  /**
   * What the route of your trek asks of the hikes, copied by `syncProgramHorizon` with your Akkoord
   * (AppSettings.trekRoute). Absent: the hikes as written, whatever the route is.
   */
  trekDay?: TrekDay;
  /**
   * The day before your main trek, when a hike or a long run becomes a short walk, copied by `syncProgramHorizon` with
   * your Akkoord (AppSettings.walkBeforeMain). Absent: the training of that day stays.
   */
  walkBefore?: string;
  /** The day of your main goal, with your Akkoord on engine/running/calmGoalDays.ts: the days before it are calm. */
  calmBefore?: string;
  /**
   * The direction the plan follows when you have no goal, copied from the settings by `syncProgramHorizon` at every
   * round.
   */
  direction?: ProgramDirection;
}

export interface TrekDay {
  /** The longest hike the plan grows to, in minutes. */
  minutes: number;
  /** The most metres up, and as many down. Absent when the goal does not say. */
  metres?: number;
  /** The most days in a row. With one there is no weekend of two hiking days. */
  days: number;
}

export type ProgramDirectionId = 'maintain' | 'improve' | 'stronger' | 'easy';

export interface ProgramDirection {
  id: ProgramDirectionId;
  /**
   * Factor per week of the wave: the week budget divided by what the week pattern normally counts. The length of
   * every endurance training is multiplied by it.
   */
  factors?: number[];
}

/** How `week` (a Monday) stood before a change in the middle of it, for the days before `until`. */
export interface HeldWeekDays {
  week: string;
  until: string;
  restSkipped?: true;
  repeated?: true;
}

export interface ResolvedProgramPosition {
  phase: Phase;
  phaseIndex: number;
  /** Counts from 1. */
  weekInPhase: number;
  /** Counts from 1. */
  weekInProgram: number;
  totalWeeksInProgram: number;
  /** You train through the rest week of this wave. */
  restSkipped?: true;
  /**
   * This week has the load of the week before: it repeats it (`repeated`) or follows a repeat in the same wave.
   * `weekInPhase` and `weekInProgram` stay those of the calendar; the build-up reads them through `loadWeekInPhase`
   * and `loadWeekInProgram`.
   */
  loadShift?: 1;
  repeated?: true;
}

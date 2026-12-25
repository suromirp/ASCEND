import type { TerrainContext } from './goals';

// A period you are away or free: a fact about your calendar, kept with the settings. The planning follows it only
// through a proposal.

/**
 * free_days: you have extra time, nothing is taken out.
 * - no_training: a holiday without training.
 * - trek: walking days with a backpack; the day before and after stay light.
 * - no_gym: you can run but have no gym. Runs get shorter and easier, a gym session becomes a short one with your own
 * weight or goes.
 */
export type LeaveKind = 'free_days' | 'no_training' | 'trek' | 'no_gym';

/** Absent or damaged choices read as the advice (`resolveNoGym`). */
export interface NoGymDetails {
  /** 'light': two runs a week (the advice). 'normal': what was planned, without the gym. */
  amount: 'light' | 'normal';
  /** 'bodyweight': a gym session becomes a short one with your own weight (the advice). 'drop': it goes. */
  strength: 'bodyweight' | 'drop';
  /** Hills nearby. It only changes the words, not the plan. */
  hills: boolean;
}

export interface LeavePeriod {
  id: string;
  kind: LeaveKind;
  /** ISO date, first day. */
  startDate: string;
  /** ISO date, last day (inclusive). */
  endDate: string;
  note?: string;
  /** Only when the period is a trek of your own. */
  trek?: TrekDetails;
  /** Only on a period without a gym. */
  noGym?: NoGymDetails;
}

/**
 * Written on a planned session a period changed, so that removing the period can put it back. `from` is the day the
 * session was on, or was placed for.
 * - placed: the planning put it on the period.
 * - moved: it moved off the period.
 * - dropped: it was let go.
 */
export interface PlannedLeaveMark {
  periodId: string;
  role: 'placed' | 'moved' | 'dropped';
  from?: string;
  /** A heavy leg day the trek made short. Only such a day gets its full length back when the trek goes. */
  shortened?: boolean;
}

/**
 * A trek you set up yourself. Trek and period are one record, so changing one changes the other, always through a
 * proposal. 'training' has no taper; 'goal' ("Doel, ik wil fris zijn") gets extra light days before it.
 */
export type TrekImportance = 'training' | 'goal';
export type TrekTerrain = Extract<TerrainContext, 'flat_trail' | 'uneven_trail' | 'mountain' | 'snow'>;

export interface TrekDetails {
  name: string;
  terrain: TrekTerrain;
  packKg?: number;
  /** Highest point in metres, for the mountain weather at that height. Only for mountain or snow. */
  highestM?: number;
  /**
   * A place for the mountain weather, so the card does not depend on where you are. Coordinates are rounded to two
   * decimals.
   */
  place?: { name: string; lat: number; lon: number };
  /** With tent and sleeping bag. */
  tent: boolean;
  importance: TrekImportance;
}

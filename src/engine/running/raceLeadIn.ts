// The lead-in before the race block: a wave of four weeks, two threshold, one hills, one light, with one
// quality session a week. Proposed only, never silent; goal time stays, paces come from the test run.
// The register (AppSettings.raceLeadIn) holds what you accepted; it lives in this module so the planning
// round, the preview and the opening see the same (state/planningSync.ts sets it). Pure.

import type { RaceBlock } from './raceBlock';
import type { TrainingGoal } from '../../models/goals';
import type { SessionTemplate } from '../../models/training';
import { effectivePriority, goalDetailsOf } from '../goals/goalLabels';
import { daysBetween, mondayOfWeek } from '../../utils/dates';
import { templateSport } from '../history/sports';

// A wave of four weeks: two threshold, one hills, one light.
const LEAD_IN_WAVE_WEEKS = 4;
/** From three runs a week: with two, the floor or a third easy run gives more than hard work. */
export const RACE_LEAD_IN_MIN_RUNS = 3;

export type RaceLeadInMode = 'drempel' | 'plan';
/** Advice for a race with a goal time as the steering goal: threshold and hills. */
export function resolveRaceLeadInMode(raw: unknown): RaceLeadInMode {
  return raw === 'plan' ? 'plan' : 'drempel';
}

export interface RaceLeadIn {
  goalId: string;
  /** The race date you accepted: when it moves, the register lapses. */
  raceDate: string;
  /** The Monday the lead-in starts. */
  from: string;
  /** 'drempel' is only the weeks before the block; 'opbouw' is the whole preparation (racePrep.ts). */
  choice: 'drempel' | 'opbouw';
  /** The distance you accepted it for, only with 'opbouw'. */
  km?: number;
  /** The Monday from which the rules of steadyRuns.ts hold too, with your Akkoord: only with 'opbouw'. A new preparation has
   * them from its first week, one from before never from exactly that week. */
  steady?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isMonday = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso && d.getUTCDay() === 1;
};

export function parseRaceLeadIn(raw: unknown): RaceLeadIn | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.goalId !== 'string' || r.goalId === '' || (r.choice !== 'drempel' && r.choice !== 'opbouw')) return undefined;
  if (typeof r.raceDate !== 'string' || !DATE.test(r.raceDate) || typeof r.from !== 'string' || !DATE.test(r.from) || !isMonday(r.from)) return undefined;
  const km = r.choice === 'opbouw' && typeof r.km === 'number' && Number.isFinite(r.km) && r.km > 0 ? { km: r.km } : {};
  return { goalId: r.goalId, raceDate: r.raceDate, from: r.from, choice: r.choice, ...km, ...(r.choice === 'opbouw' && typeof r.steady === 'string' && DATE.test(r.steady) && isMonday(r.steady) ? { steady: r.steady } : {}) };
}

// The register as stored, or as a proposal would set it.
let current: RaceLeadIn | undefined;
export function setRaceLeadIn(raw: unknown): void {
  current = parseRaceLeadIn(raw);
}
export function currentRaceLeadIn(): RaceLeadIn | undefined {
  return current;
}

/** The register as a proposal would set it, only while `fn` runs. */
export function withRaceLeadIn<T>(entry: RaceLeadIn, fn: () => T): T {
  const saved = current;
  current = entry;
  try {
    return fn();
  } finally {
    current = saved;
  }
}

export type LeadInKind = 'drempel' | 'heuvels' | 'licht';
const KIND_BY_POSITION: readonly LeadInKind[] = ['drempel', 'drempel', 'heuvels', 'licht'];

/** Only for weeks from `from` to the block, and only when the register matches this goal and race date. */
export function leadInKindOn(date: string, blocks: readonly Pick<RaceBlock, 'goalId' | 'raceDate' | 'blockStart' | 'priority'>[], leadIn: RaceLeadIn | undefined = current): LeadInKind | undefined {
  if (leadIn?.choice !== 'drempel') return undefined;
  const block = blocks.find((b) => b.goalId === leadIn.goalId && b.raceDate === leadIn.raceDate && b.priority !== 'verkenning');
  const week = mondayOfWeek(date);
  if (!block || week < leadIn.from || week >= block.blockStart) return undefined;
  return leadInWaveOn(week, leadIn);
}

/** The place of a week in the wave, counted from the Monday the lead-in starts. */
export function leadInWaveOn(monday: string, leadIn: Pick<RaceLeadIn, 'from'>): LeadInKind {
  return KIND_BY_POSITION[Math.round(daysBetween(leadIn.from, monday) / 7) % LEAD_IN_WAVE_WEEKS];
}

/** A run: not strength, not recovery. */
export function isRunTemplate(t: SessionTemplate | undefined): boolean {
  return !!t && t.type !== 'strength' && t.type !== 'recovery' && templateSport(t) === 'running';
}

/** The register as the plan follows it: the whole preparation only while the goal still has the date and distance you
 * accepted. The days after the race follow it too, so a goal that is closed still counts. */
export function acceptedLeadIn(raw: unknown, goals: readonly TrainingGoal[], today: string): RaceLeadIn | undefined {
  const entry = parseRaceLeadIn(raw);
  if (entry?.choice !== 'opbouw') return entry;
  const goal = goals.find((g) => g.id === entry.goalId);
  if (!goal || goal.targetDate !== entry.raceDate || goalDetailsOf(goal).distanceKm !== entry.km) return undefined;
  // Before the race it needs its block, so not a goal you closed or only explore.
  if (entry.raceDate > today) return goal.status === 'active' && effectivePriority(goal, undefined) !== 'verkenning' ? entry : undefined;
  return goal.status === 'archived' ? undefined : entry;
}

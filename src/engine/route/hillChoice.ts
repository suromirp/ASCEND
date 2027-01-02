// The two routes over the hill you start at, as two tiles, and how far the climb of the training fits here. Pure.

import type { HillKind, RouteProposal, RouteTarget } from '../../models/route';
import { MIN_ASCENT_TARGET_M, type RoutePlans } from './planner/planInput';
import { twoHillRoutes } from './planner/hillRoute';
import { askedRunMinutes } from './planner/runTime';

const HILL_KINDS: readonly HillKind[] = ['varied', 'steepest'];

/** The kind you took last time, read from the settings; varied is the advice. */
export const resolveHillKind = (raw: unknown): HillKind => (raw === 'steepest' ? 'steepest' : 'varied');

export interface HillChoiceRow {
  kind: HillKind;
  times: number;
  ascentM: number;
  picked: boolean;
}

const tens = (m: number) => Math.round(m / 10) * 10;

export function hillChoiceRows(plans: Pick<RoutePlans, 'hill'> | undefined, picked: HillKind): HillChoiceRow[] {
  const hill = plans?.hill;
  if (!hill || !twoHillRoutes(hill)) return [];
  return HILL_KINDS.map((kind) => ({ kind, times: hill[kind].repeats ?? 1, ascentM: tens(hill[kind].ascentM), picked: kind === picked }));
}

/** The climb of this route, the most that fits here in the time, and what the training asks: only when that does not fit. */
export function hillLimit(p: Pick<RouteProposal, 'ascentM' | 'hill'>, target: RouteTarget): { now: number; most: number; asked: number; minutes: number } | undefined {
  const minutes = askedRunMinutes(target);
  // After Korter or Langer the time is your own, and the training is no measure of it.
  if (p.hill?.most === undefined || minutes === undefined || target.run?.moved || target.ascentM < MIN_ASCENT_TARGET_M) return undefined;
  const [now, most, asked] = [tens(p.ascentM), tens(p.hill.most), tens(target.ascentM)];
  return most < asked ? { now, most, asked, minutes } : undefined;
}

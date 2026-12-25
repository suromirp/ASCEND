import type { SetLog } from '../../../../models/sessionMeasures';
import { r2 } from '../../../../utils/round';
import type { SessionInput } from './sessionAnalysis';

/**
 * A training in other numbers, for reading only. What Forge asked scales along, so that a ticked set stays comparable
 * with its goal.
 */
export function scaledSession<S extends SessionInput>(s: S, f: number): S {
  if (Math.abs(f - 1) < 1e-9) return s;
  const kg = (w: number | undefined) => (w === undefined ? undefined : r2(w * f));
  const sets: SetLog[] = s.sets.map((x) => ({
    ...x,
    ...(x.weightKg !== undefined ? { weightKg: kg(x.weightKg) } : {}),
    ...(x.weightKgAsked !== undefined ? { weightKgAsked: kg(x.weightKgAsked) } : {}),
    ...(x.forgeKg !== undefined ? { forgeKg: kg(x.forgeKg) } : {}),
  }));
  return { ...s, sets };
}

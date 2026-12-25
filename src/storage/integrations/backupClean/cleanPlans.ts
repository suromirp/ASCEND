// Checks what of the backup is one record and not a list: the choices of a trek, the agreement with home and the
// training setup. The sanitizers in engine/route/routePlan.ts leave out what they cannot read; these say how much.

import { DEFAULT_GOAL_ENGINE_CONFIG } from '../../../models/goalEngineConfig';
import { sanitizeRoutePlan, sanitizeSoloPlan } from '../../../engine/route/routePlan';
import { isRecord } from '../../../utils/guards';

const wrongFlag = (v: unknown) => v != null && typeof v !== 'boolean';

/** A stage this version does not know is no fault: another version can have other stages. */
export function routePlanFaults(raw: unknown): number {
  if (!isRecord(raw) || !isRecord(raw.choices)) return 0;
  const read = sanitizeRoutePlan(raw)?.choices ?? {};
  return Object.entries(raw.choices).filter(([id, v]) => !isRecord(v) || wrongFlag(v.mergeWithNext) || wrongFlag(v.restAfter) || (v.sleep != null && typeof v.sleep !== 'string') || (id in read && v.sleep != null && read[id].sleep === undefined)).length;
}

export function soloPlanFaults(raw: unknown): number {
  const read = sanitizeSoloPlan(raw);
  if (!read || !isRecord(raw)) return 0;
  const texts = ['who', 'checkInTime', 'ifMissing', 'satellite', 'satelliteNote', 'gear', 'updatedAt'] as const;
  // A text that is cut at its length is read; one that comes out empty is not.
  const lost = texts.filter((key) => raw[key] != null && raw[key] !== '' && read[key] === '').length;
  if (raw.ownRoutes == null) return lost;
  if (!isRecord(raw.ownRoutes)) return lost + 1;
  return lost + Object.values(raw.ownRoutes).filter((v) => typeof v !== 'string').length;
}

/** The same kinds of values as the setup every phone starts with, at every depth. */
function sameKinds(raw: unknown, start: unknown): boolean {
  if (raw === undefined) return true;
  if (Array.isArray(start)) return Array.isArray(raw) && (typeof start[0] !== 'string' || raw.every((v) => typeof v === 'string'));
  if (isRecord(start)) return isRecord(raw) && Object.keys(start).every((key) => sameKinds(raw[key], start[key]));
  return typeof raw === typeof start;
}

export const isGoalEngineConfig = (raw: unknown): raw is Record<string, unknown> => isRecord(raw) && sameKinds(raw, DEFAULT_GOAL_ENGINE_CONFIG);

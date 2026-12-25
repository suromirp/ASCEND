import { FORGE_EVENT_KINDS, type ForgeEvent, type ForgeSetState } from '../../../../models/forgeLog';
import { FORGE_LOG_MAX } from './forgeLogEvents';

const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

function cleanState(raw: unknown): ForgeSetState | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: ForgeSetState = {
    ...(isNum(r.kg, -500, 500) ? { kg: r.kg } : {}),
    ...(isNum(r.reps, 0, 100) ? { reps: r.reps } : {}),
    ...(isNum(r.rir, 0, 10) ? { rir: r.rir } : {}),
  };
  return Object.keys(out).length > 0 ? out : undefined;
}

function cleanEvent(raw: unknown): ForgeEvent | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const kind = FORGE_EVENT_KINDS.find((k) => k === r.kind);
  if (!kind || !isText(r.id, 60) || !isNum(r.at, 0, 8.64e15) || !isText(r.exerciseId, 60) || !isText(r.exercise, 120) || !isText(r.rowId, 80)) return undefined;
  const from = cleanState(r.from);
  const to = cleanState(r.to);
  return {
    id: r.id, at: r.at, exerciseId: r.exerciseId, exercise: r.exercise, rowId: r.rowId,
    set: typeof r.set === 'string' && r.set.length <= 12 ? r.set : '',
    kind,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(isText(r.fact, 200) ? { fact: r.fact } : {}),
    ...(isText(r.via, 12) ? { via: r.via } : {}),
  };
}

/**
 * For data from a file or a draft: keeps only whole events, sorted by time, at most `FORGE_LOG_MAX` of them.
 * Undefined when nothing is left.
 */
export function cleanForgeLog(raw: unknown): ForgeEvent[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const list = raw
    .map(cleanEvent)
    .filter((e): e is ForgeEvent => !!e && !seen.has(e.id) && !!seen.add(e.id))
    .sort((a, b) => a.at - b.at)
    .slice(-FORGE_LOG_MAX);
  return list.length > 0 ? list : undefined;
}

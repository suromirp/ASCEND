import { MUSCLE_GROUPS, type MuscleGroup } from '../../../../models/exercise';

/** An ISO moment as the app writes it, otherwise undefined. */
export const isoMoment = (v: unknown): string | undefined => (typeof v === 'string' && v.length <= 40 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) && Number.isFinite(Date.parse(v)) ? v : undefined);

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
// A real calendar day: a day that February does not have falls away.
export function isRealDay(v: unknown): v is string {
  if (typeof v !== 'string' || !DAY_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
export const isMuscle = (v: unknown): v is MuscleGroup => typeof v === 'string' && (MUSCLE_GROUPS as readonly string[]).includes(v);

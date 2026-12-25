import { isRecord, isNum } from '../../../../utils/guards';

export type RangeUnit = 'kg' | 'lb';

/** `startKg`, `endKg` and `stepKg` are in `unit` (absent = kg); the names stay as they were stored first. */
export interface WeightRange {
  startKg: number;
  endKg: number;
  stepKg: number;
  unit?: RangeUnit;
  removedKg?: number[];
}

export const RANGE_LIMITS = { minKg: 0.25, maxKg: 500, maxCount: 200, maxRanges: 5 };
const KG_PER_LB = 0.45359237;
const r2n = (n: number) => Math.round(n * 100) / 100;
const r1n = (n: number) => Math.round(n * 10) / 10;

/**
 * Start, end and step as a list in kg, up to the highest weight not above the end. In kg rounded to 0.01 against
 * floating point errors; in pounds it counts exactly in pounds and only then goes to kg, to 0.1 kg. Empty for an
 * invalid range.
 */
export function weightsFromRange(start: number, end: number, step: number, unit: RangeUnit = 'kg'): number[] {
  // The same rounding as when it is stored (cleanWeightRange), so what you see is what is kept.
  [start, end, step] = [r2n(start), r2n(end), r2n(step)];
  if (rangeProblem(start, end, step, unit)) return [];
  const out = new Set<number>();
  // A hard limit: an odd step can never keep the loop running.
  for (let i = 0; i < RANGE_LIMITS.maxCount; i++) {
    const w = r2n(start + i * step);
    if (w > end + 1e-9) break;
    out.add(unit === 'lb' ? r1n(w * KG_PER_LB) : w);
  }
  return [...out];
}

/** Why this range is not possible, or undefined. */
export function rangeProblem(start: number, end: number, step: number, unit: RangeUnit = 'kg'): string | undefined {
  const { minKg, maxKg, maxCount } = RANGE_LIMITS;
  const f = unit === 'lb' ? KG_PER_LB : 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(step)) return 'Vul begin, eind en stap in.';
  [start, end, step] = [r2n(start), r2n(end), r2n(step)];
  if (step < 0.01) return 'De stap is minstens 0,01.';
  if (start * f < minKg || end * f > maxKg) return `Een gewicht ligt tussen ${String(minKg).replace('.', ',')} en ${maxKg} kg.`;
  if (end < start) return 'Het eind ligt onder het begin.';
  if (Math.floor((end - start) / step + 1e-9) + 1 > maxCount) return `Hoogstens ${maxCount} gewichten.`;
  return undefined;
}

/**
 * A block in kg that does not end on its step, but does in pounds: 4.5 to 113 per 7 kg is 10 to 250 lb per 15. A
 * start on a whole pound, a common step of 5, 10 or 15 lb (up to 8% off), and an end a whole number of steps further
 * (up to 0.6 kg off, because it is often typed rounded). Otherwise undefined.
 */
export function poundRangeFor(startKg: number, endKg: number, stepKg: number): { start: number; end: number; step: number } | undefined {
  if (rangeProblem(startKg, endKg, stepKg)) return undefined;
  const all = weightsFromRange(startKg, endKg, stepKg);
  if (all[all.length - 1] === endKg) return undefined;
  const startLb = Math.round(startKg / KG_PER_LB);
  if (startLb < 1 || Math.abs(startLb * KG_PER_LB - startKg) > 0.1) return undefined;
  const step = [5, 10, 15].map((lb) => ({ lb, off: Math.abs(stepKg - lb * KG_PER_LB) / (lb * KG_PER_LB) })).filter((c) => c.off <= 0.08).sort((a, b) => a.off - b.off)[0]?.lb;
  if (!step) return undefined;
  const n = Math.round((endKg / KG_PER_LB - startLb) / step);
  const endLb = startLb + n * step;
  if (n < 1 || Math.abs(endLb * KG_PER_LB - endKg) > 0.6) return undefined;
  return { start: startLb, end: endLb, step };
}

function cleanWeightRange(raw: unknown): WeightRange | undefined {
  if (!isRecord(raw)) return undefined;
  const { startKg, endKg, stepKg } = raw;
  if (!isNum(startKg) || !isNum(endKg) || !isNum(stepKg)) return undefined;
  const unit: RangeUnit = raw.unit === 'lb' ? 'lb' : 'kg';
  const range = { startKg: r2n(startKg), endKg: r2n(endKg), stepKg: r2n(stepKg) };
  if (rangeProblem(range.startKg, range.endKg, range.stepKg, unit)) return undefined;
  const removed = Array.isArray(raw.removedKg) ? [...new Set(raw.removedKg.filter(isNum).map(r2n))].sort((a, b) => a - b).slice(0, RANGE_LIMITS.maxCount) : [];
  return { ...range, ...(unit === 'lb' ? { unit } : {}), ...(removed.length > 0 ? { removedKg: removed } : {}) };
}

export function cleanWeightRanges(raw: unknown): WeightRange[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw.map(cleanWeightRange).filter((r): r is WeightRange => !!r).slice(0, RANGE_LIMITS.maxRanges);
  return list.length > 0 ? list : undefined;
}

/** The stands of a machine: ascending, without doubles, at most 40, each between 0.25 and 500 kg. */
export interface LearnedWeightList {
  kg: number[];
  only?: boolean;
}

export const LEARNED_WEIGHT_LIMITS = { minKg: 0.25, maxKg: 500, maxCount: 40, maxExercises: 100 };

/**
 * The stands as they may be stored, or undefined when it is rubbish. An empty list stays a list: that is a machine
 * that was already read in. Of more than 40 the lightest 40 stay.
 */
export function cleanLearnedWeights(raw: unknown): LearnedWeightList | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.kg)) return undefined;
  const { minKg, maxKg, maxCount } = LEARNED_WEIGHT_LIMITS;
  const kg = [...new Set(raw.kg.filter((n): n is number => isNum(n) && n >= minKg && n <= maxKg).map(r2n))].sort((a, b) => a - b).slice(0, maxCount);
  // A list that was not empty and falls away completely is damaged: no silent empty list, so the machine is read in
  // again.
  if (kg.length === 0 && raw.kg.length > 0) return undefined;
  return { kg, ...(raw.only === true ? { only: true } : {}) };
}

/** "1,25; 2,5; 5" or "20 15" to numbers: the way people type a list. */
export function parseWeightList(text: string): number[] {
  return text
    .split(/[;\s]+/)
    .map((t) => t.trim().replace(',', '.'))
    .filter((t) => t !== '')
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0);
}

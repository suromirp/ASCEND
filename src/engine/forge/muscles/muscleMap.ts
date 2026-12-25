// Which areas of the figure light up for an exercise and how the figure is cut. Drawing is in MuscleFigure.tsx.

import { MUSCLE_REGIONS, MUSCLE_SIDE, type MuscleSide } from '../../../data/muscleRegions';
import { MUSCLE_LABEL, type Exercise, type MuscleGroup } from '../../../models/exercise';

type MuscleLevel = 'primary' | 'secondary' | 'light';

export interface MuscleMark {
  group: MuscleGroup;
  level: MuscleLevel;
  side: MuscleSide;
}

type Muscles = Pick<Exercise, 'primary' | 'secondary' | 'light'>;

/**
 * Main muscles first, then the helpers, from the same lists as the weight (weightOf). A muscle in both lists counts
 * as a main muscle. Light helpers show only when there is nothing else, as with balance exercises, so the figure
 * stays quiet.
 */
export function muscleMarks(exercise: Muscles): MuscleMark[] {
  const marks: MuscleMark[] = [];
  const seen = new Set<MuscleGroup>();
  const fallback = exercise.primary.length === 0 && exercise.secondary.length === 0 ? (exercise.light ?? []) : [];
  for (const [list, level] of [[exercise.primary, 'primary'], [exercise.secondary, 'secondary'], [fallback, 'light']] as const) {
    for (const group of list) {
      if (seen.has(group)) continue;
      seen.add(group);
      marks.push({ group, level, side: MUSCLE_SIDE[group] });
    }
  }
  return marks;
}

/** The sides where something lights up: front and back beside each other when the muscles are on both. */
export function sidesOf(marks: MuscleMark[]): MuscleSide[] {
  return (['front', 'back'] as const).filter((side) => marks.some((m) => m.side === side));
}

/** The side with the most main muscles, which count double; the front when equal. For the small map. */
export function mainSide(marks: MuscleMark[]): MuscleSide {
  let front = 0;
  let back = 0;
  for (const m of marks) {
    const weight = m.level === 'primary' ? 2 : 1;
    if (m.side === 'front') front += weight;
    else back += weight;
  }
  return back > front ? 'back' : 'front';
}

/** The names as a sentence: "Quadriceps, bilspieren". */
export function muscleNames(groups: MuscleGroup[]): string {
  return groups.map((g, i) => (i === 0 ? MUSCLE_LABEL[g] : MUSCLE_LABEL[g].toLowerCase())).join(', ');
}

export interface Bounds {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * The bounds of a path of absolute M, C and Z commands, from all its points. The control points reach a little
 * further than the curve itself, which does no harm for a cut.
 */
export function pathBounds(d: string): Bounds {
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    x1 = Math.min(x1, nums[i]);
    x2 = Math.max(x2, nums[i]);
    y1 = Math.min(y1, nums[i + 1]);
    y2 = Math.max(y2, nums[i + 1]);
  }
  return { x1, y1, x2, y2 };
}

export function regionPath(group: MuscleGroup, side: MuscleSide): string | undefined {
  return MUSCLE_REGIONS[side][group];
}

export interface CropOptions {
  square?: boolean;
  minW?: number;
  minH?: number;
  margin?: number;
}

const FIGURE_MID = 100;
const FIGURE_H = 440;

/**
 * The cut of the figure around these muscles: [x, y, width, height]. One cut for both sides, symmetric around the
 * middle line, so front and back have the same scale.
 */
export function cropFor(marks: MuscleMark[], { square = false, minW = 96, minH = 84, margin = 12 }: CropOptions = {}): [number, number, number, number] {
  let x1 = 2 * FIGURE_MID;
  let y1 = FIGURE_H;
  let x2 = 0;
  let y2 = 0;
  for (const m of marks) {
    const d = regionPath(m.group, m.side);
    if (!d) continue;
    const b = pathBounds(d);
    x1 = Math.min(x1, b.x1);
    x2 = Math.max(x2, b.x2);
    y1 = Math.min(y1, b.y1);
    y2 = Math.max(y2, b.y2);
  }
  if (x2 <= x1) return [0, 0, 2 * FIGURE_MID, FIGURE_H];
  const half = Math.max(FIGURE_MID - x1, x2 - FIGURE_MID) + margin;
  let w = Math.max(2 * half, minW);
  let h = Math.max(y2 - y1 + 2 * margin, minH);
  if (square) {
    const s = Math.max(w, h);
    w = s;
    h = s;
  }
  const cy = (y1 + y2) / 2;
  const y = Math.max(-4, Math.min(cy - h / 2, FIGURE_H - h + 4));
  return [FIGURE_MID - w / 2, y, w, h];
}

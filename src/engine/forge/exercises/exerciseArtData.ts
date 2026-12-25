import { exerciseArt } from '../../../data/exerciseArt';
import { exerciseById } from '../../../data/exercises';
import { matchExercise } from './exerciseMatch';

export interface ExerciseDrawing {
  viewBox: [number, number, number, number];
  frames: [string, string, string];
}

/**
 * Reads a drawing file from public/exercise-art. Anything that is not right means no drawing, never an empty or
 * broken picture.
 */
export function parseDrawing(raw: unknown): ExerciseDrawing | null {
  if (!raw || typeof raw !== 'object') return null;
  const { v, d } = raw as { v?: unknown; d?: unknown };
  if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [, , w, h] = v as number[];
  // A drawing fits in a square of 512, with some margin.
  if (w < 40 || h < 40 || w > 560 || h > 560) return null;
  if (!Array.isArray(d) || d.length !== 3) return null;
  if (!d.every((p) => typeof p === 'string' && p.length > 40 && /^[Mm]/.test(p) && /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s-]+$/.test(p))) return null;
  return { viewBox: v as [number, number, number, number], frames: d as [string, string, string] };
}

// Raise this when a file in public/exercise-art changes, or the service worker keeps serving the old one.
export const DRAWING_VERSION = 1;

export const drawingUrl = (base: string, slug: string) => `${base.replace(/\/?$/, '/')}exercise-art/${slug}.json?v=${DRAWING_VERSION}`;

// The frames in the order of the movement: start, middle, end. An order that is not a ranking of 0, 1 and 2 leaves
// the order of the file.
export function isArtOrder(order: readonly number[]): boolean {
  return order.length === 3 && [0, 1, 2].every((i) => order.includes(i));
}

export function orderedDrawing(drawing: ExerciseDrawing, order: readonly number[]): ExerciseDrawing {
  if (!isArtOrder(order)) return drawing;
  const [a, b, c] = order;
  return { viewBox: drawing.viewBox, frames: [drawing.frames[a], drawing.frames[b], drawing.frames[c]] };
}

// While waiting an empty frame shows; without a drawing, or when loading is slow, the muscle map. A drawing that
// comes later still wins.
export type ArtPhase = 'drawing' | 'waiting' | 'none';
export const SLOW_LOAD_MS = 1500;
export function artPhase(wantsDrawing: boolean, drawing: ExerciseDrawing | null | undefined, slow: boolean): ArtPhase {
  if (!wantsDrawing) return 'none';
  if (drawing) return 'drawing';
  if (drawing === undefined && !slow) return 'waiting';
  return 'none';
}

export function artSlugsForNames(names: string[]): string[] {
  const slugs: string[] = [];
  for (const name of names) {
    const id = matchExercise(name);
    const link = id ? exerciseArt(id) : undefined;
    if (link && !slugs.includes(link.slug)) slugs.push(link.slug);
  }
  return slugs;
}

export function artSlugForId(id: string): string | undefined {
  return exerciseById(id) ? exerciseArt(id)?.slug : undefined;
}

const CUE_LABELS = ['Doen', 'Let op', 'Vaak fout'] as const;
type CueLabel = (typeof CUE_LABELS)[number];

export interface Cue {
  label: CueLabel | null;
  text: string;
}

/**
 * "Doen: stang op je bovenrug." becomes the label "Doen" and the text "Stang op je bovenrug."; a line without a known
 * label stays as it is.
 */
export function splitCues(cues: string[]): Cue[] {
  return cues.map((line) => {
    for (const label of CUE_LABELS) {
      if (line.startsWith(`${label}:`)) {
        const text = line.slice(label.length + 1).trim();
        return { label, text: text.charAt(0).toUpperCase() + text.slice(1) };
      }
    }
    return { label: null, text: line };
  });
}

import { artOrder } from '../data/exerciseArt';
import { drawingUrl, orderedDrawing, parseDrawing, type ExerciseDrawing } from '../engine/forge/exercises/exerciseArtData';

// Loads each drawing once per session. The service worker keeps the files (cache "exercise-art" in vite.config.ts);
// this memory only avoids a second fetch. Every request ends within a time limit, with a drawing or null.

const LOAD_LIMIT_MS = 8000;
const cache = new Map<string, Promise<ExerciseDrawing | null>>();
const ready = new Map<string, ExerciseDrawing>();

// For who wants to know that a drawing arrived without fetching it.
const listeners = new Set<(slug: string) => void>();
export function onDrawingReady(listener: (slug: string) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
function markReady(slug: string, drawing: ExerciseDrawing) {
  if (ready.has(slug)) return;
  ready.set(slug, drawing);
  listeners.forEach((l) => l(slug));
}

export function loadedDrawing(slug: string): ExerciseDrawing | undefined {
  return ready.get(slug);
}

export function loadDrawing(slug: string): Promise<ExerciseDrawing | null> {
  const hit = cache.get(slug);
  if (hit) return hit;
  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LOAD_LIMIT_MS);
    try {
      const response = await fetch(drawingUrl(import.meta.env.BASE_URL, slug), { signal: controller.signal });
      if (!response.ok) return null;
      const parsed = parseDrawing(await response.json());
      const drawing = parsed && orderedDrawing(parsed, artOrder(slug));
      if (drawing) markReady(slug, drawing);
      return drawing;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  })();
  cache.set(slug, promise);
  // A failed attempt is forgotten, so the next request tries again.
  void promise.then((d) => {
    if (!d) cache.delete(slug);
  });
  return promise;
}

// One by one with a pause in between, so it takes nothing from the rest of the app. It stops at the first failure, so
// there is no row of errors without a network.
const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

export async function prefetchDrawings(
  slugs: string[],
  shouldStop: () => boolean = () => false,
  gapMs = 150,
  online: () => boolean = isOnline,
): Promise<void> {
  for (const slug of slugs) {
    if (shouldStop() || !online()) return;
    if (ready.has(slug)) continue;
    const drawing = await loadDrawing(slug);
    if (!drawing) return;
    await new Promise((resolve) => setTimeout(resolve, gapMs));
  }
}

/**
 * Only what the service worker already kept, without the network: a small card in a list must never fetch. No cache
 * or no hit gives null.
 */
export async function readCachedDrawing(slug: string): Promise<ExerciseDrawing | null> {
  const known = ready.get(slug);
  if (known) return known;
  try {
    if (typeof caches === 'undefined') return null;
    const store = await caches.open('exercise-art');
    const hit = await store.match(drawingUrl(import.meta.env.BASE_URL, slug));
    if (!hit) return null;
    const parsed = parseDrawing(await hit.json());
    const drawing = parsed && orderedDrawing(parsed, artOrder(slug));
    if (drawing) markReady(slug, drawing);
    return drawing;
  } catch {
    return null;
  }
}

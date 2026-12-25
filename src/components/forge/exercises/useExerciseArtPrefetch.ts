import { useEffect, useMemo } from 'react';
import { artSlugsForNames } from '../../../engine/forge/exercises/exerciseArtData';
import { normalizeExerciseSwaps } from '../../../engine/forge/session/exerciseSwaps';
import { resolveExerciseArt, showsDrawing } from '../../../engine/settings/exerciseArtSettings';
import { prefetchDrawings } from '../../../utils/exerciseArtLoader';
import { exerciseById } from '../../../data/exercises';
import { exerciseArt } from '../../../data/exerciseArt';
import { useAppData } from '../../../state/AppDataContext';

// Late enough that the start does not wait for it.
const START_AFTER_MS = 4000;

export function useExerciseArtPrefetch(): void {
  const { templates, settings, loading } = useAppData();
  const mode = resolveExerciseArt(settings);
  const slugKey = useMemo(
    () => {
      const inTemplates = templates.flatMap((t) => (t.exercises ?? []).map((e) => e.exerciseName));
      // Other exercises for this block stand in the settings and not in a template.
      const swapped = Object.values(normalizeExerciseSwaps(settings.strengthModel?.exerciseSwaps) ?? {}).flatMap((slots) => Object.values(slots).flatMap((swaps) => exerciseById(swaps.at(-1)?.to ?? '')?.name ?? []));
      return artSlugsForNames([...inTemplates, ...swapped]).join('|');
    },
    [templates, settings.strengthModel?.exerciseSwaps],
  );

  useEffect(() => {
    if (loading || !showsDrawing(mode) || slugKey === '') return;
    if (typeof navigator !== 'undefined') {
      if (navigator.onLine === false) return;
      if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    }
    let stop = false;
    const timer = setTimeout(() => {
      void prefetchDrawings(slugKey.split('|'), () => stop);
    }, START_AFTER_MS);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [loading, mode, slugKey]);
}

/**
 * Fetches the drawings of the exercises on screen at once, one by one. The card itself fetches nothing; it listens
 * for a drawing that is ready.
 */
export function useDrawingsFor(exerciseIds: readonly string[], active = true): void {
  const { settings } = useAppData();
  const mode = resolveExerciseArt(settings);
  const slugKey = useMemo(() => [...new Set(exerciseIds.map((id) => exerciseArt(id)?.slug).filter((s): s is string => !!s))].join('|'), [exerciseIds]);
  useEffect(() => {
    if (!active || !showsDrawing(mode) || slugKey === '') return;
    if (typeof navigator !== 'undefined') {
      if (navigator.onLine === false) return;
      if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    }
    let stop = false;
    void prefetchDrawings(slugKey.split('|'), () => stop, 50);
    return () => { stop = true; };
  }, [active, mode, slugKey]);
}

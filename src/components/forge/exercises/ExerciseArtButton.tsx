import { useEffect, useMemo, useState } from 'react';
import { exerciseArt } from '../../../data/exerciseArt';
import { exerciseById } from '../../../data/exercises';
import { thumbFrame } from '../../../engine/forge/exercises/exerciseArtThumb';
import { loadedDrawing, onDrawingReady, readCachedDrawing } from '../../../utils/exerciseArtLoader';
import { muscleMarks } from '../../../engine/forge/muscles/muscleMap';
import { resolveExerciseArt, showsDrawing, showsExerciseArt } from '../../../engine/settings/exerciseArtSettings';
import { resolveFigure } from '../../../engine/settings/figureSettings';
import { useAppData } from '../../../state/AppDataContext';
import { ExerciseArtSheet } from './ExerciseArtSheet';
import { MuscleThumb } from '../muscles/MuscleFigure';

/**
 * The picture of the card: the middle frame of the drawing when that is already loaded or cached, else the muscles
 * that work. The card never fetches anything itself. Null for an unknown exercise and with the setting "Plaatjes bij
 * oefeningen" off.
 */
export function ExerciseArtThumb({ exerciseId, size = 42 }: { exerciseId: string; size?: number }) {
  // The drawing sits in state, so another exercise in the same place has to start over.
  return <ExerciseArtThumbFor key={exerciseId} exerciseId={exerciseId} size={size} />;
}

function ExerciseArtThumbFor({ exerciseId, size }: { exerciseId: string; size: number }) {
  const { settings } = useAppData();
  const exercise = exerciseById(exerciseId);
  const slug = exerciseArt(exerciseId)?.slug;
  const wantsDrawing = !!slug && showsDrawing(resolveExerciseArt(settings));
  const [drawing, setDrawing] = useState(() => (wantsDrawing && slug ? loadedDrawing(slug) : undefined));
  useEffect(() => {
    if (!wantsDrawing || !slug || drawing) return;
    let live = true;
    void readCachedDrawing(slug).then((d) => { if (live && d) setDrawing(d); });
    const off = onDrawingReady((ready) => { if (live && ready === slug) setDrawing(loadedDrawing(slug)); });
    return () => { live = false; off(); };
  }, [wantsDrawing, slug, drawing]);
  const frame = useMemo(() => (wantsDrawing && drawing ? thumbFrame(drawing) : null), [wantsDrawing, drawing]);
  if (!exercise || !showsExerciseArt(resolveExerciseArt(settings))) return null;
  const { figure } = resolveFigure(settings);
  return frame ? (
    <svg viewBox={frame.viewBox.join(' ')} width={size - 2} height={size - 2} className="ea-thumb-draw" fill="currentColor" style={{ color: 'var(--color-ink)' }} aria-hidden="true" data-testid="art-thumb-drawing">
      <path fillRule="evenodd" d={frame.d} />
    </svg>
  ) : (
    <MuscleThumb marks={muscleMarks(exercise)} size={size} figure={figure} />
  );
}

export function ExerciseArtButton({ exerciseId, name }: { exerciseId: string; name: string }) {
  const { settings } = useAppData();
  const [open, setOpen] = useState(false);
  const exercise = exerciseById(exerciseId);
  if (!exercise || !showsExerciseArt(resolveExerciseArt(settings))) return null;
  return (
    <>
      <button
        type="button"
        data-sheet-from
        aria-label={`Uitleg van ${name}`}
        onClick={() => setOpen(true)}
        className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border"
        style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}
      >
        <ExerciseArtThumb exerciseId={exerciseId} />
      </button>
      {open && <ExerciseArtSheet exerciseId={exerciseId} onClose={() => setOpen(false)} />}
    </>
  );
}

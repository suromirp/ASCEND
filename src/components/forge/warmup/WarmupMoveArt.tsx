import { resolveExerciseArt, showsExerciseArt } from '../../../engine/settings/exerciseArtSettings';
import { resolveFigure } from '../../../engine/settings/figureSettings';
import { warmupArt } from '../../../engine/forge/exercises/warmupArt';
import type { WarmupMove } from '../../../data/strengthWarmup';
import { useAppData } from '../../../state/AppDataContext';
import { ExerciseArtButton } from '../exercises/ExerciseArtButton';
import { MuscleThumb } from '../muscles/MuscleFigure';

// The drawing of an exercise from the library (a tap opens its sheet), else a map of the muscles of the movement.
export function WarmupMoveArt({ move }: { move: WarmupMove }) {
  const { settings } = useAppData();
  const art = warmupArt(move);
  if (!art || !showsExerciseArt(resolveExerciseArt(settings))) return null;
  if (art.kind === 'oefening') return <ExerciseArtButton exerciseId={art.exerciseId} name={move.name} />;
  const { figure } = resolveFigure(settings);
  return (
    <span
      role="img"
      aria-label={`Spieren bij ${move.name}`}
      data-testid="warmup-muscle-card"
      className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border"
      style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}
    >
      <MuscleThumb marks={art.marks} size={42} figure={figure} />
    </span>
  );
}

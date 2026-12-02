import { resolveExerciseArt, showsExerciseArt } from '../../engine/exerciseArtSettings';
import { resolveFigure } from '../../engine/figureSettings';
import { warmupArt } from '../../engine/warmupArt';
import type { WarmupMove } from '../../data/strengthWarmup';
import { useAppData } from '../../state/AppDataContext';
import { ExerciseArtButton } from '../ExerciseArtButton';
import { MuscleThumb } from '../MuscleFigure';

// Het kaartje van 44 bij 44 px bij een opwarmbeweging (I-270 stap 1): de tekening van een oefening uit de bibliotheek
// (tik opent haar blad), anders een spierkaart van de eigen spieren van de beweging. Uit bij "Plaatjes bij oefeningen: Uit".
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

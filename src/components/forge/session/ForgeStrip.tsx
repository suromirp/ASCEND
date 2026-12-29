import { memo, useEffect, useRef } from 'react';
import { exerciseComplete } from '../../../engine/forge/session/forgeInput';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { partnerOf } from '../../../engine/forge/session/superset';
import { ExerciseArtThumb } from '../exercises/ExerciseArtButton';
import { supersetText } from '../../../text/superset';
import { Icon } from '../../core/icons';
import { exerciseById } from '../../../data/exercises';
import { resolveExerciseArt, showsExerciseArt } from '../../../engine/settings/exerciseArtSettings';
import { useAppData } from '../../../state/AppDataContext';

/**
 * The strip above a training with one exercise per screen. It scrolls along so that the current card stays in view,
 * only at a change.
 */
export const ForgeStrip = memo(function ForgeStrip({
  workout,
  current,
  readOnly,
  onJump,
  accent = 'var(--color-action)',
}: {
  workout: WorkoutExercise[];
  current: number;
  readOnly: boolean;
  onJump: (index: number) => void;
  /** The colour of the exercise you are at; the lock screen keeps mint for its button. */
  accent?: string;
}) {
  const { settings } = useAppData();
  const art = showsExerciseArt(resolveExerciseArt(settings));
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    const card = el?.children[current] as HTMLElement | undefined;
    if (!el || !card) return;
    const left = card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2;
    const off = document.documentElement.dataset.motion === 'off' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: Math.max(0, left), behavior: off ? 'auto' : 'smooth' });
  }, [current]);
  return (
    <div ref={strip} className="forge-strip flex gap-1.5 overflow-x-auto px-3 pb-1.5" role="group" aria-label="Oefeningen van deze training" data-no-sheet-drag data-dock-keep="">
      {workout.map((ex, i) => {
        const on = i === current;
        const done = !readOnly && exerciseComplete(ex);
        const partner = partnerOf(workout, ex);
        return (
          <button
            key={ex.slot}
            type="button"
            aria-current={on ? 'true' : undefined}
            aria-label={`${i + 1}. ${ex.name}${done ? ', klaar' : ''}${partner ? supersetText.stripPaired(partner.name) : ''}`}
            onClick={() => onJump(i)}
            className="relative flex h-[52px] w-11 shrink-0 flex-col items-center justify-start pt-0.5"
          >
            <span
              className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border"
              style={{ background: 'var(--color-surface)', borderColor: on ? accent : 'var(--color-card-border)', opacity: on || done ? 1 : 0.82 }}
            >
              {art && exerciseById(ex.exerciseId) ? <ExerciseArtThumb exerciseId={ex.exerciseId} size={40} /> : <span className="font-sans text-sm font-semibold tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{i + 1}</span>}
            </span>
            <span aria-hidden="true" className="absolute bottom-0 left-1.5 right-1.5 h-[3px] rounded-full" style={{ background: on ? accent : 'transparent', transition: 'background-color 0.2s ease-out' }} />
            {partner && workout[i - 1] === partner && (
              // Over the gap between the two cards of the superset.
              <span aria-hidden="true" className="absolute -left-[11px] top-[15px] flex h-4 w-4 items-center justify-center rounded-full" style={{ background: 'var(--color-raised)', color: 'var(--color-ink)' }}>
                <Icon name="koppel" size={12} />
              </span>
            )}
            {done && (
              <span aria-hidden="true" className="absolute -right-1 top-0 flex h-4 w-4 items-center justify-center rounded-full" style={{ background: 'var(--color-progress)', color: 'var(--color-on-action)' }}>
                <Icon name="vinkje" size={11} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
});

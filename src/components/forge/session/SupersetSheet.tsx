// Picking the other exercise of a superset, from what is in this training.

import { MUSCLE_LABEL } from '../../../models/exercise';
import { topMuscles } from '../../../engine/forge/muscles/muscleVolume';
import { supersetChoices, type SupersetChoice } from '../../../engine/forge/session/superset';
import { exerciseOf, type WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { isLeftOutSlot } from '../../../engine/forge/session/forgeSlots';
import { isExtraSlot } from '../../../engine/forge/session/sessionExtras';
import { supersetText as text } from '../../../text/superset';
import { ForgeSheet, MenuRow } from './parts';

function subOf({ ex, sameMuscles }: SupersetChoice): string | undefined {
  if (sameMuscles) return text.sameMuscles;
  const exercise = exerciseOf(ex);
  return exercise ? topMuscles(exercise).map((m) => MUSCLE_LABEL[m]).join(', ') || undefined : undefined;
}

export function SupersetSheet({ ex, workout, onPick, onClose }: { ex: WorkoutExercise; workout: readonly WorkoutExercise[]; onPick: (slot: string) => void; onClose: () => void }) {
  const choices = supersetChoices(workout, ex);
  // An exercise that is only here today takes its superset along when the training ends.
  const kept = ![ex, ...choices.map((c) => c.ex)].some((e) => isExtraSlot(e.slot) || isLeftOutSlot(e.slot));
  return (
    <ForgeSheet title={text.pickTitle} sub={kept ? text.pickSubKept : text.pickSub} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col">
          {choices.map((c) => <MenuRow key={c.ex.slot} title={c.ex.name} sub={subOf(c)} onClick={() => { onPick(c.ex.slot); close(); }} />)}
        </div>
      )}
    </ForgeSheet>
  );
}

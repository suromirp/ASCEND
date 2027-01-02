import type { PlateLoad } from '../../../../engine/forge/session/forgeWorkout/plateLoad';
import type { FieldRef } from '../../../../engine/forge/session/forgeInput';
import type { WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import type { GymProfile } from '../../../../engine/forge/program/strengthSettings/gymProfile';
import type { ForgeWords } from '../../../../engine/forge/session/forgeWords';
import type { LadderLines } from '../../../../engine/forge/program/forgeLadder';
import type { BlockActions } from '../forgeWorkoutHelpers';

// What an exercise on the workout screen shows; the parent works it out.
export interface ExerciseBlockProps {
  ex: WorkoutExercise;
  // Whether the advice for a first weight is here; the parent sets it once per kind.
  startAdviceOn?: boolean;
  first: boolean;
  // One exercise per screen: every exercise is a card, not only the one that is next.
  paged?: boolean;
  readOnly: boolean;
  // The second column of the table, the plan or what you did last time. Holds within the training.
  column?: 'target' | 'previous';
  note?: string;
  // The set that is next.
  active?: string;
  field: FieldRef | null;
  selected: boolean;
  folded: boolean;
  profile: GymProfile;
  // Plates the exercise before left on the same machine.
  platesLeft?: PlateLoad;
  showPlates: boolean;
  // The proposal to make the next sets lighter.
  lighterText?: string;
  // The proposal to make the next sets heavier.
  heavierText?: string;
  // What Forge made heavier itself. `from` holds the old weight per set (struck through), `reason` is there after a
  // tap on the mark, and `undo` says whether there still is something to undo.
  raisedView?: { from: Record<string, number>; reason?: string; undo: boolean };
  // Shown after a heavier set missed the bottom of the range and the rest went back.
  fellBackText?: string;
  // The question to fill in the weights of this machine, when no weight fits.
  noFitText?: string;
  // Still too heavy after filling in: one quiet line without buttons.
  heavyTip?: string;
  // "RIR vooraf invullen: Met het doel" shows the aim as a value and not as a hint.
  rirAsValue: boolean;
  words?: ForgeWords;
  // The exercise that already did this warm-up set, as it was really done. The row is then muted, with a sentence.
  warmName?: string;
  swipeOn: boolean;
  // "Set 3 verwijderd", for as long as you can undo it.
  undoText?: string;
  // The set after which Forge asks how many reps you had left.
  quickRirRow?: string;
  // The proposal to store this machine in pounds.
  poundText?: string;
  // "1 set weg door je tijdsgrens", for as long as sets of this exercise are missing because of the limit.
  capText?: string;
  // The line about the stops of this machine: a new stop (which can be undone), the first time, or a write that
  // failed.
  learnedLine?: { kind: 'learned' | 'first' | 'failed'; text: string };
  // Only with "Stappen bij calisthenics": the lines at an exercise on a ladder and the quiet line with the proposal
  // of the ladder. `canStep` says whether a tap to another step is allowed (the rule of a swap), and `bandOn` whether
  // the choice of the band is there.
  ladderLines?: LadderLines;
  ladderHint?: string;
  // An open complaint in a place this exercise loads: one line, with a button to swap.
  painHint?: { text: string; serious: boolean };
  // In a superset the name of the other exercise, and the rest after both for as long as both have sets left.
  supersetWith?: string;
  // The exercise of your training this one stands in for during the whole block.
  insteadOf?: string;
  // The day you left this exercise out, when it came back in this training.
  backFrom?: string;
  supersetRest?: number;
  // That other exercise is the next one.
  supersetNext?: boolean;
  // The line above the sets when Forge added the calibration set itself.
  calibrationLine?: string;
  canStep?: boolean;
  bandOn?: boolean;
  // The set after which Forge asks whether it went cleanly.
  cleanRow?: string;
  // The chip with your own weight ("70,2 kg · 50%"); a tap opens the sheet.
  bodyLoad?: string;
  act: BlockActions;
}

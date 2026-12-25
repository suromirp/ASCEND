/** `via` is only there for `doorgevoerd`: the number of the source set. */
export type SetMarkKind = 'eigen' | 'doorgevoerd' | 'forge' | 'let-op' | 'spotter' | 'toegevoegd' | 'weggehaald';
export interface SetMark {
  kind: SetMarkKind;
  via?: string;
}

export interface SetLine {
  key: string;
  // "1" for a work set, "W1" for a warm-up set.
  set: string;
  warmup: boolean;
  // The end result: what is in the set now, or what was logged afterwards.
  kg?: number;
  reps?: number;
  seconds?: number;
  rir?: number;
  // The RIR is the target of the prescription, not chosen by you.
  rirAssumed?: boolean;
  // Undefined when it cannot be known, for a set that is only in the events.
  done?: boolean;
  // Removed and not back.
  removed?: boolean;
  changed: boolean;
  // Afterwards: the set is in the events but not in the log, so you did not do it.
  skipped?: boolean;
  // A `past-niet` message that is still open, only during the training.
  open?: boolean;
  heaviest?: boolean;
  // All reasons in one sentence, or empty. For screen readers and tests; the screen shows `marks`.
  reason: string;
  marks: SetMark[];
}

export interface ExerciseLines {
  // Unique per block, also when the same exercise is in a training twice.
  key: string;
  exerciseId: string;
  exercise: string;
  lines: SetLine[];
}

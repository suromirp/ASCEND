// How heavy free-weight exercises are against each other for the same person, for a first weight on an exercise without
// a log. A bar and dumbbells weigh the same everywhere; machines and cables do not, so they are not here.
// Measured: dumbbells 17% below the bar when bench pressing (Saeterbakken 2011), standing dumbbells 7% below the bar and
// 10% below seated dumbbells overhead (Saeterbakken and Fimland 2013). The other shares are careful estimates.

export interface RelatedLift {
  exerciseId: string;
  /** Against the first exercise of its row, as the total load: two dumbbells together. */
  share: number;
}

export const RELATED_LIFTS: readonly (readonly RelatedLift[])[] = [
  [
    { exerciseId: 'bench-press', share: 1 },
    { exerciseId: 'wide-grip-bench-press', share: 0.95 },
    { exerciseId: 'close-grip-bench-press', share: 0.9 },
    { exerciseId: 'low-incline-barbell-press', share: 0.9 },
    { exerciseId: 'incline-bench-press', share: 0.8 },
    { exerciseId: 'dumbbell-bench-press', share: 0.83 },
    { exerciseId: 'pause-dumbbell-bench-press', share: 0.78 },
    { exerciseId: 'low-incline-dumbbell-press', share: 0.75 },
    { exerciseId: 'incline-dumbbell-press', share: 0.66 },
  ],
  [
    { exerciseId: 'overhead-press', share: 1 },
    { exerciseId: 'dumbbell-shoulder-press', share: 1 },
  ],
  [
    { exerciseId: 'back-squat', share: 1 },
    { exerciseId: 'pause-back-squat', share: 0.9 },
    { exerciseId: 'front-squat', share: 0.8 },
  ],
  [
    { exerciseId: 'deadlift', share: 1 },
    { exerciseId: 'sumo-deadlift', share: 1 },
    { exerciseId: 'trap-bar-deadlift', share: 1 },
    { exerciseId: 'romanian-deadlift', share: 0.75 },
  ],
];

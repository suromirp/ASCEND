// Per family of exercises (data/exerciseFamilies.ts) the calisthenics ladders that train the same movement, best
// first. A ladder comes at most once in a training, so a second push becomes the dip. Upper body only: calisthenics
// does not replace the leg day.

export const LADDERS_FOR_FAMILY: Readonly<Record<string, readonly string[]>> = {
  flat_press: ['push-up', 'dip'],
  incline_press: ['push-up', 'dip'],
  overhead_press: ['handstand-push-up'],
  vertical_pull: ['pull-up'],
  triceps_pushdown: ['dip'],
  triceps_overhead: ['dip'],
};

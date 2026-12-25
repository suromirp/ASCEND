import type { BlockVarietyText } from './nl';

export const en: BlockVarietyText = {
  line: 'Right from the start of your new block. Same muscles, same number of sets, and your core exercises stay.',
  insteadOfIn: (name, training) => `${training}, instead of ${name}`,
  backTitle: (name) => `Back to ${name} in your plan`,
  backDoneTitle: (name) => `Your plan is back on ${name}`,
  backFailed: 'Saving took too long. Try again.',
  stepSub: 'You put your plan on this step after a suggestion. This session stays as it is.',
  stepDone: 'You will see it the next time you open this training. This session stays as it is.',
  backSub: 'You chose this exercise with your new block. This session stays as it is.',
  backDone: 'From tomorrow. This session stays as it is.',
  forExercise: (name) => `for ${name}`,
  setting: {
    title: 'Variety per block',
    note: 'At the end of a strength block the app suggests other exercises. You decide.',
    keywords: ['strength', 'variety', 'variation', 'other exercises', 'swap', 'boring', 'strength block', 'model'],
    lead: 'When two trainings in your strength block look alike, the app suggests swapping a few exercises in the later one at the end of the block. Three per block at most.',
    staysHead: 'Stays',
    stays: 'your core exercises, squats and deadlifts, so you can keep following your progress on them.',
    setsHead: 'Number of sets',
    sets: 'just as many, for the same muscles.',
    offHead: 'Off',
    off: 'no more suggestions. What you already swapped stays; go back in Forge, in the menu of the exercise.',
  },
};

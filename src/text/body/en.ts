import type { BodyText } from './nl';

export const en: BodyText = {
  painScored: (part, score) => `Pain in your ${part}: this morning you gave it ${score} out of 10.`,
  reentry: {
    allHalf: (until) => `Up to and including ${until} your trainings take half of the usual time.`,
    steps: (until, half) => `You build up until ${until}: first your trainings take half of the usual time for ${half === 1 ? 'a week' : 'two weeks'}, then three quarters for a week.`,
    thenThreeQuarters: 'After that they take three quarters for a week.',
    thenUsual: 'After that your schedule just goes on.',
    runOn: (name, day) => `${name} on ${day}`,
    becomesEasy: (run) => `${run} becomes an easy run.`,
    becomeEasy: (runs, last) => `${runs} and ${last} become easy runs.`,
    hardBecomeEasy: 'Hard runs become easy runs at first.',
    usualFrom: (day) => `From ${day} your trainings take their usual time again.`,
    undoFrom: (day) => `Undo gives your trainings their usual time again from ${day}. Runs that became easy stay easy.`,
    easyReason: 'After a long break you first run easy, without hard parts and without a test.',
  },
};

import type { nl } from './nl';

export const en: typeof nl = {
  range: (from, to) => `${from} to ${to}`,
  minutes: (from, to) => `${from} to ${to} minutes`,
  hours: (from, to) => `${from} to ${to} hours`,
  onDay: (day, range) => `On ${day}: about ${range}.`,
  onDayShort: (day, range) => `Expected ${day}: ${range}.`,
  verdict: {
    beyond: (goal, need, left) => `${goal} is not realistic by then: it takes about ${need} weeks of work and you have ${left}.`,
    edge: (goal) => `${goal} only works if everything goes your way.`,
    withAll: (goal) => `${goal} is realistic if you do your runs.`,
    solid: (goal) => `${goal} is realistic, even if you keep running as you do now.`,
  },
  short: {
    beyond: (goal) => `${goal} is not realistic.`,
    edge: (goal) => `${goal} only works if everything goes your way.`,
    withAll: (goal) => `${goal} is possible if you do your runs.`,
    solid: (goal) => `${goal} is realistic.`,
  },
  restsOnRuns: 'Fastest if you do every run, slowest if you keep running as you do now.',
  restsOnGrowth: 'How fast you improve differs per person.',
  restsOnSpread: 'The margin is what two test runs close together can already differ.',
  testAge: (weeks) => `That test is ${weeks} weeks old.`,
  help: {
    often: (done, planned) => `Running more often helps most: your plan asks ${planned} times a week, you averaged ${done}.`,
    test: 'A new test run helps most: your last one is too old to build much on.',
    keep: 'Keep doing your runs, that gets you closest.',
  },
};

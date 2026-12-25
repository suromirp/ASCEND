import type { nl } from './nl';

export const en: typeof nl = {
  leftOutTitle: 'Does not count',
  reasons: {
    excluded: 'left out by you',
    test: 'test or race',
    hard: 'hard session',
    afterHard: 'hard stretch before it',
    outsideZone: 'heart rate outside zone 2',
    unplanned: 'not an easy run from your plan',
    walking: 'with walking in between',
    unsteady: 'too short at one easy pace',
    hills: 'too much climbing',
    noHeartRate: 'no heart rate',
    warm: 'too warm',
  },
  more: (runs) => (runs === 1 ? 'And 1 earlier run.' : `And ${runs} earlier runs.`),
  restRuns: (runs) => `${runs === 1 ? 'One easy run without a stable piece counts' : `${runs} easy runs without a stable piece count`} for half, with the kilometres after the first 10 minutes.`,
  trendsGrowing: 'Too few runs for a trend yet',
  trendsWhy: 'Tap a line to see how many runs are still needed.',
  restDot: 'easy kilometres',
};

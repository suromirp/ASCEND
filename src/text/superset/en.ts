import type { SupersetText } from './nl';

export const en: SupersetText = {
  make: 'Make a superset',
  makeSub: 'Take turns with another exercise.',
  stop: 'Undo the superset',
  stopSub: (other) => `Now taking turns with ${other}.`,
  pickTitle: 'Superset with',
  pickSub: 'You rest after both.',
  pickSubKept: 'You rest after both. It will be here again next time.',
  sameMuscles: 'Same muscles, fewer reps.',
  pairedWith: (other) => `Superset with ${other}`,
  nowOther: (other) => `Now: ${other}`,
  longestRest: 'In a superset the longest rest of the two counts.',
  restAfterBoth: (time) => `Rest ${time} after both`,
  stripPaired: (other) => `, superset with ${other}`,
};

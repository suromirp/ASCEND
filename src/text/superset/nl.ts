// The superset in Forge: two exercises in turns.

export const nl = {
  make: 'Superset maken',
  makeSub: 'Om en om met een andere oefening.',
  stop: 'Superset losmaken',
  stopSub: (other: string) => `Nu om en om met ${other}.`,
  pickTitle: 'Superset met',
  pickSub: 'Rust komt na beide.',
  pickSubKept: 'Rust komt na beide. Volgende keer staat dit er weer.',
  sameMuscles: 'Zelfde spieren, minder herhalingen.',
  pairedWith: (other: string) => `Superset met ${other}`,
  nowOther: (other: string) => `Nu: ${other}`,
  longestRest: 'In een superset telt de langste rust van de twee.',
  restAfterBoth: (time: string) => `Rust ${time} na beide`,
  stripPaired: (other: string) => `, superset met ${other}`,
};

export type SupersetText = typeof nl;

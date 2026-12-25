// Must not import data/exercises.ts, which reads LADDER_PLACE here.

/**
 * The test of a step: `sets` work sets of `reps` repetitions, or `seconds` for a hold, with good form. `addedKg` is
 * the least extra weight a set needs to count for this step.
 */
export type SkillTest =
  | { kind: 'reps'; sets: number; reps: number; addedKg?: number }
  | { kind: 'hold'; sets: number; seconds: number };

/** Where a step begins: 3 times 5, or 3 times 10 seconds. */
export const SKILL_FLOOR_REPS = 5;
export const SKILL_FLOOR_SECONDS = 10;

export interface SkillLadderStep {
  exerciseId: string;
  test: SkillTest;
  note: string;
}

export interface SkillLadder {
  id: string;
  name: string;
  kind: 'balance' | 'strength';
  steps: SkillLadderStep[];
}

const reps = (n = 8): SkillTest => ({ kind: 'reps', sets: 3, reps: n });
const hold = (seconds = 30): SkillTest => ({ kind: 'hold', sets: 3, seconds });

/**
 * Every step is an exercise of its own, so you log the variant you did and a ladder that changes later rewrites
 * nothing. The ladders and tests come from practice (the Recommended Routine of r/bodyweightfitness, in our own words);
 * the order of the push-up follows the measurement of Wurm and Ebben (2010).
 */
export const SKILL_LADDERS: SkillLadder[] = [
  {
    id: 'push-up',
    name: 'Push-up',
    kind: 'strength',
    steps: [
      { exerciseId: 'incline-push-up-high', test: reps(), note: 'Handen op ongeveer 60 cm, een aanrecht of hoge bank.' },
      { exerciseId: 'knee-push-up', test: reps(), note: 'Op je knieën, lichaam recht van knie tot hoofd.' },
      { exerciseId: 'incline-push-up', test: reps(), note: 'Handen op ongeveer 30 cm, een lage bank of trede.' },
      { exerciseId: 'push-up', test: reps(), note: 'Handen op de grond, lichaam als een plank.' },
      { exerciseId: 'decline-push-up', test: reps(), note: 'Voeten op ongeveer 30 cm, handen op de grond.' },
      { exerciseId: 'diamond-push-up', test: reps(), note: 'Handen dicht bij elkaar onder je borst.' },
      { exerciseId: 'archer-push-up', test: reps(), note: 'Per kant geteld; de andere arm blijft gestrekt opzij.' },
    ],
  },
  {
    id: 'pull-up',
    name: 'Optrekken',
    kind: 'strength',
    steps: [
      { exerciseId: 'dead-hang', test: hold(), note: 'Hang stil aan de stang, schouders actief.' },
      { exerciseId: 'scapular-pull-up', test: reps(), note: 'Armen gestrekt, alleen je schouderbladen bewegen.' },
      { exerciseId: 'negative-chin-up', test: reps(), note: 'Begin boven de stang en zak in ongeveer 5 seconden.' },
      { exerciseId: 'pull-up', test: reps(), note: 'Uit een volle hang tot je kin boven de stang.' },
      { exerciseId: 'weighted-pull-up', test: { kind: 'reps', sets: 3, reps: 8, addedKg: 2.5 }, note: 'Extra gewicht aan een riem of in een vest, in stappen van 2,5 kg.' },
    ],
  },
  {
    id: 'dip',
    name: 'Dip',
    kind: 'strength',
    steps: [
      { exerciseId: 'support-hold', test: hold(), note: 'Steun met gestrekte armen boven de leuningen.' },
      { exerciseId: 'negative-dip', test: reps(), note: 'Begin boven en zak in ongeveer 5 seconden.' },
      { exerciseId: 'dip', test: reps(), note: 'Zak tot je bovenarmen ongeveer waterpas zijn.' },
      { exerciseId: 'weighted-dip', test: { kind: 'reps', sets: 3, reps: 8, addedKg: 2.5 }, note: 'Extra gewicht aan een riem of in een vest, in stappen van 2,5 kg.' },
    ],
  },
  // Every step below is an exercise that no other program uses, so a proposal for a step never touches an exercise of
  // your strength training. That is why the Bulgarian split squat with dumbbells is not in the ladder of the pistol
  // squat.
  {
    id: 'pistol',
    name: 'Squat op één been',
    kind: 'strength',
    steps: [
      { exerciseId: 'assisted-pistol-squat', test: reps(), note: 'Je houdt je vast aan een paal of ring; per kant geteld.' },
      { exerciseId: 'skater-squat', test: reps(), note: 'Eén been achter je, de knie bijna op de grond; per kant geteld.' },
      { exerciseId: 'box-pistol-squat', test: reps(), note: 'Op een box of bank zitten en opstaan; per kant geteld.' },
      { exerciseId: 'pistol-squat', test: reps(), note: 'Diep op één been zonder steun; per kant geteld.' },
    ],
  },
  {
    id: 'handstand',
    name: 'Handstand',
    kind: 'balance',
    steps: [
      { exerciseId: 'wall-plank-hold', test: hold(), note: 'Handen op de vloer, voeten tegen de muur, lichaam in één lijn.' },
      { exerciseId: 'pike-hold', test: hold(), note: 'Heupen hoog boven je schouders, armen en benen gestrekt.' },
      { exerciseId: 'wall-handstand-hold', test: hold(), note: 'Buik naar de muur, armen gestrekt, schouders omhoog gedrukt.' },
      { exerciseId: 'free-handstand-hold', test: hold(), note: 'Zonder muur, lichaam in één rechte lijn boven je handen.' },
    ],
  },
  {
    id: 'handstand-push-up',
    name: 'Handstand push-up',
    kind: 'strength',
    steps: [
      { exerciseId: 'pike-push-up', test: reps(), note: 'Heupen hoog, hoofd naar de vloer tussen je handen.' },
      { exerciseId: 'elevated-pike-push-up', test: reps(), note: 'Voeten op een bank of box, hoe hoger hoe zwaarder.' },
      { exerciseId: 'wall-hspu-negative', test: reps(), note: 'In een handstand tegen de muur, zakken in ongeveer 5 seconden.' },
      { exerciseId: 'wall-hspu', test: reps(), note: 'Tegen de muur zakken tot je hoofd de mat raakt en terugduwen.' },
    ],
  },
  {
    id: 'l-sit',
    name: 'L-sit',
    kind: 'strength',
    steps: [
      { exerciseId: 'tuck-l-sit', test: hold(), note: 'Steun op je handen, knieën naar je borst.' },
      { exerciseId: 'one-leg-l-sit', test: hold(), note: 'Eén been gestrekt, het andere gebogen. Wissel per set en begin elke training met het andere been.' },
      { exerciseId: 'l-sit', test: hold(), note: 'Beide benen gestrekt voor je, op de vloer, parallettes of dip bars.' },
    ],
  },
  {
    id: 'front-lever',
    name: 'Front lever',
    kind: 'strength',
    steps: [
      { exerciseId: 'tuck-front-lever', test: hold(), note: 'Knieën naar je borst, rug horizontaal, armen gestrekt.' },
      { exerciseId: 'advanced-tuck-front-lever', test: hold(), note: 'Heupen open, knieën op een rechte hoek, schenen parallel aan je romp.' },
      { exerciseId: 'one-leg-front-lever', test: hold(), note: 'Eén been gestrekt, het andere gebogen. Wissel per set en begin elke training met het andere been.' },
      { exerciseId: 'straddle-front-lever', test: hold(), note: 'Beide benen gestrekt en gespreid, rug horizontaal.' },
    ],
  },
  {
    id: 'muscle-up',
    name: 'Muscle-up',
    kind: 'strength',
    steps: [
      { exerciseId: 'chest-to-bar-pull-up', test: reps(), note: 'Trek tot de stang je onderste borst raakt.' },
      { exerciseId: 'straight-bar-dip', test: reps(), note: 'Steun boven een rechte stang, borst voorover over de stang.' },
      { exerciseId: 'negative-muscle-up', test: reps(), note: 'Begin in steun boven de stang en zak in ongeveer 5 seconden naar een hang.' },
      { exerciseId: 'muscle-up', test: reps(), note: 'Trek over de stang heen tot je in steun staat.' },
    ],
  },
];

const BY_ID = new Map(SKILL_LADDERS.map((l) => [l.id, l]));

export function skillLadderById(id: string): SkillLadder | undefined {
  return BY_ID.get(id);
}

/** The step counts from 1. An exercise is on one ladder at most. */
export const LADDER_PLACE = new Map<string, { id: string; step: number }>();
for (const ladder of SKILL_LADDERS) {
  ladder.steps.forEach((s, i) => LADDER_PLACE.set(s.exerciseId, { id: ladder.id, step: i + 1 }));
}

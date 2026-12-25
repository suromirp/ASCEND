import { expect, it } from 'vitest';
import advice from './adviceAndWeek.ts?raw';
import horizon from '../components/goals/useHorizonChange.tsx?raw';
import sheet from '../components/goals/HorizonSheet.tsx?raw';

// Vandaag reads both offers about a race through `oneRaceQuestion`; anything else gives two cards about one race again.
it('puts only the joined offers about a race on Vandaag', () => {
  expect(advice).toMatch(/\{ updates: updateOffer, leadIn: leadInOffer \} = useMemo\(\(\) => oneRaceQuestion\(/);
  expect(advice).not.toMatch(/\.\.\.(planUpdates|preparation)\b/);
});

// The races stand in the program, so the days below a proposal need the one after Akkoord to say the minutes of Week.
it('gives the proposal sheet the program after Akkoord', () => {
  expect(horizon).toMatch(/<HorizonSheet\s+plan=\{pending\.plan\}/);
  expect(sheet).toContain('programAfter={plan.programAfter ??');
});

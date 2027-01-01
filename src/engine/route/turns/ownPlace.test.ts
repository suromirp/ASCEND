import { expect, it } from 'vitest';
import { ON_LINE, ownPlace } from './ownPlace';

const run = (places: { farM: number; accuracyM?: number; turnDeg?: number }[], from = ON_LINE) => places.reduce(ownPlace, from);
const times = <T,>(n: number, value: T): T[] => Array.from({ length: n }, () => value);

it('lets go when you run beside the route, or take another way', () => {
  expect(run(times(3, { farM: 25, accuracyM: 4, turnDeg: 0 })).free).toBe(true);
  expect(run(times(3, { farM: 14, accuracyM: 4, turnDeg: 60 })).free).toBe(true);
});
it('holds on with an unsure place, across the street, or after one bad place', () => {
  expect(run(times(20, { farM: 25, accuracyM: 20, turnDeg: 5 })).free).toBe(false);
  expect(run(times(20, { farM: 14, accuracyM: 4, turnDeg: 5 })).free).toBe(false);
  expect(run([{ farM: 40 }, { farM: 40 }, { farM: 3 }, { farM: 40 }, { farM: 40 }]).free).toBe(false);
});
it('comes back only when you are well within it, and does not flicker', () => {
  const free = run(times(3, { farM: 25 }));
  expect(run(times(20, { farM: 11 }), free).free).toBe(true);
  expect(run(times(3, { farM: 5 }), free).free).toBe(false);
});

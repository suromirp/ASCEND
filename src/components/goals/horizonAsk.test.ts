import { describe, expect, it } from 'vitest';
import { horizonAsk, storesAtOnce } from './horizonAsk';

describe('horizonAsk', () => {
  const never = () => false;
  it('Tijd per training: only shorter trainings is a proposal', () => {
    expect(horizonAsk({ items: 0, lengths: 8, ask: 'lengths', settingAsks: never })).toBe(true);
  });
  it('Tijd per training: if nothing changes, saved directly', () => {
    expect(horizonAsk({ items: 0, lengths: 0, ask: 'lengths', settingAsks: () => true })).toBe(false);
  });
  it('a normal setting follows Wijzigingen', () => {
    expect(horizonAsk({ items: 0, lengths: 8, ask: 'setting', settingAsks: never })).toBe(false);
    expect(horizonAsk({ items: 2, lengths: 0, ask: 'setting', settingAsks: () => true })).toBe(true);
  });
  it('a normal setting always asks when others move beside a training you changed by hand', () => {
    expect(horizonAsk({ items: 1, lengths: 0, ask: 'setting', besideYours: true, settingAsks: never })).toBe(true);
  });
  it('a goal always asks when something changes', () => {
    expect(horizonAsk({ items: 1, lengths: 0, ask: 'always', settingAsks: never })).toBe(true);
    expect(horizonAsk({ items: 0, lengths: 0, ask: 'always', alwaysAsk: true, settingAsks: never })).toBe(true);
  });
});

it('stores at once after an earlier Akkoord, but never changed hikes ahead', () => {
  expect(storesAtOnce({ direct: true, choice: false })).toBe(true);
  expect(storesAtOnce({ direct: true, choice: false, hikesChange: true })).toBe(false);
  expect(storesAtOnce({ direct: true, choice: false, besideYours: true })).toBe(false);
  expect(storesAtOnce({ direct: true, choice: true })).toBe(false);
  expect(storesAtOnce({ choice: false })).toBe(false);
});

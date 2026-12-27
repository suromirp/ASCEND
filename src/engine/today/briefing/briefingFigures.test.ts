import { describe, expect, it } from 'vitest';
import { beltSpeed, panelFigures } from './briefingFigures';

const f = (value: string, label: string) => ({ value, label });

describe('panelFigures', () => {
  it('puts the duration first, then climb and pace, and keeps the words apart', () => {
    expect(panelFigures([f('50 min', 'totaal'), f('200 m', 'omhoog'), f('6:55 tot 7:55', 'per km'), f('5 × 1 min', 'snel'), f('Praten kan', 'zone 2')])).toEqual({
      main: f('50 min', 'totaal'), climb: f('200 m', 'omhoog'), pace: f('6:55 tot 7:55', 'per km'), numbers: [f('5 × 1 min', 'snel')], words: [f('Praten kan', 'zone 2')],
    });
  });
  it('loses no fact: without a number in front there is no main one', () => {
    const facts = [f('Rustig', 'tempo'), f('5 × 1 min', 'snel')];
    const { main, numbers, words } = panelFigures(facts);
    expect(main).toBeUndefined();
    expect([...numbers, ...words]).toHaveLength(facts.length);
    expect(panelFigures([])).toEqual({ numbers: [], words: [] });
  });
});

describe('beltSpeed', () => {
  it('turns a pace into km per hour, slow to fast', () => {
    expect(beltSpeed('6:00')).toEqual([10, 10]);
    expect(beltSpeed('6:55 tot 7:55')).toEqual([7.6, 8.7]);
  });
  it('says nothing without a pace', () => {
    expect(beltSpeed(undefined)).toBeUndefined();
    expect(beltSpeed('Rustig')).toBeUndefined();
    expect(beltSpeed('0:00')).toBeUndefined();
  });
});

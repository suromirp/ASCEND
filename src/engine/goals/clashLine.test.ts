import { describe, expect, it } from 'vitest';
import type { GoalPriority } from '../../models/goals';
import { clashLine } from './clashLine';
import type { GoalConflict } from './goalConflicts';

const conflict = (over: Partial<GoalConflict>) => ({ goalId: 'Mijn loop', gapDays: 13, neededDays: 18, resolution: { kind: 'tell' }, ...over }) as GoalConflict;
const line = (list: Partial<GoalConflict>[], priority: GoalPriority = 'voortop') => clashLine(list.map(conflict), (name) => ({ name, priority }));

describe('goals close together in two sentences', () => {
  it('names the days and what the proposal does', () => {
    expect(line([{ resolution: { kind: 'lower_label', to: 'verkenning', taperDays: 1 } }])).toBe('Er zitten 13 dagen tussen, en er zijn er 18 nodig. In het voorstel wordt Mijn loop Verkenning met 1 dag afbouw.');
    expect(line([{ gapDays: 1, resolution: { kind: 'shorten_taper', taperDays: 3 } }])).toBe('Er zit 1 dag tussen, en er zijn er 18 nodig. In het voorstel krijgt Mijn loop een kortere afbouw van 3 dagen.');
  });
  it('names every goal the proposal changes, also behind one it only tells about', () => {
    expect(line([{ resolution: { kind: 'lower_label', to: 'voortop' } }, { goalId: 'Tien', resolution: { kind: 'lower_label', to: 'verkenning' } }]))
      .toBe('Er zit te weinig tijd tussen je doelen. In het voorstel wordt Mijn loop Voortop en wordt Tien Verkenning.');
    expect(line([{}, { goalId: 'Tien', resolution: { kind: 'lower_label', to: 'voortop' } }])).toBe('Er zit te weinig tijd tussen je doelen. In het voorstel wordt Tien Voortop.');
  });
  it('a goal that gives way twice gets what the last one says', () => {
    expect(line([{ resolution: { kind: 'lower_label', to: 'voortop' } }, { resolution: { kind: 'lower_label', to: 'verkenning' } }])).toContain('wordt Mijn loop Verkenning.');
  });
  it('speaks of a peak only when there is one', () => {
    expect(line([{}])).toContain('Voor allebei pieken lukt niet');
    expect(line([{ gapDays: 0 }], 'verkenning')).toBe('Beide doelen zijn op dezelfde dag, terwijl er 18 dagen tussen horen. Mijn loop doe je als training mee, en de dagen eromheen blijven licht.');
  });
});

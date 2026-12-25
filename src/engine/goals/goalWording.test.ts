import { describe, expect, it } from 'vitest';
import { goalRef, goalRefName, GOAL_REF_MAX } from './goalWording';

const g = (id: string, name: string, status: 'active' | 'archived' | 'completed' = 'active') => ({ id, name, status });
const ladder = (...ids: string[]) => new Set(ids);

describe('goalRef', () => {
  it('says "je doel" without goal', () => {
    expect(goalRef([], ladder())).toBe('je doel');
  });
  it('says "je doel" when only an archived goal exists', () => {
    expect(goalRef([g('a', 'Marathon', 'archived')], ladder('a'))).toBe('je doel');
  });
  it('names the single goal', () => {
    expect(goalRef([g('a', 'Marathon')], ladder('a'))).toBe('Marathon');
  });
  it('with two active goals picks the goal the planning runs on', () => {
    const goals = [g('a', 'Marathon'), g('b', 'Vanoise')];
    expect(goalRef(goals, ladder('b', 'a'))).toBe('Marathon');
    expect(goalRef(goals, ladder('b'))).toBe('Vanoise');
  });
  it('keeps a long goal name short enough for 360 px, on a word boundary', () => {
    const ref = goalRef([g('a', 'Meerdaagse alpentocht door de Vanoise en verder')], ladder('a'));
    expect(ref).toBe('Meerdaagse alpentocht door…');
    expect(ref.length).toBeLessThanOrEqual(GOAL_REF_MAX + 1);
  });
  it('never cuts a name in the middle of a word', () => {
    expect(goalRef([g('a', 'Lange duurloop')], ladder('a'))).toBe('Lange duurloop');
    expect(goalRefName('Lange duurloop door de Veluwe - najaar')).toBe('Lange duurloop door de…');
    for (const name of ['Doorlopen tot de eerste tien kilometer is gehaald', 'Eenwoordnaamdieheellangisenniethelemaalpast']) {
      const out = goalRefName(name);
      const body = out.replace(/…$/, '');
      expect(name.startsWith(body)).toBe(true);
      expect(name[body.length] === undefined || name[body.length] === ' ').toBe(true);
    }
  });
});

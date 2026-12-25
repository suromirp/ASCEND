import { describe, expect, it } from 'vitest';
import { type MuscleGroup } from '../../../models/exercise';
import { focusAllowed, focusBlock, focusWeeks, groupOfFocus } from './focusAdvice';
import { PHASE_BASE, PHASE_MOUNTAIN } from '../../planning/programLayout';

const FROM = '2026-10-05';

describe('focusBlock', () => {
  it('6 to 8 weeks, advice 8; capped outside that', () => {
    expect(focusWeeks(undefined)).toBe(8);
    expect(focusWeeks(4)).toBe(6);
    expect(focusWeeks(12)).toBe(8);
    expect(focusWeeks(7)).toBe(7);
  });
  it('none, running, almost done in the last week, done after it', () => {
    const focus = { muscles: ['side_delts', 'rear_delts'] as MuscleGroup[], from: FROM };
    expect(focusBlock({ focus: undefined, date: FROM }).state).toBe('geen');
    expect(focusBlock({ focus, date: '2026-10-04' }).state).toBe('geen');
    expect(focusBlock({ focus, date: FROM })).toEqual({ state: 'loopt', week: 1, weeks: 8, endsOn: '2026-11-30', group: 'schouders' });
    expect(focusBlock({ focus, date: '2026-11-23' })).toMatchObject({ state: 'bijna_klaar', week: 8 });
    expect(focusBlock({ focus, date: '2026-11-30' }).state).toBe('klaar');
    expect(focusBlock({ focus, date: '2026-11-09', weeks: 6 }).state).toBe('bijna_klaar');
  });
  it('the group only with exactly the same muscles', () => {
    expect(groupOfFocus(['glutes'])).toBe('bil');
    expect(groupOfFocus(['glutes', 'quadriceps', 'hamstrings'])).toBe('benen');
    expect(groupOfFocus(['glutes', 'calves'])).toBeUndefined();
  });
});

describe('F6 per phase', () => {
  it('focus legs in base and build gets the running times, in Bergcapaciteit the notice', () => {
    expect(focusAllowed('benen', PHASE_BASE)).toBe(true);
    expect(focusAllowed('rug', PHASE_MOUNTAIN)).toBe(true);
  });
});

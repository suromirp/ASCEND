import { describe, expect, it } from 'vitest';
import { activeDirection, parseDirection, parseDirectionStart, planDirection, startMinutes, directionChoices } from './direction';
import type { TrainingGoal } from '../../models/goals';
import { DIRECTIONS, DIRECTION_IDS } from '../../data/directions';

const goal = (over: Record<string, unknown> = {}) => ({ id: 'g1', status: 'active' as const, ...over });

describe('parseDirection', () => {
  it('keeps only a known direction', () => {
    expect(parseDirection('improve')).toBe('improve');
    expect(parseDirection('doel')).toBeUndefined();
    expect(parseDirection(3)).toBeUndefined();
    expect(parseDirection(undefined)).toBeUndefined();
  });
});

describe('parseDirectionStart', () => {
  it('accepts only a real Monday', () => {
    expect(parseDirectionStart('2026-10-26')).toBe('2026-10-26');
    expect(parseDirectionStart('2026-10-27')).toBeUndefined();
    expect(parseDirectionStart('2026-02-30')).toBeUndefined();
    expect(parseDirectionStart('morgen')).toBeUndefined();
    expect(parseDirectionStart(5)).toBeUndefined();
  });
});

describe('activeDirection', () => {
  it('without goal and without choice the advice applies', () => {
    expect(activeDirection({}, [], new Set())).toEqual({ kind: 'direction', id: 'maintain', chosen: false });
  });

  it('without goal your choice applies', () => {
    expect(activeDirection({ direction: 'easy' }, [], new Set())).toEqual({ kind: 'direction', id: 'easy', chosen: true });
    expect(activeDirection({ direction: 'rommel' }, [], new Set())).toEqual({ kind: 'direction', id: 'maintain', chosen: false });
  });

  it('with a goal with a date or a main goal the goal is the direction', () => {
    expect(activeDirection({ direction: 'easy' }, [goal({ targetDate: '2027-03-13' })], new Set())).toEqual({ kind: 'goal' });
    expect(activeDirection({ direction: 'easy' }, [goal()], new Set(['g1']))).toEqual({ kind: 'goal' });
  });

  it('a goal of kind Fit blijven or Sterker worden is itself the direction', () => {
    expect(activeDirection({ direction: 'easy' }, [goal({ kind: 'stronger' })], new Set())).toEqual({ kind: 'direction', id: 'stronger', chosen: true });
    expect(activeDirection({}, [goal({ kind: 'fit' })], new Set())).toEqual({ kind: 'direction', id: 'maintain', chosen: true });
  });

  it('another goal without date stays a goal', () => {
    expect(activeDirection({}, [goal({ kind: 'run_race' })], new Set())).toEqual({ kind: 'goal' });
  });
});

describe('startMinutes', () => {
  it('gives the fixed numbers of the directions', () => {
    for (const id of DIRECTION_IDS) if (id !== 'improve') expect(startMinutes(id, 300)).toBe(DIRECTIONS[id].minutes.value);
  });

  it('lets Fitter worden start at your average, rounded up to 5', () => {
    expect(startMinutes('improve', 132)).toBe(135);
    expect(startMinutes('improve', 135)).toBe(135);
  });

  it('without history the advice, never under 100 and never above 300', () => {
    expect(startMinutes('improve')).toBe(120);
    expect(startMinutes('improve', 0)).toBe(120);
    expect(startMinutes('improve', 40)).toBe(100);
    expect(startMinutes('improve', 450)).toBe(300);
  });
});

describe('the directions as data', () => {
  it('every number has an evidence label and a source', () => {
    for (const id of DIRECTION_IDS) {
      const d = DIRECTIONS[id];
      for (const s of [d.minutes, d.strength, d.hardShare, d.wave]) {
        expect(s.evidence).toBeTruthy();
        expect(s.source.startsWith('ascend-admin/background/research/ascend-for-everyone.md, '), s.source).toBe(true);
      }
    }
  });

  it('has the advice values of the design', () => {
    expect([DIRECTIONS.maintain.minutes.value, DIRECTIONS.maintain.strength.value]).toEqual([150, 2]);
    expect([DIRECTIONS.easy.minutes.value, DIRECTIONS.easy.strength.value]).toEqual([90, 1]);
    expect([DIRECTIONS.stronger.minutes.value, DIRECTIONS.stronger.strength.value]).toEqual([120, 3]);
    expect(DIRECTIONS.improve.wave.value?.weeks).toBe(4);
    expect(DIRECTIONS.stronger.wave.value?.weeks).toBe(4);
    expect(DIRECTIONS.maintain.wave.value).toEqual({ weeks: 4, step: 0, lightCut: 0.35 });
    expect(DIRECTIONS.easy.wave.value).toBeNull();
  });

  it('uses no dash characters or exclamation marks in its texts', () => {
    for (const id of DIRECTION_IDS) {
      expect(`${DIRECTIONS[id].label} ${DIRECTIONS[id].line} ${DIRECTIONS[id].effect}`).not.toMatch(/[\u2013\u2014!]/);
    }
  });
});

describe('planDirection', () => {
  const TODAY = '2026-10-26';
  const full = (over: Record<string, unknown> = {}) => ({ id: 'g1', name: 'Doel', status: 'active', requirements: [], createdAt: '', updatedAt: '', ...over }) as unknown as TrainingGoal;

  it('without goal it plans in waves, with the direction if you chose one', () => {
    expect(planDirection({}, [], new Set(), TODAY, undefined)).toEqual({ free: true });
    expect(planDirection({ direction: 'easy' }, [], new Set(), TODAY, undefined)).toEqual({ free: true, direction: { id: 'easy' } });
    expect(planDirection({ direction: 'easy', directionStart: '2026-11-02' }, [], new Set(), TODAY, undefined)).toEqual({ free: true, direction: { id: 'easy' }, waveStart: '2026-11-02' });
  });

  it('an archived or past goal does not count as goal', () => {
    expect(planDirection({}, [full({ status: 'archived', targetDate: '2027-07-25' })], new Set(), TODAY, undefined).free).toBe(true);
    expect(planDirection({}, [full({ targetDate: '2026-01-10' })], new Set(), TODAY, undefined).free).toBe(true);
  });

  it('with a goal or an end day of the plan not', () => {
    expect(planDirection({}, [full({ targetDate: '2027-03-13' })], new Set(), TODAY, undefined)).toEqual({ free: false });
    expect(planDirection({ direction: 'easy' }, [], new Set(), TODAY, '2027-07-25')).toEqual({ free: false });
  });

  it('a goal Fit blijven is itself the direction', () => {
    expect(planDirection({}, [full({ kind: 'fit' })], new Set(), TODAY, undefined)).toEqual({ free: true, direction: { id: 'maintain' } });
  });
});

// With strength off, "Sterker worden" would promise something that the planning does not give.
describe('directionChoices', () => {
  it('strength on: all four', () => {
    expect(directionChoices(true, undefined)).toEqual(['maintain', 'improve', 'stronger', 'easy']);
  });
  it('strength off: without Sterker worden', () => {
    expect(directionChoices(false, 'easy')).toEqual(['maintain', 'improve', 'easy']);
    expect(directionChoices(false, undefined)).toEqual(['maintain', 'improve', 'easy']);
  });
  it('strength off but Sterker worden already chosen: it stays visible', () => {
    expect(directionChoices(false, 'stronger')).toEqual(['maintain', 'improve', 'stronger', 'easy']);
  });
});

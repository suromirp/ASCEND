// I-427: een wens (doel zonder datum) stuurt de planning niet (docs/beslissingen/2026-12-14-wens-zonder-datum-stuurt-niets.md).
// Testdata is nagemaakt.
import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../models/goals';
import { mountainClosedLine, MOUNTAIN_CLOSED_LINE } from '../engine/blockGoalClosed';
import { activeDirection, planDirection } from '../engine/direction';
import { plansHikes } from '../engine/mountainMuscles';
import { closingEndDay } from '../engine/programLayout';
import { migrateGoalWithoutDate } from './migrations';

const TODAY = '2026-12-14';
const goal = (over: Record<string, unknown> = {}): TrainingGoal =>
  ({ id: 'g', name: 'Doel', status: 'active', requirements: [], createdAt: '', updatedAt: '', ...over }) as unknown as TrainingGoal;
const wish = (over: Record<string, unknown> = {}) => goal({ id: 'w', name: 'Huttentocht', status: 'paused', kind: 'trek_hut', targetDate: undefined, ...over });
const race = (over: Record<string, unknown> = {}) => goal({ id: 'r', name: 'Tien kilometer', kind: 'run_race', targetDate: '2027-03-13', ...over });
const STEER = { goalWithoutDate: 'steer' as const };

describe('plansHikes', () => {
  it('een wens naast een loopdoel zet de zondag niet meer op een bergtocht', () => {
    expect(plansHikes([wish(), race()], new Set())).toBe(false);
    expect(plansHikes([wish(), race()], new Set(), STEER)).toBe(true);
  });
  it('een wens met een datum telt wel (dan is het een gepland doel)', () => {
    expect(plansHikes([wish({ targetDate: '2027-07-01' }), race()], new Set())).toBe(true);
  });
  it('een lijst met alleen een wens is zonder doel: het plan blijft zoals zonder doel, tot Akkoord', () => {
    expect(plansHikes([wish()], new Set())).toBe(plansHikes([], new Set()));
  });
});

describe('activeDirection', () => {
  it('alleen een wens: de richting geldt, geen doel', () => {
    expect(activeDirection({}, [wish()], new Set()).kind).toBe('direction');
    expect(activeDirection({}, [wish()], new Set(['w'])).kind).toBe('direction');
    expect(activeDirection(STEER, [wish()], new Set()).kind).toBe('goal');
  });
  it('een wens naast een doel met datum verandert niets', () => {
    expect(activeDirection({}, [wish(), race()], new Set())).toEqual({ kind: 'goal' });
  });
  it('een wens met een datum is een doel', () => {
    expect(activeDirection({}, [wish({ targetDate: '2027-07-01' })], new Set()).kind).toBe('goal');
  });
  it('Fit blijven zonder datum blijft de richting, ook naast een wens', () => {
    const fit = goal({ id: 'f', status: 'paused', kind: 'fit', targetDate: undefined });
    expect(activeDirection({}, [fit, wish()], new Set())).toEqual({ kind: 'direction', id: 'maintain', chosen: true });
  });
});

describe('planDirection', () => {
  it('alleen een wens: het plan mag vrij in golven (zonder doel), met Akkoord via wavesHeld', () => {
    expect(planDirection({}, [wish()], new Set(), TODAY, undefined)).toEqual({ free: true });
    const inOldBlocks = { phases: [{ id: 'base' }] } as never;
    expect(planDirection({}, [wish()], new Set(), TODAY, undefined, inOldBlocks)).toEqual({ free: false, held: true });
    expect(planDirection({ noGoalWaves: 'agreed' }, [wish()], new Set(), TODAY, undefined, inOldBlocks).free).toBe(true);
  });
  it('Stuurt je plan al is het oude gedrag', () => {
    expect(planDirection(STEER, [wish()], new Set(), TODAY, undefined)).toEqual({ free: false });
  });
  it('een wens met een datum zetten geeft het plan weer een doel', () => {
    expect(planDirection({}, [wish({ status: 'active', targetDate: '2027-07-01' })], new Set(), TODAY, undefined)).toEqual({ free: false });
  });
});

describe('closingEndDay', () => {
  const closed = goal({ id: 'c', status: 'completed', kind: 'trek_hut', targetDate: '2026-11-20', closing: { outcome: 'done', next: 'stop', closedAt: '2026-11-30T08:00:00.000Z' } });
  it('een wens houdt het plan na een afsluiting niet meer open', () => {
    expect(closingEndDay([closed, wish()])).toBe(closingEndDay([closed]));
    expect(closingEndDay([closed, wish()])).toBeDefined();
    expect(closingEndDay([closed, wish()], STEER)).toBeUndefined();
  });
});

describe('mountainClosedLine', () => {
  const closed = goal({ id: 'c', status: 'completed', kind: 'trek_hut', targetDate: '2026-11-20', closing: { outcome: 'done', next: 'stop', closedAt: '2026-12-01T08:00:00.000Z' } });
  it('een wens houdt de regel niet tegen', () => {
    expect(mountainClosedLine({ aim: 'lopen_bergen', goals: [closed, wish()], today: TODAY })).toBe(MOUNTAIN_CLOSED_LINE);
    expect(mountainClosedLine({ aim: 'lopen_bergen', goals: [closed, wish()], today: TODAY, goalWithoutDate: 'steer' })).toBeUndefined();
  });
});

describe('migrateGoalWithoutDate', () => {
  it('alleen een bekende waarde blijft; een oud bestand zonder veld importeert zoals het was', () => {
    expect(migrateGoalWithoutDate(undefined)).toEqual({ skipped: 0 });
    expect(migrateGoalWithoutDate('wait')).toEqual({ value: 'wait', skipped: 0 });
    expect(migrateGoalWithoutDate('steer')).toEqual({ value: 'steer', skipped: 0 });
    expect(migrateGoalWithoutDate('onzin')).toEqual({ skipped: 1 });
  });
});

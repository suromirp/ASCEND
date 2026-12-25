import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { MOUNTAIN_CLOSED_LINE, mountainClosedLine } from './blockGoalClosed';

const TODAY = '2026-12-09';

function trek(over: Partial<TrainingGoal> = {}): TrainingGoal {
  return {
    id: 'g_trek', name: 'Huttentocht', status: 'completed', targetDate: '2026-11-20', kind: 'trek_hut',
    details: { days: 3 },
    requirements: [{ kind: 'eventDays', target: { amount: 3, unit: 'days' } }],
    closing: { outcome: 'done', next: 'stop', closedAt: '2026-11-30T08:00:00.000Z' },
    createdAt: '2026-06-01', updatedAt: '2026-06-01',
    ...over,
  } as TrainingGoal;
}
const race = (over: Partial<TrainingGoal> = {}) => trek({ id: 'g_race', kind: 'run_race', ...over });
const ask = (aim: 'lopen_bergen' | 'hypertrofie' | 'kracht', goals: TrainingGoal[], today = TODAY) => mountainClosedLine({ aim, goals, today });

describe('mountainClosedLine', () => {
  it('Sterk voor de berg and a mountain goal you just closed: the line', () => {
    expect(ask('lopen_bergen', [trek()])).toBe(MOUNTAIN_CLOSED_LINE);
  });

  it('another strength goal: no line', () => {
    expect(ask('hypertrofie', [trek()])).toBeUndefined();
    expect(ask('kracht', [trek()])).toBeUndefined();
  });

  it('another mountain goal still running: no line', () => {
    expect(ask('lopen_bergen', [trek(), trek({ id: 'g2', status: 'active', closing: undefined, targetDate: '2027-02-01' })])).toBeUndefined();
  });

  it('a closed running goal is no mountain goal', () => {
    expect(ask('lopen_bergen', [race()])).toBeUndefined();
  });

  it('after 28 days the line disappears, on the limit it is still there', () => {
    expect(ask('lopen_bergen', [trek()], '2026-12-28')).toBe(MOUNTAIN_CLOSED_LINE);
    expect(ask('lopen_bergen', [trek()], '2026-12-29')).toBeUndefined();
  });

  it('without closing (a broken or absent one) no line, and no goals no line', () => {
    expect(ask('lopen_bergen', [trek({ closing: undefined })])).toBeUndefined();
    expect(ask('lopen_bergen', [])).toBeUndefined();
  });
});

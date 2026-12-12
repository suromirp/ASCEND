// De regel op het blad Krachtblok na Doel afsluiten (Krachtblok-wizard, fase 7). Testdata is nagemaakt.
import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../models/goals';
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
  it('Sterk voor de berg en een bergdoel dat je net afsloot: de regel', () => {
    expect(ask('lopen_bergen', [trek()])).toBe(MOUNTAIN_CLOSED_LINE);
  });

  it('een ander krachtdoel: geen regel', () => {
    expect(ask('hypertrofie', [trek()])).toBeUndefined();
    expect(ask('kracht', [trek()])).toBeUndefined();
  });

  it('een ander bergdoel dat nog loopt: geen regel', () => {
    expect(ask('lopen_bergen', [trek(), trek({ id: 'g2', status: 'active', closing: undefined, targetDate: '2027-02-01' })])).toBeUndefined();
  });

  it('een hardloopdoel dat afgesloten is, is geen bergdoel', () => {
    expect(ask('lopen_bergen', [race()])).toBeUndefined();
  });

  it('na 28 dagen verdwijnt de regel, op de grens staat hij er nog', () => {
    expect(ask('lopen_bergen', [trek()], '2026-12-28')).toBe(MOUNTAIN_CLOSED_LINE);
    expect(ask('lopen_bergen', [trek()], '2026-12-29')).toBeUndefined();
  });

  it('zonder afsluiting (een kapotte of afwezige) geen regel, en geen doelen geen regel', () => {
    expect(ask('lopen_bergen', [trek({ closing: undefined })])).toBeUndefined();
    expect(ask('lopen_bergen', [])).toBeUndefined();
  });
});

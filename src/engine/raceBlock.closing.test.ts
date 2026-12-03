import { describe, it, expect } from 'vitest';
import { planPass } from './planPass';
import { afterGoalWindows } from './raceBlock';
import { isHardRun } from './scheduler';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { GoalClosing, TrainingGoal } from '../models/goals';
import type { PlannedSession } from '../models/training';
import { addDays } from '../utils/dates';

// Warden bij Doel afsluiten: afsluiten zet een tussendoel op completed. Het herstel erna (regel AFTER-GOAL) moet
// blijven staan bij het herplannen na Akkoord. Nagemaakt: een 10 km als Voortop op zaterdag 24 oktober, een
// hoofddoel (halve marathon) later, zondag 25 afgesloten; dinsdag 27 staan heuvelintervallen.
const { templates } = buildDefaultProgramData();
const RACE = '2026-10-24';
const TODAY = '2026-10-25';
const MAIN = 'hm';
const DAYS = ['tpl_easy_run', 'tpl_hill_intervals', 'tpl_upper_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_easy_run', 'tpl_long_run'];
const week = (monday: string): PlannedSession[] => DAYS.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
const sessions = [...week('2026-10-26'), ...week('2026-11-02')];

const closing = (outcome: GoalClosing['outcome']): GoalClosing => ({ outcome, next: 'onward', closedAt: `${TODAY}T09:00:00.000Z` });
const tussendoel = (patch: Partial<TrainingGoal>): TrainingGoal => ({
  id: 'tien', name: 'Je 10 km', status: 'active', targetDate: RACE, createdAt: '', updatedAt: '', priority: 'voortop', kind: 'run_race',
  details: { distanceKm: 10 },
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }],
  ...patch,
}) as TrainingGoal;
const hoofddoel = { id: MAIN, name: 'Halve marathon', status: 'active', targetDate: '2027-04-10', createdAt: '', updatedAt: '', priority: 'top', kind: 'run_race', details: { distanceKm: 21.1 }, requirements: [] } as unknown as TrainingGoal;
const windows = (g: TrainingGoal) => afterGoalWindows([g, hoofddoel], MAIN, '2027-04-10', TODAY);
const byId = new Map(templates.map((t) => [t.id, t]));
const hardIn = (list: PlannedSession[], from: string, days: number) =>
  list.filter((s) => s.scheduledDate > from && s.scheduledDate <= addDays(from, days) && isHardRun(byId.get(s.templateId)!) && !s.plannedMinutes);

describe('het herstel na een afgesloten tussendoel', () => {
  it('een open (wachtend) en een afgesloten tussendoel geven hetzelfde venster', () => {
    const open = windows(tussendoel({}));
    expect(open).toHaveLength(1);
    expect(windows(tussendoel({ status: 'completed', closing: closing('done') }))).toEqual(open);
    expect(windows(tussendoel({ status: 'completed', closing: closing('cut_short') }))).toEqual(open);
  });

  it('Niet gestart, een kapotte afsluiting of een gearchiveerd doel geven geen venster', () => {
    expect(windows(tussendoel({ status: 'completed', closing: closing('not_started') }))).toEqual([]);
    expect(windows(tussendoel({ status: 'completed', closing: { outcome: 'raar' } as unknown as GoalClosing }))).toEqual([]);
    expect(windows(tussendoel({ status: 'completed' }))).toEqual([]);
    expect(windows(tussendoel({ status: 'archived', closing: closing('done') }))).toEqual([]);
  });

  it('afgesloten en herpland: geen harde loop vol in het venster, de dinsdag is gerepareerd', () => {
    const afterGoals = windows(tussendoel({ status: 'completed', closing: closing('done') }));
    const [w] = afterGoals;
    expect(hardIn(sessions, w.date, w.days).length).toBeGreaterThan(0);
    let n = 0;
    const result = planPass(sessions, { today: TODAY, logs: [], templates, program: null, blocks: [], afterGoals, restDay: 4, goalDay: '2027-04-10', newId: () => `new${++n}` });
    expect(hardIn(result.sessions, w.date, w.days)).toEqual([]);
    expect(result.repairs.some((r) => r.rule === 'AFTER-GOAL' && r.sessionId === '2026-10-26-1')).toBe(true);
  });
});

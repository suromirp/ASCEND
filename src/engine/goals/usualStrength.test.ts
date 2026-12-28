import { describe, it, expect } from 'vitest';
import { loadItemText, plannedEffort, weeklyLoad, type LoadInputs } from './standing';
import { dayLoads } from '../week/weekProfile';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';

const { templates: base } = buildDefaultProgramData();
const lower = base.find((t) => t.id === 'tpl_lower_a')!;
const run = base.find((t) => t.id === 'tpl_easy_run')!;
const next: SessionTemplate = { ...lower, id: 'made_lower_3', name: `${lower.name} (3)` };
const other: SessionTemplate = { ...lower, id: 'made_other', name: 'Made-up strength' };
const templates = [...base, next, other];
let n = 0;
const log = (templateId: string, date: string, minutes: number, rpe?: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, type: 'strength', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual', ...(rpe === undefined ? {} : { rpe }), ...extra,
});
const planned = (templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id: `p${n++}`, templateId, scheduledDate: date, status: 'planned', ...extra } as PlannedSession);
// A Wednesday.
const TODAY = '2026-10-21';
const ahead = (logs: SessionLog[], session: PlannedSession, more: Partial<LoadInputs> = {}) =>
  weeklyLoad({ logs, plannedSessions: [session], templates, today: TODAY, ...more }, 0, 0)[0].items.find((i) => i.planned)!;
const three = (id: string) => [log(id, '2026-10-01', 40, 6), log(id, '2026-10-08', 50, 7), log(id, '2026-10-15', 58, 8)];

describe('planned strength counts as you usually do it', () => {
  it('the middle of the last logs of the same training, also over a block version', () => {
    const item = ahead(three(lower.id), planned(next.id, '2026-10-23'));
    expect(item).toMatchObject({ minutes: 50, effort: 7, load: 350, usual: { times: 3, from: 'same' } });
    expect(loadItemText(item)).toBe('50 min · zwaarte\u00a07');
  });

  it('with too few of this training the last logs of all strength', () => {
    const item = ahead([...three(other.id), log(lower.id, '2026-10-16', 60, 9)], planned(lower.id, '2026-10-23'));
    expect(item.usual).toEqual({ minutes: 54, effort: 7.5, times: 4, from: 'all' });
    // The row shows the half, so minutes times effort adds up to the number beside it.
    expect(loadItemText(item)).toBe('54 min · zwaarte\u00a07,5');
    expect(item.load).toBe(405);
  });

  it('with fewer than three logs with an effort, or only old ones, the plan counts', () => {
    const session = planned(lower.id, '2026-10-23');
    const asPlanned = lower.durationVariants.full * plannedEffort(lower);
    for (const logs of [[], [log(lower.id, '2026-10-08', 40, 6), log(lower.id, '2026-10-12', 40, 6), log(lower.id, '2026-10-15', 40)], three(lower.id).map((l) => ({ ...l, completedDate: l.completedDate.replace('-10-', '-08-') }))]) {
      const item = ahead(logs, session);
      expect(item.load).toBe(asPlanned);
      expect(item.usual).toBeUndefined();
    }
  });

  it('only the last six count', () => {
    const old = [1, 2, 3, 4].map((d) => log(lower.id, `2026-09-0${d}`, 90, 10));
    const last = [5, 7, 9, 11, 13, 15].map((d) => log(lower.id, `2026-10-${String(d).padStart(2, '0')}`, 45, 6));
    expect(ahead([...old, ...last], planned(lower.id, '2026-10-23'))).toMatchObject({ load: 270, usual: { times: 6 } });
  });

  it('a training made shorter on purpose keeps its own length', () => {
    const item = ahead(three(lower.id), planned(lower.id, '2026-10-23', { plannedMinutes: 30 }));
    expect(item).toMatchObject({ minutes: 30, effort: 7, load: 210, usual: { planLength: true } });
  });

  it('the length of the plan is the most it counts: a calm return, a shorter block, a length of your own', () => {
    const logs = [1, 2, 3].map((d) => log(lower.id, `2026-10-0${d}`, 70, 8));
    expect(ahead(logs, planned(lower.id, '2026-10-23'), { minutesOf: () => 35 })).toMatchObject({ minutes: 35, load: 280, usual: { planLength: true } });
    expect(ahead(logs, planned(next.id, '2026-10-23'), { minutesOf: () => 45 })).toMatchObject({ minutes: 45, load: 360 });
  });

  it('bodyweight and the gym say nothing about each other', () => {
    const home = base.find((t) => t.id === 'tpl_bodyweight')!;
    const gymLogs = three(lower.id);
    expect(ahead(gymLogs, planned(home.id, '2026-10-23')).usual).toBeUndefined();
    const homeLogs = ['16', '17', '18', '19'].map((d) => log(home.id, `2026-10-${d}`, 20, 5));
    expect(ahead(homeLogs, planned(lower.id, '2026-10-23')).usual).toBeUndefined();
    expect(ahead([...gymLogs, ...homeLogs], planned(other.id, '2026-10-23'))).toMatchObject({ load: 350, usual: { times: 3, from: 'all' } });
    expect(ahead([...gymLogs, ...homeLogs], planned(home.id, '2026-10-23'), { minutesOf: () => 25 })).toMatchObject({ load: 100, usual: { times: 4, from: 'same' } });
  });

  it('a new step of the light start does not count as the step before it', () => {
    const step: SessionTemplate = { ...lower, startStage: 2, stageAfter: '2026-10-15' };
    const inputs = { templates: [step, other] };
    expect(ahead(three(lower.id), planned(lower.id, '2026-10-23'), inputs).usual).toBeUndefined();
    const since = ['16', '17', '19'].map((d) => log(lower.id, `2026-10-${d}`, 45, 6));
    expect(ahead([...three(lower.id), ...since], planned(lower.id, '2026-10-23'), inputs)).toMatchObject({ load: 270, usual: { times: 3 } });
  });

  it('the short weeks of a long return can be left out, and a quarter effort is rounded to a half', () => {
    const logs = three(lower.id);
    const session = planned(lower.id, '2026-10-23');
    expect(ahead([...logs, log(lower.id, '2026-10-19', 20, 3), log(lower.id, '2026-10-20', 20, 3)], session, { usualLogs: logs }).load).toBe(350);
    const item = ahead([7, 7, 7.5, 7.5].map((rpe, i) => log(lower.id, `2026-10-1${i}`, 50, rpe)), session);
    expect(item).toMatchObject({ effort: 7.5, load: 375 });
  });

  it('a run and what is done stay as they were', () => {
    const logs = [...three(lower.id), log(lower.id, '2026-10-20', 60)];
    expect(ahead(logs, planned(run.id, '2026-10-23', { plannedMinutes: 40 }))).toMatchObject({ load: 40 * plannedEffort(run) });
    const week = weeklyLoad({ logs, plannedSessions: [], templates, today: TODAY }, 0, 0)[0];
    expect(week.doneTotal).toBe(60 * plannedEffort(lower));
  });

  it('Week reads the same trainings as Je stand, also when a log counts on another day', () => {
    const session = planned(lower.id, '2026-10-23');
    // Done just outside the window, on a plan day inside it.
    const moved = planned(lower.id, '2026-08-27');
    const logs = [log(lower.id, '2026-08-25', 100, 10, { plannedSessionId: moved.id }), ...three(lower.id).slice(1)];
    const inputs = { logs, plannedSessions: [moved, session], templates, today: TODAY };
    const stand = weeklyLoad(inputs, 0, 0)[0].items.find((i) => i.planned)!;
    const friday = dayLoads({ ...inputs, weekStart: '2026-10-19' }).find((d) => d.date === '2026-10-23')!;
    expect(friday.load).toBe(stand.load);
    expect(friday.usual).toBeUndefined();
    const usual = dayLoads({ ...inputs, logs: three(lower.id), weekStart: '2026-10-19' }).find((d) => d.date === '2026-10-23')!;
    expect(usual).toMatchObject({ load: 350, usual: true });
  });
});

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
    expect(item).toMatchObject({ minutes: 30, effort: 7, load: 210, usual: { shortened: true } });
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

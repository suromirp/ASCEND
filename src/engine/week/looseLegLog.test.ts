// A loose leg strength log without a planned training counts for the 48 hours. An easy run may move to a day with
// logged leg strength, as it may next to a planned leg day.
import { describe, it, expect } from 'vitest';
import { findHeavyConflicts, isLooseLogSession } from '../planning/scheduler';
import { repairWeeks } from './weekRepair';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';

const MONDAY = '2026-12-07';
const TODAY = '2026-12-09';
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const row = (id: string, templateId: string, scheduledDate: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MONDAY, status: 'planned', order: 0, ...extra });
const legLog = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'log_loose', templateId: 'tpl_lower_a', type: 'strength', completedDate: TODAY, completedAt: `${TODAY}T08:00:00`, variant: 'full', durationMinutes: 60, rpe: 7, source: 'macrofactor', ...over,
});
const lowerB = byId.get('tpl_lower_b')!;

describe('a loose leg strength log and the 48 hours', () => {
  it('sees a loose log without a planned training as a conflict on the next day', () => {
    const planned = [row('loB', 'tpl_lower_b', '2026-12-10')];
    const hits = findHeavyConflicts('loB', lowerB, '2026-12-10', planned, byId, [legLog()]);
    expect(hits.map((h) => h.templateId)).toEqual(['tpl_lower_a']);
    expect(isLooseLogSession(hits[0].id)).toBe(true);
    // Without that log there is nothing.
    expect(findHeavyConflicts('loB', lowerB, '2026-12-10', planned, byId, [])).toEqual([]);
    // One day further, 48 hours, is enough.
    expect(findHeavyConflicts('loB', lowerB, '2026-12-11', [row('loB', 'tpl_lower_b', '2026-12-11')], byId, [legLog()])).toEqual([]);
  });

  it('does not count a log that hangs on a planned training twice', () => {
    const planned = [row('loA', 'tpl_lower_a', TODAY), row('loB', 'tpl_lower_b', '2026-12-10')];
    const hits = findHeavyConflicts('loB', lowerB, '2026-12-10', planned, byId, [legLog({ plannedSessionId: 'loA' })]);
    expect(hits.map((h) => h.id)).toEqual(['loA']);
  });

  it('leaves a loose upper body log and a run alone', () => {
    const planned = [row('loB', 'tpl_lower_b', '2026-12-10')];
    expect(findHeavyConflicts('loB', lowerB, '2026-12-10', planned, byId, [legLog({ templateId: 'tpl_upper_a' })])).toEqual([]);
  });
});

describe('moving to a day with logged leg strength', () => {
  const budget = { preferredMinutes: 200, softFlexMinutes: 30 };
  const dailyTimeBudget = { mon: budget, tue: budget, wed: budget, thu: budget, fri: budget, sat: budget, sun: budget };
  const leave = [{ id: 'v', kind: 'no_training' as const, startDate: '2026-12-10', endDate: '2026-12-10' }];
  const loALog: SessionLog = legLog({ id: 'log_loA', plannedSessionId: 'loA' });
  const base = [row('loA', 'tpl_lower_a', TODAY)];

  it('an easy run of a vacation day may go to the day of the logged Benen A', () => {
    const r = repairWeeks({ sessions: [...base, row('run', 'tpl_easy_run', '2026-12-10')], logs: [loALog], templates, today: TODAY, restDay: 1, leave, dailyTimeBudget });
    expect(r.repairs.find((x) => x.sessionId === 'run')).toMatchObject({ rule: 'LEAVE-OFF', to: TODAY });
  });

  it('a long run still does not go there', () => {
    const r = repairWeeks({ sessions: [...base, row('long', 'tpl_long_run', '2026-12-10')], logs: [loALog], templates, today: TODAY, restDay: 1, leave, dailyTimeBudget });
    expect(r.sessions.find((s) => s.id === 'long')?.scheduledDate).not.toBe(TODAY);
  });

  it('goes by the day you did a training, not the day it was planned', () => {
    const sessions = [row('up', 'tpl_upper_a', '2026-12-11'), row('long', 'tpl_long_run', '2026-12-10')];
    const r = repairWeeks({ sessions, logs: [legLog({ id: 'log_up', templateId: 'tpl_upper_a', plannedSessionId: 'up', completedDate: '2026-12-07' })], templates, today: '2026-12-10', restDay: 1, leave, dailyTimeBudget });
    expect(r.sessions.find((s) => s.id === 'long')?.scheduledDate).toBe('2026-12-11');
  });

  it('nor to a day on which you already ran, lifted or did another sport, while the easy run may', () => {
    const own = (templateId: string, type: SessionLog['type']): SessionLog => legLog({ id: 'log_own', templateId, type });
    const placeOf = (templateId: string, log: SessionLog) => repairWeeks({ sessions: [row('x', templateId, '2026-12-10')], logs: [log], templates, today: TODAY, restDay: 1, leave, dailyTimeBudget }).sessions.find((s) => s.id === 'x')?.scheduledDate;
    for (const log of [own('tpl_easy_run', 'cardio'), own('tpl_upper_a', 'strength'), own('own-sport', 'cardio')]) {
      expect(placeOf('tpl_long_run', log)).not.toBe(TODAY);
      expect(placeOf('tpl_tempo_run', log)).not.toBe(TODAY);
    }
    expect(placeOf('tpl_tempo_run', own('tpl_herstel', 'recovery'))).toBe(TODAY);
    expect(placeOf('tpl_long_run', { ...own('own-sport', 'cardio'), durationMinutes: 10 })).toBe(TODAY);
    expect(placeOf('tpl_easy_run', own('tpl_upper_a', 'strength'))).toBe(TODAY);
  });
});

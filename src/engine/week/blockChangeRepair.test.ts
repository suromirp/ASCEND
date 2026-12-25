// A logged leg day on the day of a long run must be seen, although a logged session is not open and reports nothing
// itself. Moving must also look at the strength that is already on the target day. The made-up week is what an earlier
// accepted proposal left behind.
import { describe, it, expect } from 'vitest';
import { validateWeeks } from './weekValidator';
import { repairWeeks } from './weekRepair';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';

const MONDAY = '2026-12-07';
const TODAY = '2026-12-09';
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));

const row = (id: string, templateId: string, scheduledDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MONDAY, status: 'planned', order: 0 });
const loALog: SessionLog = {
  id: 'log_loA', plannedSessionId: 'loA', templateId: 'tpl_lower_a', type: 'strength', completedDate: TODAY, completedAt: `${TODAY}T08:00:00`, variant: 'full', durationMinutes: 60, rpe: 7, source: 'manual',
};

const week = [
  row('loA', 'tpl_lower_a', '2026-12-09'),
  row('upA', 'tpl_upper_a', '2026-12-10'),
  row('upB', 'tpl_upper_b', '2026-12-11'),
  row('loB', 'tpl_lower_b', '2026-12-12'),
  row('long', 'tpl_long_run', '2026-12-13'),
];

describe('week check after a block change', () => {
  it('sees a long run on the day of a logged Benen A', () => {
    const sessions = week.map((s) => (s.id === 'long' ? { ...s, scheduledDate: TODAY } : s));
    const findings = validateWeeks({ sessions, logs: [loALog], templates, today: TODAY, restDay: 1 });
    expect(findings.some((f) => f.rule === 'LEG-SPACING' && f.sessionIds.includes('long') && f.sessionIds.includes('loA'))).toBe(true);
  });

  it('moves nothing to a day with logged leg strength and puts no two strength trainings on one day', () => {
    const result = repairWeeks({ sessions: week, logs: [loALog], templates, today: TODAY, restDay: 1 });
    const live = result.sessions.filter((s) => s.status !== 'skipped');
    const onToday = live.filter((s) => s.scheduledDate === TODAY).map((s) => s.id);
    expect(onToday).toEqual(['loA']);
    const strengthPerDay = new Map<string, number>();
    for (const s of live) if (byId.get(s.templateId)?.type === 'strength') strengthPerDay.set(s.scheduledDate, (strengthPerDay.get(s.scheduledDate) ?? 0) + 1);
    expect([...strengthPerDay.values()].every((n) => n <= 1)).toBe(true);
  });
});

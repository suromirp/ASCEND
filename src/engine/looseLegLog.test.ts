// I-361 (Warden, 10 december): een losse beenkrachtlog zonder geplande training telt voor de 48 uur, en een
// rustige loop mag naar een dag met gelogde beenkracht net als naast een geplande beendag.
import { describe, it, expect } from 'vitest';
import { findHeavyConflicts, isLooseLogSession } from './scheduler';
import { repairWeeks } from './weekValidator';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';

const MONDAY = '2026-12-07';
const TODAY = '2026-12-09';
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const row = (id: string, templateId: string, scheduledDate: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MONDAY, status: 'planned', order: 0, ...extra });
const legLog = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'log_loose', templateId: 'tpl_lower_a', type: 'strength', completedDate: TODAY, completedAt: `${TODAY}T08:00:00`, variant: 'full', durationMinutes: 60, rpe: 7, source: 'macrofactor', ...over,
});
const lowerB = byId.get('tpl_lower_b')!;

describe('een losse beenkrachtlog en de 48 uur', () => {
  it('ziet een losse log zonder geplande training als botsing op de volgende dag', () => {
    const planned = [row('loB', 'tpl_lower_b', '2026-12-10')];
    const hits = findHeavyConflicts('loB', lowerB, '2026-12-10', planned, byId, [legLog()]);
    expect(hits.map((h) => h.templateId)).toEqual(['tpl_lower_a']);
    expect(isLooseLogSession(hits[0].id)).toBe(true);
    // Zonder die log is er niets.
    expect(findHeavyConflicts('loB', lowerB, '2026-12-10', planned, byId, [])).toEqual([]);
    // Een dag verder (48 uur) is het genoeg.
    expect(findHeavyConflicts('loB', lowerB, '2026-12-11', [row('loB', 'tpl_lower_b', '2026-12-11')], byId, [legLog()])).toEqual([]);
  });

  it('telt een log die aan een geplande training hangt niet dubbel', () => {
    const planned = [row('loA', 'tpl_lower_a', TODAY), row('loB', 'tpl_lower_b', '2026-12-10')];
    const hits = findHeavyConflicts('loB', lowerB, '2026-12-10', planned, byId, [legLog({ plannedSessionId: 'loA' })]);
    expect(hits.map((h) => h.id)).toEqual(['loA']);
  });

  it('laat een losse bovenlichaamlog en een loop met rust', () => {
    const planned = [row('loB', 'tpl_lower_b', '2026-12-10')];
    expect(findHeavyConflicts('loB', lowerB, '2026-12-10', planned, byId, [legLog({ templateId: 'tpl_upper_a' })])).toEqual([]);
  });
});

describe('verplaatsen naar een dag met gelogde beenkracht (I-361)', () => {
  const budget = { preferredMinutes: 200, softFlexMinutes: 30 };
  const dailyTimeBudget = { mon: budget, tue: budget, wed: budget, thu: budget, fri: budget, sat: budget, sun: budget };
  const leave = [{ id: 'v', kind: 'no_training' as const, startDate: '2026-12-10', endDate: '2026-12-10' }];
  const loALog: SessionLog = legLog({ id: 'log_loA', plannedSessionId: 'loA' });
  const base = [row('loA', 'tpl_lower_a', TODAY)];

  it('een rustige loop van een vakantiedag mag naar de dag van de gelogde Benen A', () => {
    const r = repairWeeks({ sessions: [...base, row('run', 'tpl_easy_run', '2026-12-10')], logs: [loALog], templates, today: TODAY, restDay: 1, leave, dailyTimeBudget });
    expect(r.repairs.find((x) => x.sessionId === 'run')).toMatchObject({ rule: 'LEAVE-OFF', to: TODAY });
  });

  it('een lange duurloop gaat er nog steeds niet heen', () => {
    const r = repairWeeks({ sessions: [...base, row('long', 'tpl_long_run', '2026-12-10')], logs: [loALog], templates, today: TODAY, restDay: 1, leave, dailyTimeBudget });
    expect(r.sessions.find((s) => s.id === 'long')?.scheduledDate).not.toBe(TODAY);
  });
});

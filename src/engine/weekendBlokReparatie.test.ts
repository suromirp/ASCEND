import { describe, it, expect, afterEach } from 'vitest';
import { setWeekendBlock } from './scheduler';
import { repairWeeks, type CheckInput } from './weekValidator';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import { addDays } from '../utils/dates';

// Warden op I-375: met het weekendblok uit zoeken de heuvels een andere dag. Lukt dat niet, dan houdt de lange
// duurloop zijn dag (docs/beslissingen/2026-11-02-48-uur-lange-duurloop.md, punt 2) en blijft de bevinding voor Week.
// Testdata is nagemaakt.

const { templates } = buildDefaultProgramData();
const MONDAY = '2026-10-19';
const SAT = addDays(MONDAY, 5);
const SUN = addDays(MONDAY, 6);
const row = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: MONDAY, status: 'planned', order: 0, ...extra });
const input = (sessions: PlannedSession[], extra: Partial<CheckInput> = {}): CheckInput => ({ sessions, logs: [], templates, today: MONDAY, restDay: 3, goalDay: '2027-08-01', ...extra });
const longRun = (r: ReturnType<typeof repairWeeks>) => r.sessions.find((s) => s.id === 'zo-long');

const day = { preferredMinutes: 240, softFlexMinutes: 30 };
const roomy = { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day };

afterEach(() => setWeekendBlock(true));

describe('Weekendblok uit: de lange duurloop houdt zijn dag', () => {
  const open = [row('ma', 'tpl_upper_a', MONDAY), row('wo', 'tpl_easy_run', addDays(MONDAY, 2)), row('za-hills', 'tpl_hill_intervals', SAT), row('zo-long', 'tpl_long_run', SUN)];

  it('met een vrije dag schuiven de heuvels, de lange duurloop blijft', () => {
    setWeekendBlock(false);
    const r = repairWeeks(input(open));
    expect(longRun(r)!.scheduledDate).toBe(SUN);
    expect(r.sessions.find((s) => s.id === 'za-hills')!.scheduledDate).not.toBe(SAT);
  });

  it('vastgezette heuvels: niets schuift, Week meldt het', () => {
    setWeekendBlock(false);
    const pinned = open.map((s) => (s.id === 'za-hills' ? { ...s, lock: { by: 'user' as const, at: '' } } : s));
    const r = repairWeeks(input(pinned));
    expect(longRun(r)!.scheduledDate).toBe(SUN);
    expect(r.sessions.find((s) => s.id === 'za-hills')!.scheduledDate).toBe(SAT);
    expect(r.remaining.some((f) => f.rule === 'LEG-SPACING' && f.sessionIds.includes('zo-long'))).toBe(true);
  });

  it('gelogde heuvels: de lange duurloop blijft op zondag', () => {
    setWeekendBlock(false);
    const logs: SessionLog[] = [{ id: 'l-hills', plannedSessionId: 'za-hills', templateId: 'tpl_hill_intervals', type: 'cardio', completedDate: SAT, completedAt: '', variant: 'full', durationMinutes: 35, source: 'manual' }];
    // De heuvels hebben al een log: nooit meer verplaatsen.
    const r = repairWeeks(input(open, { logs, today: addDays(MONDAY, 1), dailyTimeBudget: roomy }));
    expect(longRun(r)!.scheduledDate).toBe(SUN);
    expect(r.repairs.filter((x) => x.sessionId === 'zo-long')).toEqual([]);
  });

  it('een volle werkweek: de lange duurloop blijft op zondag (regressie)', () => {
    setWeekendBlock(false);
    const full = [
      row('ma', 'tpl_upper_a', MONDAY), row('di', 'tpl_easy_run', addDays(MONDAY, 1)), row('wo', 'tpl_upper_b', addDays(MONDAY, 2)),
      row('do', 'tpl_herstel', addDays(MONDAY, 3)), row('vr', 'tpl_easy_run', addDays(MONDAY, 4)),
      row('za-hills', 'tpl_hill_intervals', SAT), row('zo-long', 'tpl_long_run', SUN),
    ];
    // Een regressietest, geen toets van de fix: ook zonder de fix blijft de lange duurloop hier staan (I-381). Of de
    // heuvels ergens heen kunnen hangt van de andere regels af; `relocate` toetst de ruimte (`hasRoom`) alleen bij
    // een vakantie, vrije dagen of een tocht (weekValidator.ts).
    const r = repairWeeks(input(full));
    expect(longRun(r)!.scheduledDate).toBe(SUN);
    expect(r.repairs.filter((x) => x.sessionId === 'zo-long')).toEqual([]);
  });
});

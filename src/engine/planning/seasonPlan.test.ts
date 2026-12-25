import { describe, it, expect } from 'vitest';
import { buildSeasonPlan } from './seasonPlan';
import { layoutPhasesForGoal, PHASE_BASE } from './programLayout';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import type { PlannedSession } from '../../models/training';

const { templates } = buildDefaultProgramData();
const program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: layoutPhasesForGoal('2026-09-28', '2027-08-01', { [PHASE_BASE]: 4 })! };
const DAYS = ['tpl_herstel', 'tpl_upper_a', 'tpl_lower_a', 'tpl_easy_run', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
const planned: PlannedSession[] = Array.from({ length: 12 }, (_, w) => addDays('2026-09-28', w * 7)).flatMap((monday) =>
  DAYS.map((templateId, d) => ({ id: `${monday}-${d}`, templateId, scheduledDate: addDays(monday, d), weekStartDate: monday, status: 'planned' as const, order: d })));

describe('buildSeasonPlan', () => {
  it('one card per phase with its dates, the current one marked, and its weeks with the wave', () => {
    const plan = buildSeasonPlan(program, planned, [], templates, '2026-10-14');
    expect(plan.map((p) => p.name)).toEqual(['BASISFASE', 'OPBOUW', 'BERGCAPACITEIT', 'EXPEDITIEKLAAR', 'NAAR DE START']);
    expect(plan[0]).toMatchObject({ from: '2026-09-28', until: '2026-10-25', current: true });
    expect(plan[1].weeks.map((w) => w.waveLabel).slice(0, 4)).toEqual(['Wennen', 'Opbouwweek', 'Zwaarste week', 'Rustweek']);
    expect(plan[0].weeks[2]).toMatchObject({ number: 3, current: true });
    expect(plan[0].weeks[0].past).toBe(true);
  });

  it('says what changes: the long run growing, the hard sessions with their weekday', () => {
    const build = buildSeasonPlan(program, planned, [], templates, '2026-10-14')[1];
    expect(build.changes.find((c) => c.startsWith('Lange duurloop'))).toMatch(/tot \d+ min/);
    expect(build.changes).toContain('Zware training op zaterdag: heuvelintervallen');
    const thursday = planned.map((s) => (s.templateId === 'tpl_hill_intervals' ? { ...s, scheduledDate: addDays(s.scheduledDate, -2) } : s));
    expect(buildSeasonPlan(program, thursday, [], templates, '2026-10-14')[1].changes).toContain('Zware training op donderdag: heuvelintervallen');
    const mixed = planned.map((s) => (s.templateId === 'tpl_hill_intervals' && s.scheduledDate > '2026-11-10' ? { ...s, scheduledDate: addDays(s.scheduledDate, -2) } : s));
    expect(buildSeasonPlan(program, mixed, [], templates, '2026-10-14')[1].changes).toContain('Zware training: heuvelintervallen');
    expect(build.weeks[0].items.some((i) => i.kind === 'long' && i.label.startsWith('Lange duurloop'))).toBe(true);
  });
});

// In the season overview a training counts on the day it was done: a long run of Sunday that was done on Monday
// moves to the next week.
describe('x of n per week on the day it was done', () => {
  it('the week of the planning no longer counts it, the week it was done does', () => {
    const lr = planned.find((s) => s.templateId === 'tpl_long_run' && s.scheduledDate === '2026-10-04')!;
    const log = { id: 'l', plannedSessionId: lr.id, templateId: lr.templateId, type: 'hiking' as const, completedDate: '2026-10-05', completedAt: '2026-10-05T10:00:00Z', variant: 'full' as const, durationMinutes: 90, source: 'manual' as const };
    const weeks = buildSeasonPlan(program, planned, [log], templates, '2026-10-20').flatMap((p) => p.weeks);
    const before = buildSeasonPlan(program, planned, [], templates, '2026-10-20').flatMap((p) => p.weeks);
    const at = (ws: typeof weeks, start: string) => ws.find((w) => w.weekStart === start)!.done!;
    expect(at(weeks, '2026-09-28')).toEqual({ done: 0, planned: at(before, '2026-09-28').planned - 1 });
    expect(at(weeks, '2026-10-05')).toEqual({ done: 1, planned: at(before, '2026-10-05').planned + 1 });
  });
});

describe('the race block in the year view', () => {
  it('is said once, from the block start and not from the first tempo run', () => {
    const early: PlannedSession = { id: 'tempo', templateId: 'tpl_tempo_run', scheduledDate: '2026-10-01', weekStartDate: '2026-09-28', status: 'planned', order: 0 };
    const changes = buildSeasonPlan(program, [...planned, early], [], templates, '2026-09-28', undefined, ['2026-11-02']).flatMap((p) => p.changes);
    expect(changes.filter((c) => c.startsWith('Wedstrijdblok'))).toEqual([expect.stringContaining('vanaf 2 nov')]);
  });

  it('phases with the same shown name are one card with one line per kind of training', () => {
    const named = { ...program, phases: program.phases.map((p, i) => (i < 2 ? { ...p, name: 'AANLOOP' } : p)) };
    const [first] = buildSeasonPlan(named, planned, [], templates, '2026-10-14');
    expect(first.weeks).toHaveLength(program.phases[0].weekCount + program.phases[1].weekCount);
    expect(first.weeks.map((w) => w.weekInPhase)).toEqual(first.weeks.map((_, i) => i + 1));
    expect(first.changes.filter((c) => c.startsWith('Lange duurloop'))).toHaveLength(1);
  });
});

import { describe, it, expect, afterEach } from 'vitest';
import { freshnessAt, setFreshnessContext } from './scheduler';
import { legFatigueOn } from '../body/legFatigue';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';

// The planner and the leg card must give the same index for the same week.
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const TODAY = '2026-11-02';
const pattern = ['tpl_upper_a', 'tpl_lower_a', 'tpl_easy_run', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
const sessions: PlannedSession[] = Array.from({ length: 6 }, (_, w) => addDays(TODAY, 7 * w)).flatMap((monday) =>
  pattern.map((templateId, i) => ({ id: `${monday}-${templateId}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: mondayOfWeek(monday), status: 'planned' as const, order: i })),
);
// Planned lengths that differ from the template.
const minutesOf = (s: PlannedSession) => (s.templateId === 'tpl_long_run' ? 95 : s.templateId === 'tpl_lower_a' ? 60 : byId.get(s.templateId)!.durationVariants.full);

afterEach(() => setFreshnessContext(undefined));

describe('one leg index for planner and card', () => {
  it('gives the same number on a test day five weeks ahead', () => {
    const test = addDays(TODAY, 7 * 5 + 2);
    setFreshnessContext({ today: TODAY, bodyKg: 75, minutesOf });
    const planner = freshnessAt(test, sessions, byId, []).index;
    const card = legFatigueOn(test, { logs: [], plannedSessions: sessions, templates, today: TODAY, bodyKg: 75, minutesOf }).index;
    expect(planner).toBe(card);
    expect(planner).toBeGreaterThan(0);
  });

  it('counts the flat version of a hill training the same on both, and follows a tap at once', () => {
    const hills = sessions.find((s) => s.templateId === 'tpl_hill_intervals')!;
    const after = addDays(hills.scheduledDate, 1);
    let places: Record<string, string> = {};
    setFreshnessContext({ today: TODAY, bodyKg: 75, minutesOf, places: () => places });
    const card = () => legFatigueOn(after, { logs: [], plannedSessions: sessions, templates, today: TODAY, bodyKg: 75, minutesOf, places }).index;
    const hilly = freshnessAt(after, sessions, byId, []).index;
    expect(card()).toBe(hilly);
    places = { [hills.id]: 'hill_blocks_flat' };
    const flat = freshnessAt(after, sessions, byId, []).index;
    expect(flat).toBeLessThan(hilly);
    expect(card()).toBe(flat);
  });

  it('without the context the planner still works on the template lengths', () => {
    const test = addDays(TODAY, 9);
    expect(freshnessAt(test, sessions, byId, []).index).toBeGreaterThan(0);
  });
});

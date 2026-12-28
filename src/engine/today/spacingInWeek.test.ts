import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { heavyAxes, isIntentionalBackToBack } from '../planning/scheduler';
import { weekConcerns } from '../week/weekConcerns';
import { computeAdvice } from './adviceEngine';

// Vandaag has no card about two heavy days in a row when no better day is free, because Week names them. That holds only
// while Week really does, so made-up weeks check it.
describe('two heavy days in a row without a free day', () => {
  const { templates, program } = buildDefaultProgramData();
  const byId = new Map(templates.map((t) => [t.id, t]));
  const pool = templates.filter((t) => t.type !== 'recovery' && t.id !== 'tpl_race').map((t) => t.id);
  const monday = '2026-10-05';

  it('Vandaag only comes with a proposal, and Week names every pair that is left', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let left = 0;
    for (let n = 0; n < 400; n++) {
      const sessions: PlannedSession[] = Array.from({ length: 7 }, (_, d) => d).filter(() => random() < 0.9).map((d) => ({
        id: `s${d}`, templateId: pool[Math.floor(random() * pool.length)], scheduledDate: addDays(monday, d), weekStartDate: mondayOfWeek(monday), status: 'planned', order: 0,
      }));
      const spacing = computeAdvice({ logs: [], plannedSessions: sessions, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: monday })
        .filter((a) => a.ruleId === 'SAME-MUSCLE-SPACING');
      expect(spacing.every((a) => a.proposal)).toBe(true);
      const moved = new Set(spacing.flatMap((a) => a.proposal!.changes.map((c) => c.plannedSessionId)));
      const concerns = weekConcerns({ sessions, logs: [], templates, today: monday, program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic' }, monday);
      for (const b of sessions) {
        const a = sessions.find((s) => s.scheduledDate === addDays(b.scheduledDate, -1));
        if (!a || moved.has(b.id)) continue;
        const [ta, tb] = [byId.get(a.templateId)!, byId.get(b.templateId)!];
        // Two strength days, so the setting for legs after the long run and the pairs on purpose stay out of it.
        if (ta.type !== 'strength' || tb.type !== 'strength' || isIntentionalBackToBack(ta, tb) || !heavyAxes(ta).some((x) => heavyAxes(tb).includes(x))) continue;
        left++;
        expect(concerns.some((c) => c.finding.sessionIds.includes(a.id) && c.finding.sessionIds.includes(b.id))).toBe(true);
      }
    }
    expect(left).toBeGreaterThan(20);
  });

  // Week names neither of these in the week of today, so the card stays.
  it('the card stays for a leg day after a race, and for a pair over the border of the week', () => {
    const row = (templateId: string, date: string): PlannedSession => ({ id: `${templateId}@${date}`, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0 });
    // Every day after the pair is taken by another leg day, so nothing can move.
    const ruleOf = (sessions: PlannedSession[], asOf: string) => computeAdvice({ logs: [], plannedSessions: sessions, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf })
      .find((a) => a.ruleId === 'SAME-MUSCLE-SPACING');
    const afterRace = ruleOf([row('tpl_race', '2026-10-10'), row('tpl_lower_a', '2026-10-11')], '2026-10-09');
    expect(afterRace?.effect).toContain('geen dag met 48 uur ertussen');
    const next = ruleOf([row('tpl_lower_a', '2026-10-11'), row('tpl_lower_b', '2026-10-12'), row('tpl_mountain_hike', '2026-10-14'), row('tpl_lower_a', '2026-10-16'), row('tpl_hike_day_one', '2026-10-18')], '2026-10-11');
    expect(next?.trigger).toBe('same_muscles_back_to_back');
    expect(next?.proposal).toBeUndefined();
  });
});

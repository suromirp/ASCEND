import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from './defaultProgram';
import { isLegHeavyTemplate, isIntentionalBackToBack } from '../engine/planning/scheduler';
import { daysBetween } from '../utils/dates';
import { resolveEffectiveStressProfile } from '../engine/body/stressProfile';

// The week was designed by hand and nothing at the start moves it, so a changed defaultDayOfWeek could put two heavy
// leg days next to each other unnoticed. This test guards that.
describe('buildDefaultProgramData: default week respects Fase 2 leg-heavy spacing', () => {
  it('never places two leg-heavy sessions within 1 calendar day of each other, except the intentional weekend exception', () => {
    const { templates, plannedSessions } = buildDefaultProgramData();
    const templateById = new Map(templates.map((t) => [t.id, t]));

    const legHeavySessions = plannedSessions
      .filter((s) => isLegHeavyTemplate(templateById.get(s.templateId)!))
      .sort((a, b) => (a.scheduledDate < b.scheduledDate ? -1 : 1));

    // Otherwise the check below proves nothing.
    expect(legHeavySessions.length).toBeGreaterThan(0);

    for (let i = 0; i < legHeavySessions.length - 1; i++) {
      const a = legHeavySessions[i];
      const b = legHeavySessions[i + 1];
      const gap = Math.abs(daysBetween(a.scheduledDate, b.scheduledDate));
      if (gap <= 1 && !isIntentionalBackToBack(templateById.get(a.templateId)!, templateById.get(b.templateId)!)) {
        throw new Error(`Unintentional leg-heavy conflict: ${a.templateId} (${a.scheduledDate}) and ${b.templateId} (${b.scheduledDate}) are ${gap} day(s) apart`);
      }
    }
  });

  it('the weekend hill-intervals + long-run pairing is the one deliberate exception, still leg-heavy on both sides', () => {
    const { templates } = buildDefaultProgramData();
    const templateById = new Map(templates.map((t) => [t.id, t]));
    expect(isLegHeavyTemplate(templateById.get('tpl_hill_intervals')!)).toBe(true);
    expect(isLegHeavyTemplate(templateById.get('tpl_long_run')!)).toBe(true);
    expect(isIntentionalBackToBack(templateById.get('tpl_hill_intervals')!, templateById.get('tpl_long_run')!)).toBe(true);
  });
});

// The same rule for the upper body. Two trainings that are both heavy for the same muscles stay at least 48 hours
// apart, unless the program marks the pair as intended.
describe('buildDefaultProgramData — same heavy muscles never on consecutive days', () => {
  it('keeps every pair of sessions heavy on the same axis at least 2 days apart', () => {
    const { templates, plannedSessions } = buildDefaultProgramData();
    const templateById = new Map(templates.map((t) => [t.id, t]));
    const axes = ['upperBodyLoad', 'lowerBodyLoad'] as const;
    const heavy = (id: string) => axes.filter((a) => resolveEffectiveStressProfile(templateById.get(id)!)[a] === 'heavy');
    // A full week: the first one only holds the days from install on.
    const fullWeekStart = plannedSessions[plannedSessions.length - 1].weekStartDate;
    const week = plannedSessions.filter((s) => s.weekStartDate === fullWeekStart);
    for (const a of week) {
      for (const b of week) {
        if (a.id >= b.id) continue;
        const shared = heavy(a.templateId).filter((x) => heavy(b.templateId).includes(x));
        if (shared.length === 0) continue;
        const gap = Math.abs(daysBetween(a.scheduledDate, b.scheduledDate));
        if (gap <= 1 && !isIntentionalBackToBack(templateById.get(a.templateId)!, templateById.get(b.templateId)!)) {
          throw new Error(`${a.templateId} and ${b.templateId} are heavy for ${shared.join('/')} only ${gap} day(s) apart`);
        }
      }
    }
    const upperA = week.find((s) => s.templateId === 'tpl_upper_a')!;
    const upperB = week.find((s) => s.templateId === 'tpl_upper_b')!;
    expect(Math.abs(daysBetween(upperA.scheduledDate, upperB.scheduledDate))).toBeGreaterThanOrEqual(2);
  });
});

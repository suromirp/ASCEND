import { describe, it, expect } from 'vitest';
import { resolveEffectiveFullDuration } from './substitutions';
import type { SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';

// A Monday, where week 1 of the program begins.
const START = '2026-01-05';

function fourPhaseProgram(): Program {
  return {
    id: 'prog', name: 'Test Programma', startDate: START,
    phases: [
      { id: 'phase_1', name: 'BASISFASE', order: 1, weekCount: 4 },
      { id: 'phase_2', name: 'OPBOUW', order: 2, weekCount: 4 },
      { id: 'phase_3', name: 'BERGCAPACITEIT', order: 3, weekCount: 4 },
      { id: 'phase_4', name: 'EXPEDITIEKLAAR', order: 4, weekCount: 4 },
    ],
  };
}

const tplEasyRun: SessionTemplate = {
  id: 'tpl_easy_run', name: 'Easy Run', type: 'cardio', durationVariants: { full: 35 },
  weeklyProgression: [
    { weekInPhase: 1, targetMinutes: 30, note: 'Wennen' },
    { weekInPhase: 2, targetMinutes: 35, note: 'Opbouw' },
    { weekInPhase: 3, targetMinutes: 40, note: 'Zwaarste week' },
    { weekInPhase: 4, targetMinutes: 27, note: 'Deload' },
  ],
};

function mondayOfWeek(weekNumber: number): string {
  // `weekNumber` counts from 1, and `START` is the Monday of week 1.
  const d = new Date(START);
  d.setUTCDate(d.getUTCDate() + (weekNumber - 1) * 7);
  return d.toISOString().slice(0, 10);
}

describe('resolveEffectiveFullDuration: weeklyProgression cross-phase carry-over', () => {
  it('the first cycle (weeks 1-4, phase 1) is completely unaffected — exact same numbers as before the fix', () => {
    const program = fourPhaseProgram();
    expect(resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(1), program)).toBe(30);
    expect(resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(2), program)).toBe(35);
    expect(resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(3), program)).toBe(40);
    expect(resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(4), program)).toBe(27);
  });

  it('Test PROGRESSION-CYCLE-CARRYOVER: phase 2 (Opbouw, weeks 5-8) builds the runs on by 10% instead of resetting to phase 1\'s numbers', () => {
    const program = fourPhaseProgram();
    // Week 5 is week 1 of its phase again, but in the first wave of the building phase, so 1.1 times as long.
    expect(resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(5), program)).toBe(Math.round(30 * 1.1));
    expect(resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(6), program)).toBe(Math.round(35 * 1.1));
    expect(resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(7), program)).toBe(Math.round(40 * 1.1));
    expect(resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(8), program)).toBe(Math.round(27 * 1.1));
    // A phase must never repeat the numbers of the one before.
    expect(resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(5), program)).not.toBe(30);
  });

  it('later cycles keep compounding, each strictly higher than the last, and stay bounded by the cap', () => {
    const program = fourPhaseProgram();
    // The peak of phase 1.
    const week3 = resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(3), program);
    // The peak of phase 2.
    const week7 = resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(7), program);
    // The peak of phase 3.
    const week11 = resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(11), program);
    // The peak of phase 4.
    const week15 = resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(15), program);
    expect(week7).toBeGreaterThan(week3);
    expect(week11).toBeGreaterThan(week7);
    expect(week15).toBeGreaterThan(week11);
    // 1 + 0.08 * 3 = 1.24, below the cap of 1.3 in a program of 16 weeks.
    expect(week15).toBe(Math.round(40 * 1.24));
  });

  it('falls back to the static duration outside the program\'s span (resolveProgramWeek returns null)', () => {
    const program = fourPhaseProgram();
    // The full duration of the template.
    expect(resolveEffectiveFullDuration(tplEasyRun, mondayOfWeek(99), program)).toBe(35);
  });

  it('a template with no weeklyProgression is untouched by any of this', () => {
    const tplStrength: SessionTemplate = { id: 'tpl_upper_a', name: 'Upper A', type: 'strength', durationVariants: { full: 75 } };
    const program = fourPhaseProgram();
    expect(resolveEffectiveFullDuration(tplStrength, mondayOfWeek(9), program)).toBe(75);
  });
});

describe('fixed length of one session', () => {
  it('wins over the week\'s progression for that template and date only', async () => {
    const { setFixedSessionMinutes, resolveEffectiveFullDuration: full } = await import('./substitutions');
    const { buildDefaultProgramData } = await import('../../data/defaultProgram');
    const { templates: tpls, program: prog } = buildDefaultProgramData();
    const lr = tpls.find((t) => t.id === 'tpl_long_run')!;
    const before = full(lr, '2026-10-12', prog);
    setFixedSessionMinutes([{ templateId: 'tpl_long_run', scheduledDate: '2026-10-12', plannedMinutes: 45 }]);
    expect(full(lr, '2026-10-12', prog)).toBe(45);
    expect(full(lr, '2026-10-18', prog)).not.toBe(45);
    setFixedSessionMinutes([]);
    expect(full(lr, '2026-10-12', prog)).toBe(before);
  });
});

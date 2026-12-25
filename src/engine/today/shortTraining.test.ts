import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { Program } from '../../models/program';
import type { SessionLog } from '../../models/training';
import { isShortTraining } from './shortTraining';
import { resolveEffectiveFullDuration } from '../planning/substitutions';

const { templates } = buildDefaultProgramData();
const t = (id: string) => templates.find((x) => x.id === id)!;
const program: Program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: [{ id: 'phase_1', name: 'BASISFASE', order: 1, weekCount: 4 }] };
const DATE = '2026-09-29';
const log = (extra: Partial<SessionLog>): SessionLog => ({ id: 'l', templateId: 'x', type: 'cardio', completedDate: DATE, completedAt: `${DATE}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual', ...extra });

describe('isShortTraining: the limit of half', () => {
  it('duration: exactly half is not short, just under it is', () => {
    const run = t('tpl_easy_run');
    const planned = resolveEffectiveFullDuration(run, DATE, program);
    expect(planned % 2).toBe(0);
    expect(isShortTraining(log({ durationMinutes: planned / 2 }), run, program)).toBe(false);
    expect(isShortTraining(log({ durationMinutes: planned / 2 - 1 }), run, program)).toBe(true);
  });
  it('working sets: exactly half is not short, one less is', () => {
    const upper = t('tpl_upper_a');
    const planned = upper.exercises!.reduce((n, e) => n + e.sets, 0);
    const sets = (n: number) => [{ exerciseId: upper.exercises![0].id, exerciseName: 'x', sets: Array.from({ length: n }, () => ({ reps: 8, weightKg: 20 })) }];
    const minutes = resolveEffectiveFullDuration(upper, DATE, program);
    expect(isShortTraining(log({ type: 'strength', durationMinutes: minutes, strengthData: sets(Math.ceil(planned / 2)) }), upper, program)).toBe(false);
    expect(isShortTraining(log({ type: 'strength', durationMinutes: minutes, strengthData: sets(Math.ceil(planned / 2) - 1) }), upper, program)).toBe(true);
  });
  it('a log without working sets or without duration is never short', () => {
    const upper = t('tpl_upper_a');
    expect(isShortTraining(log({ type: 'strength', durationMinutes: 0 }), upper, program)).toBe(false);
    expect(isShortTraining(log({ durationMinutes: undefined as unknown as number }), t('tpl_easy_run'), program)).toBe(false);
  });
});

describe('isShortTraining: old short and minimum logs stay as they were', () => {
  // A generated training without extra exercises: its short variant was as large as the whole when these logs were
  // made.
  const generated = { ...t('tpl_upper_a'), exercises: [0, 1, 2].map((i) => ({ id: `g${i}`, exerciseName: `g${i}`, sets: 4, reps: '8', priority: i === 0 ? ('core' as const) : ('accessory' as const) })) };
  const sets = (n: number) => [{ exerciseId: 'g0', exerciseName: 'g0', sets: Array.from({ length: n }, () => ({ reps: 8, weightKg: 20 })) }];
  it('a short log with 5 of 12 planned sets is still short, even though the short mode is shorter now', () => {
    expect(isShortTraining(log({ type: 'strength', variant: 'short', durationMinutes: 0, strengthData: sets(5) }), generated, program)).toBe(true);
    expect(isShortTraining(log({ type: 'strength', variant: 'short', durationMinutes: 0, strengthData: sets(6) }), generated, program)).toBe(false);
  });
  it('a minimum log is checked against the core of back then: 2 of 4 is not short, 1 is', () => {
    expect(isShortTraining(log({ type: 'strength', variant: 'minimum', durationMinutes: 0, strengthData: sets(2) }), generated, program)).toBe(false);
    expect(isShortTraining(log({ type: 'strength', variant: 'minimum', durationMinutes: 0, strengthData: sets(1) }), generated, program)).toBe(true);
  });
  it('a minimum log of a training without a core had nothing planned and so is never short', () => {
    const noCore = { ...generated, exercises: generated.exercises.map((e) => ({ ...e, priority: 'accessory' as const })) };
    expect(isShortTraining(log({ type: 'strength', variant: 'minimum', durationMinutes: 0, strengthData: sets(1) }), noCore, program)).toBe(false);
  });
});

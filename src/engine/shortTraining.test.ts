import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { Program } from '../models/program';
import type { SessionLog } from '../models/training';
import { isShortTraining } from './shortTraining';
import { resolveEffectiveFullDuration } from './substitutions';

const { templates } = buildDefaultProgramData();
const t = (id: string) => templates.find((x) => x.id === id)!;
const program: Program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: [{ id: 'phase_1', name: 'BASISFASE', order: 1, weekCount: 4 }] };
const DATE = '2026-09-29';
const log = (extra: Partial<SessionLog>): SessionLog => ({ id: 'l', templateId: 'x', type: 'cardio', completedDate: DATE, completedAt: `${DATE}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual', ...extra });

describe('isShortTraining: de grens van de helft', () => {
  it('duur: precies de helft is niet kort, net eronder wel', () => {
    const run = t('tpl_easy_run');
    const planned = resolveEffectiveFullDuration(run, DATE, program);
    expect(planned % 2).toBe(0);
    expect(isShortTraining(log({ durationMinutes: planned / 2 }), run, program)).toBe(false);
    expect(isShortTraining(log({ durationMinutes: planned / 2 - 1 }), run, program)).toBe(true);
  });
  it('werksets: precies de helft is niet kort, één minder wel', () => {
    const upper = t('tpl_upper_a');
    const planned = upper.exercises!.reduce((n, e) => n + e.sets, 0);
    const sets = (n: number) => [{ exerciseId: upper.exercises![0].id, exerciseName: 'x', sets: Array.from({ length: n }, () => ({ reps: 8, weightKg: 20 })) }];
    const minutes = resolveEffectiveFullDuration(upper, DATE, program);
    expect(isShortTraining(log({ type: 'strength', durationMinutes: minutes, strengthData: sets(Math.ceil(planned / 2)) }), upper, program)).toBe(false);
    expect(isShortTraining(log({ type: 'strength', durationMinutes: minutes, strengthData: sets(Math.ceil(planned / 2) - 1) }), upper, program)).toBe(true);
  });
  it('een log zonder werksets of zonder duur is nooit kort', () => {
    const upper = t('tpl_upper_a');
    expect(isShortTraining(log({ type: 'strength', durationMinutes: 0 }), upper, program)).toBe(false);
    expect(isShortTraining(log({ durationMinutes: undefined as unknown as number }), t('tpl_easy_run'), program)).toBe(false);
  });
});

describe('isShortTraining: oude short en minimum logs blijven zoals ze waren (I-417)', () => {
  // Een gegenereerde training heeft geen extra oefeningen: de korte stand was toen even groot als de hele.
  const generated = { ...t('tpl_upper_a'), exercises: [0, 1, 2].map((i) => ({ id: `g${i}`, exerciseName: `g${i}`, sets: 4, reps: '8', priority: i === 0 ? ('core' as const) : ('accessory' as const) })) };
  const sets = (n: number) => [{ exerciseId: 'g0', exerciseName: 'g0', sets: Array.from({ length: n }, () => ({ reps: 8, weightKg: 20 })) }];
  it('een short log met 5 van 12 geplande sets is nog steeds kort, ook al is de korte stand nu korter', () => {
    expect(isShortTraining(log({ type: 'strength', variant: 'short', durationMinutes: 0, strengthData: sets(5) }), generated, program)).toBe(true);
    expect(isShortTraining(log({ type: 'strength', variant: 'short', durationMinutes: 0, strengthData: sets(6) }), generated, program)).toBe(false);
  });
  it('een minimum log toetst aan de kern van toen: 2 van 4 is niet kort, 1 wel', () => {
    expect(isShortTraining(log({ type: 'strength', variant: 'minimum', durationMinutes: 0, strengthData: sets(2) }), generated, program)).toBe(false);
    expect(isShortTraining(log({ type: 'strength', variant: 'minimum', durationMinutes: 0, strengthData: sets(1) }), generated, program)).toBe(true);
  });
  it('een minimum log van een training zonder kern had niets gepland en is dus nooit kort', () => {
    const noCore = { ...generated, exercises: generated.exercises.map((e) => ({ ...e, priority: 'accessory' as const })) };
    expect(isShortTraining(log({ type: 'strength', variant: 'minimum', durationMinutes: 0, strengthData: sets(1) }), noCore, program)).toBe(false);
  });
});

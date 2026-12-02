import { describe, it, expect } from 'vitest';
import { buildWeekReview, reviewWeekFor } from './weekReview';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import type { Program } from '../models/program';
import type { InjuryNote } from '../models/injury';

const { templates } = buildDefaultProgramData();
const program: Program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: [{ id: 'phase_1', name: 'BASISFASE', order: 1, weekCount: 4 }, { id: 'phase_2', name: 'OPBOUW', order: 2, weekCount: 4 }] };
const W = '2026-10-05';
const ps = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: W, status: 'planned', order: 0 });
const log = (plannedSessionId: string, templateId: string, date: string, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l-${plannedSessionId}`, plannedSessionId, templateId, type: templates.find((t) => t.id === templateId)!.type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual', ...extra,
});
const week = [
  ps('rest', 'tpl_herstel', '2026-10-05'), ps('ua', 'tpl_upper_a', '2026-10-06'), ps('la', 'tpl_lower_a', '2026-10-07'),
  ps('er', 'tpl_easy_run', '2026-10-08'), ps('ub', 'tpl_upper_b', '2026-10-09'), ps('hi', 'tpl_hill_intervals', '2026-10-10'), ps('lr', 'tpl_long_run', '2026-10-11'),
];

describe('buildWeekReview', () => {
  it('counts trainings without the rest day and bundles what was missed into one line', () => {
    const logs = [
      log('ua', 'tpl_upper_a', '2026-10-06'), log('la', 'tpl_lower_a', '2026-10-07'),
      log('er', 'tpl_easy_run', '2026-10-08', { cardioData: { durationMinutes: 30, distanceKm: 5.2, modality: 'run_outdoor', source: 'manual' } }),
      log('ub', 'tpl_upper_b', '2026-10-09'),
    ];
    const review = buildWeekReview({ weekStart: W, plannedSessions: week, logs, templates, program, planChangeLog: [], asOf: '2026-10-12' })!;
    expect(review.planned).toBe(6);
    expect(review.done).toBe(4);
    expect(review.missed).toEqual(['Heuvelintervallen', 'Lange duurloop']);
    expect(review.perSport).toEqual(['Hardlopen: 5,2 km']);
    expect(review.advice[0]).toContain('2 trainingen gemist');
    expect(review.advice[0]).toContain('komt na Akkoord op een vrije dag');
    expect(review.title).toBe('Basisfase, week 2 van 4');
  });

  it('een gemiste training die je naar later zette blijft niet liggen: alleen de nieuwe rij telt', () => {
    const old: PlannedSession = { ...ps('ua', 'tpl_upper_a', '2026-10-06'), status: 'skipped', lock: { by: 'user', at: '2026-10-07T08:00:00Z' } };
    const moved: PlannedSession = { ...ps('ua2', 'tpl_upper_a', '2026-10-07'), catchUp: { fromId: 'ua', fromDate: '2026-10-06' }, lock: { by: 'user', at: '2026-10-07T08:00:00Z' } };
    const planned = [ps('la', 'tpl_lower_a', '2026-10-05'), old, moved];
    const review = buildWeekReview({ weekStart: W, plannedSessions: planned, logs: [log('la', 'tpl_lower_a', '2026-10-05')], templates, program, planChangeLog: [], asOf: '2026-10-07' })!;
    expect(review.missed).toEqual([]);
    expect(review.planned).toBe(2);
  });

  it('I-251: pijn die al als klacht bij Lichaam staat, heet bekend en vraagt niet om melden', () => {
    const logs = [
      log('ua', 'tpl_upper_a', '2026-10-06', { painReports: [{ area: 'Knie', score: 4 }] }),
      log('la', 'tpl_lower_a', '2026-10-07', { painReports: [{ area: 'Knie', score: 4 }] }),
    ];
    const run = (injuries?: InjuryNote[]) => buildWeekReview({ weekStart: W, plannedSessions: week, logs, templates, program, planChangeLog: [], asOf: '2026-10-12', injuries })!;
    expect(run().painKnown).toBeFalsy();
    expect(run([]).painKnown).toBe(false);
    const note: InjuryNote = { id: 'n1', date: '2026-10-06', bodyPart: 'Knie', severity: 'matig', kind: 'pijn', fromLogId: 'ua' };
    const known = run([note]);
    expect(known.painKnown).toBe(true);
    const text = known.advice.join(' ');
    expect(text).toContain('Het staat bij Lichaam');
    expect(text).not.toContain('Meld het bij Lichaam');
    expect(run([{ ...note, resolvedDate: '2026-10-08' }]).painKnown).toBe(false);
    expect(run([{ ...note, resolvedDate: '2026-10-20' }]).painKnown).toBe(true);
    expect(run([{ ...note, bodyPart: 'Enkel' }]).painKnown).toBe(false);
  });

  it('says so when everything was done, and flags trainings that felt much harder than planned', () => {
    const logs = week.filter((s) => s.templateId !== 'tpl_herstel').map((s) => log(s.id, s.templateId, s.scheduledDate, s.templateId === 'tpl_easy_run' || s.templateId === 'tpl_long_run' ? { rpe: 7 } : {}));
    const review = buildWeekReview({ weekStart: W, plannedSessions: week, logs, templates, program, planChangeLog: [], asOf: '2026-10-11' })!;
    expect(review.advice[0]).toBe('Alles gedaan wat gepland stond. Zo bouw je op.');
    expect(review.heavier).toBe(2);
    expect(review.advice.some((a) => a.includes('zwaarder dan gepland'))).toBe(true);
  });

  it('punt C: alles afgevinkt maar een training met 2 sets is niet "alles gedaan"', () => {
    const upper = templates.find((t) => t.id === 'tpl_upper_a')!;
    const twoSets = [{ exerciseId: upper.exercises![0].id, exerciseName: 'x', sets: [{ reps: 8, weightKg: 20 }, { reps: 8, weightKg: 20 }] }];
    const logs = week.filter((s) => s.templateId !== 'tpl_herstel').map((s) => log(s.id, s.templateId, s.scheduledDate, s.templateId === 'tpl_upper_a' ? { strengthData: twoSets } : {}));
    const review = buildWeekReview({ weekStart: W, plannedSessions: week, logs, templates, program, planChangeLog: [], asOf: '2026-10-11' })!;
    expect(review.done).toBe(review.planned);
    expect(review.advice[0]).toBe('Elke training gedaan, één korter dan gepland. Dat telt ook.');
    expect(review.advice.join(' ')).not.toContain('Alles gedaan');
  });

  // Production feedback: "4 van 4, alles gedaan" while the hill intervals
  // and the easy run had been skipped.
  it('counts a skipped training as planned and not done, but not one ASCEND took out itself', () => {
    const skipped = (s: PlannedSession): PlannedSession => ({ ...s, status: 'skipped' });
    const planned = [
      week[0], week[1], week[2], skipped(week[3]), week[4], skipped(week[5]), week[6],
      { ...ps('old', 'tpl_upper_a', '2026-10-09'), status: 'skipped' as const },
    ];
    const logs = ['ua', 'la', 'ub', 'lr'].map((id) => log(id, planned.find((s) => s.id === id)!.templateId, planned.find((s) => s.id === id)!.scheduledDate));
    const ascendRemoval = { id: 'x', trigger: 'strength_program_changed' as const, issue: '', alternatives: [], consequences: '', explanation: '', createdAt: '2026-10-04T10:00:00Z', resolvedAt: '2026-10-04T10:00:00Z', resolution: 'accepted' as const, changes: [{ plannedSessionId: 'old', action: 'remove' as const, reason: '' }] };
    const review = buildWeekReview({ weekStart: W, plannedSessions: planned, logs, templates, program, planChangeLog: [ascendRemoval], asOf: '2026-10-12' })!;
    expect(review.done).toBe(4);
    expect(review.planned).toBe(6);
    // Overgeslagen telt als gepland en niet gedaan, maar heet niet gemist: Week toont hem als overgeslagen
    // (docs/beslissingen/2026-11-15-week-telling-zonder-sportschool.md).
    expect(review.missed).toEqual([]);
    expect(review.advice.join(' ')).not.toContain('Alles gedaan');
  });

  it('reviews no week before week 1', () => {
    expect(buildWeekReview({ weekStart: '2026-09-21', plannedSessions: [], logs: [], templates, program, planChangeLog: [], asOf: '2026-10-05' })).toBeNull();
  });

  it('shows this week on Sunday and last week on Monday', () => {
    expect(reviewWeekFor('2026-10-11', 7)).toBe('2026-10-05');
    expect(reviewWeekFor('2026-10-12', 1)).toBe('2026-10-05');
    expect(reviewWeekFor('2026-10-08', 4)).toBeUndefined();
  });
});

describe('the weekly question about trouble', () => {
  const review = (check?: { trouble: 'geen' | 'wel_gewoon' | 'minder' | 'niet_kunnen'; area?: string; severity?: 'mild' | 'matig' | 'ernstig' }) =>
    buildWeekReview({ weekStart: W, plannedSessions: week, logs: [log('ua', 'tpl_upper_a', '2026-10-06')], templates, program, planChangeLog: [], asOf: '2026-10-12', weeklyChecks: check ? [{ weekStart: W, ...check }] : [] })!;

  it('no trouble, or no answer: nothing to say', () => {
    expect(review({ trouble: 'geen' }).advice.join(' ')).not.toContain('klacht');
    expect(review().weeklyCheck).toBeUndefined();
  });

  it('trouble that kept you from training: no build-up next week, and write it down under Lichaam', () => {
    expect(review({ trouble: 'niet_kunnen', area: 'Kuit' }).advice[0]).toContain('niet verder op');
    expect(review({ trouble: 'minder', area: 'Knie', severity: 'matig' }).advice[0]).toContain('zonder extra opbouw');
    expect(review({ trouble: 'wel_gewoon', severity: 'mild' }).advice.join(' ')).toContain('lichte klacht');
  });

  it('a report from the card "Hoe voelt je lijf?" still reads: moderate pain holds the build-up, a trouble-free soreness says nothing', () => {
    const matig = review({ trouble: 'wel_gewoon', area: 'Knie', severity: 'matig' }).advice[0];
    expect(matig).toContain('matige pijn aan je knie');
    expect(matig).toContain('zonder extra opbouw');
    expect(matig).not.toContain('hielden je');
    expect(review({ trouble: 'geen', area: 'Quadriceps' }).advice.join(' ')).not.toContain('klacht');
  });
});

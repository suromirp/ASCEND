import { describe, it, expect } from 'vitest';
import type { MorningCheckIn } from '../../models/checkIn';
import { morningSignals, recentPainSpot, shouldAskCheckIn, tiredStreak } from './wellbeing';
import { hasSignificantPain, isStopPain, painReports } from './pain';
import { computeAdvice, describeMorningPreview, legEaseMoveAdvice, previewLegCard, previewMorningAdvice, type AdviceInputs } from '../today/adviceEngine';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { legDaySignals, legEaseCardSession, morningRestDay, soreFromNotes } from './legDayEase';
import { legSorenessList } from './legSoreness';
import { legsAnswerText } from './morningCard';

const { templates } = buildDefaultProgramData();
const log = (date: string, extra: Partial<SessionLog> = {}): SessionLog => ({ id: `l-${date}`, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual', ...extra });
const ps = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-11-02', status: 'planned', order: 0 });

describe('pain on a spot', () => {
  it('1 or 2 holds nothing back, 3 or more does; older logs without a score count as 4', () => {
    expect(hasSignificantPain(log('2026-11-01', { painReports: [{ area: 'Knie', score: 2 }] }))).toBe(false);
    expect(hasSignificantPain(log('2026-11-01', { painReports: [{ area: 'Knie', score: 3 }] }))).toBe(true);
    expect(painReports(log('2026-11-01', { painAreas: ['Kuit'] }))).toEqual([{ area: 'Kuit', score: 4 }]);
    // Worse while going on, or on a bone: never acceptable pain.
    expect(hasSignificantPain(log('2026-11-01', { painReports: [{ area: 'Scheen', score: 2, onBone: true }] }))).toBe(true);
    expect(isStopPain({ area: 'Knie', score: 6 })).toBe(true);
    expect(isStopPain({ area: 'Knie', score: 4 })).toBe(false);
  });
});

describe('the morning check-in', () => {
  it('is asked on a training day and the day after heavy legs or pain, once a day', () => {
    expect(shouldAskCheckIn('2026-11-03', [], [], [ps('a', 'tpl_easy_run', '2026-11-03')], templates)).toBe(true);
    expect(shouldAskCheckIn('2026-11-03', [], [], [], templates)).toBe(false);
    expect(shouldAskCheckIn('2026-11-03', [], [log('2026-11-02', { templateId: 'tpl_lower_a', type: 'strength' })], [], templates)).toBe(true);
    expect(shouldAskCheckIn('2026-11-03', [{ date: '2026-11-03', allNormal: true }], [], [ps('a', 'tpl_easy_run', '2026-11-03')], templates)).toBe(false);
  });

  it('reads soreness, fatigue and a worse pain spot apart', () => {
    expect(morningSignals({ date: 'd', legs: 'spierpijn', energy: 'gewoon', sleep: 'goed' }, [])).toMatchObject({ sore: 'spierpijn', negatives: 0, rest: false });
    expect(morningSignals({ date: 'd', legs: 'fris', energy: 'moe', sleep: 'slecht' }, []).rest).toBe(true);
    expect(morningSignals({ date: 'd', legs: 'fris', energy: 'op', sleep: 'goed' }, []).rest).toBe(true);
    const logs = [log('2026-11-02', { painReports: [{ area: 'Knie', score: 3 }] })];
    expect(recentPainSpot('2026-11-03', logs)).toMatchObject({ area: 'Knie', lastScore: 3 });
    expect(morningSignals({ date: '2026-11-03', legs: 'fris', energy: 'fit', sleep: 'goed', spot: { area: 'Knie', score: 5 } }, logs).spotWorse).toMatchObject({ score: 5, lastScore: 3 });
    expect(morningSignals({ date: '2026-11-03', legs: 'fris', energy: 'fit', sleep: 'goed', spot: { area: 'Knie', score: 3 } }, logs).spotWorse).toBeUndefined();
  });

  it('a pain spot you already answered an earlier morning does not come back; a new log with pain does', () => {
    const logs = [log('2026-11-02', { painReports: [{ area: 'Knie', score: 4 }] })];
    const answered = [{ date: '2026-11-03', spot: { area: 'Knie', score: 2 } }];
    expect(recentPainSpot('2026-11-04', logs, answered)).toBeUndefined();
    // On the same morning it stays, so that Wijzigen works.
    expect(recentPainSpot('2026-11-03', logs, answered)).toMatchObject({ area: 'Knie' });
    // A morning without the pain question, or with another spot, does not answer it.
    expect(recentPainSpot('2026-11-04', logs, [{ date: '2026-11-03', allNormal: true }])).toMatchObject({ area: 'Knie' });
    expect(recentPainSpot('2026-11-04', logs, [{ date: '2026-11-03', spot: { area: 'Enkel', score: 1 } }])).toMatchObject({ area: 'Knie' });
    // An answer from before the log does not count.
    expect(recentPainSpot('2026-11-04', logs, [{ date: '2026-11-01', spot: { area: 'Knie', score: 1 } }])).toMatchObject({ area: 'Knie' });
    // New pain after the answer: the question comes back.
    const again = [...logs, log('2026-11-04', { id: 'l2', painReports: [{ area: 'Knie', score: 5 }] })];
    expect(recentPainSpot('2026-11-05', again, answered)).toMatchObject({ area: 'Knie', date: '2026-11-04' });
  });

  it('muscle soreness only in the upper body does not count for the legs', () => {
    const base = { date: 'd', energy: 'gewoon' as const, sleep: 'goed' as const };
    expect(morningSignals({ ...base, legs: 'spierpijn' }, [])).toMatchObject({ sore: 'spierpijn', negatives: 0 });
    expect(morningSignals({ ...base, legs: 'spierpijn', soreWhere: 'upper' }, [])).toMatchObject({ sore: 'none', negatives: 0, rest: false });
    expect(morningSignals({ ...base, legs: 'flink' }, [])).toMatchObject({ sore: 'flink', negatives: 1 });
    expect(morningSignals({ ...base, legs: 'flink', soreWhere: 'upper' }, [])).toMatchObject({ sore: 'none', negatives: 0 });
    // With "fris" the field does nothing, and an unknown value is ignored.
    expect(morningSignals({ ...base, legs: 'fris', soreWhere: 'upper' }, []).sore).toBe('none');
    expect(morningSignals({ ...base, legs: 'spierpijn', soreWhere: 'x' as 'upper' }, []).sore).toBe('spierpijn');
  });

  it('counts tired mornings in a row', () => {
    const c = (date: string, energy: 'moe' | 'fit') => ({ date, legs: 'fris' as const, energy, sleep: 'goed' as const });
    expect(tiredStreak('2026-11-05', [c('2026-11-03', 'moe'), c('2026-11-04', 'moe'), c('2026-11-05', 'moe')])).toBe(3);
    expect(tiredStreak('2026-11-05', [c('2026-11-03', 'moe'), c('2026-11-04', 'fit'), c('2026-11-05', 'moe')])).toBe(1);
  });
});

describe('MORNING-CHECK: how the planning reacts', () => {
  const planned = [ps('legs', 'tpl_lower_a', '2026-11-04'), ps('easy', 'tpl_easy_run', '2026-11-05'), ps('upper', 'tpl_upper_b', '2026-11-06')];
  const inputs = (over: Partial<AdviceInputs>): AdviceInputs => ({ logs: [], plannedSessions: planned, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-03', ...over });
  const morning = (over: Partial<AdviceInputs>) => computeAdvice(inputs(over)).filter((a) => a.ruleId === 'MORNING-CHECK');

  it('soreness moves the heavy legs of tomorrow on, as a proposal', () => {
    const [a] = morning({ checkIns: [{ date: '2026-11-03', legs: 'spierpijn', energy: 'gewoon', sleep: 'goed' }] });
    expect(a.title).toContain('Benen A');
    expect(a.proposal!.changes[0]).toMatchObject({ plannedSessionId: 'legs', action: 'move' });
  });

  it('more than one good day: options to choose from, the nearest first', () => {
    const roomy = [ps('legs', 'tpl_lower_a', '2026-11-04'), ps('upper', 'tpl_upper_b', '2026-11-06')];
    const [a] = morning({ plannedSessions: roomy, checkIns: [{ date: '2026-11-03', legs: 'spierpijn', energy: 'gewoon', sleep: 'goed' }] });
    expect(a.options!.length).toBeGreaterThan(1);
    expect(a.options![0].proposal).toBe(a.proposal);
    const dates = a.options!.map((o) => o.proposal.changes[0].toDate!);
    expect([...dates].sort()).toEqual(dates);
    expect(a.options!.every((o) => o.label.startsWith('Benen A'))).toBe(true);
  });

  it('all normal, or one tired signal without a hard session today: nothing', () => {
    expect(morning({ checkIns: [{ date: '2026-11-03', allNormal: true }] })).toEqual([]);
    expect(morning({ checkIns: [{ date: '2026-11-03', legs: 'fris', energy: 'moe', sleep: 'goed' }] })).toEqual([]);
  });

  it('a calm day with an easy run on the card says why the run stays', () => {
    const today = [ps('easy', 'tpl_easy_run', '2026-11-03')];
    const [a] = morning({ plannedSessions: today, checkIns: [{ date: '2026-11-03', legs: 'flink', energy: 'op', sleep: 'slecht' }] });
    expect(a.title).toBe('Een rustige dag');
    expect(a.effect).toContain('blijft op je kaart staan');
    expect(a.effect).not.toMatch(/^Er staat vandaag niets zwaars\. Houd het zo/);
    // Without a session today the plain advice stays.
    const [b] = morning({ plannedSessions: [], checkIns: [{ date: '2026-11-03', legs: 'flink', energy: 'op', sleep: 'slecht' }] });
    expect(b.effect).toContain('een wandeling of rustig fietsen is genoeg');
  });

  it('with "alleen bovenlichaam" MORNING-CHECK keeps quiet about a run or leg day', () => {
    const check = { date: '2026-11-03', legs: 'spierpijn' as const, energy: 'gewoon' as const, sleep: 'goed' as const };
    expect(morning({ checkIns: [check] })).not.toEqual([]);
    expect(morning({ checkIns: [{ ...check, soreWhere: 'upper' }] })).toEqual([]);
    const today = [ps('easy', 'tpl_easy_run', '2026-11-03'), ps('legs', 'tpl_lower_a', '2026-11-04')];
    expect(morning({ plannedSessions: today, checkIns: [{ ...check, legs: 'flink', soreWhere: 'upper' }] })).toEqual([]);
    expect(previewLegCard(inputs({ checkIns: [{ ...check, soreWhere: 'upper' }] }))).toBeUndefined();
  });

  it('a pain spot worse this morning: two to three days without running on it', () => {
    const logs = [log('2026-11-02', { painReports: [{ area: 'Achillespees', score: 2 }] })];
    const [a] = morning({ logs, checkIns: [{ date: '2026-11-03', legs: 'fris', energy: 'fit', sleep: 'goed', spot: { area: 'Achillespees', score: 4 } }] });
    expect(a.title).toContain('Achillespees vanochtend 4');
    expect(a.effect).toContain('2 tot 3 dagen');
  });
});

describe('LEG-EASE with muscle soreness only in the upper body', () => {
  const today = [ps('legs', 'tpl_lower_a', '2026-11-03')];
  const inputs = (checkIns: AdviceInputs['checkIns']): AdviceInputs => ({ logs: [], plannedSessions: today, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-03', checkIns });
  const check = { date: '2026-11-03', legs: 'spierpijn' as const, energy: 'gewoon' as const, sleep: 'goed' as const };
  it('the card Benen and the leg index do not react to it', () => {
    expect(soreFromNotes([], [check], '2026-11-03')).toBe('spierpijn');
    expect(soreFromNotes([], [{ ...check, soreWhere: 'upper' }], '2026-11-03')).toBeUndefined();
    expect(legSorenessList([check], [])).toHaveLength(1);
    expect(legSorenessList([{ ...check, soreWhere: 'upper' }], [])).toEqual([]);
    const signals = (c: MorningCheckIn[]) => legDaySignals('2026-11-03', { logs: [], plannedSessions: today, templates, program: null, today: '2026-11-03', injuries: [], checkIns: c });
    expect(signals([check]).reasons).toContain('spierpijn');
    expect(signals([{ ...check, soreWhere: 'upper' }]).reasons).not.toContain('spierpijn');
  });
  it('the summary says where the muscle soreness is', () => {
    expect(legsAnswerText(check)).toBe('Spierpijn');
    expect(legsAnswerText({ legs: 'flink', soreWhere: 'upper' })).toBe('Flinke spierpijn in je bovenlichaam');
    expect(legsAnswerText({ legs: 'fris', soreWhere: 'upper' })).toBe('Fris');
  });
  it('the text for a test points to the morning check', () => {
    const days = Array.from({ length: 14 }, (_, i) => `2026-11-${String(3 + i).padStart(2, '0')}`);
    const t = [ps('test', 'tpl_test_run', '2026-11-03'), ...days.slice(1).map((d, i) => ps(`h${i}`, 'tpl_lower_a', d))];
    const a = computeAdvice({ ...inputs([check]), plannedSessions: t }).find((x) => x.ruleId === 'MORNING-CHECK');
    expect(a?.effect).toContain('Zit het alleen in je bovenlichaam, tik dat aan in je ochtendcheck; dan vervalt dit advies.');
  });
});

describe('what your answer does, before you save', () => {
  const planned = [ps('legs', 'tpl_lower_a', '2026-11-04'), ps('easy', 'tpl_easy_run', '2026-11-05'), ps('upper', 'tpl_upper_b', '2026-11-06')];
  const inputs = (over: Partial<AdviceInputs>): AdviceInputs => ({ logs: [], plannedSessions: planned, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-03', ...over });
  const same = (over: Partial<AdviceInputs>) => {
    const preview = previewMorningAdvice(inputs(over));
    expect(preview.map((a) => a.id)).toEqual(computeAdvice(inputs(over)).filter((a) => a.ruleId === 'MORNING-CHECK').map((a) => a.id));
    return describeMorningPreview(preview);
  };
  const tired = (date: string) => ({ date, legs: 'fris' as const, energy: 'moe' as const, sleep: 'goed' as const });

  it('is exactly the advice Vandaag shows afterwards', () => {
    expect(same({ checkIns: [{ date: '2026-11-03', legs: 'fris', energy: 'gewoon', sleep: 'goed' }] })).toBe('Je planning blijft zoals hij is.');
    expect(same({ checkIns: [{ date: '2026-11-03', legs: 'spierpijn', energy: 'gewoon', sleep: 'goed' }] })).toContain('Benen A');
    // Nothing heavy today or tomorrow: soreness then moves nothing.
    expect(same({ plannedSessions: [ps('upper', 'tpl_upper_b', '2026-11-06')], checkIns: [{ date: '2026-11-03', legs: 'spierpijn', energy: 'gewoon', sleep: 'goed' }] })).toBe('Je planning blijft zoals hij is.');
    // One signal without a heavy training today: nothing.
    expect(same({ checkIns: [tired('2026-11-03')] })).toBe('Je planning blijft zoals hij is.');
    // The third tired morning does.
    expect(same({ checkIns: [tired('2026-11-01'), tired('2026-11-02'), tired('2026-11-03')] })).toContain('Drie ochtenden op rij moe');
  });
  it('takes along a pain spot that is worse than after the training', () => {
    const logs = [log('2026-11-02', { painReports: [{ area: 'Knie', score: 3 }] })];
    expect(same({ logs, checkIns: [{ date: '2026-11-03', legs: 'fris', energy: 'gewoon', sleep: 'goed', spot: { area: 'Knie', score: 6 } }] })).toContain('Knie vanochtend 6 van 10');
  });
});

describe('LEG-EASE: a day later for a heavy leg day of today', () => {
  const today = [ps('legs', 'tpl_lower_a', '2026-11-03'), ps('upper', 'tpl_upper_b', '2026-11-04'), ps('easy', 'tpl_easy_run', '2026-11-05')];
  const inputs = (over: Partial<AdviceInputs> = {}): AdviceInputs => ({ logs: [], plannedSessions: today, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-03', ...over });
  const sore = [{ date: '2026-11-03', legs: 'spierpijn' as const, energy: 'gewoon' as const, sleep: 'goed' as const }];

  it('gives a proposal with Akkoord to the first good day, with a choice when there are more', () => {
    const a = legEaseMoveAdvice(inputs(), 'legs', 'Spierpijn', 1)!;
    expect(a.ruleId).toBe('LEG-EASE');
    expect(a.proposal!.changes[0]).toMatchObject({ plannedSessionId: 'legs', action: 'move' });
    expect(a.proposal!.changes[0].toDate! > '2026-11-03').toBe(true);
    const dates = (a.options ?? [{ proposal: a.proposal! }]).map((o) => o.proposal.changes[0].toDate!);
    expect([...dates].sort()).toEqual(dates);
  });

  it('after muscle soreness it starts a day later than otherwise (one to two days no heavy legs)', () => {
    const one = legEaseMoveAdvice(inputs(), 'legs', 'Een harde loop eerder vandaag', 1)!.proposal!.changes[0].toDate!;
    const two = legEaseMoveAdvice(inputs(), 'legs', 'Spierpijn', 2)!.proposal!.changes[0].toDate!;
    expect(two >= one).toBe(true);
    expect(two >= '2026-11-05').toBe(true);
  });

  it('without a good day this week: no proposal, the card then offers only Lichter', () => {
    const crowded = [ps('legs', 'tpl_lower_a', '2026-11-03'), ps('a', 'tpl_hill_intervals', '2026-11-04'), ps('b', 'tpl_long_run', '2026-11-05'), ps('c', 'tpl_intervals', '2026-11-06'), ps('d', 'tpl_lower_b', '2026-11-07'), ps('e', 'tpl_test_run', '2026-11-08'), ps('f', 'tpl_upper_a', '2026-11-09')];
    expect(legEaseMoveAdvice(inputs({ plannedSessions: crowded }), 'legs', 'Spierpijn', 2)).toBeUndefined();
  });

  it('MORNING-CHECK keeps quiet about this training as soon as the LEG-EASE card takes it over', () => {
    const morning = (legEase?: 'voorstel' | 'regel' | 'uit') => computeAdvice(inputs({ checkIns: sore, legEase })).filter((a) => a.ruleId === 'MORNING-CHECK');
    expect(morning().length).toBe(1);
    expect(morning('regel').length).toBe(1);
    expect(morning('uit').length).toBe(1);
    expect(morning('voorstel')).toEqual([]);
  });

  it('after a heavy training yesterday HARD-THEN-SPACE gives no second move proposal beside the card', () => {
    const hard = [log('2026-11-02', { templateId: 'tpl_hill_intervals', rpe: 9 })];
    const hardThen = (legEase?: 'voorstel' | 'uit') => computeAdvice(inputs({ logs: hard, legEase })).filter((a) => a.ruleId === 'HARD-THEN-SPACE');
    expect(hardThen('voorstel')).toEqual([]);
    expect(hardThen('uit').length).toBe(1);
  });

  it('an easy day (up) stays with MORNING-CHECK, also with the card', () => {
    const drained = [{ date: '2026-11-03', legs: 'spierpijn' as const, energy: 'op' as const, sleep: 'slecht' as const }];
    expect(computeAdvice(inputs({ checkIns: drained, legEase: 'voorstel' })).some((a) => a.ruleId === 'MORNING-CHECK')).toBe(true);
    // The leg card then stays silent, so that no Lichter stands next to a calm day.
    const i = inputs({ checkIns: drained, legEase: 'voorstel' });
    expect(legEaseCardSession({ mode: 'voorstel', today: i.asOf, plannedSessions: i.plannedSessions, templates: i.templates, logs: i.logs, injuries: i.injuries, checkIns: drained })).toBeUndefined();
    expect(morningRestDay(i.asOf, drained, i.logs)).toBe(true);
    expect(morningRestDay(i.asOf, sore, i.logs)).toBe(false);
  });

  const names = (list: { title: string }[]) => list.map((a) => a.title).join(' | ');
  const morningOf = (over: Partial<AdviceInputs>) => computeAdvice(inputs({ checkIns: sore, legEase: 'voorstel', ...over })).filter((a) => a.ruleId === 'MORNING-CHECK');

  it('muscle soreness with a quality run today: the card speaks, MORNING-CHECK keeps quiet', () => {
    const quality = [ps('q', 'tpl_intervals', '2026-11-03'), ps('easy', 'tpl_easy_run', '2026-11-05')];
    expect(morningOf({ plannedSessions: quality })).toEqual([]);
    // Without the card (setting Regel) MORNING-CHECK speaks itself.
    expect(morningOf({ plannedSessions: quality, legEase: 'regel' }).length).toBe(1);
  });

  it('a leg day and a run on one day: the card covers the leg day, the run stays with MORNING-CHECK', () => {
    const both = [ps('legs', 'tpl_lower_a', '2026-11-03'), ps('q', 'tpl_intervals', '2026-11-03'), ps('easy', 'tpl_easy_run', '2026-11-08')];
    const list = morningOf({ plannedSessions: both });
    expect(list.length).toBe(1);
    expect(list[0].id).toContain(':q');
    expect(names(list)).not.toContain('Benen A');
  });

  it('pain on a leg spot: the card keeps quiet, so MORNING-CHECK speaks', () => {
    const pain = [{ id: 'n1', date: '2026-11-02', bodyPart: 'Knie links', severity: 'matig' as const, kind: 'pijn' as const }];
    expect(morningOf({ injuries: pain }).length).toBe(1);
    const soreness = [{ ...pain[0], kind: 'spierpijn' as const }];
    expect(morningOf({ injuries: soreness })).toEqual([]);
  });

  it('the example below the morning check names the card Benen instead of "Je planning blijft zoals hij is"', () => {
    const i = inputs({ checkIns: sore, legEase: 'voorstel' });
    const card = previewLegCard(i);
    expect(card).toContain('Benen A');
    const line = describeMorningPreview(previewMorningAdvice(i), card);
    expect(line).toContain('de kaart Benen voor');
    expect(line).not.toBe('Je planning blijft zoals hij is.');
    // Without the card (setting Regel) the preview keeps the normal advice.
    expect(previewLegCard(inputs({ checkIns: sore, legEase: 'regel' }))).toBeUndefined();
  });

  it('a leg day of tomorrow stays with MORNING-CHECK', () => {
    const tomorrow = [ps('legs', 'tpl_lower_a', '2026-11-04'), ps('easy', 'tpl_easy_run', '2026-11-05')];
    expect(computeAdvice(inputs({ plannedSessions: tomorrow, checkIns: sore, legEase: 'voorstel' })).some((a) => a.ruleId === 'MORNING-CHECK')).toBe(true);
  });
});

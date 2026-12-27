import { describe, it, expect } from 'vitest';
import { computeAdvice, type AdviceInputs } from './adviceEngine';
import { answeredAfterHard } from './adviceLoad';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { isIntentionalBackToBack } from '../planning/scheduler';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, daysBetween } from '../../utils/dates';

// A Wednesday; its week starts on the Monday below.
const asOf = '2026-09-30';
const week = '2026-09-28';
const heavy = { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'moderate', intensity: 'moderate' } as const;
const light = { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'low' } as const;
const tpl = (id: string, name: string, type: SessionTemplate['type'], stress: typeof heavy | typeof light): SessionTemplate => ({ id, name, type, durationVariants: { full: 45 }, baseStressProfile: stress });
const templates = [tpl('run', 'Easy Run', 'cardio', light), tpl('lower', 'Lower A', 'strength', heavy), tpl('hike', 'Lange Duurloop', 'hiking', heavy), tpl('upper', 'Upper A', 'strength', light)];
const ps = (id: string, templateId: string, date: string, weekStart = week): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: weekStart, status: 'planned', order: 0 });
const log = (id: string, templateId: string, date: string, extra: Partial<SessionLog> = {}): SessionLog => ({
  id, templateId, plannedSessionId: extra.plannedSessionId, type: templates.find((t) => t.id === templateId)!.type, completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 45, source: 'manual', ...extra,
});

function inputs(overrides: Partial<AdviceInputs>): AdviceInputs {
  return { logs: [], plannedSessions: [], templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf, ...overrides };
}

describe('MISSED-CATCH-UP', () => {
  // Two hard sessions missed on Sunday and a rest day on Monday: Monday carries the long run and the intervals are
  // let go.
  it('turns a rest day after a day without training into the catch-up day, across the week boundary', () => {
    const rest = tpl('rest', 'Herstel', 'recovery', light);
    const longRun: SessionTemplate = { id: 'tpl_long_run', name: 'Lange Duurloop', type: 'cardio', durationVariants: { full: 60 }, baseStressProfile: { ...heavy, intensity: 'low' } };
    const planned = [
      ps('lr', 'tpl_long_run', '2026-10-11', '2026-10-05'), ps('hi', 'run', '2026-10-11', '2026-10-05'),
      ps('rd', 'rest', '2026-10-12', '2026-10-12'), ps('ua', 'upper', '2026-10-13', '2026-10-12'), ps('la', 'lower', '2026-10-14', '2026-10-12'),
    ];
    const advice = computeAdvice(inputs({ templates: [...templates, rest, longRun], plannedSessions: planned, asOf: '2026-10-12' })).find((a) => a.ruleId === 'MISSED-CATCH-UP')!;
    expect(advice.proposal?.changes).toEqual(expect.arrayContaining([
      expect.objectContaining({ plannedSessionId: 'lr', action: 'move', toDate: '2026-10-12' }),
      expect.objectContaining({ plannedSessionId: 'rd', action: 'remove' }),
      expect.objectContaining({ plannedSessionId: 'hi', action: 'remove' }),
    ]));
    expect(advice.effect).toContain('Lange Duurloop doe je vandaag in plaats van je rustdag');
  });

  it('in the evening it catches up from tomorrow on, never today', () => {
    const plannedSessions = [ps('m', 'hike', '2026-09-29')];
    const to = (over: object) => computeAdvice(inputs({ plannedSessions, ...over })).find((a) => a.ruleId === 'MISSED-CATCH-UP')?.proposal?.changes[0]?.toDate;
    const today = inputs({}).asOf;
    expect(to({})).toBe(today);
    expect(to({ placeFrom: addDays(today, 1) })).toBe(addDays(today, 1));
  });

  it('keeps the rest day when you did train the day before', () => {
    const rest = tpl('rest', 'Herstel', 'recovery', light);
    const planned = [ps('lr', 'hike', '2026-10-10', '2026-10-05'), ps('er', 'run', '2026-10-11', '2026-10-05'), ps('rd', 'rest', '2026-10-12', '2026-10-12')];
    const logs = [log('l', 'run', '2026-10-11', { plannedSessionId: 'er' })];
    const advice = computeAdvice(inputs({ templates: [...templates, rest], plannedSessions: planned, logs, asOf: '2026-10-12' })).find((a) => a.ruleId === 'MISSED-CATCH-UP')!;
    expect(advice.proposal?.changes.find((c) => c.plannedSessionId === 'rd')).toBeUndefined();
  });

  it('does not let a walk go for a catch-up', () => {
    const walk = tpl('tpl_walk', 'Wandeling', 'recovery', light);
    const longRun: SessionTemplate = { id: 'tpl_long_run', name: 'Lange Duurloop', type: 'cardio', durationVariants: { full: 60 }, baseStressProfile: { ...heavy, intensity: 'low' } };
    const planned = [ps('lr', 'tpl_long_run', '2026-10-11', '2026-10-05'), ps('wk', 'tpl_walk', '2026-10-12', '2026-10-12')];
    const advice = computeAdvice(inputs({ templates: [...templates, walk, longRun], plannedSessions: planned, asOf: '2026-10-12' }));
    expect(advice.flatMap((a) => a.proposal?.changes ?? []).some((c) => c.plannedSessionId === 'wk')).toBe(false);
  });

  it('catches up only the key session (long run or mountain hike) on a free day later this week', () => {
    const advice = computeAdvice(inputs({ plannedSessions: [ps('m', 'hike', '2026-09-29')] }));
    expect(advice[0]).toMatchObject({ ruleId: 'MISSED-CATCH-UP', id: 'missed:m' });
    expect(advice[0].proposal?.changes[0]).toMatchObject({ action: 'move', plannedSessionId: 'm', toDate: '2026-09-30' });
    // Any other training is let go, not stacked later in the week.
    const run = computeAdvice(inputs({ plannedSessions: [ps('r', 'run', '2026-09-29')] }));
    expect(run[0].proposal?.changes[0].action).toBe('remove');
  });

  // With a 10 km goal the tempo run is the key session, the same as on Ascend.
  it('with a 10 km goal it catches up the tempo run, and the line names it', () => {
    const tempo: SessionTemplate = { id: 'tpl_tempo_run', name: 'Tempoloop', type: 'cardio', durationVariants: { full: 50 }, baseStressProfile: light };
    const planned = [ps('t', 'tpl_tempo_run', '2026-09-29')];
    const tenK = computeAdvice(inputs({ templates: [...templates, tempo], plannedSessions: planned, keyFocus: { goal: 'run_race', variant: '10k' } }))[0];
    expect(tenK.proposal?.changes[0]).toMatchObject({ action: 'move', plannedSessionId: 't' });
    expect(tenK.why).toContain('de tempoloop, de intervallen, de heuvelintervallen of de lange duurloop');
    const without = computeAdvice(inputs({ templates: [...templates, tempo], plannedSessions: planned }))[0];
    expect(without.proposal?.changes[0].action).toBe('remove');
    expect(without.why).toContain('de lange duurloop, de bergtocht of de wandeldag');
  });

  // Link first, then catch up: a loose watch log that may belong to the missed training gives the link proposal
  // instead.
  it('no catch-up proposal for a training that a loose log may belong to', () => {
    const watchHike = log('w1', 'hike', '2026-09-30', { templateId: 'tpl_watch_hike', externalId: 'intervals.icu:i-w1', source: 'garmin', type: 'hiking' });
    const planned = [ps('m', 'hike', '2026-09-29')];
    expect(computeAdvice(inputs({ plannedSessions: planned })).find((a) => a.ruleId === 'MISSED-CATCH-UP')).toBeDefined();
    expect(computeAdvice(inputs({ plannedSessions: planned, logs: [watchHike] })).find((a) => a.ruleId === 'MISSED-CATCH-UP')).toBeUndefined();
    // After a no to that pair, or with linking off, the catch-up returns.
    expect(computeAdvice(inputs({ plannedSessions: planned, logs: [watchHike], missedLink: { on: true, declined: ['w1|m'] } })).find((a) => a.ruleId === 'MISSED-CATCH-UP')?.proposal?.changes[0]).toMatchObject({ plannedSessionId: 'm', action: 'move' });
    expect(computeAdvice(inputs({ plannedSessions: planned, logs: [watchHike], missedLink: { on: false, declined: [] } })).find((a) => a.ruleId === 'MISSED-CATCH-UP')).toBeDefined();
  });

  it('after Liever niet the window of three days counts from that day: on day 4 the catch-up comes after all', () => {
    // Missed on Monday, a loose watch log on Tuesday, the link declined on Wednesday. Today is day 4.
    const watchHike = log('w1', 'hike', '2026-09-29', { templateId: 'tpl_watch_hike', externalId: 'intervals.icu:i-w1', source: 'garmin', type: 'hiking' });
    const planned = [ps('m', 'hike', '2026-09-28')];
    const day4 = { plannedSessions: planned, logs: [watchHike], asOf: '2026-10-02' };
    // Without the day of the no (an older memory) the window counts from the training.
    expect(computeAdvice(inputs({ ...day4, missedLink: { on: true, declined: ['w1|m'] } })).find((a) => a.ruleId === 'MISSED-CATCH-UP')).toBeUndefined();
    const advice = computeAdvice(inputs({ ...day4, missedLink: { on: true, declined: ['w1|m'], declinedOn: { 'w1|m': '2026-09-30' } } })).find((a) => a.ruleId === 'MISSED-CATCH-UP');
    expect(advice?.proposal?.changes[0]).toMatchObject({ plannedSessionId: 'm', action: 'move', toDate: '2026-10-02' });
    // Three days after the no the window has passed.
    expect(computeAdvice(inputs({ ...day4, asOf: '2026-10-04', missedLink: { on: true, declined: ['w1|m'], declinedOn: { 'w1|m': '2026-09-30' } } })).find((a) => a.ruleId === 'MISSED-CATCH-UP')).toBeUndefined();
  });

  it('a log you filled in yourself is not linked by ASCEND: then the catch-up stays', () => {
    const handHike = log('h1', 'hike', '2026-09-30', { templateId: 'tpl_watch_hike', type: 'hiking' });
    expect(computeAdvice(inputs({ plannedSessions: [ps('m', 'hike', '2026-09-29')], logs: [handHike] })).find((a) => a.ruleId === 'MISSED-CATCH-UP')).toBeDefined();
  });

  it('only the training with a log drops out of the catch-up proposal, the rest stays in it', () => {
    const watchHike = log('w1', 'hike', '2026-09-30', { templateId: 'tpl_watch_hike', externalId: 'intervals.icu:i-w1', source: 'garmin', type: 'hiking' });
    const advice = computeAdvice(inputs({ plannedSessions: [ps('m', 'hike', '2026-09-29'), ps('u', 'upper', '2026-09-29')], logs: [watchHike] })).find((a) => a.ruleId === 'MISSED-CATCH-UP')!;
    expect(advice.id).toBe('missed:u');
    expect(advice.proposal?.changes.map((c) => c.plannedSessionId)).toEqual(['u']);
  });

  it('bundles everything missed into one piece of advice', () => {
    const advice = computeAdvice(inputs({ plannedSessions: [ps('a', 'upper', '2026-09-28'), ps('b', 'run', '2026-09-29')] }));
    const missed = advice.filter((a) => a.ruleId === 'MISSED-CATCH-UP');
    expect(missed).toHaveLength(1);
    expect(missed[0].title).toBe('Gemist sinds ma 28 september: Upper A en Easy Run');
    expect(missed[0].proposal?.changes.map((c) => c.action)).toEqual(['remove', 'remove']);
  });

  it('never stacks: with every remaining day taken it proposes letting it go', () => {
    const full = ['2026-09-30', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04'].map((d, i) => ps(`f${i}`, 'upper', d));
    const plan = [ps('m', 'hike', '2026-09-29'), ...full];
    // A training of today is still open, so the proposal to let the key session go waits for it.
    expect(computeAdvice(inputs({ plannedSessions: plan, sameDayPairingPreference: 'never' })).find((a) => a.id === 'missed:m')).toBeUndefined();
    const advice = computeAdvice(inputs({ plannedSessions: plan, logs: [log('lf0', 'upper', '2026-09-30', { plannedSessionId: 'f0' })], sameDayPairingPreference: 'never' }));
    expect(advice.find((a) => a.id === 'missed:m')?.proposal?.changes[0].action).toBe('remove');
  });

  it('never catches up a leg-heavy session within 48 hours of another one', () => {
    const advice = computeAdvice(inputs({ plannedSessions: [ps('m', 'hike', '2026-09-29'), ps('h', 'lower', '2026-10-01')] }));
    const date = advice.find((a) => a.id === 'missed:m')?.proposal?.changes[0].toDate;
    expect(date).not.toBe('2026-09-30');
    expect(date).not.toBe('2026-10-02');
  });

  it('an answered piece of advice does not come back', () => {
    expect(computeAdvice(inputs({ plannedSessions: [ps('m', 'run', '2026-09-29')], respondedIds: new Set(['missed:m']) }))).toEqual([]);
  });
});

describe('HARD-THEN-SPACE', () => {
  it('gives the next leg-heavy session within a day an extra day after an RPE 8+ session', () => {
    const planned = [ps('done', 'run', '2026-09-30'), ps('next', 'lower', '2026-10-01')];
    const advice = computeAdvice(inputs({ plannedSessions: planned, logs: [log('l1', 'run', '2026-09-30', { plannedSessionId: 'done', rpe: 9 })] }));
    const hard = advice.find((a) => a.ruleId === 'HARD-THEN-SPACE');
    expect(hard?.relatedLogId).toBe('l1');
    expect(hard?.proposal?.changes[0]).toMatchObject({ plannedSessionId: 'next', action: 'move', toDate: '2026-10-02' });
  });

  const run = (extra: Partial<SessionLog>, planned: PlannedSession[], over: Partial<AdviceInputs> = {}) =>
    computeAdvice(inputs({ plannedSessions: [ps('done', 'run', asOf), ...planned], logs: [log('l1', 'run', asOf, { plannedSessionId: 'done', ...extra })], ...over })).find((a) => a.ruleId === 'HARD-THEN-SPACE');
  const legs = [ps('next', 'lower', '2026-10-01')];

  it('says nothing when nothing has to change', () => {
    expect(run({ rpe: 9 }, [])).toBeUndefined();
    expect(run({ subjectiveFeel: 'worse' }, [ps('next', 'upper', '2026-10-01')])).toBeUndefined();
  });

  it('"Slechter" counts with a higher rating or without one, not beside an easy rating', () => {
    expect(run({ subjectiveFeel: 'worse', rpe: 3 }, legs)).toBeUndefined();
    expect(run({ subjectiveFeel: 'worse', rpe: 4 }, legs)).toBeUndefined();
    expect(run({ subjectiveFeel: 'worse', rpe: 5 }, legs)?.title).toBe('Easy Run voelde slechter dan normaal');
    expect(run({ subjectiveFeel: 'worse' }, legs)?.proposal).toBeDefined();
  });

  it('says nothing when no later day is free', () => {
    expect(run({ rpe: 9 }, [...legs, ps('b', 'lower', '2026-10-03')])).toBeUndefined();
  });

  it('leaves two trainings together that belong back to back', () => {
    const standard = buildDefaultProgramData().templates;
    const first = standard.find((t) => t.id === 'tpl_mountain_hike')!;
    const second = standard.find((t) => t.pairingOverride?.some((o) => o.withTemplateId === first.id && o.verdict === 'prefer'))!;
    expect(isIntentionalBackToBack(first, second)).toBe(true);
    const planned = [ps('h', first.id, asOf), ps('l', second.id, '2026-10-01')];
    const logs = [{ ...log('l1', 'hike', asOf, { plannedSessionId: 'h', rpe: 9 }), templateId: first.id }];
    expect(computeAdvice(inputs({ templates: [...templates, first, second], plannedSessions: planned, logs })).find((a) => a.ruleId === 'HARD-THEN-SPACE')).toBeUndefined();
  });

  it('"Slechter" the last time is not a training that felt light twice', () => {
    const twice = (last: Partial<SessionLog>) => computeAdvice(inputs({ logs: [log('a', 'hike', addDays(asOf, -5), { rpe: 3 }), log('b', 'hike', asOf, { rpe: 3, ...last })] })).map((a) => a.ruleId);
    expect(twice({})).toContain('LIGHT-TWICE');
    expect(twice({ subjectiveFeel: 'worse' })).not.toContain('LIGHT-TWICE');
  });

  it('an answer on Vandaag counts in Week for the same two trainings only', () => {
    const logs = [log('l1', 'run', asOf, { plannedSessionId: 'done' })];
    const answered = new Set([run({ rpe: 9 }, legs)!.id]);
    expect(answeredAfterHard(['done', 'next'], logs, answered)).toBe(true);
    expect(answeredAfterHard(['next', 'done'], logs, answered)).toBe(true);
    expect(answeredAfterHard(['done', 'next'], logs, new Set())).toBe(false);
    expect(answeredAfterHard(['done', 'b'], logs, answered)).toBe(false);
    expect(answeredAfterHard(['next', 'b'], logs, answered)).toBe(false);
  });

  it('gives no load feedback on strength sessions (MacroFactor owns those)', () => {
    const advice = computeAdvice(inputs({ plannedSessions: [ps('s', 'lower', '2026-09-30')], logs: [log('l1', 'lower', '2026-09-30', { plannedSessionId: 's', rpe: 10 })] }));
    expect(advice.find((a) => a.ruleId === 'HARD-THEN-SPACE')).toBeUndefined();
  });
});

describe('STRENGTH-REGULARITY', () => {
  it('only looks at whether strength sessions happened, as a hint', () => {
    const planned = [ps('a', 'upper', '2026-09-22', '2026-09-21'), ps('b', 'lower', '2026-09-24', '2026-09-21'), ps('c', 'upper', '2026-09-29')];
    const advice = computeAdvice(inputs({ plannedSessions: planned, logs: [log('l', 'upper', '2026-09-29', { plannedSessionId: 'c' })] }));
    const s = advice.find((a) => a.ruleId === 'STRENGTH-REGULARITY');
    expect(s?.title).toBe('Kracht: 1 van 3 trainingen afgevinkt');
    expect(s?.proposal).toBeUndefined();
  });

  // Sessions of an old schedule from before week 1 would otherwise count as missed strength.
  it('never counts sessions from before week 1, and accepts a loose log of the same training', () => {
    const program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: [{ id: 'phase_1', name: 'B', order: 1, weekCount: 4 }] };
    const planned = [
      ps('old1', 'lower', '2026-09-23', '2026-09-21'), ps('old2', 'upper', '2026-09-24', '2026-09-21'), ps('old3', 'upper', '2026-09-25', '2026-09-21'),
      ps('a', 'lower', '2026-09-28'), ps('b', 'upper', '2026-09-29'),
    ];
    const logs = [log('l1', 'lower', '2026-09-28', { plannedSessionId: 'a' }), log('l2', 'upper', '2026-09-30')];
    expect(computeAdvice(inputs({ plannedSessions: planned, logs, program })).find((a) => a.ruleId === 'STRENGTH-REGULARITY')).toBeUndefined();
  });
});

describe('SAME-MUSCLE-SPACING', () => {
  const upperHeavy = { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy' } as const;
  const ups: SessionTemplate[] = [
    { id: 'ua', name: 'Upper A', type: 'strength', durationVariants: { full: 75 }, baseStressProfile: upperHeavy },
    { id: 'ub', name: 'Upper B', type: 'strength', durationVariants: { full: 75 }, baseStressProfile: upperHeavy },
    ...templates,
  ];

  it('moves the second of two heavy upper-body days so there are 48 hours between them', () => {
    const planned = [ps('lo', 'lower', '2026-09-30'), ps('a', 'ua', '2026-10-01'), ps('b', 'ub', '2026-10-02'), ps('h', 'hike', '2026-10-04')];
    const advice = computeAdvice(inputs({ templates: ups, plannedSessions: planned }));
    const spacing = advice.find((x) => x.ruleId === 'SAME-MUSCLE-SPACING');
    expect(spacing?.title).toBe('Upper A en Upper B op twee dagen achter elkaar');
    const move = spacing?.proposal?.changes[0];
    expect(move).toMatchObject({ plannedSessionId: 'b', action: 'move' });
    expect(Math.abs(daysBetween('2026-10-01', move!.toDate!))).toBeGreaterThanOrEqual(2);
    // In the evening never to today.
    const today = inputs({}).asOf;
    const evening = computeAdvice(inputs({ templates: ups, plannedSessions: planned, placeFrom: addDays(today, 1) })).find((x) => x.ruleId === 'SAME-MUSCLE-SPACING');
    expect(evening?.proposal?.changes[0]?.toDate).not.toBe(today);
  });

  // The advice keeps the same 48 hours as the planning.
  it('sees leg strength and the long run on two days in a row, just like the planning', async () => {
    const { buildDefaultProgramData } = await import('../../data/defaultProgram');
    const all = buildDefaultProgramData().templates;
    const planned = [ps('legs', 'tpl_lower_a', '2026-10-04'), ps('long', 'tpl_long_run', '2026-10-05')];
    expect(computeAdvice(inputs({ templates: all, plannedSessions: planned, asOf: '2026-10-01' })).some((x) => x.ruleId === 'SAME-MUSCLE-SPACING')).toBe(true);
  });

  it('with Beenkracht de dag na de lange duurloop on: nothing about long run and then strength, but there is after a leg-heavy day before', async () => {
    const { buildDefaultProgramData } = await import('../../data/defaultProgram');
    const { setLongRunThenLegs } = await import('../planning/scheduler');
    const all = buildDefaultProgramData().templates;
    setLongRunThenLegs(true);
    try {
      const after = [ps('long', 'tpl_long_run', '2026-10-04'), ps('legs', 'tpl_lower_a', '2026-10-05')];
      expect(computeAdvice(inputs({ templates: all, plannedSessions: after, asOf: '2026-10-01' })).some((x) => x.ruleId === 'SAME-MUSCLE-SPACING')).toBe(false);
      const before = [ps('legs', 'tpl_lower_a', '2026-10-04'), ps('long', 'tpl_long_run', '2026-10-05')];
      expect(computeAdvice(inputs({ templates: all, plannedSessions: before, asOf: '2026-10-01' })).some((x) => x.ruleId === 'SAME-MUSCLE-SPACING')).toBe(true);
      const three = [ps('hills', 'tpl_hills_descent', '2026-10-03'), ...after];
      expect(computeAdvice(inputs({ templates: all, plannedSessions: three, asOf: '2026-10-01' })).some((x) => x.ruleId === 'SAME-MUSCLE-SPACING' && x.proposal?.changes.some((c) => c.plannedSessionId === 'legs'))).toBe(true);
    } finally {
      setLongRunThenLegs(false);
    }
  });

  it('leaves the intentional hill-intervals + long-run weekend alone and ignores light sessions', () => {
    const planned = [ps('a', 'run', '2026-10-01'), ps('b', 'upper', '2026-10-02')];
    expect(computeAdvice(inputs({ plannedSessions: planned })).some((x) => x.ruleId === 'SAME-MUSCLE-SPACING')).toBe(false);
  });
});

describe('REST-SWAP', () => {
  const rest = tpl('rest', 'Herstel', 'recovery', light);
  const withRest = [...templates, rest];
  // Monday is the rest day, Tuesday Upper A, and nothing was logged on Sunday.
  const planned = [ps('rd', 'rest', '2026-10-12', '2026-10-12'), ps('ua', 'upper', '2026-10-13', '2026-10-12'), ps('la', 'lower', '2026-10-14', '2026-10-12')];

  it('moves tomorrow to today and the rest day to tomorrow when yesterday had no training', () => {
    const advice = computeAdvice(inputs({ templates: withRest, plannedSessions: planned, asOf: '2026-10-12' })).find((a) => a.ruleId === 'REST-SWAP')!;
    expect(advice.id).toBe('restswap:rd');
    expect(advice.proposal?.changes).toEqual([
      expect.objectContaining({ plannedSessionId: 'ua', action: 'move', toDate: '2026-10-12' }),
      expect.objectContaining({ plannedSessionId: 'rd', action: 'move', toDate: '2026-10-13' }),
    ]);
    expect(advice.effect).toBe('Doe Upper A vandaag en rust morgen. Gisteren deed je geen training, dus er is vandaag niets om van te herstellen.');
  });

  it('does not take a planned walk for a rest day', () => {
    const walk = tpl('tpl_walk', 'Wandeling', 'recovery', light);
    const withWalk = [ps('wk', 'tpl_walk', '2026-10-12', '2026-10-12'), planned[1], planned[2]];
    const advice = computeAdvice(inputs({ templates: [...withRest, walk], plannedSessions: withWalk, asOf: '2026-10-12' }));
    expect(advice.some((a) => a.ruleId === 'REST-SWAP')).toBe(false);
  });

  it('keeps the rest day after a day with training', () => {
    const logs = [log('l', 'run', '2026-10-11')];
    expect(computeAdvice(inputs({ templates: withRest, plannedSessions: planned, logs, asOf: '2026-10-12' })).find((a) => a.ruleId === 'REST-SWAP')).toBeUndefined();
  });

  it('does not pull a heavy leg day too close to a hike', () => {
    // The hike on Saturday needs 72 hours before heavy legs: Tuesday is fine, Monday is not.
    const legs = [ps('hk', 'hike', '2026-10-10', '2026-10-05'), ps('rd', 'rest', '2026-10-12', '2026-10-12'), ps('la', 'lower', '2026-10-13', '2026-10-12')];
    const logs = [log('l', 'hike', '2026-10-10', { plannedSessionId: 'hk' })];
    expect(computeAdvice(inputs({ templates: withRest, plannedSessions: legs, logs, asOf: '2026-10-12' })).find((a) => a.ruleId === 'REST-SWAP')).toBeUndefined();
  });

  it('not in the recovery after a closing: there the rest is the plan (Lookout ronde 9)', () => {
    const closingRecoveries = [{ from: '2026-10-11', noHardUntil: '2026-10-14', until: '2026-10-16' }];
    expect(computeAdvice(inputs({ templates: withRest, plannedSessions: planned, asOf: '2026-10-12', closingRecoveries })).some((a) => a.ruleId === 'REST-SWAP')).toBe(false);
  });
});

describe('SKIPPED-KEY-TO-REST', () => {
  const rest = tpl('rest', 'Herstel', 'recovery', light);
  const longRun: SessionTemplate = { id: 'tpl_long_run', name: 'Lange duurloop', type: 'cardio', durationVariants: { full: 60 }, baseStressProfile: { ...heavy, intensity: 'low' } };
  const all = [...templates, rest, longRun];
  // The long run is skipped on Sunday evening, and Monday is a rest day.
  const planned = [{ ...ps('lr', 'tpl_long_run', '2026-10-11', '2026-10-05'), status: 'skipped' as const }, ps('rd', 'rest', '2026-10-12', '2026-10-12'), ps('ua', 'upper', '2026-10-13', '2026-10-12')];

  it('offers the rest day straight away, the evening of the skip', () => {
    const advice = computeAdvice(inputs({ templates: all, plannedSessions: planned, asOf: '2026-10-11' })).find((a) => a.ruleId === 'SKIPPED-KEY-TO-REST')!;
    expect(advice.effect).toBe('Doe hem morgen in plaats van je rustdag: vandaag deed je geen training, dus die rust heb je niet nodig.');
    expect(advice.proposal?.changes).toEqual([
      expect.objectContaining({ plannedSessionId: 'lr', action: 'move', toDate: '2026-10-12' }),
      expect.objectContaining({ plannedSessionId: 'rd', action: 'remove' }),
    ]);
    // The rest-day swap does not compete for the same rest day.
    expect(computeAdvice(inputs({ templates: all, plannedSessions: planned, asOf: '2026-10-12' })).some((a) => a.ruleId === 'REST-SWAP')).toBe(false);
  });

  it('is silent once you caught it up on a later day, and speaks again when that one lapses', () => {
    const later = { ...ps('lr2', 'tpl_long_run', '2026-10-16', '2026-10-12'), catchUp: { fromId: 'lr', fromDate: '2026-10-11' } };
    const offered = (row: PlannedSession, asOf: string) => computeAdvice(inputs({ templates: all, plannedSessions: [...planned, row], asOf })).some((a) => a.ruleId === 'SKIPPED-KEY-TO-REST');
    expect(offered(later, '2026-10-11')).toBe(false);
    expect(offered(later, '2026-10-12')).toBe(false);
    expect(offered({ ...later, status: 'skipped' }, '2026-10-11')).toBe(true);
  });

  it('never offers back what ASCEND itself took out', () => {
    expect(computeAdvice(inputs({ templates: all, plannedSessions: planned, asOf: '2026-10-11', removedByPlanIds: new Set(['lr']) })).some((a) => a.ruleId === 'SKIPPED-KEY-TO-REST')).toBe(false);
  });
});

describe('REST-PULL', () => {
  const rest = tpl('rest', 'Herstel', 'recovery', light);
  const all = [...templates, rest];
  // On Thursday the easy run moved from today to Saturday, and Friday is the rest day.
  const moved = { ...ps('er', 'run', '2026-10-17', '2026-10-12'), status: 'moved' as const, movedFromDate: '2026-10-15' };

  it('brings the rest day to today and the training you just moved to tomorrow', () => {
    const advice = computeAdvice(inputs({ templates: all, plannedSessions: [moved, ps('rd', 'rest', '2026-10-16', '2026-10-12')], asOf: '2026-10-15' })).find((a) => a.ruleId === 'REST-PULL')!;
    expect(advice.effect).toBe('Dan is vandaag je rustdag en doe je morgen Easy Run.');
    expect(advice.proposal?.changes).toEqual([
      expect.objectContaining({ plannedSessionId: 'rd', action: 'move', toDate: '2026-10-15' }),
      expect.objectContaining({ plannedSessionId: 'er', action: 'move', toDate: '2026-10-16' }),
    ]);
  });

  it('takes another training when the moved one would land too close to a heavy one', () => {
    const lowerMoved = { ...ps('la', 'lower', '2026-10-18', '2026-10-12'), status: 'moved' as const, movedFromDate: '2026-10-15' };
    const planned = [lowerMoved, ps('rd', 'rest', '2026-10-16', '2026-10-12'), ps('hk', 'hike', '2026-10-17', '2026-10-12'), ps('up', 'upper', '2026-10-19', '2026-10-19')];
    const advice = computeAdvice(inputs({ templates: all, plannedSessions: planned, asOf: '2026-10-15' })).find((a) => a.ruleId === 'REST-PULL')!;
    expect(advice.proposal?.changes[1]).toMatchObject({ plannedSessionId: 'up', toDate: '2026-10-16' });
    expect(advice.effect).toContain('Upper A (gepland op');
  });

  it('says two rest days are fine when nothing fits', () => {
    const lowerMoved = { ...ps('la', 'lower', '2026-10-18', '2026-10-12'), status: 'moved' as const, movedFromDate: '2026-10-15' };
    const advice = computeAdvice(inputs({ templates: all, plannedSessions: [lowerMoved, ps('rd', 'rest', '2026-10-16', '2026-10-12'), ps('hk', 'hike', '2026-10-17', '2026-10-12')], asOf: '2026-10-15' })).find((a) => a.ruleId === 'REST-PULL')!;
    expect(advice.title).toBe('Vandaag en morgen rust');
    expect(advice.proposal).toBeUndefined();
  });

  it('stays quiet when you trained today or still have a training today', () => {
    const planned = [moved, ps('rd', 'rest', '2026-10-16', '2026-10-12')];
    expect(computeAdvice(inputs({ templates: all, plannedSessions: planned, logs: [log('l', 'upper', '2026-10-15')], asOf: '2026-10-15' })).some((a) => a.ruleId === 'REST-PULL')).toBe(false);
    expect(computeAdvice(inputs({ templates: all, plannedSessions: [...planned, ps('u', 'upper', '2026-10-15', '2026-10-12')], asOf: '2026-10-15' })).some((a) => a.ruleId === 'REST-PULL')).toBe(false);
  });
});

describe('catching up into a week that has its own long training', () => {
  it('makes the caught-up one the short version', () => {
    const rest = tpl('rest', 'Herstel', 'recovery', light);
    const longRun: SessionTemplate = { id: 'tpl_long_run', name: 'Lange duurloop', type: 'cardio', durationVariants: { full: 75, short: 45 }, baseStressProfile: { ...heavy, intensity: 'low' } };
    const planned = [
      { ...ps('lr', 'tpl_long_run', '2026-10-11', '2026-10-05'), status: 'skipped' as const },
      ps('rd', 'rest', '2026-10-12', '2026-10-12'), ps('ua', 'upper', '2026-10-13', '2026-10-12'),
      ps('lr2', 'tpl_long_run', '2026-10-18', '2026-10-12'),
    ];
    const advice = computeAdvice(inputs({ templates: [...templates, rest, longRun], plannedSessions: planned, asOf: '2026-10-11' })).find((a) => a.ruleId === 'SKIPPED-KEY-TO-REST')!;
    expect(advice.proposal?.changes[0]).toMatchObject({ plannedSessionId: 'lr', toDate: '2026-10-12', plannedMinutes: 45 });
    expect(advice.effect).toContain('Wel korter, 45 minuten');
  });
});

describe('LIGHT-TWICE', () => {
  it('stays quiet for easy sessions, where light is the point', async () => {
    const { buildDefaultProgramData } = await import('../../data/defaultProgram');
    const { templates: real, program } = buildDefaultProgramData();
    const lg = (id: string, templateId: string, date: string, rpe: number): SessionLog => ({ id, templateId, type: real.find((t) => t.id === templateId)!.type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 60, rpe, source: 'manual' });
    const base = { templates: real, program, asOf: '2026-10-12' };
    const easy = [lg('a', 'tpl_long_run', '2026-10-04', 2), lg('b', 'tpl_long_run', '2026-10-12', 2)];
    expect(computeAdvice(inputs({ ...base, logs: easy })).some((a) => a.ruleId === 'LIGHT-TWICE')).toBe(false);
    const hard = [lg('c', 'tpl_hill_intervals', '2026-10-03', 3), lg('d', 'tpl_hill_intervals', '2026-10-10', 3)];
    expect(computeAdvice(inputs({ ...base, logs: hard })).some((a) => a.ruleId === 'LIGHT-TWICE')).toBe(true);
  });
});

describe('INJURY-LEGS', () => {
  // Every leg or foot spot of the figure on Lichaam has to give a hint.
  it('gives a hint with an open complaint on leg and foot, also with shin and buttock', () => {
    for (const bodyPart of ['Knie rechts', 'Quadriceps links', 'Scheen rechts', 'Bil links', 'Achillespees rechts']) {
      const injury = { id: 'i1', date: '2026-09-28', bodyPart, severity: 'licht' as const };
      expect(computeAdvice(inputs({ injuries: [injury] })).some((a) => a.ruleId === 'INJURY-LEGS'), bodyPart).toBe(true);
    }
  });

  it('gives no hint with a complaint on neck or shoulder, or if it is already resolved', () => {
    const open = { id: 'i1', date: '2026-09-28', bodyPart: 'Nek', severity: 'licht' as const };
    expect(computeAdvice(inputs({ injuries: [open] })).some((a) => a.ruleId === 'INJURY-LEGS')).toBe(false);
    const done = { id: 'i2', date: '2026-09-28', bodyPart: 'Knie links', severity: 'licht' as const, resolvedDate: '2026-09-29' };
    expect(computeAdvice(inputs({ injuries: [done] })).some((a) => a.ruleId === 'INJURY-LEGS')).toBe(false);
  });

  it('sees pain in a leg, but not muscle soreness and stiffness', () => {
    const base = { id: 'i1', date: '2026-09-28', bodyPart: 'Quadriceps', severity: 'licht' as const };
    expect(computeAdvice(inputs({ injuries: [{ ...base, kind: 'pijn' }] })).some((a) => a.ruleId === 'INJURY-LEGS')).toBe(true);
    expect(computeAdvice(inputs({ injuries: [{ ...base, kind: 'spierpijn' }] })).some((a) => a.ruleId === 'INJURY-LEGS')).toBe(false);
    expect(computeAdvice(inputs({ injuries: [{ ...base, kind: 'stijf' }] })).some((a) => a.ruleId === 'INJURY-LEGS')).toBe(false);
  });
});

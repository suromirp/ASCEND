import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { MorningCheckIn, LegFeeling } from '../../models/checkIn';
import type { LegAnswer, LegFactorEntry } from '../../models/legIndex';
import type { SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';
import { legFatigueOn } from './legFatigue';
import {
  archiveLegAnswers, calibrationPoints, currentLegFactor, fitFactor, legAnswerHistory, legIndexSafeFactor, legIndexShownFactor, legLearning,
  learningLine, MAX_STEP, MIN_WEIGHT, proposalLine, type LegLearningInput, type LegLearningMode,
} from './legIndexLearning';
import { suggestLegs } from './morningCard';

// Made-up data: Lower A every three days, 60 minutes at RPE 8, for a hundred days.
const { templates } = buildDefaultProgramData();
const TODAY = '2026-11-20';
let n = 0;
const log = (templateId: string, date: string, minutes: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, type: templates.find((t) => t.id === templateId)!.type, completedDate: date, completedAt: `${date}T10:00:00Z`,
  variant: 'full', durationMinutes: minutes, source: 'manual', ...extra,
});
const LOGS: SessionLog[] = Array.from({ length: 34 }, (_, i) => log('tpl_lower_a', addDays(TODAY, -100 + i * 3), 60, { rpe: 8 }));
const mOn = (date: string) => legFatigueOn(date, { logs: LOGS.filter((l) => l.completedDate < date), plannedSessions: [], templates, today: date }).contributions.reduce((s, c) => s + c.points, 0);
const days = Array.from({ length: 90 }, (_, i) => addDays(TODAY, -89 + i));

const base = (answers: LegAnswer[], over: Partial<LegLearningInput & { mode: LegLearningMode }> = {}) => ({ today: TODAY, answers, logs: LOGS, templates, mode: 'aan' as LegLearningMode, ...over });
const every = (legs: LegAnswer['legs'], from?: LegAnswer['from']): LegAnswer[] => days.map((date) => ({ date, legs, ...(from ? { from } : {}) }));

describe('the example holds: the series gives enough calibration points', () => {
  it('the model index is above 4 on most mornings', () => {
    expect(days.filter((d) => mOn(d) >= 4).length).toBeGreaterThan(40);
  });
});

describe('the cases of the scientist', () => {
  it('mornings that all say heavier: the first proposal is at most 1,15', () => {
    const l = legLearning(base(every('spierpijn', 'zelf')));
    expect(l.status).toBe('klaar');
    if (l.status !== 'klaar') return;
    expect(l.proposal?.up).toBe(true);
    expect(l.proposal!.factor).toBeLessThanOrEqual(1 + MAX_STEP + 1e-9);
    expect(l.proposal!.factor).toBeGreaterThan(1);
    expect(l.proposal!.line).toContain('Reken met 115 procent?');
  });

  it('mornings that all say fresher: the first proposal is at most 0,15 down, with the sentence about the planning', () => {
    const l = legLearning(base(every('fris', 'zelf')));
    expect(l.status).toBe('klaar');
    if (l.status !== 'klaar') return;
    expect(l.proposal?.up).toBe(false);
    expect(l.proposal!.factor).toBeGreaterThanOrEqual(1 - MAX_STEP - 1e-9);
    expect(l.proposal!.line).toContain('De planning blijft voorzichtig rekenen.');
  });

  it('only confirmations of the proposal: the factor stays 1', () => {
    const answers: LegAnswer[] = days.map((date) => {
      const r = legFatigueOn(date, { logs: LOGS.filter((l) => l.completedDate < date), plannedSessions: [], templates, today: date });
      return { date, legs: suggestLegs(r) ?? 'fris', from: 'voorstel' };
    });
    const l = legLearning(base(answers));
    if (l.status === 'klaar') { expect(l.target).toBe(1); expect(l.proposal).toBeUndefined(); }
    else expect(l.status).toBe('te-weinig');
  });

  it('an old answer without origin that equals the proposal counts half', () => {
    const date = days.find((d) => mOn(d) > 12)!;
    const r = legFatigueOn(date, { logs: LOGS.filter((l) => l.completedDate < date), plannedSessions: [], templates, today: date });
    expect(suggestLegs(r)).toBe('spierpijn');
    // The interval (12/m, infinity) then does not cover the whole band.
    expect(mOn(date)).toBeLessThan(17);
    expect(calibrationPoints(base([{ date, legs: 'spierpijn' }]))[0].weight).toBe(0.5);
    expect(calibrationPoints(base([{ date, legs: 'spierpijn', from: 'zelf' }]))[0].weight).toBe(1);
    expect(calibrationPoints(base([{ date, legs: 'fris' }]))[0].weight).toBe(1);
  });

  it('"Gaat goed" counts half: as many mornings give less weight than choosing Fris yourself', () => {
    const good = legLearning(base(every('goed')));
    const fresh = legLearning(base(every('fris', 'zelf')));
    const w = (l: ReturnType<typeof legLearning>) => (l.status === 'uit' ? 0 : l.weight);
    expect(w(good)).toBeCloseTo(w(fresh) / 2, 5);
    // Shrunk towards 1: less weight gives a target closer to 1.
    if (good.status === 'klaar' && fresh.status === 'klaar') expect(Math.abs(good.target - 1)).toBeLessThanOrEqual(Math.abs(fresh.target - 1));
  });

  it('a contradictory history: fits badly, no proposal', () => {
    // Fresh after a heavy day, and soreness on a light day.
    const answers: LegAnswer[] = days.map((date) => ({ date, legs: mOn(date) > 10 ? 'fris' : 'spierpijn', from: 'zelf' }));
    const l = legLearning(base(answers));
    expect(l.status).toBe('past-slecht');
    expect(learningLine(l)).toBe('Je ochtenden en de beenindex lopen vaak uiteen, in beide richtingen. Een factor lost dat niet op.');
  });

  it('the same history always gives the same outcome, also in another order', () => {
    const a = every('spierpijn', 'zelf');
    const one = legLearning(base(a));
    const two = legLearning(base([...a].reverse()));
    expect(two).toEqual(one);
    expect(legLearning(base(a))).toEqual(one);
  });
});

describe('enough weight', () => {
  it('under 20 weighted calibration points: no outcome, but how many are still needed', () => {
    const answers = every('spierpijn', 'zelf').filter((a) => mOn(a.date) >= 4 && mOn(a.date) < 12).slice(0, 10);
    const l = legLearning(base(answers));
    expect(l.status).toBe('te-weinig');
    if (l.status === 'te-weinig') { expect(l.weight).toBe(10); expect(l.needed).toBe(MIN_WEIGHT - 10); }
    expect(learningLine(l)).toBe('Nog ongeveer 10 ochtenden met een duidelijk antwoord nodig voor een eerste uitkomst.');
  });

  it('a low model index (under 4) does not count', () => {
    const quiet = [log('tpl_easy_run', addDays(TODAY, -5), 30)];
    expect(calibrationPoints(base([{ date: addDays(TODAY, -4), legs: 'spierpijn', from: 'zelf' }], { logs: quiet }))).toHaveLength(0);
  });

  it('only the last 90 days count', () => {
    expect(calibrationPoints(base([{ date: addDays(TODAY, -91), legs: 'spierpijn', from: 'zelf' }]))).toHaveLength(0);
  });
});

describe('what does not count', () => {
  const hard = days.filter((d) => mOn(d) >= 4 && mOn(d) < 12);
  const one = hard[hard.length - 1];
  const ans: LegAnswer[] = [{ date: one, legs: 'spierpijn', from: 'zelf' }];

  it('counts as normal without exception', () => {
    expect(calibrationPoints(base(ans))).toHaveLength(1);
  });
  it('not during an illness and three days after it', () => {
    expect(calibrationPoints(base(ans, { illness: [{ id: 'z', kind: 'above_neck', startDate: addDays(one, -6), endDate: addDays(one, -3) } as never] }))).toHaveLength(0);
    expect(calibrationPoints(base(ans, { illness: [{ id: 'z', kind: 'above_neck', startDate: addDays(one, -8), endDate: addDays(one, -4) } as never] }))).toHaveLength(1);
    expect(calibrationPoints(base(ans, { illness: [{ id: 'z', kind: 'above_neck', startDate: addDays(one, -1) } as never] }))).toHaveLength(0);
  });
  it('not during a trek and two days after it', () => {
    expect(calibrationPoints(base(ans, { leave: [{ id: 't', kind: 'trek', startDate: addDays(one, -4), endDate: addDays(one, -2) } as never] }))).toHaveLength(0);
    expect(calibrationPoints(base(ans, { leave: [{ id: 't', kind: 'free_days', startDate: addDays(one, -4), endDate: addDays(one, -2) } as never] }))).toHaveLength(1);
  });
  it('not with leg pain in the 72 hours before', () => {
    const lastLog = [...LOGS].filter((l) => l.completedDate < one).pop()!;
    const sore = LOGS.map((l) => (l.id === lastLog.id ? { ...l, painReports: [{ area: 'Knie', score: 6 }] } : l)) as SessionLog[];
    const r = legFatigueOn(one, { logs: sore.filter((l) => l.completedDate < one), plannedSessions: [], templates, today: one });
    expect(r.painRecent).toBe(true);
    expect(calibrationPoints(base(ans, { logs: sore }))).toHaveLength(0);
  });
  it('muscle soreness only in your upper body not', () => {
    expect(calibrationPoints(base([{ ...ans[0], upper: true }]))).toHaveLength(0);
  });
});

describe('the factor', () => {
  const at = (d: string) => `${d}T08:00:00.000Z`;
  it('without decision 1; after Akkoord the factor; Liever niet changes nothing; standard and off set 1', () => {
    expect(currentLegFactor(undefined)).toBe(1);
    const log: LegFactorEntry[] = [{ at: at('2026-10-01'), factor: 1.15, source: 'akkoord' }];
    expect(currentLegFactor(log)).toBe(1.15);
    expect(currentLegFactor([...log, { at: at('2026-10-02'), factor: 1.3, source: 'liever-niet' }])).toBe(1.15);
    expect(currentLegFactor([...log, { at: at('2026-10-03'), factor: 1, source: 'standaard' }])).toBe(1);
    expect(currentLegFactor([...log, { at: at('2026-10-03'), factor: 1, source: 'uit' }])).toBe(1);
    expect(currentLegFactor(log, 'uit')).toBe(1);
  });
  it('a broken number is 1, a number outside the band is limited', () => {
    expect(currentLegFactor([{ at: at('2026-10-01'), factor: Number.NaN, source: 'akkoord' }])).toBe(1);
    expect(currentLegFactor([{ at: at('2026-10-01'), factor: 9, source: 'akkoord' }])).toBe(1.4);
    expect(currentLegFactor([{ at: at('2026-10-01'), factor: 0.1, source: 'akkoord' }])).toBe(0.7);
  });
  it('what decides never calculates under 1; the words follow the factor within the band', () => {
    expect(legIndexSafeFactor(0.7)).toBe(1);
    expect(legIndexSafeFactor(1.25)).toBe(1.25);
    expect(legIndexSafeFactor(Number.NaN)).toBe(1);
    expect(legIndexShownFactor(0.7)).toBe(0.7);
    expect(legIndexShownFactor(3)).toBe(1.4);
  });
  it('off: no outcome and factor 1', () => {
    expect(legLearning(base(every('spierpijn', 'zelf'), { mode: 'uit' }))).toEqual({ status: 'uit', current: 1 });
  });
  it('at most one proposal per 28 days', () => {
    const answers = every('spierpijn', 'zelf');
    const recent: LegFactorEntry[] = [{ at: at(addDays(TODAY, -10)), factor: 1.15, source: 'liever-niet' }];
    const l = legLearning({ ...base(answers), factorLog: recent });
    expect(l.status === 'klaar' && l.proposal).toBeFalsy();
    const old: LegFactorEntry[] = [{ at: at(addDays(TODAY, -29)), factor: 1.15, source: 'liever-niet' }];
    const l2 = legLearning({ ...base(answers), factorLog: old });
    expect(l2.status === 'klaar' && l2.proposal?.factor).toBe(1.15);
  });
  it('after an Akkoord the next step goes on from the factor in force, at most 0,15', () => {
    const log: LegFactorEntry[] = [{ at: at(addDays(TODAY, -40)), factor: 1.15, source: 'akkoord' }];
    const l = legLearning({ ...base(every('spierpijn', 'zelf')), factorLog: log });
    if (l.status !== 'klaar' || !l.proposal) throw new Error(`geen voorstel: ${JSON.stringify(l)}`);
    expect(l.proposal.from).toBe(1.15);
    expect(l.proposal.factor).toBeLessThanOrEqual(1.4);
    expect(l.proposal.factor - 1.15).toBeLessThanOrEqual(MAX_STEP + 1e-9);
  });
});

describe('fitFactor', () => {
  it('with equal loss the k closest to 1', () => {
    expect(fitFactor([{ date: 'x', m: 10, lo: 0.5, hi: 2, weight: 1 }])).toBe(1);
  });
  it('stays between 0,5 and 2', () => {
    expect(fitFactor([{ date: 'x', m: 10, lo: 5, hi: Infinity, weight: 1 }])).toBe(2);
    expect(fitFactor([{ date: 'x', m: 10, lo: 0, hi: 0.1, weight: 1 }])).toBe(0.5);
  });
});

describe('the archive of answers', () => {
  const check = (date: string, legs?: LegFeeling, extra: Partial<MorningCheckIn> = {}): MorningCheckIn => ({ date, ...(legs ? { legs } : {}), ...extra });
  it('what drops out at the front of the 60 morning checks goes into the archive; the rest does not', () => {
    const before = [check('2026-09-01', 'stijf'), check('2026-09-02', undefined, { allNormal: true }), check('2026-09-03', 'fris')];
    const after = before.slice(2);
    expect(archiveLegAnswers(undefined, before, after, TODAY)).toEqual([{ date: '2026-09-01', legs: 'stijf' }, { date: '2026-09-02', legs: 'goed' }]);
  });
  it('undoing or erasing today does not go in', () => {
    const before = [check('2026-11-19', 'fris'), check(TODAY, 'spierpijn')];
    expect(archiveLegAnswers(undefined, before, [before[0]], TODAY)).toBeUndefined();
  });
  it('an existing row never changes, older than 180 days drops off', () => {
    const archive: LegAnswer[] = [{ date: '2026-05-01', legs: 'fris' }, { date: '2026-09-01', legs: 'stijf' }];
    const out = archiveLegAnswers(archive, [check('2026-09-01', 'flink'), check('2026-10-01', 'fris')], [check('2026-10-01', 'fris')], TODAY)!;
    expect(out).toEqual([{ date: '2026-09-01', legs: 'stijf' }]);
  });
  it('the history: the archive from before the oldest morning check, and the morning checks themselves', () => {
    const archive: LegAnswer[] = [{ date: '2026-09-01', legs: 'stijf' }, { date: '2026-10-05', legs: 'flink' }];
    const checks = [check('2026-10-01', 'fris', { legsFrom: 'voorstel' }), check('2026-10-05', 'stijf')];
    expect(legAnswerHistory(archive, checks)).toEqual([
      { date: '2026-09-01', legs: 'stijf' }, { date: '2026-10-01', legs: 'fris', from: 'voorstel' }, { date: '2026-10-05', legs: 'stijf' },
    ]);
  });
});

describe('the sentence with a proposal names the planning as it really changes', () => {
  it('up, down above 1, to the standard, and under 1', () => {
    expect(proposalLine(1.15, 1)).toBe('Je benen voelen vaker zwaarder dan de index zegt. Reken met 115 procent?');
    expect(proposalLine(1.05, 1.15)).toBe('Je benen voelen vaker frisser dan de index zegt. Reken met 105 procent?');
    expect(proposalLine(1, 1.15)).toBe('Je benen voelen vaker frisser dan de index zegt. Terug naar de standaardindex?');
    expect(proposalLine(0.9, 1.05)).toContain('De planning gaat terug naar de standaardindex.');
    expect(proposalLine(0.85, 1)).toContain('De planning blijft voorzichtig rekenen.');
    for (const from of [1.05, 1.15, 1.3]) for (const f of [1, 1.05, 1.15]) if (f < from) expect(proposalLine(f, from)).not.toContain('blijft voorzichtig');
  });
});

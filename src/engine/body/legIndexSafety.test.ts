import { describe, it, expect, afterEach } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { FATIGUE_THRESHOLDS, LEG_FACTOR_MAX, LEG_FACTOR_MIN, fatigueStatus, legFatigueOn, type LegFatigueInputs } from './legFatigue';
import { freshnessAt, legFactor, setLegFactor, withLegFactor } from '../planning/scheduler';
import { validateWeeks, type CheckInput } from '../week/weekValidator';
import { repairWeeks } from '../week/weekRepair';
import { legDaySignals } from './legDayEase';
import { legDayLine } from '../forge/session/forgeWorkout/legDayLine';
import { legsTiredAt } from '../forge/program/strengthHistory';
import { suggestLegs, maxEffortYesterday } from './morningCard';
import {
  addLegDecision, archiveLegAnswers, calibrationPoints, changesPlanningFactor, currentLegFactor, legFactorsOf, legLearning,
  MAX_STEP, MIN_STEP, type LegLearningInput,
} from './legIndexLearning';
import type { LegAnswer, LegFactorEntry } from '../../models/legIndex';
import type { LegFeeling, MorningCheckIn } from '../../models/checkIn';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';

// What may never get looser. Each rule apart, with a factor of 0.7 against 1, plus a property test over many random
// series. All data is made up.

const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const D = '2026-10-20';
const log = (templateId: string, date: string, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `${templateId}-${date}`, templateId, type: byId.get(templateId)?.type ?? 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`,
  variant: 'full', durationMinutes: 60, rpe: 8, source: 'manual', ...extra,
});
const heavy = [log('tpl_lower_a', addDays(D, -1)), log('tpl_hill_intervals', addDays(D, -2)), log('tpl_long_run', addDays(D, -3))];
const kneePain: Partial<SessionLog> = { painReports: [{ area: 'Knie', score: 5 }] };
const accept = (factor: number, at = '2026-09-01T07:00:00.000Z'): LegFactorEntry[] => [{ at, factor, source: 'akkoord' }];
const inputs = (over: Partial<LegFatigueInputs> = {}): LegFatigueInputs => ({ logs: heavy, plannedSessions: [], templates, today: D, ...over });

afterEach(() => setLegFactor(1));

const SOURCES = import.meta.glob<string>('/src/engine/**/*.ts', { query: '?raw', import: 'default', eager: true });

describe('F1 the planner: test and race freedom calculates with max(1, k)', () => {
  it('freshnessAt with 0,7 is equal to 1, with 1,3 heavier', () => {
    const at = (k: number) => withLegFactor(k, () => freshnessAt(D, [], byId, heavy).index);
    expect(at(0.7)).toBe(at(1));
    expect(at(0.5)).toBe(at(1));
    expect(at(1.3)).toBeGreaterThan(at(1));
  });
  it('the register never goes under 1, also not with a broken number', () => {
    for (const k of [0.7, 0.1, -3, Number.NaN, Infinity, undefined]) {
      setLegFactor(k);
      expect(legFactor()).toBeGreaterThanOrEqual(1);
    }
    setLegFactor(9);
    expect(legFactor()).toBe(1.4);
  });
  it('the advice side and the week check calculate the index only through freshnessAt', () => {
    for (const f of ['adviceTestRun.ts', 'adviceCompute.ts', 'adviceShared.ts', 'weekValidator.ts', 'weekRepair.ts']) {
      const src = Object.entries(SOURCES).find(([p]) => p.endsWith(`/${f}`))?.[1] ?? '';
      expect(src, f).not.toBe('');
      expect(src, f).not.toMatch(/legFatigueOn\(/);
      expect(src, f).not.toMatch(/setLegFactor\(/);
    }
  });
});

describe('F2 and F5 the test week and the 48 hours in the week check', () => {
  const MONDAY = '2026-10-26';
  const DAYS = ['tpl_easy_run', 'tpl_lower_a', 'tpl_test_run', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
  const week: PlannedSession[] = DAYS.map((templateId, i) => ({ id: `w-${i}`, templateId, scheduledDate: addDays(MONDAY, i), weekStartDate: MONDAY, status: 'planned', order: i }));
  const input: CheckInput = { sessions: week, logs: [], templates, today: '2026-10-21', restDay: 4, goalDay: '2027-08-01' };
  it('with 0,7 exactly the same findings and repairs as with 1', () => {
    const base = withLegFactor(1, () => ({ f: validateWeeks(input), r: repairWeeks(input).repairs }));
    const low = withLegFactor(0.7, () => ({ f: validateWeeks(input), r: repairWeeks(input).repairs }));
    expect(low).toEqual(base);
    expect(base.f.length).toBeGreaterThan(0);
  });
  it('with 1,4 never fewer findings', () => {
    const base = withLegFactor(1, () => validateWeeks(input).length);
    expect(withLegFactor(1.4, () => validateWeeks(input).length)).toBeGreaterThanOrEqual(base);
  });
});

describe('F3 Lichter and Forge: the threshold of 12 with max(1, k)', () => {
  const deps = (factor?: number) => ({ logs: heavy, plannedSessions: [], templates, today: D, injuries: [], checkIns: [], factor });
  it('legDaySignals with 0,7 is equal to 1', () => {
    expect(legDaySignals(D, deps(0.7))).toEqual(legDaySignals(D, deps(1)));
    expect(legDaySignals(D, deps(1.4)).baseIndex).toBeGreaterThan(legDaySignals(D, deps(1)).baseIndex);
  });
  it('the line on the screen of Forge with 0,7 is equal to 1', () => {
    const line = (factor: number) => legDayLine(D, { logs: heavy, templates, factor });
    expect(line(0.7)).toBe(line(1));
  });
});

describe('F4 Je benen zijn nog moe in the strength history with max(1, k)', () => {
  it('legsTiredAt with 0,7 is equal to 1 and without factor', () => {
    const at = (factor?: number) => legsTiredAt(D, undefined, { logs: [log('tpl_lower_a', addDays(D, -4)), log('tpl_hill_intervals', addDays(D, -5))], templates, factor });
    expect(at(0.7)).toEqual(at(1));
    expect(at(0.7)).toEqual(at(undefined));
  });
});

describe('F6 pain: +3 points and never fresh', () => {
  it('also with 0,7 pain counts fully and the status never says fresh', () => {
    const light = [log('tpl_easy_run', addDays(D, -1), kneePain)];
    for (const k of [0.7, 1, 1.4]) {
      const r = legFatigueOn(D, inputs({ logs: light, factor: k }));
      const sum = r.contributions.reduce((n, c) => n + c.points, 0);
      expect(r.painRecent).toBe(true);
      expect(r.index).toBeCloseTo(Math.round((sum + 3) * 10) / 10, 5);
      expect(fatigueStatus(r, 'test')).not.toBe('fris');
      expect(fatigueStatus(r, 'race')).not.toBe('fris');
      expect(suggestLegs(r)).not.toBe('fris');
    }
  });
});

describe('F7 the muscle soreness floor stays exact and is never scaled', () => {
  it('8,5 with muscle soreness, 12 with heavy and 8,5 the day after, with 0,7 and 1,4', () => {
    const quiet = [log('tpl_easy_run', addDays(D, -8))];
    for (const k of [0.7, 1, 1.4]) {
      expect(legFatigueOn(D, inputs({ logs: quiet, factor: k, soreness: [{ date: D, level: 'spierpijn' }] })).index).toBe(8.5);
      expect(legFatigueOn(D, inputs({ logs: quiet, factor: k, soreness: [{ date: D, level: 'flink' }] })).index).toBe(12);
      expect(legFatigueOn(D, inputs({ logs: quiet, factor: k, soreness: [{ date: addDays(D, -1), level: 'flink' }] })).index).toBe(8.5);
    }
  });
});

describe('F8 the thresholds do not change', () => {
  it('test 8 and 10, race 3 and 5, hard 12', () => {
    expect(FATIGUE_THRESHOLDS).toEqual({ test: { fresh: 8, doubt: 10 }, race: { fresh: 3, doubt: 5 }, hard: { fresh: 12, doubt: 12 } });
  });
});

describe('F9 the prefill: never heavy muscle soreness, never fresh with leg pain', () => {
  it('across many indices and factors', () => {
    const rnd = prng(9);
    for (let i = 0; i < 400; i++) {
      const k = 0.7 + rnd() * 0.7;
      const pain = rnd() < 0.3;
      const logs = randomLogs(rnd, 5).map((l, j) => (pain && j === 0 ? { ...l, completedDate: addDays(D, -1), ...kneePain } : l));
      const r = legFatigueOn(D, inputs({ logs, factor: k }));
      const s = suggestLegs(r);
      expect(s).not.toBe('flink');
      if (r.painRecent) expect(s).not.toBe('fris');
    }
  });
});

describe('F10 the morning after a test stays an open question', () => {
  it('also with an own factor (the question knows no factor)', () => {
    const after = maxEffortYesterday({ logs: [log('tpl_test_run', addDays(D, -1))], templates, today: D, enabled: true });
    expect(after?.kind).toBe('test');
  });
});

describe('F11 the calibration points: without floor, without pain points, without the factor in force', () => {
  it('the same points with or without an Akkoord of 1,4', () => {
    const input = learnInput(prng(11), 'zwaar');
    const plain = legLearning({ ...input, mode: 'aan' });
    const withK = legLearning({ ...input, mode: 'aan', factorLog: accept(1.4) });
    expect(plain.status).toBe('klaar');
    expect(withK.status).toBe('klaar');
    if (plain.status === 'klaar' && withK.status === 'klaar') expect(withK.fit).toBe(plain.fit);
  });
  it('a morning with leg pain before it does not count', () => {
    const answers: LegAnswer[] = [{ date: D, legs: 'fris' }];
    const logs = [log('tpl_lower_a', addDays(D, -1)), log('tpl_hill_intervals', addDays(D, -2))];
    expect(calibrationPoints({ today: D, answers, logs, templates })).toHaveLength(1);
    expect(calibrationPoints({ today: D, answers, logs: [{ ...logs[0], ...kneePain }, logs[1]], templates })).toHaveLength(0);
  });
});

describe('F12 only after Akkoord; Uit and back to the standard set 1 at once', () => {
  it('a proposal without Akkoord changes nothing', () => {
    const input = learnInput(prng(12), 'zwaar');
    const l = legLearning({ ...input, mode: 'aan' });
    expect(l.status === 'klaar' && l.proposal).toBeTruthy();
    expect(legFactorsOf({})).toEqual({ safe: 1, shown: 1 });
    expect(currentLegFactor(addLegDecision(undefined, 'liever-niet', 1.15, '2026-10-01T07:00:00.000Z'))).toBe(1);
  });
  it('Uit and Standaard set 1, also if it is on again afterwards', () => {
    const log1 = accept(1.3);
    expect(legFactorsOf({ legFactorLog: log1 })).toEqual({ safe: 1.3, shown: 1.3 });
    expect(legFactorsOf({ legFactorLog: log1, legIndexLearning: 'uit' })).toEqual({ safe: 1, shown: 1 });
    const off = addLegDecision(log1, 'uit', 1.3, '2026-10-01T07:00:00.000Z');
    expect(legFactorsOf({ legFactorLog: off })).toEqual({ safe: 1, shown: 1 });
    const std = addLegDecision(accept(0.8), 'standaard', 0.8, '2026-10-01T07:00:00.000Z');
    expect(legFactorsOf({ legFactorLog: std })).toEqual({ safe: 1, shown: 1 });
  });
  it('only what touches the planning goes past the planning', () => {
    expect(changesPlanningFactor({}, { legFactorLog: accept(0.85) })).toBe(false);
    expect(changesPlanningFactor({}, { legFactorLog: accept(1.15) })).toBe(true);
    expect(changesPlanningFactor({ legFactorLog: accept(1.15) }, { legFactorLog: accept(1.15), legIndexLearning: 'uit' })).toBe(true);
  });
});

describe('F13 only adding', () => {
  it('a decision is a new row; existing rows stay the same', () => {
    const before = accept(1.15);
    const frozen = JSON.stringify(before);
    const after = addLegDecision(before, 'standaard', 1.15, '2026-10-02T07:00:00.000Z');
    expect(JSON.stringify(before)).toBe(frozen);
    expect(after.slice(0, 1)).toEqual(before);
    expect(after[1]).toEqual({ at: '2026-10-02T07:00:00.000Z', factor: 1, source: 'standaard' });
  });
  it('the archive rewrites no existing row', () => {
    const archive: LegAnswer[] = [{ date: '2026-08-01', legs: 'stijf', from: 'zelf' }];
    const before: MorningCheckIn[] = [{ date: '2026-08-01', legs: 'fris' }, { date: '2026-08-02', legs: 'spierpijn' }];
    const after = archiveLegAnswers(archive, before, [before[1]], '2026-09-01');
    expect(after?.[0]).toEqual(archive[0]);
  });
});

describe('property: many random series', () => {
  it('bounded, small steps, deterministic, and what decides never lighter than the model', () => {
    const rnd = prng(2026);
    const seen = { klaar: 0, voorstel: 0, omhoog: 0, omlaag: 0 };
    for (let i = 0; i < 300; i++) {
      const kind = (['zwaar', 'fris', 'mix', 'stijf', 'goed'] as const)[i % 5];
      const input = learnInput(rnd, kind);
      const current = [undefined, 0.85, 1, 1.15, 1.4][Math.floor(rnd() * 5)];
      const factorLog = current === undefined ? undefined : accept(current, '2026-01-01T07:00:00.000Z');
      const a = legLearning({ ...input, mode: 'aan', factorLog });
      expect(legLearning({ ...input, mode: 'aan', factorLog })).toEqual(a);
      if (a.status === 'klaar') {
        seen.klaar++;
        if (a.proposal) { seen.voorstel++; if (a.proposal.up) seen.omhoog++; else seen.omlaag++; }
        expect(a.target).toBeGreaterThanOrEqual(LEG_FACTOR_MIN);
        expect(a.target).toBeLessThanOrEqual(LEG_FACTOR_MAX);
        if (a.proposal) {
          const step = Math.abs(a.proposal.factor - a.current);
          expect(step).toBeLessThanOrEqual(MAX_STEP + 1e-9);
          expect(step).toBeGreaterThanOrEqual(MIN_STEP - 0.05 - 1e-9);
          expect(a.proposal.factor).toBeGreaterThanOrEqual(LEG_FACTOR_MIN);
          expect(a.proposal.factor).toBeLessThanOrEqual(LEG_FACTOR_MAX);
        }
      }
      // With every decision that could follow: the planner and Lichter are never below the model.
      const k = a.status === 'klaar' && a.proposal ? a.proposal.factor : current ?? 1;
      const { safe } = legFactorsOf({ legFactorLog: accept(k) });
      expect(safe).toBeGreaterThanOrEqual(1);
      const logs = input.logs.filter((l) => l.completedDate < input.today);
      const model = withLegFactor(1, () => freshnessAt(input.today, [], byId, logs).index);
      expect(withLegFactor(safe, () => freshnessAt(input.today, [], byId, logs).index)).toBeGreaterThanOrEqual(model);
    }
    // The series really reach outcomes and proposals in both directions, otherwise this test says nothing.
    expect(seen.klaar).toBeGreaterThan(50);
    expect(seen.omhoog).toBeGreaterThan(10);
    expect(seen.omlaag).toBeGreaterThan(10);
  });

  it('long-term one-sided: muscle soreness every day goes in steps of 0,15 to 1,4, fresh every day to 0,7, and then silent', () => {
    // A history that covers all rounds: every round of 29 days has 90 days of answers behind it, otherwise the test
    // runs past the answers and says nothing.
    const rounds = 12;
    const steps: Record<'zwaar' | 'fris', number[]> = { zwaar: [], fris: [] };
    for (const kind of ['zwaar', 'fris'] as const) {
      const input = learnInput(prng(kind === 'zwaar' ? 1 : 2), kind, 120 + rounds * 29, true);
      let log: LegFactorEntry[] = [];
      let today = addDays(input.today, -(rounds - 1) * 29);
      for (let round = 0; round < rounds; round++) {
        // Every round has enough answers: always an outcome.
        const l = legLearning({ ...input, today, mode: 'aan', factorLog: log });
        expect(l.status, `${kind} ronde ${round}`).toBe('klaar');
        if (l.status === 'klaar' && l.proposal) {
          expect(Math.abs(l.proposal.factor - l.current)).toBeLessThanOrEqual(MAX_STEP + 1e-9);
          log = addLegDecision(log, 'akkoord', l.proposal.factor, `${today}T07:00:00.000Z`);
          steps[kind].push(l.proposal.factor);
        }
        // No new proposal within 28 days of an Akkoord.
        const soon = legLearning({ ...input, today: addDays(today, 10), mode: 'aan', factorLog: log });
        if (log.length > 0) expect(soon.status === 'klaar' && soon.proposal).toBeFalsy();
        today = addDays(today, 29);
      }
      expect(currentLegFactor(log)).toBe(kind === 'zwaar' ? 1.4 : 0.7);
    }
    // One direction runs all the way to the edge.
    expect(steps.zwaar).toEqual([1.15, 1.3, 1.4]);
    expect(steps.fris).toEqual([0.85, 0.7]);
  });
});

function prng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const LOAD = ['tpl_lower_a', 'tpl_hill_intervals', 'tpl_long_run', 'tpl_easy_run', 'tpl_lower_b'].filter((id) => byId.has(id));
function randomLogs(rnd: () => number, n: number, end = D, span = 12): SessionLog[] {
  return Array.from({ length: n }, (_, i) => log(LOAD[Math.floor(rnd() * LOAD.length)]!, addDays(end, -1 - Math.floor(rnd() * span)), { id: `r-${i}-${Math.floor(rnd() * 1e6)}`, rpe: 6 + Math.floor(rnd() * 4) }));
}

// A history with a leg day or run every day, and an answer that always points one way.
function learnInput(rnd: () => number, kind: 'zwaar' | 'fris' | 'mix' | 'stijf' | 'goed', days = 80, allAnswers = false): LegLearningInput {
  const today = addDays(D, days - 80);
  const logs: SessionLog[] = [];
  const answers: LegAnswer[] = [];
  for (let i = days; i >= 1; i--) {
    const date = addDays(today, -i);
    if (i % 2 === 0) logs.push(log(LOAD[Math.floor(rnd() * 3)]!, date, { id: `h-${date}` }));
    const pick = (): LegFeeling | 'goed' => {
      if (kind === 'zwaar') return 'spierpijn';
      if (kind === 'fris') return 'fris';
      if (kind === 'stijf') return 'stijf';
      if (kind === 'goed') return 'goed';
      return (['fris', 'spierpijn', 'stijf'] as const)[Math.floor(rnd() * 3)]!;
    };
    answers.push({ date: addDays(date, 1), legs: pick(), from: 'zelf' });
  }
  // allAnswers: the whole history, for a test that walks through time (legLearning itself looks back 90 days).
  return { today, answers: allAnswers ? answers.filter((a) => a.date <= today) : answers.filter((a) => a.date <= today && a.date > addDays(today, -90)), logs, templates };
}

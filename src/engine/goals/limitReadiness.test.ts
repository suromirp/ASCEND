import { describe, it, expect } from 'vitest';
import { computeLimitReadiness, readLimit, stretchTime, NEED_HIKES_LINE, NEED_LONG_RUN_LINE } from './limitReadiness';
import { hoursMinutes } from '../../utils/hoursMinutes';
import { computeGoalReadiness, readinessInputOf } from './goalReadiness';
import { estimatedHikingMinutes } from './goalRoute';
import type { GoalDetails, TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';

const TODAY = '2026-10-28';
const naming = { the: 'je dag', your: 'je dag' };
const goal = (kind: 'day_hike' | 'trail', details: GoalDetails): TrainingGoal => ({
  id: 'g', name: 'Doel', status: 'active', targetDate: '2027-06-01', createdAt: '2026-01-01T10:00:00Z', updatedAt: '2026-01-01T10:00:00Z',
  kind, details, requirements: [],
} as TrainingGoal);

let n = 0;
const base = (date: string, minutes: number): SessionLog => ({
  id: `l${n++}`, templateId: 't', type: 'hiking', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual',
});
const hike = (date: string, minutes: number, km: number, upDown: number): SessionLog => ({
  ...base(date, minutes), outdoorData: { durationMinutes: minutes, distanceKm: km, elevationGainM: upDown, elevationLossM: upDown, source: 'manual' },
} as SessionLog);
const run = (date: string, minutes: number, km: number, gain: number): SessionLog => ({
  ...base(date, minutes), type: 'cardio', sport: 'running', templateId: 'tpl_easy_run',
  cardioData: { modality: 'run', durationMinutes: minutes, distanceKm: km, elevationGainM: gain, source: 'manual' },
} as SessionLog);

// Three hikes at 1.15 times the DIN time.
const DIN_SMALL = estimatedHikingMinutes(10, 500, 500);
const MINUTES = Math.round(DIN_SMALL * 1.15);
const hikes = [hike('2026-10-20', MINUTES, 10, 500), hike('2026-10-13', MINUTES, 10, 500), hike('2026-10-06', MINUTES, 10, 500)];
// A day of 6 hours DIN: 16 km with 1,200 m up.
const day = (limit?: number) => goal('day_hike', { distanceKm: 16, gainM: 1200, timeLimitMinutes: limit });

describe('time limit on a day hike', () => {
  it('calculates the DIN time times your factor: expected about 6:54, limit 7:00, boundary 6:18, pace 36%', () => {
    expect(estimatedHikingMinutes(16, 1200, 0)).toBe(360);
    const r = computeLimitReadiness(day(420), hikes, TODAY, { naming })!;
    const m = r.meters.find((x) => x.key === 'tempo')!;
    expect(Math.round(m.share * 100)).toBe(36);
    expect(m.text).toBe('6:54 uur verwacht, tijdslimiet 7:00 uur');
    expect(r.derivedNote).toContain('grens op 6:18 uur');
    expect(r.derivedNote).toContain('ongeveer 6:54 uur; de tijdslimiet is 7:00 uur');
    expect(r.derivedNote).toContain('minder zeker dan een testloop');
  });

  it('is full when your expected time stays within the boundary', () => {
    const r = computeLimitReadiness(day(600), hikes, TODAY, { naming })!;
    expect(r.meters.find((x) => x.key === 'tempo')!.share).toBe(1);
  });

  it('weighs as much as the other meters', () => {
    const r = computeLimitReadiness(day(420), hikes, TODAY, { naming })!;
    const mean = r.meters.reduce((s, m) => s + m.share, 0) / r.meters.length;
    expect(r.percent).toBe(Math.min(99, Math.round(mean * 100)));
  });

  it('fewer than three walks: no meter, but the line', () => {
    const r = computeLimitReadiness(day(420), hikes.slice(0, 2), TODAY, { naming })!;
    expect(r.meters.some((m) => m.key === 'tempo')).toBe(false);
    expect(r.missing.some((m) => m.key === 'tempo')).toBe(true);
    expect(r.derivedNote).toContain(NEED_HIKES_LINE);
  });

  it('walks shorter than one and a half hours do not count for the factor', () => {
    const short = [hike('2026-10-20', 80, 4, 200), hike('2026-10-13', 80, 4, 200), hike('2026-10-06', 80, 4, 200)];
    expect(readLimit(day(420), short, TODAY)).toEqual({ need: NEED_HIKES_LINE });
  });

  it('without a time limit everything stays as it was, the number too', () => {
    const g = day(undefined);
    const plain = computeGoalReadiness(readinessInputOf(g)!, hikes, TODAY, { naming });
    const r = computeLimitReadiness(g, hikes, TODAY, { naming })!;
    expect(r.percent).toBe(plain.percent);
    expect(r.meters.map((m) => m.key)).toEqual(plain.meters.map((m) => m.key));
    expect(r.meters.some((m) => m.key === 'tempo')).toBe(false);
  });
});

describe('cutoff on an ultra', () => {
  // 50 km with 2,500 m up is 75 effort kilometres. The longest run: 25 km with 1,000 m in 4:30.
  const ultra = (cutoff?: number) => goal('trail', { variant: 'ultra', distanceKm: 50, gainM: 2500, expectedMinutes: 660, cutoffMinutes: cutoff });
  const logs = [run('2026-10-15', 270, 25, 1000)];

  it('calculates in effort kilometres: about 10:49, cutoff 11:00, boundary 9:54, pace 39%', () => {
    const res = readLimit(ultra(660), logs, TODAY);
    expect(res && 'read' in res && hoursMinutes(res.read.expected)).toBe('10:49');
    expect(res && 'read' in res && hoursMinutes(res.read.edge)).toBe('9:54');
    const r = computeLimitReadiness(ultra(660), logs, TODAY, { naming })!;
    expect(Math.round(r.meters.find((m) => m.key === 'tempo')!.share * 100)).toBe(39);
    expect(r.derivedNote).toContain('Een schatting uit je eigen dagen');
  });

  it('says your long runs when the reference is a run, and your long walks when it is a walk', () => {
    const fromRun = computeLimitReadiness(ultra(660), logs, TODAY, { naming })!;
    expect(fromRun.derivedNote).toContain('Je lange lopen passen bij ongeveer 10:49 uur');
    const fromHike = computeLimitReadiness(ultra(660), [hike('2026-10-15', 360, 25, 1000)], TODAY, { naming })!;
    expect(fromHike.derivedNote).toContain('Je lange wandelingen passen bij');
    expect(fromHike.derivedNote).not.toContain('lange lopen');
  });

  it('the margin is a setting: 5% and no margin put the boundary higher', () => {
    const edge = (margin?: 'ten' | 'five' | 'none') => {
      const res = readLimit(ultra(660), logs, TODAY, { margin });
      return res && 'read' in res ? res.read : undefined;
    };
    expect(hoursMinutes(edge()!.edge)).toBe('9:54');
    expect(hoursMinutes(edge('ten')!.edge)).toBe('9:54');
    expect(hoursMinutes(edge('five')!.edge)).toBe('10:27');
    expect(hoursMinutes(edge('none')!.edge)).toBe('11:00');
    expect(edge('none')!.share).toBeGreaterThan(edge('five')!.share);
    expect(edge('five')!.share).toBeGreaterThan(edge('ten')!.share);
    const none = computeLimitReadiness(ultra(660), logs, TODAY, { naming, margin: 'none' })!;
    expect(none.derivedNote).toContain('zonder marge is de limiet zelf de grens');
    expect(none.derivedNote).not.toContain('10% marge');
  });

  it('cautious growth asks more weeks and gives a lower meter', () => {
    const pick = (growth?: 'average' | 'careful') => {
      const res = readLimit(ultra(660), logs, TODAY, { growth });
      return res && 'read' in res ? res.read : undefined;
    };
    expect(pick('careful')!.weeks).toBeGreaterThan(pick('average')!.weeks);
    expect(pick('careful')!.share).toBeLessThan(pick('average')!.share);
  });

  it('a short trail has no cutoff, also not when one is still in the data', () => {
    const short = goal('trail', { variant: 'kort', distanceKm: 20, gainM: 800, expectedMinutes: 200, cutoffMinutes: 300 });
    expect(readLimit(short, logs, TODAY)).toBeUndefined();
    const none = goal('trail', { distanceKm: 20, gainM: 800, cutoffMinutes: 300 });
    expect(readLimit(none, logs, TODAY)).toBeUndefined();
  });

  it('without margin the meter would be full: the margin is a real choice', () => {
    const res = readLimit(ultra(660), logs, TODAY);
    expect(res && 'read' in res && res.read.expected < res.read.limit).toBe(true);
    expect(res && 'read' in res && res.read.share).toBeLessThan(1);
  });

  it('a generous cutoff gives 100%', () => {
    const r = computeLimitReadiness(ultra(900), logs, TODAY, { naming })!;
    expect(r.meters.find((m) => m.key === 'tempo')!.share).toBe(1);
  });

  it('without a long run of one and a half hours: the line instead of a meter', () => {
    expect(readLimit(ultra(660), [run('2026-10-15', 60, 10, 200)], TODAY)).toEqual({ need: NEED_LONG_RUN_LINE });
  });

  it('a run older than eight weeks does not count', () => {
    expect(readLimit(ultra(660), [run('2026-07-01', 270, 25, 1000)], TODAY)).toEqual({ need: NEED_LONG_RUN_LINE });
  });

  it('without cutoff nothing changes in what computeGoalReadiness gave', () => {
    const g = ultra(undefined);
    const plain = computeGoalReadiness(readinessInputOf(g)!, logs, TODAY, { naming });
    expect(computeLimitReadiness(g, logs, TODAY, { naming })!.percent).toBe(plain.percent);
    expect(readLimit(g, logs, TODAY)).toBeUndefined();
  });

  it('the Riegel exponent increases above three hours', () => {
    expect(stretchTime(60, 2)).toBeCloseTo(60 * Math.pow(2, 1.06), 6);
    expect(stretchTime(240, 2)).toBeCloseTo(240 * Math.pow(2, 1.15), 6);
    // Continuous across the three hours.
    const join = Math.pow(1.5, 1 / 1.06);
    expect(stretchTime(120, join + 1e-6) - stretchTime(120, join - 1e-6)).toBeLessThan(0.01);
    expect(stretchTime(120, join)).toBeCloseTo(180, 6);
  });

  it('no dash characters in what the user reads', () => {
    const r = computeLimitReadiness(ultra(660), logs, TODAY, { naming })!;
    expect(JSON.stringify(r)).not.toMatch(/[–—]/);
  });
});

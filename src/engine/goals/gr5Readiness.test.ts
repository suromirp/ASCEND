import { describe, it, expect } from 'vitest';
import { changeLabel, computeMainGoalReadiness, HOME_DAYS_IN_ROW } from './gr5Readiness';
import { estimatedHikingMinutes } from './goalRoute';
import type { GoalRequirement } from '../../models/goals';
import type { SessionLog } from '../../models/training';

// Only the percentage and the meters, or undefined without requirements to compare with.
function oldShape(requirements: GoalRequirement[], logs: SessionLog[], today: string) {
  const r = computeMainGoalReadiness(requirements, logs, today);
  if (r.percent === undefined) return undefined;
  const plain = (m: (typeof r.meters)[number]) => ({ key: m.key, label: m.label, parts: m.parts, share: m.share, text: m.text, why: m.why });
  return { percent: r.percent, meters: r.meters.map(plain), weakest: r.weakest ? plain(r.weakest) : undefined, sentence: r.sentence, weakestSentence: r.weakestSentence, change: r.change };
}

// A day of 20 km with 1,000 m up and down, a pack weight of 14 kg and a longest stage of six days.
const TODAY = '2026-10-21';
const req = (kind: GoalRequirement['kind'], amount: number, unit: string, scope: GoalRequirement['scope']): GoalRequirement => ({
  id: `${kind}-${scope}`, kind, scope, target: { amount, unit } as GoalRequirement['target'],
});
const GR5: GoalRequirement[] = [
  req('distance', 20, 'km', 'PER_DAY'),
  req('elevationGain', 1000, 'm', 'PER_DAY'),
  req('elevationLoss', 1000, 'm', 'PER_DAY'),
  req('packWeight', 14, 'kg', 'SINGLE_EVENT'),
  req('consecutiveDays', 6, 'days', 'CONSECUTIVE_DAYS'),
];
const DAY_MINUTES = estimatedHikingMinutes(20, 1000, 1000);

let n = 0;
const hike = (date: string, minutes: number, upDown: number, packKg?: number): SessionLog => ({
  id: `l${n++}`, templateId: 'tpl_mountain_hike', type: 'hiking', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full',
  durationMinutes: minutes, source: 'manual',
  outdoorData: { durationMinutes: minutes, elevationGainM: upDown, elevationLossM: upDown, backpackWeightKg: packKg, source: 'manual' },
});

describe('Klaar voor de GR5', () => {
  it('empty: 0%, four meters, and nothing to compare with', () => {
    const r = oldShape(GR5, [], TODAY)!;
    expect(r.percent).toBe(0);
    expect(r.meters.map((m) => m.key)).toEqual(['rugzak', 'langsteDag', 'hoogte', 'dagen']);
    expect(r.meters.every((m) => m.share === 0)).toBe(true);
    expect(r.change).toBeUndefined();
    expect(r.sentence).toContain('Zo sta je ervoor, gemiddeld over vier dingen die de tocht vraagt');
    expect(r.sentence).toContain('je rugzak 0 van 14 kg');
  });

  it('halfway: the average of the four meters, each divided by what the GR5 asks', () => {
    const logs = [hike('2026-10-10', DAY_MINUTES / 2, 500, 7), hike('2026-10-11', 120, 200)];
    const r = oldShape(GR5, logs, TODAY)!;
    const by = Object.fromEntries(r.meters.map((m) => [m.key, m.share]));
    expect(by.rugzak).toBeCloseTo(0.5);
    expect(by.langsteDag).toBeCloseTo(0.5, 1);
    expect(by.hoogte).toBeCloseTo((0.5 + 0.5) / 2);
    // Two long days in a row, and at home you practise two.
    expect(by.dagen).toBe(1);
    expect(r.percent).toBe(Math.round(((by.rugzak + by.langsteDag + by.hoogte + by.dagen) / 4) * 100));
    expect(r.percent).toBeGreaterThan(55);
    expect(r.percent).toBeLessThan(70);
    expect(r.sentence).toContain('je rugzak 7 van 14 kg');
    expect(r.sentence).toContain('je stijging en daling 500 en 500 van 1.000 m');
    expect(r.weakest?.key).not.toBe('dagen');
    expect(r.weakestSentence).toMatch(/^Hier is nog het meeste te winnen: /);
  });

  it('ready: 100% only when all four meters are full', () => {
    const logs = [hike('2026-10-10', DAY_MINUTES, 1000, 14), hike('2026-10-11', 150, 400, 14)];
    const r = oldShape(GR5, logs, TODAY)!;
    expect(r.percent).toBe(100);
    expect(r.weakest).toBeUndefined();
    expect(r.weakestSentence).toBeUndefined();
  });

  it('a meter that is more than full does not make up for another shortfall', () => {
    const r = oldShape(GR5, [hike('2026-10-10', DAY_MINUTES * 2, 3000, 25)], TODAY)!;
    const by = Object.fromEntries(r.meters.map((m) => [m.key, m.share]));
    expect(by.rugzak).toBe(1);
    expect(by.langsteDag).toBe(1);
    expect(by.hoogte).toBe(1);
    // One day of the two.
    expect(by.dagen).toBe(0.5);
    expect(r.percent).toBe(88);
  });

  it('an average that would round to 100 stays 99 while something is missing', () => {
    // Everything is full, but the pack is just too light: 13.9 of 14 kg.
    const logs = [hike('2026-10-10', DAY_MINUTES, 1000, 13.9), hike('2026-10-11', 120, 100, 13.9)];
    const r = oldShape(GR5, logs, TODAY)!;
    expect(r.percent).toBe(99);
  });

  it('calculates with the shown values: what reads "gelijk" is also 100%, no 99% with "5 uur 30 min van 5 uur 30 min"', () => {
    // A few seconds under what the route asks: the same number on the screen.
    const logs = [hike('2026-10-10', DAY_MINUTES - 0.3, 1000, 14), hike('2026-10-11', 150, 400, 14)];
    const r = oldShape(GR5, logs, TODAY)!;
    const longestDay = r.meters.find((m) => m.key === 'langsteDag')!;
    const [best, need] = longestDay.text.split(' van ');
    expect(best).toBe(need);
    expect(longestDay.share).toBe(1);
    expect(r.percent).toBe(100);
    // Kilos show one decimal: 13.96 kg reads as 14 kg, 13.94 as 13.9 kg.
    const pack = (kg: number) => oldShape(GR5, [hike('2026-10-10', DAY_MINUTES, 1000, kg), hike('2026-10-11', 150, 400, kg)], TODAY)!;
    expect(pack(13.96).percent).toBe(100);
    expect(pack(13.94).percent).toBe(99);
    expect(pack(13.94).sentence).toContain('je rugzak 13,9 van 14 kg');
  });

  it('counts only the last eight weeks: an old trek drops out', () => {
    const r = oldShape(GR5, [hike('2026-07-01', DAY_MINUTES, 1000, 14)], TODAY)!;
    expect(r.percent).toBe(0);
  });

  it('days in a row is limited to what you practise at home, and the screen says why', () => {
    const r = oldShape(GR5, [], TODAY)!;
    const daysMeter = r.meters.find((m) => m.key === 'dagen')!;
    expect(daysMeter.parts[0].need).toBe(HOME_DAYS_IN_ROW);
    expect(daysMeter.text).toBe('0 van 2');
    expect(daysMeter.why).toContain('tot 6 dagen achter elkaar');
  });

  it('a missing demand does not count and the sentence names only what counts', () => {
    const r = oldShape(GR5.filter((x) => x.kind === 'packWeight'), [hike('2026-10-10', 60, 0, 7)], TODAY)!;
    expect(r.meters).toHaveLength(1);
    expect(r.percent).toBe(50);
    expect(r.sentence).toBe('Dit telt één ding dat de tocht vraagt: je rugzak 7 van 14 kg.');
    expect(oldShape([], [], TODAY)).toBeUndefined();
  });

  it('the difference with four weeks back', () => {
    const r = oldShape(GR5, [hike('2026-10-15', DAY_MINUTES, 1000, 14)], TODAY)!;
    // Four weeks ago there was nothing.
    expect(r.change).toBe(r.percent);
    const later = oldShape(GR5, [hike('2026-09-01', DAY_MINUTES / 2, 500, 7), hike('2026-10-15', DAY_MINUTES, 1000, 14)], TODAY)!;
    expect(later.change).toBeLessThan(later.percent);
    expect(changeLabel(6)).toBe('+6 in 4 weken');
    expect(changeLabel(-3)).toBe('-3 in 4 weken');
    expect(changeLabel(0)).toBe('gelijk aan 4 weken geleden');
    expect(changeLabel(undefined)).toBeUndefined();
  });
});

describe('an own trek counts for the GR5', () => {
  // A weekend with a tent (two days, pack 9 kg), logged as ordinary hikes. There is no second percentage: the same
  // four meters go up.
  it('a walked trek raises the one percentage, without counting anything extra', () => {
    const empty = oldShape(GR5, [], TODAY)!;
    const hikes = [hike('2026-10-17', 300, 600, 9), hike('2026-10-18', 280, 500, 9)];
    const na = oldShape(GR5, hikes, TODAY)!;
    expect(na.percent).toBeGreaterThan(empty.percent);
    expect(na.meters.map((m) => m.key)).toEqual(empty.meters.map((m) => m.key));
    const by = Object.fromEntries(na.meters.map((m) => [m.key, m.share]));
    expect(by.rugzak).toBeCloseTo(9 / 14);
    // Two long days in a row.
    expect(by.dagen).toBe(1);
  });
  it('a trek logged as adventure also counts, a strength training not', () => {
    const adventure: SessionLog = { ...hike('2026-10-17', 300, 600, 9), type: 'adventure' };
    expect(oldShape(GR5, [adventure], TODAY)!.percent).toBeGreaterThan(0);
    const strength: SessionLog = { ...hike('2026-10-17', 300, 600, 9), type: 'strength' };
    expect(oldShape(GR5, [strength], TODAY)!.percent).toBe(0);
  });
});

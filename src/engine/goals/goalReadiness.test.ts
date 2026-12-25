import { describe, it, expect } from 'vitest';
import { computeGoalReadiness, dayShareOf, readinessInputOf, requirementsFromDetails } from './goalReadiness';
import { computeMainGoalReadiness } from './gr5Readiness';
import { GR5_GOLDEN } from '../../test/gr5Readiness.golden';
import { estimatedHikingMinutes } from './goalRoute';
import type { GoalRequirement } from '../../models/goals';
import type { SessionLog } from '../../models/training';

// Only the percentage and the meters, or undefined without requirements to compare with: the shape in which the
// frozen results below were made.
function oldShape(requirements: GoalRequirement[], logs: SessionLog[], today: string) {
  const r = computeMainGoalReadiness(requirements, logs, today);
  if (r.percent === undefined) return undefined;
  const plain = (m: (typeof r.meters)[number]) => ({ key: m.key, label: m.label, parts: m.parts, share: m.share, text: m.text, why: m.why });
  return { percent: r.percent, meters: r.meters.map(plain), weakest: r.weakest ? plain(r.weakest) : undefined, sentence: r.sentence, weakestSentence: r.weakestSentence, change: r.change };
}

// The same made-up data that the frozen results were made with.
const TODAY = '2026-10-21';
const req = (kind: GoalRequirement['kind'], amount: number, unit: string, scope: GoalRequirement['scope']): GoalRequirement => ({
  id: `${kind}-${scope}`, kind, scope, target: { amount, unit } as GoalRequirement['target'],
});
const GR5: GoalRequirement[] = [
  req('distance', 20, 'km', 'PER_DAY'), req('elevationGain', 1000, 'm', 'PER_DAY'), req('elevationLoss', 1000, 'm', 'PER_DAY'),
  req('packWeight', 14, 'kg', 'SINGLE_EVENT'), req('consecutiveDays', 6, 'days', 'CONSECUTIVE_DAYS'),
];
const TENT: GoalRequirement[] = [
  req('distance', 600, 'km', 'TOTAL_EVENT'), req('elevationGain', 30000, 'm', 'TOTAL_EVENT'), req('elevationLoss', 28000, 'm', 'TOTAL_EVENT'),
  req('eventDays', 30, 'days', 'TOTAL_EVENT'), req('packWeight', 12, 'kg', 'SINGLE_EVENT'), req('consecutiveDays', 30, 'days', 'CONSECUTIVE_DAYS'),
];
let n = 0;
const base = (date: string, minutes: number): SessionLog => ({
  id: `l${n++}`, templateId: 't', type: 'hiking', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual',
});
const hike = (date: string, minutes: number, upDown: number, packKg?: number): SessionLog => ({
  ...base(date, minutes),
  outdoorData: { durationMinutes: minutes, elevationGainM: upDown, elevationLossM: upDown, backpackWeightKg: packKg, source: 'manual' },
});
const run = (date: string, minutes: number, km: number, gain = 0): SessionLog => ({
  ...base(date, minutes), type: 'cardio', sport: 'running', templateId: 'tpl_easy_run',
  cardioData: { modality: 'run', durationMinutes: minutes, distanceKm: km, elevationGainM: gain, source: 'manual' },
} as SessionLog);
const ride = (date: string, minutes: number, km: number, gain = 0): SessionLog => ({
  ...base(date, minutes), type: 'cardio', sport: 'cycling', templateId: 'tpl_bike',
  cardioData: { modality: 'bike', durationMinutes: minutes, distanceKm: km, elevationGainM: gain, source: 'manual' },
} as SessionLog);
const lift = (date: string): SessionLog => ({ ...base(date, 60), type: 'strength', templateId: 'tpl_upper_a' });

const D = estimatedHikingMinutes(20, 1000, 1000);
const SCENARIOS: Record<string, { reqs: GoalRequirement[]; logs: SessionLog[] }> = {
  empty: { reqs: GR5, logs: [] },
  half: { reqs: GR5, logs: [hike('2026-10-10', D / 2, 500, 7), hike('2026-10-11', 120, 200)] },
  full: { reqs: GR5, logs: [hike('2026-10-10', D, 1000, 14), hike('2026-10-11', 150, 400, 14)] },
  aged: { reqs: GR5, logs: [hike('2026-09-01', D, 1000, 10), hike('2026-10-15', 100, 300, 5), hike('2026-10-16', 100, 300, 5), hike('2026-10-17', 100, 300, 5)] },
  tent: { reqs: TENT, logs: [hike('2026-10-10', 300, 700, 9), hike('2026-10-11', 200, 300, 9)] },
};

describe('Klaar voor je doel, multi-day trek: exactly equal to the old GR5 result', () => {
  for (const [name, { reqs, logs }] of Object.entries(SCENARIOS)) {
    it(`${name}: the wrapper gives the same as before the generalising`, () => {
      const now = oldShape(reqs, logs, TODAY);
      expect(JSON.parse(JSON.stringify(now))).toEqual(GR5_GOLDEN[name as keyof typeof GR5_GOLDEN]);
    });
  }

  it('no demands: nothing to compare with, as before', () => {
    expect(oldShape([], [], TODAY)).toBeUndefined();
    expect(GR5_GOLDEN.none).toBeNull();
  });

  it('computeGoalReadiness with the GR5 name and two days gives the same percentages and sentences', () => {
    for (const [name, { reqs, logs }] of Object.entries(SCENARIOS)) {
      const r = computeGoalReadiness({ kind: 'trek_hut', requirements: reqs }, logs, TODAY, { naming: { the: 'de tocht', your: 'je tocht' }, homeDays: 2 });
      const golden = GR5_GOLDEN[name as keyof typeof GR5_GOLDEN] as { percent: number; sentence: string; change?: number };
      expect(r.percent).toBe(golden.percent);
      expect(r.sentence).toBe(golden.sentence);
      expect(r.change).toBe(golden.change);
      expect(r.missing).toEqual([]);
    }
  });

  it('a goal that migrated (details with homeDaysInRow 2) calculates the same as the demands', () => {
    const { reqs, logs } = SCENARIOS.half;
    const viaDetails = computeGoalReadiness({ kind: 'trek_hut', details: { homeDaysInRow: 2 }, requirements: reqs }, logs, TODAY, { naming: { the: 'de tocht', your: 'je tocht' } });
    expect(viaDetails.percent).toBe(GR5_GOLDEN.half.percent);
  });

  it('with tent a limit of three days at home applies by default, unless the goal chooses two', () => {
    const logs = [hike('2026-10-10', 120, 300, 8), hike('2026-10-11', 120, 300, 8), hike('2026-10-12', 120, 300, 8)];
    const tent = computeGoalReadiness({ kind: 'trek_tent', requirements: GR5 }, logs, TODAY);
    const hut = computeGoalReadiness({ kind: 'trek_hut', requirements: GR5 }, logs, TODAY);
    const days = (r: typeof tent) => r.meters.find((m) => m.key === 'dagen')!;
    expect(days(tent).parts[0].need).toBe(3);
    expect(days(hut).parts[0].need).toBe(2);
    expect(days(tent).share).toBe(1);
  });
});

describe('the share of the goal day (derived)', () => {
  it('1,0 up to 3 hours, 0,6 at 8 hours, 0,5 from 12 hours', () => {
    expect(dayShareOf(60)).toBe(1);
    expect(dayShareOf(180)).toBe(1);
    expect(dayShareOf(8 * 60)).toBeCloseTo(0.6, 5);
    expect(dayShareOf(12 * 60)).toBe(0.5);
    expect(dayShareOf(20 * 60)).toBe(0.5);
    expect(dayShareOf(8.4 * 60)).toBeCloseTo(0.59, 2);
  });

  const hikeGoal = { kind: 'day_hike' as const, details: { distanceKm: 16, gainM: 1200, lossM: 1200, packKg: 6 } };

  it('a mountain hike of 8,4 hours asks about 5 hours and 710 m, and says it is derived', () => {
    const r = computeGoalReadiness(hikeGoal, [], TODAY);
    const long = r.meters.find((m) => m.key === 'langsteDag')!;
    expect(long.parts[0].need).toBeGreaterThanOrEqual(295);
    expect(long.parts[0].need).toBeLessThanOrEqual(310);
    const climb = r.meters.find((m) => m.key === 'hoogte')!;
    expect(climb.parts[0].need).toBeGreaterThan(690);
    expect(climb.parts[0].need).toBeLessThan(725);
    expect(long.evidence).toBe('afgeleid');
    expect(r.derivedNote).toMatch(/aandeel van de doeldag/);
    expect(r.sentence).toContain('dingen die je doel vraagt');
  });

  it('a short day under 3 hours asks the whole day', () => {
    const r = computeGoalReadiness({ kind: 'day_hike', details: { distanceKm: 6, gainM: 300, lossM: 300 } }, [], TODAY);
    expect(r.meters.find((m) => m.key === 'langsteDag')!.parts[0].need).toBe(estimatedHikingMinutes(6, 300, 300));
  });

  it('the daypack under 5 kg does not count as meter, and the fresh descent only from 300 m of descent', () => {
    const light = computeGoalReadiness({ kind: 'day_hike', details: { distanceKm: 8, gainM: 400, lossM: 200, packKg: 3 } }, [], TODAY);
    expect(light.meters.map((m) => m.key)).toEqual(['langsteDag', 'hoogte']);
    const steep = computeGoalReadiness(hikeGoal, [], TODAY);
    expect(steep.meters.map((m) => m.key)).toEqual(['langsteDag', 'hoogte', 'rugzak', 'afdalenVers']);
  });

  it('the freshness drops from 100% at 14 days to 0% at 63 days', () => {
    const at = (daysAgo: number) => {
      const date = new Date(Date.parse(TODAY) - daysAgo * 86_400_000).toISOString().slice(0, 10);
      const r = computeGoalReadiness(hikeGoal, [hike(date, 200, 500, 6)], TODAY);
      return r.meters.find((m) => m.key === 'afdalenVers')!.share;
    };
    expect(at(3)).toBe(1);
    expect(at(14)).toBe(1);
    expect(at(38)).toBeGreaterThan(0.4);
    expect(at(38)).toBeLessThan(0.6);
    expect(at(60)).toBeLessThan(0.1);
    expect(computeGoalReadiness(hikeGoal, [], TODAY).meters.find((m) => m.key === 'afdalenVers')!.share).toBe(0);
  });

  it('mountaineering has five meters with ascent and descent separate, and a fixed reference', () => {
    const r = computeGoalReadiness({ kind: 'mountaineering', details: { distanceKm: 14, gainM: 1800, lossM: 1800, expectedMinutes: 12 * 60, packKg: 10, days: 3 } }, [], TODAY);
    expect(r.meters.map((m) => m.key)).toEqual(['langsteDag', 'stijgen', 'dalen', 'rugzak', 'dagen']);
    // 12 hours, a share of 0.5.
    expect(r.meters[0].parts[0].need).toBe(360);
    expect(r.meters[1].parts[0].need).toBe(900);
    expect(r.meters[4].parts[0].need).toBe(2);
  });
});

describe('meters that are not measurable yet do not count but are named', () => {
  const tri = { kind: 'triathlon' as const, details: { variant: 'olympisch' } };

  it('triathlon without swim logs: swimming and the brick training are missing, the rest sets the percentage', () => {
    const logs = [ride('2026-10-10', 80, 40), run('2026-10-12', 60, 10), run('2026-10-14', 60, 6), ride('2026-10-15', 90, 40)];
    const r = computeGoalReadiness(tri, logs, TODAY);
    expect(r.missing.map((m) => m.key)).toEqual(['langsteZwemmen', 'koppel']);
    expect(r.missing[0].reason).toMatch(/zwemmen/);
    expect(r.meters.map((m) => m.key)).toEqual(['langsteFiets', 'langsteLoop', 'weekvolume']);
    expect(r.meters[0].share).toBe(1);
    expect(r.meters[1].share).toBe(1);
    const mean = r.meters.reduce((a, m) => a + m.share, 0) / 3;
    expect(r.percent).toBe(Math.min(99, Math.round(mean * 100)));
    expect(r.missingSentence).toBe('Hier is nog niets van gemeten: je langste zwemmen en je koppeltrainingen.');
    // The sentence counts only what counts.
    expect(r.sentence).toContain('drie dingen');
    expect(r.sentence).not.toContain('zwemmen');
  });

  it('a brick training the caller supplies does count', () => {
    const r = computeGoalReadiness(tri, [], TODAY, { external: (id) => (id === 'koppel' ? { share: 0.5, text: '1 van 2' } : undefined) });
    expect(r.meters.map((m) => m.key)).toContain('koppel');
    expect(r.missing.map((m) => m.key)).toEqual(['langsteZwemmen']);
  });

  it('nothing to measure (sterker worden without strength trend): no percentage, but the list of what is missing', () => {
    const r = computeGoalReadiness({ kind: 'stronger', details: {} }, [], TODAY);
    expect(r.percent).toBeUndefined();
    expect(r.meters).toEqual([]);
    expect(r.missing.map((m) => m.key)).toEqual(['krachttrend', 'hardeSets', 'volhouden']);
    expect(r.missingSentence).toBe('Hier is nog niets van gemeten: je krachttrend, je harde sets per spiergroep en je volhouden.');
  });

  it('missing data makes the meter missing, not zero', () => {
    const r = computeGoalReadiness({ kind: 'trail', details: { variant: 'kort', distanceKm: 20 } }, [], TODAY, { external: () => ({ share: 1, text: '90%' }) });
    // Without an expected time the longest effort cannot be measured.
    expect(r.missing.map((m) => m.key)).toContain('langsteInspanning');
    expect(r.meters.map((m) => m.key)).toContain('weekuren');
  });
});

describe('the other kinds', () => {
  it('running 10 km: longest run and week volume from the logs, holding on from outside', () => {
    const logs = [run('2026-10-05', 70, 10), run('2026-10-12', 40, 5), run('2026-10-14', 35, 5), run('2026-10-18', 50, 8), run('2026-10-19', 30, 4)];
    const r = computeGoalReadiness({ kind: 'run_race', details: { distanceKm: 10 } }, logs, TODAY, {
      external: (id) => (id === 'volhouden' ? { share: 0.9, text: '90%' } : id === 'verwachteTijd' ? { share: 1, text: '51 min' } : undefined),
    });
    expect(r.meters.map((m) => m.key)).toEqual(['verwachteTijd', 'langsteLoop', 'weekvolume', 'volhouden']);
    // 10 km
    expect(r.meters[1].share).toBe(1);
    expect(r.meters[2].parts[0].need).toBe(22.5);
    // 32 km in 4 weeks.
    expect(r.meters[2].parts[0].best).toBe(8);
    expect(r.percent).toBeLessThan(100);
  });

  it('a meter without weight that stays open is no "meeste te winnen" and does not keep the number under 100', () => {
    const logs = ['2026-09-26', '2026-09-28', '2026-09-30', '2026-10-03', '2026-10-05', '2026-10-07', '2026-10-10', '2026-10-12', '2026-10-14', '2026-10-17', '2026-10-19', '2026-10-20'].map((d) => run(d, 60, 10));
    const external = (id: string) => (id === 'volhouden' ? { share: 0.5, text: '50%' } : id === 'verwachteTijd' ? { share: 1, text: '51 min' } : undefined);
    const r = computeGoalReadiness({ kind: 'run_race', details: { distanceKm: 10 } }, logs, TODAY, { external, weights: { verwachteTijd: 0.6, langsteLoop: 0.2, weekvolume: 0.2, volhouden: 0 } });
    expect(r.meters.filter((m) => m.key !== 'volhouden').every((m) => m.share >= 1)).toBe(true);
    expect(r.percent).toBe(100);
    expect(r.weakest).toBeUndefined();
    expect(r.weakestSentence).toBeUndefined();
  });

  it('a marathon predicts no time: that meter drops, the rest stays', () => {
    const r = computeGoalReadiness({ kind: 'run_race', details: { distanceKm: 42.2 } }, [], TODAY, { external: () => ({ share: 1, text: 'x' }) });
    expect(r.meters.map((m) => m.key)).toEqual(['langsteLoop', 'weekvolume', 'volhouden']);
    expect(r.meters[0].parts[0].need).toBe(30);
    expect(r.meters[1].parts[0].need).toBe(30);
  });

  it('an ultra counts days in a row, a short trail holding on', () => {
    const logs = [run('2026-10-10', 120, 14, 800), run('2026-10-11', 100, 12, 600), run('2026-10-12', 95, 12, 500)];
    const ultra = computeGoalReadiness({ kind: 'trail', details: { distanceKm: 60, gainM: 3000, lossM: 3000, expectedMinutes: 600 } }, logs, TODAY);
    expect(ultra.meters.map((m) => m.key)).toEqual(['langsteInspanning', 'weekuren', 'stijgen', 'dalen', 'dagenOpRij']);
    // 40% of 10 hours.
    expect(ultra.meters[0].parts[0].need).toBe(240);
    expect(ultra.meters[4].share).toBe(1);
    expect(ultra.meters[2].parts[0].best).toBe(1900);
    const short = computeGoalReadiness({ kind: 'trail', details: { distanceKm: 20, gainM: 800, expectedMinutes: 180 } }, logs, TODAY);
    expect(short.meters.map((m) => m.key)).toEqual(['langsteInspanning', 'weekuren', 'stijgen']);
    expect(short.missing.map((m) => m.key)).toEqual(['volhouden']);
  });

  it('cycling: a tour counts days and lacks the luggage; a trek not', () => {
    const logs = [ride('2026-10-10', 150, 60, 300), ride('2026-10-11', 160, 60, 200)];
    const journey = computeGoalReadiness({ kind: 'bike', details: { variant: 'reis', distanceKm: 400, expectedMinutes: 300, days: 5 } }, logs, TODAY);
    expect(journey.meters.map((m) => m.key)).toEqual(['langsteRit', 'weekvolume', 'dagenOpRij']);
    expect(journey.missing.map((m) => m.key)).toEqual(['bagage']);
    expect(journey.meters[2].parts[0].need).toBe(3);
    const tour = computeGoalReadiness({ kind: 'bike', details: { variant: 'tocht', distanceKm: 80, expectedMinutes: 200 } }, logs, TODAY);
    expect(tour.meters.map((m) => m.key)).toEqual(['langsteRit', 'weekvolume']);
    expect(tour.missing.map((m) => m.key)).toEqual(['volhouden']);
    expect(tour.meters[0].parts[0].need).toBe(160);
  });

  it('fit blijven: 150 minutes and two strength days, with the guideline as default', () => {
    const logs = [
      ...['2026-10-01', '2026-10-06', '2026-10-09', '2026-10-13', '2026-10-16', '2026-10-20'].map((d) => hike(d, 100, 0)),
      lift('2026-10-08'), lift('2026-10-15'), lift('2026-10-19'),
    ];
    const r = computeGoalReadiness({ kind: 'fit' }, logs, TODAY);
    const minutes = r.meters.find((m) => m.key === 'minutenPerWeek')!;
    expect(minutes.parts[0].need).toBe(150);
    expect(minutes.evidence).toBe('sterk');
    const strength = r.meters.find((m) => m.key === 'krachtdagen')!;
    expect(strength.parts[0].need).toBe(2);
    // 3 strength days in 4 weeks.
    expect(strength.parts[0].best).toBe(0.8);
    expect(strength.share).toBeCloseTo(0.4, 5);
    const raised = computeGoalReadiness({ kind: 'fit', details: { weeklyMinutes: 300 } }, logs, TODAY);
    expect(raised.meters.find((m) => m.key === 'minutenPerWeek')!.parts[0].need).toBe(300);
  });

  it('sterker worden with an own strength trend from outside', () => {
    const r = computeGoalReadiness({ kind: 'stronger', details: {} }, [], TODAY, { external: (id) => (id === 'krachttrend' ? { share: 0.5, text: 'nog 7 kg voor 5 herhalingen' } : undefined) });
    expect(r.percent).toBe(50);
    expect(r.sentence).toContain('nog 7 kg voor 5 herhalingen');
    expect(r.missing.map((m) => m.key)).toEqual(['hardeSets', 'volhouden']);
  });
});

describe('a goal without kind and demands from data', () => {
  it('readinessInputOf gives undefined for a goal without kind', () => {
    expect(readinessInputOf({ requirements: [] })).toBeUndefined();
    expect(readinessInputOf({ kind: 'fit', requirements: [] })).toEqual({ kind: 'fit', details: undefined, requirements: [] });
  });

  it('a trek from data calculates like the same trek from demands', () => {
    const details = { distanceKm: 600, gainM: 30000, lossM: 28000, days: 30, packKg: 12, homeDaysInRow: 2 };
    const logs = SCENARIOS.tent.logs;
    const a = computeGoalReadiness({ kind: 'trek_hut', details }, logs, TODAY);
    const b = computeGoalReadiness({ kind: 'trek_hut', requirements: TENT }, logs, TODAY, { homeDays: 2 });
    expect(a.percent).toBe(b.percent);
    expect(requirementsFromDetails('trek_hut', details).map((r) => r.kind)).toEqual(['distance', 'elevationGain', 'elevationLoss', 'eventDays', 'packWeight', 'consecutiveDays']);
  });
});

describe('review points of round 2a (trail and cycling)', () => {
  const daysAgo = (n: number) => new Date(Date.parse(TODAY) - n * 86_400_000).toISOString().slice(0, 10);
  const trail = { kind: 'trail' as const, details: { distanceKm: 40, gainM: 2000, lossM: 2000, expectedMinutes: 400 } };
  const fresh = (logs: SessionLog[]) => computeGoalReadiness(trail, logs, TODAY).meters.find((m) => m.key === 'dalen')!.share;
  const down = (n: number, m: number): SessionLog => ({ ...run(daysAgo(n), 120, 15), cardioData: { modality: 'run', durationMinutes: 120, distanceKm: 15, elevationGainM: m, elevationLossM: m, source: 'manual' } } as SessionLog);

  it('descent fresh: at least 600 m, full up to 21 days, zero after 6 weeks', () => {
    expect(fresh([down(20, 700)])).toBe(1);
    expect(fresh([down(21, 700)])).toBe(1);
    expect(fresh([down(31, 700)])).toBeGreaterThan(0.3);
    expect(fresh([down(31, 700)])).toBeLessThan(0.7);
    expect(fresh([down(42, 700)])).toBe(0);
    // A descent of 400 m is too small to count as downhill training.
    expect(fresh([down(5, 400)])).toBe(0);
  });

  it('trail ascent falls back to about 2.000 m per week when the goal has no D+', () => {
    const noGain = computeGoalReadiness({ kind: 'trail', details: { distanceKm: 40, lossM: 2000, expectedMinutes: 400 } }, [run(daysAgo(3), 120, 15, 1000)], TODAY);
    const part = noGain.meters.find((m) => m.key === 'stijgen')!.parts[0];
    expect(part.need).toBe(2000);
    const withGain = computeGoalReadiness(trail, [run(daysAgo(3), 120, 15, 1000)], TODAY).meters.find((m) => m.key === 'stijgen')!.parts[0];
    expect(withGain.need).toBe(1200);
  });

  it('cycling days in a row: a day counts from 60% of the planned day distance', () => {
    // 80 km a day.
    const journey = { kind: 'bike' as const, details: { variant: 'reis', distanceKm: 400, expectedMinutes: 300, days: 5 } };
    // Rides of 100 minutes, shorter than two hours: 60 km counts (75% of 80 km), 40 km does not (50%).
    const rides = (km: number) => [0, 1, 2].map((i) => ride(daysAgo(i + 1), 100, km));
    const run3 = (km: number) => computeGoalReadiness(journey, rides(km), TODAY).meters.find((m) => m.key === 'dagenOpRij')!.parts[0].best;
    expect(run3(60)).toBe(3);
    expect(run3(40)).toBe(0);
    // Without a distance and days in the goal the fallback of two hours applies.
    const without = computeGoalReadiness({ kind: 'bike', details: { variant: 'reis', expectedMinutes: 300, days: 5 } }, [0, 1, 2].map((i) => ride(daysAgo(i + 1), 130, 10)), TODAY);
    expect(without.meters.find((m) => m.key === 'dagenOpRij')!.parts[0].best).toBe(3);
  });
});

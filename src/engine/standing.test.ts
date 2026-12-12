import { describe, it, expect } from 'vitest';
import { descentOf, intensityVerdict, loadItemText, SPLIT_NOTE, freshnessCurve, intensityMix, legCalendar, loadVersusBefore, plannedEffort, routeDayRows, weeklyDescent, weeklyLoad } from './standing';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import type { GoalRequirement } from '../models/goals';
import { resolveEffectiveStressProfile } from './stressProfile';
import { zoneBpm } from './heartRateZones';
import type { ActivityDetail } from '../models/activityDetail';

const { templates } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
let n = 0;
const log = (templateId: string, date: string, minutes: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, type: tpl(templateId).type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual', ...extra,
});
const planned = (templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id: `p${n++}`, templateId, scheduledDate: date, status: 'planned', ...extra,
} as PlannedSession);
const TODAY = '2026-10-21'; // a Wednesday

describe('weekly load', () => {
  it('counts minutes times the effort you logged, per sport', () => {
    const weeks = weeklyLoad({ logs: [log('tpl_easy_run', '2026-10-19', 40, { rpe: 3 }), log('tpl_lower_a', '2026-10-20', 60, { rpe: 8 })], plannedSessions: [], templates, today: TODAY }, 0, 0);
    expect(weeks).toHaveLength(1);
    expect(weeks[0].done.lopen).toBe(120);
    expect(weeks[0].done.kracht).toBe(480);
    expect(weeks[0].estimated).toBe(0);
  });

  // docs/onderzoek/RPE bij een testloop.md, voorstel 4: a linked test (warm-up, 5 km, cool-down in one
  // activity) with the fastest 5 km from the watch counts the 5 km at its RPE and the rest at 3.
  it('a linked test with its fastest 5 km: 25 x 10 + 20 x 3 = 310, not 450; without it as before', () => {
    const cardioData = { durationMinutes: 45, distanceKm: 8.2, source: 'garmin' as const };
    const bestEffort = { km: 5, minutes: 25, wholeKm: 8.2, wholeMinutes: 45, accepted: true, v: 2 };
    const split = weeklyLoad({ logs: [log('tpl_test_run', '2026-10-20', 45, { rpe: 10, cardioData, bestEffort })], plannedSessions: [], templates, today: TODAY }, 0, 0);
    expect(split[0].done.lopen).toBe(310);
    expect(split[0].items[0]).toMatchObject({ minutes: 45, effort: 10, load: 310, split: { hardMinutes: 25, easyMinutes: 20 } });
    // The row says how it counted, so "minuten maal zwaarte" still adds up.
    expect(loadItemText(split[0].items[0])).toBe('45 min · 25 op zwaarte\u00a010, 20 rustig');
    const whole = weeklyLoad({ logs: [log('tpl_test_run', '2026-10-20', 45, { rpe: 10, cardioData })], plannedSessions: [], templates, today: TODAY }, 0, 0);
    expect(whole[0].done.lopen).toBe(450);
    expect(whole[0].items[0].split).toBeUndefined();
    expect(loadItemText(whole[0].items[0])).toBe('45 min · zwaarte\u00a010');
  });

  it('the row text: an estimated effort gets ±, split minutes are whole and add up', () => {
        expect(loadItemText({ minutes: 36, effort: 8, estimated: true, split: { hardMinutes: 26.7, easyMinutes: 9.3 } })).toBe('36 min · 27 op zwaarte\u00a0±8, 9 rustig');
    expect(loadItemText({ minutes: 40, effort: 3, estimated: false })).toBe('40 min · zwaarte\u00a03');
    expect(SPLIT_NOTE).toBe('Bij een test met inlopen telt de rest als rustig.');
  });

  it('estimates the effort from the plan when none was logged, and says so', () => {
    const weeks = weeklyLoad({ logs: [log('tpl_long_run', '2026-10-19', 60)], plannedSessions: [], templates, today: TODAY }, 0, 0);
    expect(weeks[0].doneTotal).toBe(60 * plannedEffort(tpl('tpl_long_run')));
    expect(weeks[0].estimated).toBe(weeks[0].doneTotal);
  });

  it('counts what is still planned this week, not what was planned in the past or logged', () => {
    const past = planned('tpl_easy_run', '2026-10-20');
    const done = planned('tpl_tempo_run', '2026-10-22');
    const ahead = planned('tpl_long_run', '2026-10-24', { plannedMinutes: 90 });
    const weeks = weeklyLoad({ logs: [log('tpl_tempo_run', '2026-10-21', 45, { rpe: 6, plannedSessionId: done.id })], plannedSessions: [past, done, ahead], templates, today: TODAY }, 0, 0);
    expect(weeks[0].plannedTotal).toBe(90 * plannedEffort(tpl('tpl_long_run')));
  });

  it('a jump against the four weeks before is reported as a ratio', () => {
    const logs = [log('tpl_easy_run', '2026-09-28', 60, { rpe: 5 }), log('tpl_easy_run', '2026-10-05', 60, { rpe: 5 }), log('tpl_easy_run', '2026-10-12', 60, { rpe: 5 }), log('tpl_easy_run', '2026-10-19', 60, { rpe: 5 })];
    const jump = loadVersusBefore(weeklyLoad({ logs, plannedSessions: [planned('tpl_easy_run', '2026-10-23', { plannedMinutes: 75 })], templates, today: TODAY }, 4, 0))!;
    expect(jump.doneRatio).toBeCloseTo(1);
    expect(jump.ratio).toBeCloseTo(1 + (75 * plannedEffort(tpl('tpl_easy_run'))) / 300);
  });

  it('no ratio with less than three earlier weeks', () => {
    expect(loadVersusBefore(weeklyLoad({ logs: [log('tpl_easy_run', '2026-10-05', 60, { rpe: 5 }), log('tpl_easy_run', '2026-10-12', 60, { rpe: 5 })], plannedSessions: [], templates, today: TODAY }, 4, 0))).toBeUndefined();
  });
});

describe('freshness and the leg calendar', () => {
  it('the curve rises after a leg day and falls again', () => {
    const curve = freshnessCurve({ logs: [log('tpl_lower_a', '2026-10-19', 60, { rpe: 9 })], plannedSessions: [], templates, today: TODAY }, 2, 3);
    const at = (d: string) => curve.find((p) => p.date === d)!.index;
    expect(at('2026-10-19')).toBe(0);
    expect(at('2026-10-20')).toBeGreaterThan(at('2026-10-23'));
    expect(curve.find((p) => p.date === '2026-10-19')!.sessions[0].mark).toBe('legs');
  });

  it('a test ahead is marked on its day', () => {
    const curve = freshnessCurve({ logs: [], plannedSessions: [planned('tpl_test_run', '2026-10-25')], templates, today: TODAY }, 0, 7);
    expect(curve.find((p) => p.date === '2026-10-25')!.sessions[0].mark).toBe('test');
  });

  it('a heavy leg day ranks above an easy run', () => {
    const days = legCalendar({ logs: [log('tpl_easy_run', '2026-10-19', 30, { rpe: 3 }), log('tpl_lower_a', '2026-10-20', 60, { rpe: 9 })], plannedSessions: [], templates, today: TODAY }, 0, 0);
    const day = (d: string) => days.find((x) => x.date === d)!;
    expect(day('2026-10-20').level).toBeGreaterThan(day('2026-10-19').level);
    expect(day('2026-10-21').level).toBe(0);
    expect(days).toHaveLength(7);
  });
});

describe('intensity mix', () => {
  it('splits endurance sessions by their goal and flags easy runs done too hard', () => {
    const logs = [
      log('tpl_easy_run', '2026-10-10', 40, { rpe: 3 }),
      log('tpl_easy_run', '2026-10-12', 40, { rpe: 7 }),
      log('tpl_long_run', '2026-10-14', 80, { cardioData: { durationMinutes: 80, avgHeartRate: 170, source: 'manual' } }),
      log('tpl_hill_intervals', '2026-10-17', 50, { rpe: 8 }),
      log('tpl_lower_a', '2026-10-18', 60, { rpe: 8 }),
    ];
    const mix = intensityMix(logs, templates, TODAY, { lthr: 179 });
    expect(mix.total).toBe(4);
    expect(mix.sessions.hard).toBe(1);
    expect(mix.easyTooHard.map((x) => x.why).sort()).toEqual(['hartslag', 'zwaarte']);
  });
});

describe('intensity mix by heart rate', () => {
  // Threshold 179: zone 3 starts at 159, zone 4 at 172.
  const HR = { lthr: 179 };
  const profile = (beats: number[], coverage = 100): ActivityDetail => ({
    version: 1,
    source: 'import',
    sliceCount: beats.length,
    slices: beats.map((heartRate) => ({ sec: 600, distanceM: 1500, gainM: 0, lossM: 0, heartRate })),
    stretches: [],
    movingSec: beats.length * 600,
    quality: { heartRateCoveragePct: coverage },
  });
  // Four slices of ten minutes: 40 minutes.
  const partlyZone3 = () => log('tpl_easy_run', '2026-10-12', 40, { detail: profile([140, 150, 162, 165]) });

  it('counts a run with a profile by its zones, not by its intention', () => {
    const logs = [partlyZone3(), log('tpl_easy_run', '2026-10-13', 40), log('tpl_easy_run', '2026-10-14', 40)];
    const mix = intensityMix(logs, templates, TODAY, HR);
    expect(mix.minutes).toEqual({ easy: 100, middle: 20, hard: 0 });
    expect(mix.measuredSessions).toBe(1);
    expect(mix.plannedSessions).toBe(2);
    expect(mix.total).toBe(3);
  });

  it('puts zone 4 and up under hard', () => {
    const mix = intensityMix([log('tpl_easy_run', '2026-10-12', 40, { detail: profile([140, 150, 175, 180]) })], templates, TODAY, HR);
    expect(mix.minutes).toEqual({ easy: 20, middle: 0, hard: 20 });
  });

  it('a run without a profile falls back to its intention', () => {
    const mix = intensityMix([log('tpl_easy_run', '2026-10-12', 40), log('tpl_hill_intervals', '2026-10-14', 50, { rpe: 8 })], templates, TODAY, HR);
    expect(mix.minutes).toEqual({ easy: 40, middle: 0, hard: 50 });
    expect(mix.measuredSessions).toBe(0);
    expect(mix.plannedSessions).toBe(2);
  });

  it('too little heart rate in the profile falls back to the intention', () => {
    const mix = intensityMix([log('tpl_easy_run', '2026-10-12', 40, { detail: profile([165, 165, 165, 165], 50) })], templates, TODAY, HR);
    expect(mix.minutes.easy).toBe(40);
    expect(mix.measuredSessions).toBe(0);
  });

  it('the share easy is the share of easy minutes', () => {
    const logs = [log('tpl_easy_run', '2026-10-12', 60), log('tpl_easy_run', '2026-10-13', 40, { detail: profile([150, 150, 165, 165]) })];
    const mix = intensityMix(logs, templates, TODAY, HR);
    expect(mix.minutes).toEqual({ easy: 80, middle: 20, hard: 0 });
    expect(mix.easyShare).toBeCloseTo(0.8);
  });

  it('without a threshold and a maximum everything falls back to the intention', () => {
    const mix = intensityMix([partlyZone3()], templates, TODAY, {});
    expect(mix.minutes).toEqual({ easy: 40, middle: 0, hard: 0 });
    expect(mix.measuredSessions).toBe(0);
    expect(intensityMix([partlyZone3()], templates, TODAY, undefined).measuredSessions).toBe(0);
  });

  it('an easy run is flagged only when clearly more than half was above zone 2', () => {
    const half = partlyZone3();
    const most = log('tpl_easy_run', '2026-10-13', 40, { detail: profile([165, 165, 165, 150]) });
    const mix = intensityMix([half, most], templates, TODAY, HR);
    expect(mix.easyTooHard).toEqual([{ date: '2026-10-13', name: tpl('tpl_easy_run').name, why: 'hartslag' }]);
  });

  it('net boven zone 2 en licht gevoeld is rond je grens, niet te hard; zonder marge te hard (I-328)', () => {
    const near = log('tpl_easy_run', '2026-10-13', 40, { rpe: 3, detail: profile([158, 161, 161, 161]) });
    const mix = intensityMix([near], templates, TODAY, HR);
    expect(mix.easyTooHard).toEqual([]);
    expect(mix.easyNearLimit).toEqual([{ date: '2026-10-13', name: tpl('tpl_easy_run').name, marginBpm: 5 }]);
    const old = intensityMix([near], templates, TODAY, HR, 28, 'heartrate', { marginBpm: 0, weighFeel: true, weighDrift: true });
    expect(old.easyTooHard).toEqual([{ date: '2026-10-13', name: tpl('tpl_easy_run').name, why: 'hartslag' }]);
    expect(old.easyNearLimit).toEqual([]);
  });

  it('"naar het plan" gives the old behaviour: one count per training', () => {
    // The code as it was before the minutes came (per training, by what it was meant to be).
    const HARD = new Set(['tpl_hill_intervals', 'tpl_intervals', 'tpl_test_run', 'tpl_race']);
    const oldMix = (all: SessionLog[]) => {
      const sessions = { easy: 0, middle: 0, hard: 0 };
      const tooHard: { date: string; name: string; why: string }[] = [];
      let total = 0;
      for (const l of all) {
        if (l.type === 'strength' || l.type === 'recovery') continue;
        const t = tpl(l.templateId);
        const goal = resolveEffectiveStressProfile(t).intensity;
        const kind = goal === 'high' || HARD.has(t.id) ? 'hard' : goal === 'moderate' ? 'middle' : 'easy';
        sessions[kind]++;
        total++;
        if (kind === 'easy') {
          const avg = l.cardioData?.avgHeartRate;
          const easyTop = zoneBpm(2, HR)?.[1];
          if (easyTop && avg && avg > easyTop) tooHard.push({ date: l.completedDate, name: t.name, why: 'hartslag' });
          else if ((l.rpe ?? 0) >= 7) tooHard.push({ date: l.completedDate, name: t.name, why: 'zwaarte' });
        }
      }
      return { sessions, total, easyShare: total ? sessions.easy / total : 0, tooHard };
    };
    const logs = [
      partlyZone3(),
      log('tpl_easy_run', '2026-10-13', 40, { rpe: 7 }),
      log('tpl_easy_run', '2026-10-14', 40, { cardioData: { durationMinutes: 40, avgHeartRate: 170, source: 'manual' } }),
      log('tpl_long_run', '2026-10-15', 90),
      log('tpl_hill_intervals', '2026-10-17', 50, { rpe: 8 }),
      log('tpl_lower_a', '2026-10-18', 60, { rpe: 8 }),
    ];
    const old = oldMix(logs);
    const mix = intensityMix(logs, templates, TODAY, HR, 28, 'plan');
    expect(mix.unit).toBe('sessions');
    expect(mix.sessions).toEqual(old.sessions);
    expect(mix.total).toBe(old.total);
    expect(mix.easyShare).toBeCloseTo(old.easyShare);
    expect(mix.easyTooHard).toEqual(old.tooHard);
    expect(mix.measuredSessions).toBe(0);
    // The profile of the first run is ignored: it counts as the easy run it was meant to be.
    expect(intensityMix([partlyZone3(), log('tpl_easy_run', '2026-10-13', 40)], templates, TODAY, HR, 28, 'plan').easyShare).toBe(1);
    // "Naar je hartslag" counts minutes.
    expect(intensityMix(logs, templates, TODAY, HR).unit).toBe('minutes');
  });
});

describe('descent', () => {
  it('uses the logged descent, else a loop comes down as far as it went up, never a treadmill', () => {
    expect(descentOf(log('tpl_mountain_hike', TODAY, 200, { outdoorData: { durationMinutes: 200, elevationGainM: 500, elevationLossM: 700, source: 'manual' } }))).toBe(700);
    expect(descentOf(log('tpl_long_run', TODAY, 60, { cardioData: { durationMinutes: 60, elevationGainM: 120, environment: 'outdoor', source: 'manual' } }))).toBe(120);
    expect(descentOf(log('tpl_bergconditie', TODAY, 60, { cardioData: { durationMinutes: 60, elevationGainM: 600, environment: 'treadmill', source: 'manual' } }))).toBe(0);
  });

  it('telt de daling van een min-stand op de loopband als thuisafdaling, een geschatte stijging nooit', () => {
    expect(descentOf(log('tpl_easy_run', TODAY, 30, { cardioData: { durationMinutes: 30, elevationLossM: 100, estimatedElevation: true, environment: 'treadmill', modality: 'run_treadmill', source: 'manual' } }))).toBe(100);
    expect(descentOf(log('tpl_easy_run', TODAY, 30, { cardioData: { durationMinutes: 30, elevationGainM: 100, estimatedElevation: true, environment: 'treadmill', modality: 'run_treadmill', source: 'manual' } }))).toBe(0);
  });

  it('een geïmporteerde loopbandactiviteit met daling blijft 0', () => {
    expect(descentOf(log('tpl_easy_run', TODAY, 30, { cardioData: { durationMinutes: 30, elevationGainM: 80, elevationLossM: 80, estimatedElevation: true, environment: 'treadmill', source: 'garmin' } }))).toBe(0);
  });

  it('sums per week with the biggest day', () => {
    const logs = [
      log('tpl_hills_descent', '2026-10-19', 60, { outdoorData: { durationMinutes: 60, elevationLossM: 200, source: 'manual' } }),
      log('tpl_long_run', '2026-10-20', 60, { outdoorData: { durationMinutes: 60, elevationLossM: 50, source: 'manual' } }),
    ];
    const weeks = weeklyDescent(logs, TODAY, 2);
    expect(weeks[1]).toEqual({ weekStart: '2026-10-19', metres: 250, biggestDay: 200 });
    expect(weeks[0].metres).toBe(0);
  });
});

describe('a route day next to your best', () => {
  const req = (kind: GoalRequirement['kind'], amount: number, unit: string, scope: GoalRequirement['scope'] = 'PER_DAY'): GoalRequirement => ({ id: kind, kind, scope, target: { amount, unit } as GoalRequirement['target'] });
  it('compares the typical day with your best of the last eight weeks', () => {
    const rows = routeDayRows(
      [req('elevationGain', 1000, 'm'), req('packWeight', 10, 'kg', 'SINGLE_EVENT'), req('consecutiveDays', 3, 'days', 'CONSECUTIVE_DAYS')],
      [
        log('tpl_mountain_hike', '2026-10-10', 180, { outdoorData: { durationMinutes: 180, elevationGainM: 400, backpackWeightKg: 8, source: 'manual' } }),
        log('tpl_mountain_hike', '2026-10-11', 120, { outdoorData: { durationMinutes: 120, elevationGainM: 200, source: 'manual' } }),
        log('tpl_mountain_hike', '2026-07-01', 300, { outdoorData: { durationMinutes: 300, elevationGainM: 1200, source: 'manual' } }),
      ],
      TODAY,
    );
    expect(rows.find((r) => r.key === 'stijgen')).toMatchObject({ need: 1000, best: 400, bestDate: '2026-10-10' });
    expect(rows.find((r) => r.key === 'rugzak')).toMatchObject({ need: 10, best: 8 });
    expect(rows.find((r) => r.key === 'dagen')).toMatchObject({ need: 3, best: 2 });
  });
});

describe('intensityVerdict', () => {
  it('zegt alleen "een paar keer hard" als er iets hard was', () => {
    expect(intensityVerdict({ easy: 300, middle: 40, hard: 30 })).toBe('Goed verdeeld: het meeste rustig, een paar keer hard. Zo groeit je basis en blijf je fris.');
    expect(intensityVerdict({ easy: 296, middle: 40, hard: 0 })).toBe('Het meeste rustig, niets hard. Zo groeit je basis en blijf je fris.');
    expect(intensityVerdict({ easy: 236, middle: 0, hard: 0 })).toBe('Alles rustig. Zo groeit je basis en blijf je fris.');
  });
  it('bijna goed tussen 70 en 75 procent rustig, daaronder meer hard dan rustig', () => {
    expect(intensityVerdict({ easy: 72, middle: 20, hard: 8 })).toMatch(/^Bijna goed\./);
    expect(intensityVerdict({ easy: 50, middle: 20, hard: 30 })).toMatch(/^Meer hard dan rustig\./);
  });
});

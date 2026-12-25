import { describe, it, expect, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import type { PlannedSession } from '../../models/training';
import type { Intensity } from '../../data/workoutStructure';
import { zoneBpm } from '../body/heartRateZones';
import { buildWatchWorkout, planWatchSync, type TrackedWorkout } from './watchWorkout';
import type { HeartRateSettings } from '../body/heartRateZones';
import { bpmOfPercent, hrPercentTarget, percentFor, resolveWatchHr, stepBpm, MAX_BPM_ERROR, type IntervalsHrBasis, type WatchHrPlan } from './watchHeartRate';

vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-21T08:00:00'));
});

const { templates, program } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const day = addDays(program.startDate, 8);
const session = (templateId: string): PlannedSession => ({ id: `ps_${templateId}`, templateId, scheduledDate: day, weekStartDate: program.startDate, status: 'planned', order: 0 });

// Made-up numbers: ASCEND threshold 168 (zone 2 = 136 to 150), intervals.icu threshold 160.
const ASCEND: HeartRateSettings = { lthr: 168, maxHr: 195 };
const ICU: IntervalsHrBasis = { lthr: 160 };

function planFor(settings: Parameters<typeof resolveWatchHr>[0], icu: IntervalsHrBasis = ICU, hr: HeartRateSettings = ASCEND): WatchHrPlan {
  return resolveWatchHr(settings, hr, icu);
}
const text = (id: string, hr: WatchHrPlan) => buildWatchWorkout(session(id), tpl(id), program, undefined, { namePrefix: 'none', hr })!.description;

describe('which plan the watch gets', () => {
  it('ASCEND zones is the default and needs a base from intervals.icu', () => {
    expect(planFor(undefined)).toMatchObject({ kind: 'bpm', base: 'LTHR', baseBpm: 160, calm: false });
    expect(planFor({ calmRun: true })).toMatchObject({ kind: 'bpm', calm: true });
    expect(planFor({ calmRun: false })).toMatchObject({ kind: 'bpm', calm: false });
  });

  it('falls back to the zone name, with the reason', () => {
    expect(planFor({ mode: 'intervals' })).toEqual({ kind: 'zones' });
    expect(planFor(undefined, ICU, {})).toEqual({ kind: 'zones', reason: 'no-ascend' });
    expect(planFor(undefined, {})).toEqual({ kind: 'zones', reason: 'no-intervals' });
    expect(resolveWatchHr(undefined, ASCEND, undefined)).toEqual({ kind: 'zones', reason: 'no-intervals' });
    expect(planFor(undefined, { lthr: 12 })).toEqual({ kind: 'zones', reason: 'no-intervals' });
  });

  it('uses the maximum heart rate of intervals.icu when it has no threshold', () => {
    expect(planFor(undefined, { maxHr: 178 })).toMatchObject({ kind: 'bpm', base: 'HR', baseBpm: 178 });
  });
});

describe('the beats of a step', () => {
  it('calm: start of zone 1 to the end of its own zone', () => {
    expect(stepBpm(2, ASCEND, true)).toEqual([zoneBpm(1, ASCEND)![0], zoneBpm(2, ASCEND)![1]]);
    expect(stepBpm(2, ASCEND, true)).toEqual([111, 150]);
    // Recovery (intensity 1) stays in zone 1: 113 to 139 at threshold 171.
    expect(stepBpm(1, { lthr: 171 }, true)).toEqual([113, 139]);
  });

  it('intensity 4 runs to the maximum of ASCEND, else to 110 percent of the threshold', () => {
    expect(stepBpm(4, { lthr: 171, maxHr: 196 }, false)).toEqual([164, 196]);
    expect(stepBpm(4, { lthr: 171 }, false)).toEqual([164, 188]);
  });

  it('not calm, or a harder step: the zone itself', () => {
    expect(stepBpm(2, ASCEND, false)).toEqual([136, 150]);
    expect(stepBpm(3, ASCEND, true)).toEqual(zoneBpm(3, ASCEND));
  });
});

describe('the percentage', () => {
  it('lands within 1 bpm of the beats of ASCEND for every threshold and zone', () => {
    for (const base of [150, 163, 168, 170, 175, 181, 190, 200]) {
      for (const lthr of [160, 168, 174, 186]) {
        for (const intensity of [1, 2, 3, 4] as Intensity[]) {
          for (const calm of [true, false]) {
            const want = stepBpm(intensity, { lthr }, calm)!;
            const target = hrPercentTarget({ kind: 'bpm', base: 'LTHR', baseBpm: base, heartRate: { lthr }, calm }, intensity);
            // No target means that the zone name is written instead.
            if (!target) continue;
            const [lo, hi] = target.replace('% LTHR', '').split('-').map(Number);
            expect(Math.abs(bpmOfPercent(lo, base) - want[0])).toBeLessThanOrEqual(MAX_BPM_ERROR);
            expect(Math.abs(bpmOfPercent(hi ?? lo, base) - want[1])).toBeLessThanOrEqual(MAX_BPM_ERROR);
          }
        }
      }
    }
  });

  it('writes whole percents with the right base word', () => {
    expect(hrPercentTarget({ kind: 'bpm', base: 'LTHR', baseBpm: 160, heartRate: ASCEND, calm: false }, 2)).toBe('85-94% LTHR');
    expect(hrPercentTarget({ kind: 'bpm', base: 'HR', baseBpm: 178, heartRate: ASCEND, calm: false }, 2)).toBe('76-84% HR');
  });

  it('gives nothing when a percent cannot reach the beats', () => {
    expect(percentFor(143, 12000)).toBeUndefined();
  });
});

describe('in the workout text', () => {
  const bpm = planFor({ calmRun: true });

  it('by default an easy run gets only zone 2', () => {
    expect(text('tpl_easy_run', planFor(undefined))).toBe('- Hardlopen 35m 85-94% LTHR');
  });

  it('with the wide range an easy run gets the calm range in percent', () => {
    // 111 to 150 bpm of ASCEND (zone 1 to the end of zone 2, threshold 168) on a threshold of 160: 69 to 94 percent.
    expect(text('tpl_easy_run', bpm)).toBe('- Hardlopen 35m 69-94% LTHR');
  });

  it('a recovery run stays in zone 1', () => {
    // 111 to 136 bpm on a threshold of 160: 69 to 85 percent.
    expect(text('tpl_recovery_run', bpm)).toBe('- Heel rustig 25m 69-85% LTHR');
  });

  it('is the same as before without a plan or with intervals.icu zones', () => {
    expect(text('tpl_easy_run', { kind: 'zones' })).toBe('- Hardlopen 35m Z2 HR');
    expect(text('tpl_easy_run', planFor({ mode: 'intervals' }))).toBe('- Hardlopen 35m Z2 HR');
  });

  it('without calm the whole zone 2 goes along', () => {
    expect(text('tpl_easy_run', planFor({ calmRun: false }))).toBe('- Hardlopen 35m 85-94% LTHR');
  });

  it('keeps the steps without a target without one', () => {
    const w = text('tpl_tempo_run', bpm);
    expect(w).toMatch(/Warming-up\n- [A-Za-z ]+ \d+m\n/);
    expect(w).not.toMatch(/Warming-up\n[^\n]*(LTHR|HR)/);
  });

  it('only runs use it: a hike keeps the zone name', () => {
    const hike = 'tpl_mountain_hike';
    expect(text(hike, bpm)).not.toMatch(/% (LTHR|HR)/);
  });
});

describe('updating the watch', () => {
  const build = (hr: WatchHrPlan) => buildWatchWorkout(session('tpl_easy_run'), tpl('tpl_easy_run'), program, undefined, { namePrefix: 'none', hr })!;
  const trackedOf = (w: ReturnType<typeof build>): Record<string, TrackedWorkout> => ({ [w.plannedId]: { externalId: w.externalId, date: w.date, fingerprint: w.fingerprint, eventId: 7 } });

  it('a changed threshold in intervals.icu gives an update', () => {
    const sent = build(planFor(undefined, { lthr: 160 }));
    const now = build(planFor(undefined, { lthr: 155 }));
    expect(now.fingerprint).not.toBe(sent.fingerprint);
    expect(planWatchSync([now], trackedOf(sent), day, new Set()).update).toHaveLength(1);
  });

  it('a changed threshold in ASCEND gives an update', () => {
    const sent = build(planFor(undefined, ICU, { lthr: 168 }));
    const now = build(planFor(undefined, ICU, { lthr: 164 }));
    expect(planWatchSync([now], trackedOf(sent), day, new Set()).update).toHaveLength(1);
  });

  it('a changed setting gives an update, and the same state gives none', () => {
    const sent = build(planFor(undefined));
    expect(planWatchSync([build(planFor({ mode: 'intervals' }))], trackedOf(sent), day, new Set()).update).toHaveLength(1);
    expect(planWatchSync([build(planFor({ calmRun: true }))], trackedOf(sent), day, new Set()).update).toHaveLength(1);
    expect(planWatchSync([build(planFor(undefined))], trackedOf(sent), day, new Set()).update).toHaveLength(0);
  });
});

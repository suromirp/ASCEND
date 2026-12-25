import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { SessionLog, SessionTemplate } from '../../../models/training';
import { checkProposal } from '../program/prescriptionCheck';
import { SPOTTER_SINCE } from './spotter';
import { comparisonRows, exerciseHistories } from '../program/strengthHistory';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';

// The program asks 0 in reserve, and Forge asks 1 because there is no spotter.
describe('a hit with a deliberate 1 without spotter', () => {
  const base = buildDefaultProgramData();
  const bodyKg = 80;
  const tpl: SessionTemplate = {
    ...base.templates[0],
    id: 'tpl_spot',
    name: 'Proef',
    exercises: [{ id: 'bench-press', exerciseName: 'Bench Press (Barbell)', sets: 3, reps: '8-10', rpe: 10, priority: 'core' }],
  };
  const sets = (rows: [number, number, number][]) => rows.map(([reps, weightKg, rir]) => ({ reps, weightKg, rir }));
  const log = (id: string, date: string, rows: [number, number, number][]): SessionLog => ({
    id, templateId: 'tpl_spot', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`,
    variant: 'custom', durationMinutes: 50, source: 'macrofactor', externalId: id,
    strengthData: [{ exerciseId: 'bench-press', exerciseName: 'Bench Press (Barbell)', sets: sets(rows) }],
  });
  const earlier = [0, 1, 2].map((i) => log(`e${i}`, `2026-10-${20 + i * 2}`, [[8, 60, 1], [8, 60, 1], [8, 60, 1]]));
  const rowFor = (spotter: boolean, done: [number, number, number][], opts: { date?: string; gym?: string; active?: string } = {}) => {
    const settings = {
      ...resolveStrengthSettings({
        activeProfileId: opts.active ?? 'gym-a',
        profiles: [{ ...DEFAULT_PROFILE, id: 'gym-a', name: 'Thuis' }, { ...DEFAULT_PROFILE, id: 'gym-b', name: 'Club', spotterRack: true }],
      }),
      noSpotter: spotter,
    };
    const last = { ...log('last', opts.date ?? '2026-11-02', done), ...(opts.gym ? { gymProfileId: opts.gym } : {}) };
    const logs = [...earlier, last];
    const h = exerciseHistories(logs, [tpl], { logs, templates: [tpl], program: base.program, bodyKg });
    return comparisonRows(h, settings, bodyKg, [tpl]).find((r) => r.logId === 'last')!;
  };

  it('ASCEND\'s proposal is tested against its own goal of 1 in reserve', () => {
    const row = rowFor(true, [[9, 60, 1], [9, 60, 1]]);
    expect(row.check!.target.rir).toBe(1);
  });

  it('what you did yourself stays tested against the 0 in reserve the planning asked', () => {
    const row = rowFor(true, [[9, 60, 1], [9, 60, 1]]);
    // The strength of that day: 9 reps with 1 left.
    const strength = 60 * (1 + 10 / 30);
    expect(row.check!.did).toEqual(checkProposal(strength, 60, { low: 8, high: 10, rir: 0 }));
  });

  it('without the setting everything is as it was: one goal of 0 in reserve on both sides', () => {
    const row = rowFor(false, [[9, 60, 1], [9, 60, 1]]);
    expect(row.check!.target.rir).toBe(0);
    expect(row.prescribedKg).toBeGreaterThanOrEqual(rowFor(true, [[9, 60, 1], [9, 60, 1]]).prescribedKg);
  });

  it('the proposal with 1 in reserve is not heavier than the proposal with 0 in reserve', () => {
    expect(rowFor(true, [[9, 60, 1]]).prescribedKg).toBeLessThanOrEqual(rowFor(false, [[9, 60, 1]]).prescribedKg);
  });

  const miss: [number, number, number][] = [[9, 60, 1], [9, 60, 1]];

  it('a log from a gym with safety arms got no 1, also when the active gym has none', () => {
    const row = rowFor(true, miss, { gym: 'gym-b', active: 'gym-a' });
    expect(row.check!.target.rir).toBe(0);
    expect(row.check!.didTarget).toBeUndefined();
  });

  it('a log from the gym without arms gets the 1, also when the active gym has arms', () => {
    const row = rowFor(true, miss, { gym: 'gym-a', active: 'gym-b' });
    expect(row.check!.target.rir).toBe(1);
    expect(row.check!.didTarget?.rir).toBe(0);
  });

  it('a log without gym follows the active one', () => {
    expect(rowFor(true, miss, { active: 'gym-b' }).check!.target.rir).toBe(0);
    expect(rowFor(true, miss, { active: 'gym-a' }).check!.target.rir).toBe(1);
  });

  it('an old log, from before the day Zonder spotter exists, counts as then', () => {
    const row = rowFor(true, miss, { date: '2026-10-27' });
    expect(row.check!.target.rir).toBe(0);
    expect(row.check!.didTarget).toBeUndefined();
    expect(rowFor(true, miss, { date: SPOTTER_SINCE }).check!.target.rir).toBe(1);
  });

  it('your side is per side in the check: own goal for ASCEND, what was asked for you', () => {
    const row = rowFor(true, miss);
    expect(row.check!.target.rir).toBe(1);
    expect(row.check!.didTarget).toEqual({ ...row.check!.target, rir: 0 });
  });
});

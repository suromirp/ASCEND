import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { SetLog } from '../../models/sessionMeasures';
import { correctExercise } from '../forge/exercises/exerciseCorrection';
import { otherDevices } from './otherDevice';
import { exerciseHistories } from '../forge/program/strengthHistory';

const sets = (kg: number, reps: number): SetLog[] => [{ reps: 10, weightKg: 10, kind: 'warmup' }, { reps, weightKg: kg, rir: 2 }, { reps: reps + 2, weightKg: kg - 5, rir: 2 }];
let n = 0;
const log = (date: string, exerciseId: string, kg: number, reps = 8): SessionLog => ({
  id: `l${++n}`, templateId: 'tpl', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual',
  strengthData: [{ exerciseId, exerciseName: exerciseId, sets: sets(kg, reps) }],
});
const deps = { logs: [] as SessionLog[], templates: [], program: null };
const histories = (logs: SessionLog[]) => exerciseHistories(logs, [], deps);

describe('otherDevices', () => {
  const logs = [
    log('2026-11-01', 'machine-row', 50),
    log('2026-11-10', 'machine-row-plates', 60),
    log('2026-11-20', 'machine-row-plates', 70, 6),
    log('2026-11-15', 'seated-cable-row', 45),
    log('2026-11-15', 'inverted-row', 0, 12),
    log('2026-11-15', 'lat-pulldown', 55),
  ];
  const all = histories(logs);
  const own = all.find((h) => h.key === 'machine-row')!;

  it('the same movement on another device, last training, heaviest set as logged; the last used first', () => {
    const rows = otherDevices(own, all);
    expect(rows.map((r) => r.key)).toEqual(['machine-row-plates', 'seated-cable-row']);
    expect(rows[0]).toMatchObject({ date: '2026-11-20', weightKg: 70, reps: 6 });
  });

  it('no own weight, no other movement, not itself', () => {
    const keys = otherDevices(own, all).map((r) => r.key);
    expect(keys).not.toContain('inverted-row');
    expect(keys).not.toContain('lat-pulldown');
    expect(keys).not.toContain('machine-row');
  });

  it('never a ratio or difference: only what was there', () => {
    for (const r of otherDevices(own, all)) expect(Object.keys(r).sort()).toEqual(expect.arrayContaining(['date', 'key', 'name', 'reps', 'trainingName']));
    expect(Object.keys(otherDevices(own, all)[0]).every((k) => ['key', 'name', 'nuance', 'date', 'trainingName', 'weightKg', 'reps'].includes(k))).toBe(true);
  });

  it('a nuance is a subtitle', () => {
    const hinged = histories([log('2026-11-01', 'chest-supported-row', 30), log('2026-11-02', 'barbell-row', 60)]);
    const rows = otherDevices(hinged.find((h) => h.key === 'chest-supported-row')!, hinged);
    expect(rows[0].nuance).toBe('Met je romp voorovergebogen');
  });

  it('an exercise with own weight or a ladder step does not get the block', () => {
    const bw = histories([log('2026-11-01', 'push-up', 0, 15), log('2026-11-02', 'knee-push-up', 0, 20)]);
    expect(otherDevices(bw.find((h) => h.key === 'push-up')!, bw)).toEqual([]);
  });

  it('a correction "Dit was eigenlijk" puts the sets on the right device', () => {
    const wrong = log('2026-11-25', 'machine-row', 80);
    const fixed = correctExercise(wrong, 0, 'machine-row-plates', '2026-11-26T08:00:00.000Z')!;
    const h = histories([...logs, fixed]);
    const rows = otherDevices(h.find((x) => x.key === 'machine-row')!, h);
    expect(rows[0]).toMatchObject({ key: 'machine-row-plates', date: '2026-11-25', weightKg: 80 });
  });
});

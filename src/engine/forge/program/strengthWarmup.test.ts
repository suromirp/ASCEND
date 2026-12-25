import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import type { SetLog } from '../../../models/sessionMeasures';
import { describePlannedSet } from './strengthModel/prescription';
import { lastWeightMismatch, prescribe } from './strengthModel/prescribe';
import { warmupSets } from './strengthModel/warmupSets';
import type { SessionInput } from './strengthModel/sessionAnalysis';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';
import { candidatesFor } from './strengthWeights';

const ex = (id: string) => exerciseById(id)!;
const settings = resolveStrengthSettings(undefined);
const profile = settings.profile;
const work = (reps: number, weightKg: number, rir?: number): SetLog => ({ reps, weightKg, ...(rir !== undefined ? { rir } : {}) });
const session = (date: string, sets: SetLog[]): SessionInput => ({ date, sets });

describe('warming up per muscle group', () => {
  const squat = ex('back-squat');
  const squatC = candidatesFor(squat, profile, { lastExternalKg: 100 })!;

  it('an approach set is 70% for 4, a feeler set 65% for 5', () => {
    expect(warmupSets(settings, squat, squatC, 100, 133, 'ramp')).toEqual([{ weightKg: 70, reps: 4 }]);
    expect(warmupSets(settings, squat, squatC, 100, 133, 'feel')).toEqual([{ weightKg: 65, reps: 5 }]);
  });

  it('nothing on warm muscles', () => {
    expect(warmupSets(settings, squat, squatC, 100, 133, 'none')).toEqual([]);
  });

  it('leg press after squat gets at most one set', () => {
    const press = ex('leg-press');
    const c = candidatesFor(press, profile, {})!;
    expect(warmupSets(settings, press, c, 150, 200, 'ramp')).toHaveLength(1);
  });

  it('leg curls, leg extension and the other isolation exercises never get a warm-up set', () => {
    for (const id of ['seated-leg-curl', 'lying-leg-curl', 'seated-single-leg-curl', 'leg-extension', 'lateral-raise', 'face-pull']) {
      const e = ex(id);
      const c = candidatesFor(e, profile, { lastExternalKg: 40 })!;
      for (const kind of ['full', 'ramp', 'feel', 'light'] as const) expect(warmupSets(settings, e, c, 40, 60, kind)).toEqual([]);
    }
  });

  it('a fly on cold muscles gets one light set of 50% for 8', () => {
    const fly = ex('pec-deck-fly');
    const c = candidatesFor(fly, profile, {})!;
    const w = warmupSets(settings, fly, c, 40, 60, 'light');
    expect(w).toHaveLength(1);
    expect(w[0].reps).toBe(8);
    expect(w[0].weightKg).toBe(20);
    expect(warmupSets(settings, fly, c, 8, 12, 'light')).toEqual([]);
  });

  it('without an estimate (no history) from the working weight: 50% for 8 and 80% for 3', () => {
    expect(warmupSets(settings, squat, squatC, 100, undefined, 'full')).toEqual([{ weightKg: 50, reps: 8 }, { weightKg: 80, reps: 3 }]);
  });

  it('a barbell with a small share of bodyweight rounds to the barbell weight, not to the load', () => {
    // A row with 60 kg on the bar at a body weight of 80 kg: the load is 66.4 kg.
    const row = ex('barbell-row');
    const c = candidatesFor(row, profile, { lastExternalKg: 60, bodyKg: 80 })!;
    const strength = 66.4 * (1 + 10 / 30);
    const w = warmupSets(settings, row, c, 60, strength, 'full', 80);
    // 58% of the strength is a load of 51.3 kg, so 44.9 kg on the bar: 45, not 52.5.
    expect(w.map((x) => x.weightKg)).toEqual([30, 45]);
  });
});

describe('Forge prescription, the points of the check', () => {
  const bench = ex('bench-press');

  it('at the same weight the sentence asks no more than the row fills in', () => {
    const s = [session('2026-10-01', [work(7, 60, 2), work(7, 60, 2), work(7, 60, 2)])];
    const p = prescribe({ exercise: bench, sessions: s, date: '2026-10-08', settings })!;
    expect(p.sets[0].weightKg).toBe(60);
    expect(p.targetReps).toBeGreaterThanOrEqual(7);
    expect(p.reason.includes('één herhaling meer') ? p.targetReps > 7 : p.reason.includes(`${p.targetReps}`)).toBe(true);
  });

  it('if the row has as many as last time, the sentence says the same number again', () => {
    const s = [session('2026-10-01', [work(5, 100, 2), work(5, 100, 2), work(5, 100, 2)]), session('2026-10-08', [work(6, 102.5, 2), work(6, 102.5, 2), work(6, 102.5, 2)])];
    const p = prescribe({ exercise: ex('back-squat'), sessions: s, date: '2026-10-15', settings })!;
    if (p.sets[0].weightKg === 102.5) {
      expect(p.targetReps).toBeGreaterThanOrEqual(6);
      expect(p.reason.includes('één herhaling meer')).toBe(p.targetReps > 6);
    }
  });

  it('a later set does not jump down a whole step and the range does not stretch', () => {
    const s = [session('2026-10-01', [work(13, 8, 2), work(12, 8, 2), work(12, 8, 2)])];
    const p = prescribe({ exercise: ex('lateral-raise'), sessions: s, date: '2026-10-08', settings })!;
    for (const set of p.sets) expect(set.repsHigh).toBe(p.sets[0].repsHigh);
  });

  it('with a coarse step the weight stays the same with a lower bottom', () => {
    // A stack in steps of 5 kg is a step of 25% at 20 kg.
    const s = [session('2026-10-01', [work(12, 20, 2), work(12, 20, 2), work(11, 20, 2), work(11, 20, 2)])];
    const p = prescribe({ exercise: ex('triceps-pushdown'), sessions: s, date: '2026-10-08', settings: resolveStrengthSettings({ fatigue: 'fixed' }) })!;
    const weights = p.sets.map((x) => x.weightKg);
    // Sets 2 and 3 keep 20 kg with a lower bottom; only when that is not enough either does it go down.
    expect(weights.slice(0, 3)).toEqual([20, 20, 20]);
    expect(p.sets[1].repsLow).toBeLessThan(p.sets[0].repsLow);
    expect(p.sets[2].repsLow).toBeLessThan(p.sets[1].repsLow);
    expect(p.sets[2].repsLow).toBeGreaterThanOrEqual(p.sets[0].repsLow - 2);
    for (const set of p.sets) expect(set.repsHigh).toBe(p.sets[0].repsHigh);
  });

  it('a weight outside the profile gives with nearestOnMismatch the nearest weight and a sentence', () => {
    const db = ex('incline-dumbbell-press');
    const s = [session('2026-10-01', [work(9, 24, 2), work(9, 24, 2), work(9, 24, 2)])];
    const base = { exercise: db, sessions: s, date: '2026-10-08', settings };
    expect(lastWeightMismatch(base)).toBe(true);
    expect(prescribe(base)).toBeUndefined();
    const p = prescribe({ ...base, nearestOnMismatch: true })!;
    expect(p.notice).toMatch(/past niet bij je sportschool/);
    expect(p.notice).toMatch(/24 kg/);
    expect(p.sets[0].weightKg).toBeGreaterThan(0);
    const ok = prescribe({ exercise: db, sessions: [session('2026-10-01', [work(9, 25, 2), work(9, 25, 2)])], date: '2026-10-08', settings, nearestOnMismatch: true })!;
    expect(ok.notice).toBeUndefined();
  });

  it('a lighter work set outside the profile gives one sentence too, and moves no weight', () => {
    const db = ex('incline-dumbbell-press');
    const ask = (kgs: number[], extra: SetLog[] = []) =>
      prescribe({ exercise: db, sessions: [session('2026-10-01', [...extra, ...kgs.map((kg) => work(9, kg, 2))])], date: '2026-10-08', settings, nearestOnMismatch: true })!;
    const odd = ask([25, 25, 21]);
    expect(odd.notice).toMatch(/21 kg/);
    expect(odd.notice).toMatch(/past niet bij je sportschool/);
    expect(odd.notice).not.toMatch(/25 kg/);
    // Only words: the sets are those of the same training with the last set on the rack.
    expect(odd.sets[0]).toEqual(ask([25, 25, 20]).sets[0]);
    // The top set comes first, so there is never a second sentence.
    expect(ask([24, 24, 21]).notice).toMatch(/24 kg/);
    expect(ask([24, 24, 21]).notice).not.toMatch(/21 kg/);
    // On the rack, and a warm-up set beside it: nothing to say.
    expect(ask([25, 25, 20]).notice).toBeUndefined();
    expect(ask([25, 25], [{ reps: 8, weightKg: 11, kind: 'warmup' }]).notice).toBeUndefined();
  });

  it('a lighter set on a cable outside the profile says nothing: a stack differs per machine', () => {
    const cable = ex('seated-cable-row');
    const p = prescribe({ exercise: cable, sessions: [session('2026-10-01', [work(10, 50, 2), work(10, 43, 2)])], date: '2026-10-08', settings, nearestOnMismatch: true })!;
    expect(p.notice).toBeUndefined();
  });

  it('the range and the RIR of the plan win over what follows from history', () => {
    const s = [session('2026-10-01', [work(8, 60, 2), work(8, 60, 2), work(8, 60, 2)])];
    const derived = prescribe({ exercise: bench, sessions: s, date: '2026-10-08', settings })!;
    const planned = prescribe({ exercise: bench, sessions: s, date: '2026-10-08', settings, plan: { low: 4, high: 6, rir: 1 } })!;
    expect(planned.range).toEqual({ low: 4, high: 6, rir: 1 });
    expect(planned.sets[0].repsLow).toBe(4);
    expect(planned.sets[0].rir).toBe(1);
    const noRir = prescribe({ exercise: bench, sessions: s, date: '2026-10-08', settings, plan: { low: 4, high: 6 } })!;
    expect(noRir.range.rir).toBe(derived.range.rir);
  });

  it('with assistance it is called assistance, not weight', () => {
    const pull = ex('assisted-pull-up');
    const s = [session('2026-10-01', [work(9, -30, 2), work(9, -30, 2), work(8, -30, 2)])];
    const p = prescribe({ exercise: pull, sessions: s, date: '2026-10-08', settings, bodyKg: 80 })!;
    expect(p.reason).not.toMatch(/gewicht/);
    expect(describePlannedSet(pull, p.sets[0])).toMatch(/^hulp \d/);
  });

  it('after one training it does not say that your estimated strength went up', () => {
    const s = [session('2026-10-01', [work(6, 100, 2), work(6, 100, 2), work(6, 100, 2)])];
    const p = prescribe({ exercise: ex('back-squat'), sessions: s, date: '2026-10-08', settings })!;
    expect(p.reason).not.toMatch(/geschatte kracht is gestegen/);
  });
});

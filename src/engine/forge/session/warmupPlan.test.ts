import { describe, expect, it } from 'vitest';
import { WARMUPS, WARMUP_LOWER, WARMUP_UPPER } from '../../../data/strengthWarmup';
import { formatCountdown, nextWarmupStep, planWarmup, warmupProgress } from './warmupPlan';

const step = (plan: ReturnType<typeof planWarmup>, slot: string) => plan.blocks.flatMap((b) => b.steps).find((s) => s.slot.id === slot)!;

describe('planWarmup', () => {
  it('picks the cable without elastic band (the default)', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true });
    expect(step(plan, 'schouderblad').move.id).toBe('face-pull-kabel');
    expect(step(plan, 'schouderrotatie').move.id).toBe('rotatie-kabel');
    expect(step(plan, 'schouderblad').others.map((m) => m.id)).toEqual(['pull-apart-band']);
    expect(step(plan, 'schouderblad').own).toBe(false);
  });

  it('picks the band with an elastic band', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true, gear: ['band', 'kabel'] });
    expect(step(plan, 'schouderblad').move.id).toBe('pull-apart-band');
    expect(step(plan, 'temperatuur-boven').move.id).toBe('armen-marcheren');
  });

  it('an empty list: dumbbells and bodyweight', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true, gear: [] });
    expect(step(plan, 'schouderblad').move.id).toBe('reverse-fly-db');
    expect(step(plan, 'schouderrotatie').move.id).toBe('rotatie-zijlig-db');
  });

  it('without a gym only bodyweight, no dumbbell either', () => {
    const plan = planWarmup(WARMUP_LOWER, { gym: false, gear: ['band', 'kabel', 'fiets'] });
    for (const s of plan.blocks.flatMap((b) => b.steps)) expect(s.move.needs).toBeUndefined();
    expect(step(plan, 'heup').others.map((m) => m.id)).toEqual(['goblet-pauze-db']);
  });

  it('an own choice applies; when it can no longer be done, then silently the advice', () => {
    expect(step(planWarmup(WARMUP_UPPER, { gym: true, picks: { schouderblad: 'muurglijders' } }), 'schouderblad')).toMatchObject({ own: true, move: { id: 'muurglijders' } });
    expect(step(planWarmup(WARMUP_UPPER, { gym: true, gear: [], picks: { schouderblad: 'face-pull-kabel' } }), 'schouderblad').move.id).toBe('reverse-fly-db');
    expect(step(planWarmup(WARMUP_UPPER, { gym: true, picks: { schouderblad: 'bestaat-niet' } }), 'schouderblad').move.id).toBe('face-pull-kabel');
  });

  it('a choice for today goes first, also when the equipment is not in the profile', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true, picks: { schouderblad: 'muurglijders' }, today: { schouderblad: 'pull-apart-band' } });
    expect(step(plan, 'schouderblad').move.id).toBe('pull-apart-band');
  });

  it('Op temperatuur does not count in the counter and the minutes', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true });
    expect(plan.counted).toEqual(['schouderblad', 'schouderrotatie']);
    expect(plan.minutes).toBe(3);
    expect(planWarmup(WARMUP_LOWER, { gym: true }).minutes).toBe(3);
  });
});

describe('the data of the warm-up', () => {
  const slots = WARMUPS.flatMap((w) => w.blocks.flatMap((b) => b.slots));

  it('every place has an exercise without equipment', () => {
    for (const s of slots) expect(s.moves.some((m) => !m.needs), s.id).toBe(true);
  });

  it('no substitute takes longer than the original plus 10 seconds', () => {
    for (const s of slots) for (const m of s.moves) expect(m.seconds, m.id).toBeLessThanOrEqual(s.moves[0].seconds + 10);
  });

  it('ids are unique per warm-up', () => {
    for (const w of WARMUPS) {
      const ids = w.blocks.flatMap((b) => b.slots.flatMap((s) => [s.id, ...s.moves.map((m) => `${s.id}/${m.id}`)]));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('no dash characters', () => {
    expect(JSON.stringify(WARMUPS)).not.toMatch(/[–—]/);
  });
});

describe('nextWarmupStep', () => {
  it('skips Op temperatuur and done steps', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true });
    expect(nextWarmupStep(plan, 'temperatuur-boven', new Set())?.slot.id).toBe('schouderblad');
    expect(nextWarmupStep(plan, 'schouderblad', new Set(['schouderblad']))?.slot.id).toBe('schouderrotatie');
    expect(nextWarmupStep(plan, 'schouderrotatie', new Set(['schouderblad', 'schouderrotatie']))).toBeUndefined();
  });
});

describe('formatCountdown', () => {
  it('counts in m:ss and rounds up', () => {
    expect(formatCountdown(45_000)).toBe('0:45');
    expect(formatCountdown(64_200)).toBe('1:05');
    expect(formatCountdown(-5)).toBe('0:00');
  });
});

describe('warmupProgress: the bar', () => {
  it('counts only the steps that count; Op temperatuur does not move the bar', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true });
    const optional = plan.blocks.filter((b) => b.optional).flatMap((b) => b.steps.map((s) => s.slot.id));
    expect(optional.length).toBeGreaterThan(0);
    expect(warmupProgress(plan, new Set(optional))).toEqual({ done: 0, total: plan.counted.length, value: 0 });
    expect(warmupProgress(plan, new Set([plan.counted[0]])).value).toBeCloseTo(1 / plan.counted.length);
    expect(warmupProgress(plan, new Set(plan.counted)).value).toBe(1);
  });
});

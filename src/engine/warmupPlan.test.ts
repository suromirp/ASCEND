import { describe, expect, it } from 'vitest';
import { WARMUPS, WARMUP_LOWER, WARMUP_UPPER } from '../data/strengthWarmup';
import { formatCountdown, nextWarmupStep, planWarmup, warmupProgress } from './warmupPlan';

const step = (plan: ReturnType<typeof planWarmup>, slot: string) => plan.blocks.flatMap((b) => b.steps).find((s) => s.slot.id === slot)!;

describe('planWarmup', () => {
  it('kiest zonder elastiek de kabel (de standaard)', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true });
    expect(step(plan, 'schouderblad').move.id).toBe('face-pull-kabel');
    expect(step(plan, 'schouderrotatie').move.id).toBe('rotatie-kabel');
    expect(step(plan, 'schouderblad').others.map((m) => m.id)).toEqual(['pull-apart-band']);
    expect(step(plan, 'schouderblad').own).toBe(false);
  });

  it('kiest met elastiek de band', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true, gear: ['band', 'kabel'] });
    expect(step(plan, 'schouderblad').move.id).toBe('pull-apart-band');
    expect(step(plan, 'temperatuur-boven').move.id).toBe('armen-marcheren');
  });

  it('een lege lijst: dumbbells en eigen gewicht', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true, gear: [] });
    expect(step(plan, 'schouderblad').move.id).toBe('reverse-fly-db');
    expect(step(plan, 'schouderrotatie').move.id).toBe('rotatie-zijlig-db');
  });

  it('zonder sportschool alleen eigen gewicht, ook geen dumbbell', () => {
    const plan = planWarmup(WARMUP_LOWER, { gym: false, gear: ['band', 'kabel', 'fiets'] });
    for (const s of plan.blocks.flatMap((b) => b.steps)) expect(s.move.needs).toBeUndefined();
    expect(step(plan, 'heup').others.map((m) => m.id)).toEqual(['goblet-pauze-db']);
  });

  it('een eigen keuze geldt; kan hij niet meer, dan stil het advies', () => {
    expect(step(planWarmup(WARMUP_UPPER, { gym: true, picks: { schouderblad: 'muurglijders' } }), 'schouderblad')).toMatchObject({ own: true, move: { id: 'muurglijders' } });
    expect(step(planWarmup(WARMUP_UPPER, { gym: true, gear: [], picks: { schouderblad: 'face-pull-kabel' } }), 'schouderblad').move.id).toBe('reverse-fly-db');
    expect(step(planWarmup(WARMUP_UPPER, { gym: true, picks: { schouderblad: 'bestaat-niet' } }), 'schouderblad').move.id).toBe('face-pull-kabel');
  });

  it('een keuze voor vandaag gaat voor, ook als het gereedschap niet in het profiel staat', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true, picks: { schouderblad: 'muurglijders' }, today: { schouderblad: 'pull-apart-band' } });
    expect(step(plan, 'schouderblad').move.id).toBe('pull-apart-band');
  });

  it('Op temperatuur telt niet mee in de teller en de minuten', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true });
    expect(plan.counted).toEqual(['schouderblad', 'schouderrotatie']);
    expect(plan.minutes).toBe(3);
    expect(planWarmup(WARMUP_LOWER, { gym: true }).minutes).toBe(3);
  });
});

describe('de data van de warming-up', () => {
  const slots = WARMUPS.flatMap((w) => w.blocks.flatMap((b) => b.slots));

  it('elke plek heeft een oefening zonder gereedschap', () => {
    for (const s of slots) expect(s.moves.some((m) => !m.needs), s.id).toBe(true);
  });

  it('geen vervanger duurt meer dan het origineel plus 10 seconden', () => {
    for (const s of slots) for (const m of s.moves) expect(m.seconds, m.id).toBeLessThanOrEqual(s.moves[0].seconds + 10);
  });

  it('ids zijn uniek per warming-up', () => {
    for (const w of WARMUPS) {
      const ids = w.blocks.flatMap((b) => b.slots.flatMap((s) => [s.id, ...s.moves.map((m) => `${s.id}/${m.id}`)]));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('geen gedachtestreepjes', () => {
    expect(JSON.stringify(WARMUPS)).not.toMatch(/[–—]/);
  });
});

describe('nextWarmupStep', () => {
  it('slaat Op temperatuur en gedane stappen over', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true });
    expect(nextWarmupStep(plan, 'temperatuur-boven', new Set())?.slot.id).toBe('schouderblad');
    expect(nextWarmupStep(plan, 'schouderblad', new Set(['schouderblad']))?.slot.id).toBe('schouderrotatie');
    expect(nextWarmupStep(plan, 'schouderrotatie', new Set(['schouderblad', 'schouderrotatie']))).toBeUndefined();
  });
});

describe('formatCountdown', () => {
  it('telt in m:ss en rondt naar boven', () => {
    expect(formatCountdown(45_000)).toBe('0:45');
    expect(formatCountdown(64_200)).toBe('1:05');
    expect(formatCountdown(-5)).toBe('0:00');
  });
});

describe('warmupProgress: de balk', () => {
  it('telt alleen de stappen die meetellen; Op temperatuur verschuift de balk niet', () => {
    const plan = planWarmup(WARMUP_UPPER, { gym: true });
    const optional = plan.blocks.filter((b) => b.optional).flatMap((b) => b.steps.map((s) => s.slot.id));
    expect(optional.length).toBeGreaterThan(0);
    expect(warmupProgress(plan, new Set(optional))).toEqual({ done: 0, total: plan.counted.length, value: 0 });
    expect(warmupProgress(plan, new Set([plan.counted[0]])).value).toBeCloseTo(1 / plan.counted.length);
    expect(warmupProgress(plan, new Set(plan.counted)).value).toBe(1);
  });
});

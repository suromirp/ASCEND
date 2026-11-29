import { describe, expect, it } from 'vitest';
import type { SkillStepView } from './goalReadinessFor';
import { ladderDots, ladderRowLabel } from './ladderDots';

const ladder = (n: number, current: number | null, target = n): SkillStepView[] =>
  Array.from({ length: n }, (_, i) => {
    const step = i + 1;
    const status = current === null ? 'ahead' : step < current ? 'cleared' : step === current ? 'current' : 'ahead';
    return { step, name: `Stap ${step}`, status, target: step === target };
  });

describe('de trap als stippen', () => {
  it('gehaald, nu en doel: één stip per stap tot de doelstap', () => {
    const { dots, clipped } = ladderDots(ladder(6, 3));
    expect(clipped).toBe(false);
    expect(dots.map((d) => d.state)).toEqual(['cleared', 'cleared', 'current', 'ahead', 'ahead', 'target']);
  });

  it('een ladder met meer dan tien stappen: de laatste vijf voor je stap en alles erna, met een teken vooraan', () => {
    const { dots, clipped } = ladderDots(ladder(14, 9));
    expect(clipped).toBe(true);
    expect(dots[0].step).toBe(4);
    expect(dots.filter((d) => d.state === 'cleared')).toHaveLength(5);
    expect(dots.at(-1)).toEqual({ step: 14, state: 'target' });
  });

  it('vroeg op een lange ladder: niets weg te laten voor je stap', () => {
    const { dots, clipped } = ladderDots(ladder(14, 2));
    expect(clipped).toBe(false);
    expect(dots).toHaveLength(14);
  });

  it('alles gehaald op een lange ladder: de laatste zes', () => {
    const steps = ladder(12, null).map((s) => ({ ...s, status: 'cleared' as const }));
    const { dots, clipped } = ladderDots(steps);
    expect(clipped).toBe(true);
    expect(dots.map((d) => d.step)).toEqual([7, 8, 9, 10, 11, 12]);
  });

  it('zonder training: alles open, de doelstap als doel', () => {
    const { dots } = ladderDots(ladder(5, null));
    expect(dots.map((d) => d.state)).toEqual(['ahead', 'ahead', 'ahead', 'ahead', 'target']);
  });
});

describe('wat een schermlezer bij de rij hoort', () => {
  it('de stap van nu op het totaal, en wat eronder staat', () => {
    expect(ladderRowLabel('Push-up', ladder(6, 3), 'Decline Push-Up')).toBe('Push-up, stap 3 van 6. Decline Push-Up');
    expect(ladderRowLabel('Push-up', ladder(6, null), 'Staat nog niet in je trainingen.')).toBe('Push-up, 0 van 6 gehaald. Staat nog niet in je trainingen.');
  });
});

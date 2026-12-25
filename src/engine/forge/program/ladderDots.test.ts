import { describe, expect, it } from 'vitest';
import type { SkillStepView } from '../../goals/goalReadinessFor';
import { ladderDots, ladderRowLabel } from './ladderDots';

const ladder = (n: number, current: number | null, target = n): SkillStepView[] =>
  Array.from({ length: n }, (_, i) => {
    const step = i + 1;
    const status = current === null ? 'ahead' : step < current ? 'cleared' : step === current ? 'current' : 'ahead';
    return { step, name: `Stap ${step}`, status, target: step === target };
  });

describe('the stairs as dots', () => {
  it('achieved, now and goal: one dot per step up to the goal step', () => {
    const { dots, clipped } = ladderDots(ladder(6, 3));
    expect(clipped).toBe(false);
    expect(dots.map((d) => d.state)).toEqual(['cleared', 'cleared', 'current', 'ahead', 'ahead', 'target']);
  });

  it('a ladder with more than ten steps: the last five before your step and everything after it, with a sign in front', () => {
    const { dots, clipped } = ladderDots(ladder(14, 9));
    expect(clipped).toBe(true);
    expect(dots[0].step).toBe(4);
    expect(dots.filter((d) => d.state === 'cleared')).toHaveLength(5);
    expect(dots.at(-1)).toEqual({ step: 14, state: 'target' });
  });

  it('early on a long ladder: nothing to leave out before your step', () => {
    const { dots, clipped } = ladderDots(ladder(14, 2));
    expect(clipped).toBe(false);
    expect(dots).toHaveLength(14);
  });

  it('everything achieved on a long ladder: the last six', () => {
    const steps = ladder(12, null).map((s) => ({ ...s, status: 'cleared' as const }));
    const { dots, clipped } = ladderDots(steps);
    expect(clipped).toBe(true);
    expect(dots.map((d) => d.step)).toEqual([7, 8, 9, 10, 11, 12]);
  });

  it('without training: everything open, the goal step as goal', () => {
    const { dots } = ladderDots(ladder(5, null));
    expect(dots.map((d) => d.state)).toEqual(['ahead', 'ahead', 'ahead', 'ahead', 'target']);
  });
});

describe('what belongs to the row for a screen reader', () => {
  it('the step of now on the total, and what is below it', () => {
    expect(ladderRowLabel('Push-up', ladder(6, 3), 'Decline Push-Up')).toBe('Push-up, stap 3 van 6. Decline Push-Up');
    expect(ladderRowLabel('Push-up', ladder(6, null), 'Staat nog niet in je trainingen.')).toBe('Push-up, 0 van 6 gehaald. Staat nog niet in je trainingen.');
  });
});

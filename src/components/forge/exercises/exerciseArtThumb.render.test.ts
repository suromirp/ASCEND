// @vitest-environment happy-dom
// The drawing sits in state, so another exercise in the same place could keep the previous one.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { render } from '@testing-library/react';
import { exerciseArt } from '../../../data/exerciseArt';

const draw = (x: number) => ({ frames: ['M0 0', `M${x} 0 L${x + 10} 10 Z`, 'M0 0'] });
const drawings = vi.hoisted(() => new Map<string, unknown>());

vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: { exerciseArt: 'beide' } }) }));
vi.mock('../../../utils/exerciseArtLoader', () => ({
  loadedDrawing: (slug: string) => drawings.get(slug),
  readCachedDrawing: async () => null,
  onDrawingReady: () => () => undefined,
}));

const { ExerciseArtThumb } = await import('./ExerciseArtButton');

describe('Picture in the strip', () => {
  it('follows the current exercise after a swap in the same place', () => {
    const a = 'chest-supported-dumbbell-y-raise';
    const b = 'shrug';
    const sa = exerciseArt(a)?.slug;
    const sb = exerciseArt(b)?.slug;
    expect(sa && sb && sa !== sb).toBeTruthy();
    drawings.set(sa as string, draw(100));
    drawings.set(sb as string, draw(500));
    const { container, rerender } = render(createElement(ExerciseArtThumb, { exerciseId: a }));
    const first = container.querySelector('path')?.getAttribute('d');
    rerender(createElement(ExerciseArtThumb, { exerciseId: b }));
    const second = container.querySelector('path')?.getAttribute('d');
    expect(first).toContain('M100');
    expect(second).toContain('M500');
  });
});

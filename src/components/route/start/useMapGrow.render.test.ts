// @vitest-environment happy-dom
// The way back without motion: the screen is out of sight in the same frame as the map leaves it.
import { act, createElement, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import type { MapShare } from '../mapShare';
import { useMapGrow } from './useMapGrow';

vi.mock('../../core/motion', () => ({ useMotionMode: () => 'off' }));

describe('closing without motion', () => {
  it('hides at once, without the transition every element gets with reduced motion', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const handBack = vi.fn();
    const screen = document.createElement('div');
    let close: () => void = () => undefined;
    function Probe() {
      const ref = useRef<HTMLDivElement | null>(screen);
      const grow = useMapGrow({ handBack } as unknown as MapShare, ref, true);
      useEffect(() => { close = grow.shrink; });
      return null;
    }
    const root = createRoot(document.createElement('div'));
    act(() => root.render(createElement(Probe)));
    act(() => close());
    expect(handBack).toHaveBeenCalledOnce();
    expect([screen.style.opacity, screen.style.transition]).toEqual(['0', 'none']);
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });
});

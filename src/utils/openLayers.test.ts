import { describe, expect, it, vi } from 'vitest';
import { layerOpened, openLayerCount, subscribeOpenLayers } from './openLayers';

// What the notice does with this count is tested on the notice itself: components/core/changeNotice.render.test.ts.

describe('open layers', () => {
  it('counts open layers and reports every change', () => {
    const seen = vi.fn();
    const off = subscribeOpenLayers(seen);
    const base = openLayerCount();
    const a = layerOpened();
    const b = layerOpened();
    expect(openLayerCount()).toBe(base + 2);
    a();
    // Closing twice does not count twice.
    a();
    expect(openLayerCount()).toBe(base + 1);
    b();
    expect(openLayerCount()).toBe(base);
    expect(seen).toHaveBeenCalledTimes(4);
    off();
  });
});

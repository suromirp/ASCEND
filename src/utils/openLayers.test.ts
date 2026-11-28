import { describe, expect, it, vi } from 'vitest';
import { layerOpened, openLayerCount, subscribeOpenLayers } from './openLayers';

const NOTICE = Object.values(import.meta.glob<string>('../components/ChangeNotice.tsx', { query: '?raw', import: 'default', eager: true }))[0] ?? '';

describe('open lagen (I-166)', () => {
  it('telt open lagen en meldt elke verandering', () => {
    const seen = vi.fn();
    const off = subscribeOpenLayers(seen);
    const base = openLayerCount();
    const a = layerOpened();
    const b = layerOpened();
    expect(openLayerCount()).toBe(base + 2);
    a();
    a(); // dubbel sluiten telt niet dubbel
    expect(openLayerCount()).toBe(base + 1);
    b();
    expect(openLayerCount()).toBe(base);
    expect(seen).toHaveBeenCalledTimes(4);
    off();
  });

  it('de melding telt zijn zes seconden niet zolang een laag open is', () => {
    expect(NOTICE).toContain('subscribeOpenLayers');
    expect(NOTICE).toMatch(/if \(open \|\| undoing \|\| layersOpen\) return;/);
  });
});

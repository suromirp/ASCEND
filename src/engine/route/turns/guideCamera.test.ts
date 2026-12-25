import { describe, expect, it } from 'vitest';
import { bothCamera, wholeCamera, zoomFor } from './guideCamera';

describe('the camera of the navigation map', () => {
  it('fits the whole loop in the open space, the narrow side first', () => {
    const loop = [{ lat: 52, lon: 5 }, { lat: 52.01, lon: 5.02 }];
    const { center, zoom } = wholeCamera(loop, 300, 300);
    expect(center.lon).toBeCloseTo(5.01, 6);
    expect(center.lat).toBeCloseTo(52.005, 3);
    expect((0.02 / 360) * 512 * 2 ** zoom).toBeCloseTo(300, 3);
    expect(wholeCamera(loop, 300, 60).zoom).toBeLessThan(zoom);
  });

  it('keeps a loop of one place and a space of nothing finite', () => {
    expect(wholeCamera([{ lat: 52, lon: 5 }], 300, 300).zoom).toBe(16);
    expect(Number.isFinite(wholeCamera([{ lat: 52, lon: 5 }, { lat: 52.01, lon: 5.02 }], -20, -90).zoom)).toBe(true);
  });

  it('stands back for the next turn and comes closer as you near it', () => {
    const at = (m: number | undefined) => zoomFor(52, 280, m);
    expect(at(undefined)).toBe(16.75);
    expect(at(800)).toBe(16.75);
    expect(at(200)).toBeLessThan(at(150));
    expect(at(10)).toBe(16.75);
  });

  it('off the route you and the way back fit together', () => {
    const near = bothCamera({ lat: 52, lon: 5 }, { lat: 52.0005, lon: 5 }, 220);
    const far = bothCamera({ lat: 52, lon: 5 }, { lat: 52.005, lon: 5 }, 220);
    expect(far.zoom).toBeLessThan(near.zoom);
    expect(near.center.lat).toBeCloseTo(52.00025, 6);
  });
});

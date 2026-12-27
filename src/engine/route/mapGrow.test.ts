import { describe, expect, it } from 'vitest';
import { fitLook, growClip, growEase, middle, mixLook, sameLook, SHRINK_MS, wellSeen } from './mapGrow';

const viewport = { width: 412, height: 800 };
const map = { left: 17, top: 336, width: 378, height: 210 };
const none = { top: 0, bottom: 0, left: 0, right: 0 };
const bounds: [[number, number], [number, number]] = [[5, 51], [5.1, 51.05]];

describe('growing from the quiet map', () => {
  it('clips to exactly that map at 0 and shows the whole screen at 1', () => {
    expect(growClip(map, viewport, 0)).toBe('inset(336px 17px 254px 17px round 12px)');
    expect(growClip(map, viewport, 1)).toBe('inset(0px 0px 0px 0px round 0px)');
  });
  it('clips no further than the screen for a map that is partly scrolled away', () => {
    expect(growClip({ ...map, top: -50 }, viewport, 0)).toBe('inset(0px 17px 640px 17px round 12px)');
  });
  it('grows only from a map that shows at least half and lies wholly above the bar', () => {
    expect(wellSeen(map, viewport, 700)).toBe(true);
    expect(wellSeen({ ...map, top: -60 }, viewport, 700)).toBe(true);
    // More than half is on the screen, but most of that is behind the bar at the top.
    expect(wellSeen({ ...map, top: -90 }, viewport, 700)).toBe(false);
    expect(wellSeen({ ...map, top: 500 }, viewport, 700)).toBe(false);
    expect(wellSeen({ ...map, top: 700 }, viewport)).toBe(false);
  });
  it('fits the bounds in the middle of what is not kept free', () => {
    const plain = fitLook(bounds, { width: 400, height: 400 }, none, 16, 15);
    expect(plain.lon).toBeCloseTo(5.05, 6);
    expect(plain.zoom).toBeCloseTo(Math.log2(400 / ((0.1 / 360) * 512)), 6);
    // Room kept at the bottom: the same zoom here (the width decides), with the camera further south.
    const covered = fitLook(bounds, { width: 400, height: 600 }, { ...none, bottom: 200 }, 16, 15);
    expect(covered.zoom).toBeCloseTo(plain.zoom, 6);
    expect(covered.lat).toBeLessThan(plain.lat);
  });
  it('takes the zoom for a single point, and never closer than the maximum', () => {
    expect(fitLook([[5, 51], [5, 51]], viewport, none, 16, 15).zoom).toBe(15);
    expect(fitLook([[5, 51], [5.00001, 51.00001]], viewport, none, 16, 15).zoom).toBe(16);
  });
  it('moves from one view to the other and ends exactly there', () => {
    const a = { look: { lon: 5, lat: 51, zoom: 12 }, at: middle(map) };
    const b = { look: { lon: 6, lat: 52, zoom: 13 }, at: { x: 206, y: 400 } };
    expect(mixLook(a, b, 0)).toEqual(a);
    expect(mixLook(a, b, 1)).toEqual(b);
    expect(sameLook(a.look, { ...a.look })).toBe(true);
    expect(sameLook(a.look, b.look)).toBe(false);
  });
  it('eases out from 0 to 1 and closes faster than the 200 ms of a sheet', () => {
    expect([growEase(0), growEase(1)]).toEqual([0, 1]);
    expect(growEase(0.5)).toBeGreaterThan(0.5);
    expect(SHRINK_MS).toBe(180);
  });
});

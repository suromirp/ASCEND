import { describe, expect, it } from 'vitest';
import { aroundBox, growClip, growEase, growFrame, onScreen } from './mapGrow';

const viewport = { width: 412, height: 800 };
const map = { left: 17, top: 336, width: 378, height: 210 };

describe('growing from the quiet map', () => {
  it('starts with a clip that shows exactly that map and ends with the whole screen', () => {
    expect(growClip(map, viewport)).toEqual(['inset(336px 17px 254px 17px round 12px)', 'inset(0px 0px 0px 0px round 0px)']);
  });
  it('clips no further than the screen for a map that is partly scrolled away', () => {
    expect(growClip({ ...map, top: -50 }, viewport)[0]).toBe('inset(0px 17px 640px 17px round 12px)');
  });
  it('has nothing to grow from when the map is out of view', () => {
    expect(onScreen(map, viewport)).toBe(true);
    expect(onScreen({ ...map, top: -190 }, viewport)).toBe(false);
    expect(onScreen({ ...map, top: 790 }, viewport)).toBe(false);
  });
  it('gives the place of the quiet map in pixels of the map that frames it', () => {
    expect(growFrame(map, { left: 0, top: 44 })).toEqual({ left: 17, top: 292, width: 378, height: 210 });
  });
  it('keeps the margins of the quiet map inside its place on the big one, never below 0', () => {
    expect(aroundBox({ left: 17, top: 290, width: 378, height: 210 }, { top: 24, bottom: 40, left: 24, right: 24 }, 412, 700)).toEqual({ top: 314, left: 41, right: 41, bottom: 240 });
    expect(aroundBox({ left: 0, top: -100, width: 412, height: 210 }, { top: 24, bottom: 40, left: 24, right: 24 }, 412, 700).top).toBe(0);
  });
  it('eases out from 0 to 1', () => {
    expect([growEase(0), growEase(1)]).toEqual([0, 1]);
    expect(growEase(0.5)).toBeGreaterThan(0.5);
  });
});

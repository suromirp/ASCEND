import { describe, expect, it } from 'vitest';
import { liftedSpot } from './tapRows';

// A made-up map of 360 by 600 pixels with a panel of 300 below: the buttons stand from 180 to 280.
const at = (over: Partial<Parameters<typeof liftedSpot>[0]>) => liftedSpot({ spot: { x: 100, y: 100 }, width: 360, mapHeight: 600, bottom: 320, height: 100, ...over });

describe('a tapped spot under its buttons', () => {
  it('stays where it is while it is in sight above them', () => {
    expect(at({})).toBeUndefined();
  });
  it('moves above them when they would lie on it', () => {
    for (const y of [170, 200, 279]) expect(at({ spot: { x: 100, y } }), String(y)).toEqual({ x: 90, y: 140 });
  });
  it('never goes off the upper edge', () => {
    expect(at({ bottom: 450, height: 140 })).toEqual({ x: 90, y: 20 });
  });
  it('stays while nothing is measured', () => {
    expect(at({ spot: undefined })).toBeUndefined();
    expect(at({ spot: { x: 100, y: 240 }, height: 0 })).toBeUndefined();
  });
});

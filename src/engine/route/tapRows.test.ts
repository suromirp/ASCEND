import { describe, expect, it } from 'vitest';
import { tapRowsAtTop } from './tapRows';

// A made-up map of 360 by 600 pixels with a panel of 300 below: the lower place is 180 to 280, the upper 60 to 160.
const at = (over: Partial<Parameters<typeof tapRowsAtTop>[0]>) => tapRowsAtTop({ spot: { x: 100, y: 100 }, loop: [], width: 360, mapHeight: 600, bottom: 320, height: 100, ...over });

describe('the buttons for a tapped spot', () => {
  it('stand below the spot, and above it when the spot is low', () => {
    expect(at({})).toBe(false);
    expect(at({ spot: { x: 100, y: 240 } })).toBe(true);
    expect(at({ spot: { x: 100, y: 170 } })).toBe(false);
  });
  it('take the side with less of the loop under it, when neither covers the spot', () => {
    const spot = { x: 100, y: 500 };
    const low = [{ x: 50, y: 200 }, { x: 60, y: 220 }];
    expect(at({ spot, loop: low })).toBe(true);
    expect(at({ spot, loop: [{ x: 50, y: 100 }] })).toBe(false);
  });
  it('never cover the spot for the sake of the loop', () => {
    expect(at({ spot: { x: 100, y: 100 }, loop: [{ x: 50, y: 200 }] })).toBe(false);
  });
  it('stay at the bottom while nothing is measured', () => {
    expect(at({ spot: undefined })).toBe(false);
    expect(at({ spot: { x: 100, y: 240 }, height: 0 })).toBe(false);
  });
});

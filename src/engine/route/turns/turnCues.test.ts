import { describe, expect, it } from 'vitest';
import type { TurnHint, TurnLine } from '../../../models/turnCue';
import type { RoutePoint } from '../../../models/route';
import { moveOf, turnCues } from './turnCues';

// A straight line to the north with a point every ten metres; made up, in the sea.
const M = 1 / 111_195;
const line = (metres: number): RoutePoint[] => Array.from({ length: metres / 10 + 1 }, (_, i) => ({ lat: 54 + i * 10 * M, lon: 4 }));
const turn = (atM: number, side: 'left' | 'right', angle = 90): TurnHint => ({ at: atM / 10, kind: 'turn', side, angle: side === 'left' ? -angle : angle });
const cues = (hints: TurnHint[]) => turnCues({ points: line(1000), hints } satisfies TurnLine).map((c) => [c.key, Math.round(c.atM), Math.round(c.lastM)]);

describe('moveOf', () => {
  it('is silent for straight on and for a slight bend', () => {
    expect(moveOf({ at: 0, kind: 'straight', angle: 0 })).toBeUndefined();
    expect(moveOf(turn(0, 'left', 39))).toBeUndefined();
    expect(moveOf(turn(0, 'left', 40))).toBe('left');
  });
  it('always speaks at a fork, however small the angle', () => {
    expect(moveOf({ at: 0, kind: 'keep', side: 'right', angle: 12 })).toBe('right');
  });
  it('takes the side of a roundabout from the angle and is silent for straight across', () => {
    expect(moveOf({ at: 0, kind: 'roundabout', angle: -85 })).toBe('left');
    expect(moveOf({ at: 0, kind: 'roundabout', angle: 85 })).toBe('right');
    expect(moveOf({ at: 0, kind: 'roundabout', angle: 10 })).toBeUndefined();
  });
});

describe('turnCues', () => {
  it('gives one cue per turn, with its place along the line', () => {
    expect(cues([turn(200, 'left'), turn(500, 'right')])).toEqual([['left', 200, 200], ['right', 500, 500]]);
  });
  it('joins two turns within 45 metres and leaves them apart beyond that', () => {
    expect(cues([turn(200, 'left'), turn(230, 'right')])).toEqual([['left-right', 200, 230]]);
    expect(cues([turn(200, 'left'), turn(250, 'right')])).toHaveLength(2);
  });
  it('never joins three', () => {
    expect(cues([turn(200, 'left'), turn(220, 'left'), turn(240, 'right')])).toEqual([['left-left', 200, 220], ['right', 240, 240]]);
  });
  it('keeps turning around as its own cue', () => {
    expect(cues([turn(200, 'left'), { at: 21, kind: 'around', angle: 180 }])).toEqual([['left', 200, 200], ['around', 210, 210]]);
  });
  it('puts hints in order and skips one outside the line', () => {
    expect(cues([turn(500, 'right'), turn(200, 'left'), turn(5000, 'left')])).toEqual([['left', 200, 200], ['right', 500, 500]]);
  });
});

import { describe, expect, it } from 'vitest';
import type { TurnHint, TurnLine } from '../../../models/turnCue';
import { withRoundabouts } from './roundabouts';
import { turnCues, withoutRounds } from './turnCues';

const M = 1 / 111_195;
const K = Math.cos((52 * Math.PI) / 180);
const at = ([x, y]: number[]) => ({ lat: 52 + y * M, lon: 5 + (x * M) / K });
const RING = { ...at([0, 0]), radiusM: 15 };

/** A path beside the road, from the south; each corner in the middle gets the hint the planner gives a bend there. */
function path(...corners: number[][]): TurnLine {
  const heading = (i: number) => (Math.atan2(corners[i + 1][0] - corners[i][0], corners[i + 1][1] - corners[i][1]) * 180) / Math.PI;
  const hints = corners.slice(1, -1).map((_, i): TurnHint => {
    const angle = ((heading(i + 1) - heading(i) + 540) % 360) - 180;
    return { at: i + 1, kind: Math.abs(angle) < 20 ? 'straight' : 'turn', side: angle < 0 ? 'left' : 'right', angle };
  });
  return { points: corners.map(at), hints };
}
const keys = (line: TurnLine, rings = [RING]) => turnCues(withRoundabouts(line, rings)).map((c) => c.key);

const ACROSS = path([5, -200], [5, -26], [24, -10], [24, 10], [5, 26], [5, 200]);
// By the outside of the ring, past the arm to the right and the one ahead.
const LEFT = path([5, -200], [5, -26], [25, -12], [25, 12], [5, 26], [-26, 5], [-200, 5]);

describe('a roundabout', () => {
  it('straight across is one cue instead of a string of bends', () => {
    expect(turnCues(ACROSS).length).toBeGreaterThan(1);
    expect(keys(ACROSS)).toEqual(['roundStraight']);
  });

  it('says ahead of it which way, and again where you leave it', () => {
    const cues = turnCues(withRoundabouts(LEFT, [RING]));
    expect(cues.map((c) => c.key)).toEqual(['roundLeft', 'exitLeft']);
    expect(cues[1].atM - cues[0].atM).toBeGreaterThan(60);
    expect(cues[0].lastM).toBeLessThan(cues[1].atM);
  });

  it('a right turn just before the ring is one cue', () => {
    expect(keys(path([5, -200], [5, -26], [200, -26]))).toEqual(['roundRight']);
  });

  it('a bend that the planner gives no hint stays silent, because there is no other way there', () => {
    const wide = path([5, -200], [5, -40], [15, -20], [40, -5], [200, -5]);
    expect(keys({ ...wide, hints: [] })).toEqual([]);
  });

  it('never takes away a real turn beside or just after it', () => {
    const deg = (d: number, from: number[], m: number) => [from[0] + Math.sin((d * Math.PI) / 180) * m, from[1] + Math.cos((d * Math.PI) / 180) * m];
    for (const radiusM of [10, 15, 20, 25, 30]) {
      for (let past = 0; past <= 22; past += 2) {
        for (const angle of [-120, -90, -75, -60, -45, 45, 60, 75, 90, 120]) {
          for (const x of [0, 5, radiusM + 8, radiusM + 20]) {
            const corner = [x, radiusM + past];
            const line = path([x, -200], corner, deg(angle, corner, 200));
            const said = turnCues(withRoundabouts(line, [{ ...at([0, 0]), radiusM }]));
            expect(said.map((c) => [c.key.toLowerCase().replace('round', ''), Math.round(c.atM)])).toEqual([[angle < 0 ? 'left' : 'right', Math.round(200 + corner[1])]]);
          }
        }
      }
    }
  });

  it('two bends to one side never become the other side', () => {
    for (const radiusM of [8, 15, 30, 60]) {
      for (const length of [15, 30, 50, 80]) {
        for (const second of [60, 85, 95, 120, 150]) {
          for (const mirror of [1, -1]) {
            const a = [-(radiusM + 20) * mirror, 15];
            const b = [a[0] + length * mirror, 15];
            const way = ((90 + second) * Math.PI) / 180;
            const line = path([a[0], -200], a, b, [b[0] + Math.sin(way) * 200 * mirror, b[1] + Math.cos(way) * 200]);
            const wrong = mirror === 1 ? /left/i : /right/i;
            const said = keys(line, [{ ...at([0, 0]), radiusM }]);
            expect(said.length).toBeGreaterThan(0);
            for (const key of said) expect(key).not.toMatch(wrong);
          }
        }
      }
    }
  });

  it('three bends: the side is that of the bends it took together, also with another bend just outside', () => {
    let merged = 0;
    for (const radiusM of [12, 20, 30]) {
      for (const start of [[-52, -2], [-42, -22], [-32, -12], [-12, -52], [8, -32]]) {
        for (const angles of [[45, 45, 60], [45, -45, 60], [90, -120, 90], [90, -90, 90], [-90, 45, 60], [-45, 90, -90], [90, 90, -45]]) {
          for (const lengths of [[15, 15], [30, 30], [30, 50]]) {
            const corners = [[start[0], start[1] - 200], start];
            let way = 0;
            [...lengths, 200].forEach((m, i) => {
              way += (angles[i] * Math.PI) / 180;
              const [x, y] = corners[corners.length - 1];
              corners.push([x + Math.sin(way) * m, y + Math.cos(way) * m]);
            });
            const line = path(...corners);
            const { hints } = withRoundabouts(line, [{ ...at([0, 0]), radiusM }]);
            const round = hints.find((h) => h.untilM !== undefined);
            if (!round) continue;
            merged += 1;
            const sum = line.hints.filter((h) => !hints.some((k) => k !== round && k.at === h.at)).reduce((all, h) => all + h.angle, 0);
            expect([start, angles, lengths, round.side]).toEqual([start, angles, lengths, Math.abs(sum) < 29.9 ? undefined : sum < 0 ? 'left' : 'right']);
          }
        }
      }
    }
    expect(merged).toBeGreaterThan(50);
  });

  it('a crossing with a step in it keeps both turns', () => {
    for (const radiusM of [8, 15, 30, 60]) {
      for (const shift of [20, 24, 30, 45]) {
        for (const side of [1, -1]) {
          const line = path([0, -200], [0, -radiusM - 15], [shift * side, -radiusM - 15], [shift * side, 230]);
          expect(keys(line, [{ ...at([0, 0]), radiusM }]).join('-').replace(/round(.)/g, (_, c: string) => c.toLowerCase())).toBe(turnCues(line).map((c) => c.key).join('-'));
        }
      }
    }
  });

  it('a turn just before the ring and the roundabout are one word', () => {
    const line = path([-200, -56], [5, -56], [5, -26], [-200, -26]);
    const said = turnCues(withRoundabouts(line, [RING]));
    expect(said.map((c) => c.key)).toEqual(['left-left']);
  });

  it('across and then a real turn right after it still says the turn', () => {
    const line = path([5, -200], [5, -26], [24, -10], [24, 10], [5, 26], [5, 36], [200, 36]);
    const said = keys(line);
    expect(said[0]).toBe('roundRight');
    expect(said[said.length - 1]).toBe('exitRight');
  });

  it('along the outside, over a bend back and on to the right, is right and not straight on', () => {
    // The way out lies only some forty degrees from the way in, and there is an arm ahead.
    const line = path([-120, 160], [-21, 28], [10, 20], [2, -180]);
    expect(keys(line)).toEqual(['roundRight']);
  });

  it('stays silent straight across without a bend, and for a street that only comes near', () => {
    expect(keys({ ...path([5, -200], [5, 0], [5, 200]), hints: [] })).toEqual([]);
    expect(keys(path([-200, -45], [0, -45], [0, -200]))).toEqual(['right']);
  });

  it('leaves turning back, the start and a large ring alone', () => {
    const back: TurnLine = { points: [[5, -200], [5, -20], [5, -200]].map(at), hints: [{ at: 1, kind: 'around', angle: 180 }] };
    expect(keys(back)).toEqual(['around']);
    const start = path([5, -20], [24, 0], [5, 26], [5, 200]);
    expect(keys(start)).toEqual(turnCues(start).map((c) => c.key));
    expect(keys(ACROSS, [{ ...RING, radiusM: 80 }])).toEqual(turnCues(ACROSS).map((c) => c.key));
  });

  it('two rings beside each other do not take the same bends twice', () => {
    expect(keys(ACROSS, [RING, { ...at([0, 20]), radiusM: 12 }])).toEqual(['roundStraight']);
  });

  it('an app from before this hears only the side', () => {
    expect(withoutRounds(turnCues(withRoundabouts(LEFT, [RING]))).map((c) => c.key)).toEqual(['left', 'left']);
    expect(withoutRounds(turnCues(withRoundabouts(ACROSS, [RING])))).toEqual([]);
  });
});

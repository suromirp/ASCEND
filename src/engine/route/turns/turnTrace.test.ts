import { describe, expect, it, vi } from 'vitest';
import type { RoutePoint } from '../../../models/route';
import type { NamedTurn, PathPoint, TurnAnswer, TurnHint } from '../../../models/turnCue';
import { simplifyTrack } from '../places';
import { cumulative } from '../routeGeometry';
import { turnCues } from './turnCues';
import { guidedLine } from './turnRequest';
import { tracedLine } from './turnTrace';

// Made up, in the sea: metres to the east and north of a point.
const M = 1 / 111_195;
const LON = M / Math.cos((54 * Math.PI) / 180);
type Spot = [east: number, north: number];
const at = ([east, north]: Spot): RoutePoint => ({ lat: 54 + north * M, lon: 4 + east * LON });
const path = (...corners: Spot[]): RoutePoint[] =>
  corners.flatMap((c, i) => {
    if (i === 0) return [at(c)];
    const [pe, pn] = corners[i - 1];
    const steps = Math.max(1, Math.round(Math.hypot(c[0] - pe, c[1] - pn) / 10));
    return Array.from({ length: steps }, (_, k) => at([pe + ((c[0] - pe) * (k + 1)) / steps, pn + ((c[1] - pn) * (k + 1)) / steps]));
  });
const no = (reason: 'offline' | 'busy' | 'none'): TurnAnswer => ({ ok: false, reason });
const paths = (line: RoutePoint[], choices: Spot[] = []): PathPoint[] => {
  const spots = choices.map(at);
  return line.map(({ lat, lon }, i) => ({ lat, lon, joined: i > 0, choice: spots.some((s) => Math.abs(s.lat - lat) < M && Math.abs(s.lon - lon) < LON) }));
};
const turn = (spot: Spot, angle: number, heading: number, partM: number, more: Partial<NamedTurn> = {}): NamedTurn => ({ ...at(spot), kind: 'turn', side: angle < 0 ? 'left' : 'right', angle, heading, lengthM: 0, part: 0, partM, ...more });
const trace = (line: RoutePoint[], turns: NamedTurn[], found: PathPoint[]) => tracedLine(line, async () => ({ ok: true, found: turns }), async () => ({ ok: true, found }));
const heard = (answer: TurnAnswer) => (answer.ok ? turnCues(answer.line).map((c) => [c.key, Math.round(c.atM / 10) * 10]) : answer.reason);

// Round a block, with a piece there and back on the way.
const CORNERS: Spot[] = [[0, 0], [500, 0], [500, 500], [700, 500], [500, 500], [0, 500], [0, 0]];
const block = path(...CORNERS);

describe('both sources', () => {
  const expected = [['left', 500], ['right', 1000], ['around', 1200], ['left', 1900]];
  const fromPoints = async (): Promise<TurnAnswer> => {
    const along = cumulative(block);
    const hint = (m: number, h: Omit<TurnHint, 'at'>): TurnHint => ({ at: along.findIndex((a) => a > m - 1), ...h });
    const hints = [hint(500, { kind: 'turn', side: 'left', angle: -90 }), hint(1000, { kind: 'turn', side: 'right', angle: 90 }), hint(1200, { kind: 'around', angle: 180 }), hint(1400, { kind: 'straight', angle: 0 }), hint(1900, { kind: 'turn', side: 'left', angle: -90 })];
    return guidedLine(block, async () => ({ ok: true, line: { points: block, hints } }));
  };
  const fromLine = () => trace(block, [turn([500, 0], -90, 90, 500), turn([500, 500], 90, 0, 1000), turn([0, 500], -90, 270, 1900)], paths(block, [[500, 0], [500, 500], [0, 500]]));
  it.each([['point by point', fromPoints], ['the loop itself', fromLine]])('%s: the same cues for the same loop, with the real turning point', async (_, answer) => {
    expect(heard(await answer())).toEqual(expected);
  });
  it.each([['point by point', () => guidedLine(block, async () => no('busy'))], ['the loop itself', () => tracedLine(block, async () => ({ ok: false, reason: 'busy' }), vi.fn())]])('%s: passes on that it is busy', async (_, answer) => {
    expect(await answer()).toEqual(no('busy'));
  });
});

describe('tracedLine', () => {
  const ell = path([0, 0], [300, 0], [300, 300]);
  it('follows the loop itself, with its height and ground', async () => {
    const line = ell.map((p) => ({ ...p, ele: 5, surface: 'paved' as const }));
    const answer = await trace(line, [], paths(line));
    expect(answer.ok && answer.line.points).toEqual(line);
  });
  it('is never silent at a bend with a choice, also when the source does not name it', async () => {
    expect(heard(await trace(ell, [], paths(ell, [[300, 0]])))).toEqual([['left', 300]]);
  });
  it('is silent at a bend without a choice', async () => {
    expect(heard(await trace(ell, [], paths(ell)))).toEqual([]);
  });
  it('speaks at a bend where the source lost the way, because a choice may lie there', async () => {
    const lost = paths(ell).filter((_, i) => i < 28 || i > 32).map((p, i) => (i === 28 ? { ...p, joined: false } : p));
    expect(heard(await trace(ell, [], lost))).toEqual([['left', 300]]);
  });
  it('gives nothing when the source knows too little of the loop', async () => {
    expect(await trace(ell, [], paths(ell).slice(0, 40))).toEqual(no('none'));
  });
  it('leaves out turning back, and a turn to the other side, that the loop does not have', async () => {
    const wrong = [turn([100, 0], 180, 90, 100, { kind: 'around', side: undefined }), turn([300, 0], 90, 90, 300)];
    expect(heard(await trace(ell, wrong, paths(ell, [[300, 0]])))).toEqual([['left', 300]]);
  });
  it('is silent for a small step aside to cross a street, not for a longer one', async () => {
    const step = (m: number) => path([0, 0], [100, 0], [100, m], [200, m]);
    const named = (m: number) => [turn([100, 0], -90, 90, 100), turn([100, m], 90, 0, 100 + m)];
    expect(heard(await trace(step(5), named(5), paths(step(5), [[100, 0], [100, 5]])))).toEqual([]);
    expect(heard(await trace(step(30), named(30), paths(step(30), [[100, 0], [100, 30]])))).toEqual([['left-right', 100]]);
  });
  it('puts a fork on the right one of two passes, by the way you come from', async () => {
    const fork = [turn([600, 500], -20, 270, 1300, { kind: 'keep' })];
    expect(heard(await trace(block, fork, paths(block)))).toEqual([['around', 1200], ['left', 1300]]);
  });
  it('says one thing on a roundabout', async () => {
    const round = path([0, 0], [100, 0], [115, -15], [130, 0], [130, 100]);
    const named = [turn([100, 0], -90, 90, 100, { kind: 'roundabout', side: undefined, lengthM: 45 })];
    expect(heard(await trace(round, named, paths(round, [[100, 0], [115, -15], [130, 0]])))).toEqual([['roundLeft', 100]]);
  });
  it('keeps a fork on a straight piece of a saved route, which has no points there', async () => {
    const saved = simplifyTrack(path([0, 0], [600, 0], [600, 600]).map((p) => ({ ...p, ele: 5 })));
    expect(saved).toHaveLength(3);
    const answer = await trace(saved, [turn([130, 0], -10, 90, 130, { kind: 'keep' })], paths(path([0, 0], [600, 0], [600, 600]), [[130, 0], [600, 0]]));
    expect(heard(answer)).toEqual([['left', 130], ['left', 600]]);
    expect(answer.ok && answer.line.points).toHaveLength(4);
    expect(answer.ok && answer.line.points[1].ele).toBe(5);
  });
  // Up a hill and back beside it, `deg` round to the right.
  const hairpin = (deg: number) => path([0, 0], [0, 300], [300 * Math.sin((deg * Math.PI) / 180), 300 + 300 * Math.cos((deg * Math.PI) / 180)]);
  it.each([150, 155, 165, 175])('does not say "turn around" on a hairpin of %i degrees', async (deg) => {
    expect(heard(await trace(hairpin(deg), [], paths(hairpin(deg), [[0, 300]])))).toEqual([['right', 300]]);
    expect(heard(await trace(hairpin(deg), [turn([0, 300], deg, 0, 300)], paths(hairpin(deg), [[0, 300]])))).toEqual([['right', 300]]);
  });
  it.each([0, 1, 3, 6])('is never silent where the loop turns back, with a tip %i m wide', async (wide) => {
    const line = path([0, 0], [300, 0], [300, wide || 0.001], [0, wide || 0.001]);
    const cues = heard(await trace(line, [], paths(line)));
    expect(cues).toHaveLength(1);
    if (wide < 3) expect(cues[0][0]).toBe('around');
  });
  it('does not let steps, which have no side, silence the corner after them', async () => {
    const steps = turn([295, 0], -1, 90, 295);
    expect(heard(await trace(ell, [steps], paths(ell, [[300, 0]])))).toEqual([['left', 300]]);
  });
  it('keeps the forks after a turn that does not fit, on a loop that passes one corner twice', async () => {
    const twice = path([0, 0], [200, 0], [200, 200], [0, 200], [0, 0], [200, 0], [200, -300]);
    const named = [turn([200, 12], -90, 90, 200), turn([200, 100], -20, 0, 300, { kind: 'keep' }), turn([0, 100], -20, 180, 700, { kind: 'keep' })];
    const cues = heard(await trace(twice, named, paths(twice, [[200, 0]])));
    expect(cues).toContainEqual(['left', 300]);
    expect(cues).toContainEqual(['left', 700]);
    expect(cues).toContainEqual(['left', 200]);
    expect(cues).toContainEqual(['right', 1000]);
  });
  it('finds where a later part begins', async () => {
    const line = path([0, 0], [600, 0]);
    const named = [turn([400, 0], -10, 90, 350, { kind: 'keep', part: 1 }), turn([500, 0], 10, 90, 450, { kind: 'keep', part: 1 })];
    expect(heard(await trace(line, named, paths(line)))).toEqual([['left', 400], ['right', 500]]);
  });
  it('says a named turn on a corner that thinning cut off, and not one to the other side', async () => {
    const cut = [at([0, 0]), at([180, 0]), at([200, 3]), at([400, 90])];
    const dense = cut.slice(1).flatMap((p, i) => [cut[i], p]);
    const found = paths(dense, []).map((p) => ({ ...p, joined: true, choice: true }));
    expect(heard(await trace(cut, [turn([200, 3], -50, 90, 200)], found))).toEqual([['left', 200]]);
  });
  it.each([12, 15, 20, 30])('says turn around on a stub of %i m, and then the side you really go', async (m) => {
    const line = path([0, 0], [100, 0], [100 + m, 0], [100, 0], [100, 200]);
    const cues = heard(await trace(line, [], paths(line, [[100, 0]]))) as [string, number][];
    expect(cues.map(([key]) => key)).toEqual(['around', 'right']);
  });
  it('puts a fork of a later part on the later of two passes, and says a turn that two parts name once', async () => {
    const twice = path([0, 0], [500, 0], [500, 500], [0, 500], [0, 0], [500, 0]);
    const fork = turn([300, 0], -20, 90, 2300, { kind: 'keep', part: 1 });
    expect(heard(await trace(twice, [fork], paths(twice)))).toEqual([['left', 2300]]);
    expect(heard(await trace(ell, [turn([300, 0], -90, 90, 300), turn([300, 0], -90, 90, 300, { part: 1 })], paths(ell)))).toEqual([['left', 300]]);
  });
  it('stays quick on a long winding trail', async () => {
    const trail = Array.from({ length: 2500 }, (_, i) => at([i * 8, i % 2 ? 8 : 0]));
    const from = performance.now();
    await trace(trail, [], paths(trail));
    expect(performance.now() - from).toBeLessThan(4_000);
  });
  it.each([3, 6, 10])('stays silent where thinning flattened a step aside of %i m', async (m) => {
    const line = [at([0, 0]), at([400, m])];
    const named = [turn([200, 0], -90, 90, 200), turn([200, m], 90, 0, 200 + m)];
    expect(heard(await trace(line, named, paths(line)))).toEqual([]);
  });
  it.each([2, 5, 8])('stays silent on a straight street with a turn named %i m beside it', async (m) => {
    const line = path([0, 0], [600, 0]);
    expect(heard(await trace(line, [turn([300, m], -90, 90, 300)], paths(line)))).toEqual([]);
  });
  it('keeps a fork of a later part that lies earlier than the answer says', async () => {
    const line = path([0, 0], [3000, 0]);
    expect(heard(await trace(line, [turn([2000, 0], -20, 90, 2300, { kind: 'keep', part: 1 })], paths(line)))).toEqual([['left', 2000]]);
  });
  it('says turn around once on a stub you leave almost straight on', async () => {
    const line = path([0, 0], [100, 0], [115, 0], [100, 0], [300, 50]);
    const cues = heard(await trace(line, [], paths(line, [[100, 0]]))) as [string, number][];
    expect(cues.filter(([key]) => key === 'around')).toHaveLength(1);
  });
  it('says a fork of a later part on the second lap, also with a turn of the first part before it', async () => {
    const laps = path([0, -200], [0, 0], [400, 0], [400, 300], [0, 300], [0, 0], [400, 0], [400, 300], [0, 300], [0, 0], [-200, 0]);
    const named = [turn([0, 0], 90, 0, 200), turn([200, 0], -30, 90, 1800, { kind: 'keep', part: 1 })];
    const cues = heard(await trace(laps, named, paths(laps))) as [string, number][];
    expect(cues).toContainEqual(['left', 1800]);
    expect(cues).not.toContainEqual(['left', 400]);
  });
  it('puts turns of a later part on the first lap when both laps suit them as well', async () => {
    const lap: Spot[] = [[1000, 0], [1000, 800], [0, 800], [0, 0]];
    const laps = path([0, -200], [0, 0], ...lap, ...lap, [-200, 0]);
    const named = [turn([0, 0], 90, 0, 200), turn([500, 0], -30, 90, 700, { kind: 'keep', part: 1 }), turn([1000, 0], -90, 90, 1200, { part: 1 }), turn([1000, 800], -90, 0, 2000, { part: 1 })];
    expect(heard(await trace(laps, named, paths(laps)))).toContainEqual(['left', 700]);
  });
});

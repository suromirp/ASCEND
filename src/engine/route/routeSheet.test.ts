import { describe, expect, it } from 'vitest';
import type { RouteProposal, RouteTarget } from '../../models/route';
import { proposalNotes } from './planner/proposalText';
import { offsetPoint } from './routeGeometry';
import { ROUTE_MAP_HEIGHT, loopFallback, loopIsClean, loopMark, loopTooFar, noLoopLine, repeatPercent, loopLines, mapFallbackLine, pickTransition, routeLeft, routeOutcomeLine, routeSheetParts, routeSheetStage, type StageInput } from './routeSheet';
import { SAVE_HINT, SEND_HINT } from './routeSend';

const base: StageInput = { hasPlace: true, consent: true, asked: true, savedKnown: true, search: { kind: 'plans' } };
const target: RouteTarget = { distanceKm: 10, ascentM: 200 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [], distanceM: 10_000, ascentM: 210, repeatedShare: 0, hills: 2, ...over });

describe('the Route sheet: the state', () => {
  it('first time (no choice for the start point yet): the existing first question', () => {
    expect(routeSheetStage({ ...base, asked: false })).toBe('first-question');
    // Not consented yet: the first question, never a search.
    expect(routeSheetStage({ ...base, consent: false, asked: false })).toBe('first-question');
  });
  it('while permission or the start point is being read: reading, no search', () => {
    expect(routeSheetStage({ ...base, consent: undefined, asked: false })).toBe('reading');
    expect(routeSheetStage({ ...base, savedKnown: false })).toBe('reading');
  });
  it('no place: the existing line, before everything else', () => {
    expect(routeSheetStage({ ...base, hasPlace: false, consent: undefined })).toBe('no-place');
  });
  it('no network or a route planner that is too late: an own state', () => {
    expect(routeSheetStage({ ...base, search: { kind: 'offline' } })).toBe('offline');
    expect(routeSheetStage({ ...base, search: { kind: 'timeout' } })).toBe('timeout');
    expect(routeSheetStage({ ...base, search: 'busy' })).toBe('searching');
  });
});

describe('the Route sheet: the order', () => {
  it('the map at the top, then the loops as rows, then the main button right below (Pathfinder)', () => {
    const parts = routeSheetParts('plans', { anyOk: true, anyFailed: false });
    expect(parts.slice(0, 3)).toEqual(['map', 'loops', 'chosen']);
    expect(parts).not.toContain('retry');
    expect(parts.at(-1)).toBe('sources');
  });
  it('a loop that failed: Opnieuw zoeken, under the rows', () => {
    const parts = routeSheetParts('plans', { anyOk: true, anyFailed: true });
    expect(parts.indexOf('retry')).toBeGreaterThan(parts.indexOf('loops'));
  });
  it('not a single loop: the map with your start and the rows as text, no chosen loop', () => {
    expect(routeSheetParts('plans', { anyOk: false, anyFailed: true })).toEqual(['map', 'loops', 'found', 'retry', 'sources']);
  });
  it('no network or planner too late: only the box in place of the map (with Opnieuw zoeken)', () => {
    expect(routeSheetParts('offline')).toEqual(['failure']);
    expect(routeSheetParts('timeout')).toEqual(['failure']);
  });
  it('searching: only the search state, with the same fixed height as the map', () => {
    expect(routeSheetParts('searching')).toEqual(['searching']);
    expect(ROUTE_MAP_HEIGHT).toMatch(/^clamp\(\d+px, \d+vh, 340px\)$/);
  });
  it('first time and reading: no map', () => {
    expect(routeSheetParts('first-question')).toEqual([]);
    expect(routeSheetParts('reading')).toEqual([]);
  });
});

describe('the Route sheet: map cannot draw', () => {
  it('says so and points to the loops as text', () => {
    expect(mapFallbackLine('unsupported', true)).toBe('Deze telefoon kan de kaart niet tekenen. De routes staan hieronder.');
    expect(mapFallbackLine('failed', true)).toBe('De kaart kon niet laden. De routes staan hieronder.');
    expect(mapFallbackLine('failed', false)).toBe('De kaart kon niet laden.');
  });
});

describe('the Route sheet: notices in amber', () => {
  it('a Rondje outside the band says it as a number, not as a line', () => {
    const p = loop({ distanceM: 8_500 });
    const { warn, info } = loopLines(p, target, proposalNotes(p, target));
    expect(warn).toEqual([]);
    expect(info).toEqual([]);
    expect(loopMark(p, target)).toEqual({ kind: 'length', text: '\u22121,5 km' });
  });
  it('a loop that is too short says so in its own line as notice (Heen en weer)', () => {
    const p = loop({ style: 'simple', distanceM: 8_500 });
    const { warn, info } = loopLines(p, target, proposalNotes(p, target));
    expect(warn).toEqual(['8,5 km, korter dan de 10 km van je training.']);
    expect(info).toEqual([]);
  });
  it('too little elevation gain: the notice of the loop itself', () => {
    const p = loop({ ascentM: 60, notice: 'Deze route stijgt 60 m; de training vraagt 200 m.' });
    const { warn } = loopLines(p, target, proposalNotes(p, target));
    expect(warn).toEqual(['Deze route stijgt 60 m; de training vraagt 200 m.']);
  });
  it('double walking is no sentence any more with Rondje: a number beside the distance', () => {
    const p = loop({ repeatedShare: 0.3, distanceM: 9_600 });
    const { warn, info } = loopLines(p, target, proposalNotes(p, target));
    expect(warn).toEqual([]);
    expect(info).not.toContain('Een deel loop je twee keer.');
  });
});

// A round loop shows one number beside the distance, and out and back when there is no clean
// loop.
describe('the number with a Rondje', () => {
  // A line along points every 20 m, made up.
  const S = { lat: 50, lon: 5 };
  const walk = (legs: [number, number][]) => {
    const pts = [S];
    for (const [deg, m] of legs) {
      const from = pts[pts.length - 1];
      for (let d = 20; d <= m; d += 20) pts.push(offsetPoint(from, deg, d));
    }
    return pts;
  };
  // A 4 km square with a 600 m there and back halfway: 600 of 5200 m is repeated.
  const square = walk([[0, 1000], [270, 600], [90, 600], [90, 1000], [180, 1000], [270, 1000]]);
  const ring = (over: Partial<RouteProposal>) => loop({ points: square, distanceM: 5_200, ...over });
  const near = { distanceKm: 5.2, ascentM: 0 };

  it('double outside the approach: the share as a number, and it goes before the length', () => {
    const p = ring({});
    expect(repeatPercent(p)).toBeGreaterThanOrEqual(10);
    expect(repeatPercent(p)).toBeLessThanOrEqual(16);
    expect(loopMark(p, near)).toEqual({ kind: 'repeat', text: `${repeatPercent(p)}% dubbel` });
    expect(loopMark(p, { ...near, distanceKm: 6 })?.kind).toBe('repeat');
    // No sentence with it.
    expect(proposalNotes(p, near)).toEqual([]);
  });

  it('not clean at 10 percent, but clean with the setting at 20: the Heen en weer button follows the setting', () => {
    const p = ring({});
    expect(loopIsClean(p, near)).toBe(false);
    expect(loopFallback(p, near, true)).toEqual({});
    expect(loopFallback(p, near, false)).toBeUndefined();
    expect(loopIsClean(p, { ...near, loopRepeat: 0.2 })).toBe(true);
    expect(loopFallback(p, { ...near, loopRepeat: 0.2 }, true)).toBeUndefined();
    // A branch is not clean either.
    expect(loopIsClean(loop({ deadEnds: 1 }), target)).toBe(false);
  });

  it('clean but 18 percent too long, nothing better: "+1,0 km" at 5,5 km, no sentence, no button', () => {
    const p = loop({ distanceM: 6_490 });
    const t = { distanceKm: 5.5, ascentM: 0 };
    expect(loopMark(p, t)).toEqual({ kind: 'length', text: '+1,0 km' });
    expect(proposalNotes(p, t)).toEqual([]);
    expect(loopFallback(p, t, true)).toBeUndefined();
    expect(loopMark(loop({ distanceM: 4_600 }), t)?.text).toBe('\u22120,9 km');
  });

  it('within the band no number; the band follows the setting', () => {
    const t = { distanceKm: 10, ascentM: 0 };
    expect(loopMark(loop({ distanceM: 9_200 }), t)).toBeUndefined();
    expect(loopMark(loop({ distanceM: 9_200 }), { ...t, loopBand: 0.05 })?.text).toBe('\u22120,8 km');
    expect(loopMark(loop({ distanceM: 8_700 }), { ...t, loopBand: 0.15 })).toBeUndefined();
  });

  it('more than 25 percent off the distance: the line and Heen en weer', () => {
    const t = { distanceKm: 10, ascentM: 0 };
    const p = loop({ distanceM: 7_000 });
    expect(loopTooFar(p, t)).toBe(true);
    expect(loopFallback(p, t, true)).toEqual({ line: 'Hier ligt geen rondje van 10 km.' });
    expect(noLoopLine({ distanceKm: 7.5 })).toBe('Hier ligt geen rondje van 7,5 km.');
  });

  it('one road (dike): a line that is half or more out and back gives the line and Heen en weer', () => {
    const dike = walk([[0, 2000], [180, 2000]]);
    const p = loop({ points: dike, distanceM: 4_000 });
    const t = { distanceKm: 4, ascentM: 0 };
    // The second pass counts: there and back is almost half.
    expect(repeatPercent(p)).toBeGreaterThan(40);
    expect(loopFallback(p, t, true)).toEqual({ line: 'Hier ligt geen rondje van 4 km.' });
  });

  it('Heen en weer and a walk: no length number (the walk says it in time)', () => {
    expect(loopMark(loop({ style: 'simple', distanceM: 6_000 }), target)).toBeUndefined();
    expect(loopMark(loop({ distanceM: 6_000 }), { ...target, minutes: 90 })).toBeUndefined();
    expect(loopFallback(loop({ style: 'simple', distanceM: 6_000 }), target, true)).toBeUndefined();
  });
});

describe('the Route sheet: Movement', () => {
  it('choosing another loop moves 150 ms in Vol and is right at once in Rustig and Uit', () => {
    expect(pickTransition('full')).toContain('150ms ease-out');
    expect(pickTransition('calm')).toBe('none');
    expect(pickTransition('off')).toBe('none');
  });
});

describe('whether a route left the app', () => {
  it('only a file that is there, or a share you did not call off', () => {
    expect(routeLeft({ file: { ok: true } })).toBe(true);
    expect(routeLeft({ file: { ok: false } })).toBe(false);
    for (const kind of ['shared', 'offered'] as const) expect(routeLeft({ send: { kind } })).toBe(true);
    for (const kind of ['cancelled', 'waiting', 'unavailable'] as const) expect(routeLeft({ send: { kind } })).toBe(false);
  });
});

describe('the Route sheet: under the main button only the outcome', () => {
  it('nothing before a tap; the explanation is behind the i', () => {
    expect(routeOutcomeLine(true)).toBeUndefined();
    expect(routeOutcomeLine(false)).toBeUndefined();
  });
  it('after downloading or saving only where the file is', () => {
    expect(routeOutcomeLine(false, { file: { ok: true, where: 'download', name: 'route.gpx' } })).toEqual({ text: 'Gedownload als route.gpx.', warn: false });
    expect(routeOutcomeLine(false, { file: { ok: true, where: 'folder', name: 'route.gpx', label: 'Downloads' } })?.text).toBe('Opgeslagen als route.gpx in Downloads.');
    for (const out of [routeOutcomeLine(false, { file: { ok: true, where: 'download', name: 'x.gpx' } }), routeOutcomeLine(true, { send: { kind: 'shared' } })]) {
      expect(out?.text).not.toContain(SAVE_HINT);
      expect(out?.text).not.toContain(SEND_HINT);
    }
  });
  it('an error stays an error, in amber', () => {
    expect(routeOutcomeLine(false, { file: { ok: false } })).toEqual({ text: 'Opslaan lukte niet. Probeer het nog eens.', warn: true });
    expect(routeOutcomeLine(true, { send: { kind: 'unavailable' } })?.warn).toBe(true);
    // The share sheet of an iPhone: passed on, closed, or still open.
    expect(routeOutcomeLine(true, { file: { ok: true, where: 'shared', name: 'x.gpx' } })).toEqual({ text: 'Je route is doorgegeven. Koos je Bewaar in Bestanden, dan staat hij daar.', warn: false });
    expect(routeOutcomeLine(true, { file: { ok: true, where: 'files', name: 'x.gpx' } })?.text).toBe('Gedownload als x.gpx. Kijk in Bestanden, map Downloads, of hij er staat.');
    expect(routeOutcomeLine(true, { file: { ok: false, sheet: 'closed' } })).toEqual({ text: 'Niets gedeeld.', warn: false });
    expect(routeOutcomeLine(true, { file: { ok: false, sheet: 'open' } })).toEqual({ text: 'Het deelvenster is geopend. Kies daar Bewaar in Bestanden.', warn: false });
  });
});

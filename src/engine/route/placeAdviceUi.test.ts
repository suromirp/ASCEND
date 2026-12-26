import { describe, expect, it } from 'vitest';
import type { RouteProposal, RouteTarget } from '../../models/route';
import type { PlaceAdvice } from './placeAdvice';
import { proposalNotes } from './planner/proposalText';
import { routeSheetParts } from './routeSheet';
import { MIN_ASCENT_TARGET_M } from './planner/planInput';
import { ownLoop, ADVICE_TEXT, adviceLineView, afterBackToAdvice, adviceNote, fellBackLine, loopFailures, usableAdvice, adviceLoopState, advisedPlaceKey, adviceSpot, anotherRows, nearbyAllowed, showsLoop, showsIndoorNote, showsPlanning, spotRowText, splitLoopNotes, type AnotherInput } from './placeAdviceUi';

const target: RouteTarget = { distanceKm: 10, ascentM: 200 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [], distanceM: 10_000, ascentM: 210, repeatedShare: 0, hills: 2, ...over });
const spot = { name: 'Heuveltop Zandrug', minutes: 20, travel: 'drive' as const, point: { lat: 52, lon: 5 }, spotId: 'x' };
const drive: PlaceAdvice = { kind: 'advice', state: 'drive', rule: '0', spot, reason: 'Reden.' };
const home: PlaceAdvice = { kind: 'advice', state: 'home', rule: 'A', indoor: { main: 'treadmill', alternative: 'stairmaster', mainKey: 'run_treadmill_incline' }, miss: 'Gemis.', reason: 'Reden.' };

describe('the advice line in the Briefing', () => {
  it('worth driving: the main sentence with the place, the lack and the reason behind the i', () => {
    const v = adviceLineView(drive)!;
    expect(v.line).toContain('Heuveltop Zandrug');
    expect(v.line).toContain('20 minuten rijden');
    expect(v.reason).toBe('Reden.');
    expect(v.searching).toBe(false);
  });
  it('do it here: the numbers are in the line and in the reason', () => {
    const v = adviceLineView({ kind: 'none', cause: 'fits', ascentM: 280, askedM: 300 })!;
    expect(v.line).toBe('Doe het hier: je lus haalt 280 m, je training vraagt 300.');
    expect(v.reason).toContain('280 van de 300');
  });
  it('do it here with a loop that reaches amply enough: the same form', () => {
    expect(adviceLineView({ kind: 'none', cause: 'fits', ascentM: 400, askedM: 110 })!.line).toBe('Doe het hier: je lus haalt 400 m, je training vraagt 110.');
  });
  it('searching: the search text at a fixed height, without i', () => {
    const v = adviceLineView({ kind: 'none', cause: 'searching' })!;
    expect(v.searching).toBe(true);
    expect(v.reason).toBeUndefined();
  });
  it('no advice on flat, without start, without map or without elevation: the existing states', () => {
    for (const cause of ['flat', 'start', 'terrain', 'height', 'places'] as const) expect(adviceLineView({ kind: 'none', cause })).toBeUndefined();
    expect(adviceLineView(undefined)).toBeUndefined();
  });
  it('an own choice: the line says so and no longer follows the advice', () => {
    expect(adviceLineView(drive, { label: 'Hardlopen, buiten op een heuvel' })).toEqual({ line: 'Je doet het deze keer zo: Hardlopen, buiten op een heuvel.', searching: false });
  });
  it('indoors the loop is not on the main page, unless you chose outdoors yourself', () => {
    expect(showsLoop(home, false)).toBe(false);
    expect(showsLoop(home, true)).toBe(true);
    expect(showsLoop(drive, false)).toBe(true);
    expect(showsLoop(undefined, false)).toBe(true);
  });
  it('the advised way and the place from the advice', () => {
    expect(advisedPlaceKey(home, 'run_outdoor_hill')).toBe('run_treadmill_incline');
    expect(advisedPlaceKey(drive, 'run_outdoor_hill')).toBe('run_outdoor_hill');
    expect(advisedPlaceKey({ kind: 'none', cause: 'fits', ascentM: 1, askedM: 1 }, 'x')).toBeUndefined();
    expect(adviceSpot(drive)).toMatchObject({ name: 'Heuveltop Zandrug', lat: 52, lon: 5 });
    expect(spotRowText(adviceSpot(drive)!)).toBe('Heuveltop Zandrug, 20 minuten rijden');
  });
});

describe('the state of the loop for the line', () => {
  it('searching, found, map was missing and no loop', () => {
    expect(adviceLoopState({ stage: 'searching', okCount: 0 })).toEqual({ status: 'searching' });
    expect(adviceLoopState({ stage: 'plans', okCount: 1, ascentM: 120 })).toEqual({ status: 'found', ascentM: 120 });
    expect(adviceLoopState({ stage: 'plans', okCount: 1, mapMissing: true })).toEqual({ status: 'failed' });
    expect(adviceLoopState({ stage: 'plans', okCount: 0 })).toBeUndefined();
    expect(adviceLoopState({ stage: 'timeout', okCount: 0 })).toBeUndefined();
    expect(adviceLoopState({ stage: 'ask', okCount: 0 })).toBeUndefined();
  });
});

describe('amber stays for safety and a goal not reached', () => {
  it('a big road is always in amber, a stretch out and back is muted', () => {
    const p = loop({ bigRoadM: 900, deadEnds: 1 });
    const notes = proposalNotes(p, target);
    const split = splitLoopNotes(p, target, notes);
    expect(split.amber[0]).toMatch(/^Langs een grote weg/);
    expect(split.amber.join(' ')).not.toContain('heen en terug');
    expect(split.quiet.join(' ')).toContain('heen en terug');
  });
  it('a goal not reached is not stated twice when the advice line already says it', () => {
    const p = loop({ ascentM: 60, notice: 'Deze lus stijgt 60 m; de training vraagt 200 m.' });
    const notes = proposalNotes(p, target);
    expect(splitLoopNotes(p, target, notes).amber).toEqual(['Deze lus stijgt 60 m; de training vraagt 200 m.']);
    expect(splitLoopNotes(p, target, notes, { covered: true }).amber).toEqual([]);
  });
  it('at most two amber lines, the big road never drops out', () => {
    const p = loop({ ascentM: 60, distanceM: 8_000, bigRoadM: 900, notice: 'Deze lus stijgt 60 m; de training vraagt 200 m.' });
    const notes = proposalNotes(p, target);
    expect(splitLoopNotes(p, target, notes).amber).toHaveLength(2);
    const reserved = splitLoopNotes(p, target, notes, { reserved: 1 }).amber;
    expect(reserved).toHaveLength(1);
    expect(reserved[0]).toMatch(/^Langs een grote weg/);
  });
});

describe('Anders kiezen: the rows in fixed order', () => {
  const all: AnotherInput = { manyPlaces: true, start: true, loopForm: true, priority: true, plus: true, otherLoop: true, adjust: true, gpx: true, deviates: true };
  it('everything that fits, from large to small', () => {
    expect(anotherRows(all)).toEqual(['place', 'start', 'loopForm', 'priority', 'plus', 'otherLoop', 'adjust', 'gpx', 'back']);
  });
  it('a row that does not fit is not there', () => {
    expect(anotherRows({ ...all, manyPlaces: false, priority: false, plus: false, gpx: false, deviates: false })).toEqual(['start', 'loopForm', 'otherLoop', 'adjust']);
    expect(anotherRows({ manyPlaces: false, start: false, loopForm: false, priority: false, plus: false, otherLoop: false, adjust: false, gpx: false, deviates: false })).toEqual([]);
  });
  it('the words are fixed', () => {
    expect(ADVICE_TEXT.another).toBe('Anders kiezen');
    expect(ADVICE_TEXT.back).toBe('Terug naar het advies');
  });
});

describe('the route sheet with advice first', () => {
  it('the line, the map, the main button, Anders kiezen and the sources; the rows with loops are gone', () => {
    expect(routeSheetParts('plans', { anyOk: true, anyFailed: false, priority: true, plus: true, adviceFirst: true })).toEqual(['advice', 'map', 'chosen', 'another', 'sources']);
  });
  it('the map of the surroundings was missing: the amber line added', () => {
    expect(routeSheetParts('plans', { anyOk: true, anyFailed: false, mapMissing: true, adviceFirst: true })).toEqual(['advice', 'mapMissing', 'map', 'chosen', 'another', 'sources']);
  });
  it('not a single loop: the rows as text with reason and Opnieuw zoeken', () => {
    expect(routeSheetParts('plans', { anyOk: false, anyFailed: true, adviceFirst: true })).toEqual(['advice', 'map', 'loops', 'another', 'retry', 'sources']);
  });
  it('without advice first everything stays as it was', () => {
    expect(routeSheetParts('plans', { anyOk: true, anyFailed: false })).toEqual(['map', 'loops', 'chosen', 'adjust', 'found', 'sources']);
  });
});

describe('fixes after the review: home, places, lack', () => {
  it('home advice without an indoor way or with one way is a dead end: then no advice', () => {
    expect(usableAdvice(home, ['run_outdoor_hill', 'run_treadmill_incline'])).toBe(home);
    expect(usableAdvice(home, ['run_treadmill_incline'])).toBeUndefined();
    expect(usableAdvice(home, ['run_outdoor_hill', 'x'])).toBeUndefined();
    expect(usableAdvice({ ...home, indoor: { main: 'treadmill', alternative: 'stairmaster' } } as PlaceAdvice, ['a', 'b'])).toBeUndefined();
    expect(usableAdvice(drive, ['a'])).toBe(drive);
  });
  it('the amber line drops only when the line itself names not reaching it', () => {
    expect(adviceLineView(drive)!.coversGoal).toBeFalsy();
    expect(adviceLineView(home)!.coversGoal).toBeFalsy();
    expect(adviceLineView({ kind: 'none', cause: 'fits', ascentM: 280, askedM: 300 })!.coversGoal).toBe(true);
  });
  it('no start point, map or elevation: a quiet sentence above the existing layout', () => {
    expect(adviceNote({ kind: 'none', cause: 'start' })).toContain('Kies eerst waar je begint');
    expect(adviceNote({ kind: 'none', cause: 'terrain' })).toContain('geen advies over heuvels');
    expect(adviceNote({ kind: 'none', cause: 'height' })).toContain('Hoogte van de lus onbekend');
    expect(adviceNote({ kind: 'none', cause: 'places' })).toContain('Nog niet alle plekken');
    expect(adviceNote({ kind: 'none', cause: 'flat' })).toBeUndefined();
    expect(adviceNote(drive)).toBeUndefined();
  });
  it('more elevation gain than the training asks is muted, no amber', () => {
    const p = loop({ ascentM: 400 });
    const t: RouteTarget = { distanceKm: 10, ascentM: 110 };
    const r = splitLoopNotes(p, t, proposalNotes(p, t));
    expect(r.amber.join(' ')).not.toContain('hoogtemeters');
    expect(r.quiet.join(' ')).toContain('400 hoogtemeters');
  });
  it('one error line when the planner did not answer, per loop when there was an answer without a loop', () => {
    const lines = loopFailures({ simple: { ok: false, reason: 'nothing' }, adventure: { ok: false, reason: 'timeout' } } as never, ['simple', 'adventure'], false);
    expect(lines).toEqual([{ text: 'De routeplanner antwoordde niet op tijd.' }]);
    const both = loopFailures({ simple: { ok: false, reason: 'nothing' }, adventure: { ok: false, reason: 'nothing' } } as never, ['simple', 'adventure'], true);
    expect(both.map((l) => l.style)).toEqual(['simple', 'adventure']);
    expect(both[0].text).toBe('Geen pad gevonden vanaf je plek.');
  });
  it('a route without elevation is an outcome of the search: per loop, with its own sentence', () => {
    const lines = loopFailures({ simple: { ok: false, reason: 'noElevation' }, adventure: { ok: false, reason: 'nothing' } } as never, ['simple', 'adventure'], false);
    expect(lines.map((l) => l.style)).toEqual(['simple', 'adventure']);
    expect(lines[0].text).toBe('De route geeft geen hoogte door, dus de app vindt geen helling.');
  });
  it('if the first loop dropped out, the line says so; otherwise nothing', () => {
    const names = { simple: 'Heen en weer', adventure: 'Rondje' };
    expect(fellBackLine('simple', 'adventure', false, names)).toBe('Heen en weer lukte niet, dit is een Rondje.');
    expect(fellBackLine('simple', 'simple', true, names)).toBeUndefined();
    expect(fellBackLine('simple', 'adventure', true, names)).toBeUndefined();
    expect(fellBackLine('simple', undefined, false, names)).toBeUndefined();
  });
});

describe('back to the advice in the Briefing', () => {
  it('succeeded: nothing to put back', () => {
    expect(afterBackToAdvice(true, 'run_treadmill')).toEqual({ failed: false });
  });
  it('failed: your choice comes back, unless you chose something else in the meantime', () => {
    const out = afterBackToAdvice(false, 'run_treadmill');
    expect(out.failed).toBe(true);
    if (!out.failed) return;
    expect(out.restore(undefined)).toBe('run_treadmill');
    expect(out.restore('run_walk')).toBe('run_walk');
  });
});

describe('nearby places follow the advice', () => {
  it('not with home advice or a place that fits, but with driving, nearer, searching or without advice', () => {
    expect(nearbyAllowed(home)).toBe(false);
    expect(nearbyAllowed({ kind: 'none', cause: 'fits', ascentM: 280, askedM: 300 })).toBe(false);
    expect(nearbyAllowed(drive)).toBe(true);
    expect(nearbyAllowed({ ...drive, state: 'nearer' })).toBe(true);
    expect(nearbyAllowed({ kind: 'none', cause: 'searching' })).toBe(true);
    expect(nearbyAllowed(undefined)).toBe(true);
  });
  it('the Briefing gives the Andere plek sheet no list when the advice does not allow that', async () => {
    const src = (await import('../../components/today/briefing/TrainingBriefing.tsx?raw')).default as string;
    expect(src).toMatch(/const model = nearbyAllowed\(advice\)[^;]*nearby: undefined/);
  });
});

describe('result without planning sentences', () => {
  it('a done training shows no planning sentences, a planned one does', () => {
    expect(showsPlanning('done')).toBe(false);
    expect(showsPlanning('watch')).toBe(true);
    expect(showsPlanning('manual')).toBe(true);
  });
  it('the indoor sentence only for a training that is indoors now, without advice, loop or own choice', () => {
    const base = { resultMode: false, own: false, advised: false, savedShown: false, routeMap: false, placeOutdoor: false, outdoorChoice: true, ascentM: MIN_ASCENT_TARGET_M };
    expect(showsIndoorNote(base)).toBe(true);
    expect(showsIndoorNote({ ...base, placeOutdoor: true })).toBe(false);
    expect(showsIndoorNote({ ...base, resultMode: true })).toBe(false);
    expect(showsIndoorNote({ ...base, own: true })).toBe(false);
    expect(showsIndoorNote({ ...base, advised: true })).toBe(false);
    expect(showsIndoorNote({ ...base, savedShown: true })).toBe(false);
    expect(showsIndoorNote({ ...base, routeMap: true })).toBe(false);
    expect(showsIndoorNote({ ...base, outdoorChoice: false })).toBe(false);
    expect(showsIndoorNote({ ...base, ascentM: MIN_ASCENT_TARGET_M - 1 })).toBe(false);
  });
});

describe('a loop you tapped yourself', () => {
  const away = { kind: 'advice', state: 'home', rule: 'B', reason: 'r' } as const;
  it('stays on the screen when the advice would take the map away', () => {
    expect(ownLoop(away, 'simple', 'simple')).toBe('simple');
  });
  it('changes nothing without a tap, for a loop that dropped out, or when it fits', () => {
    expect(ownLoop(away, undefined, 'adventure')).toBeUndefined();
    expect(ownLoop(away, 'simple', 'adventure')).toBeUndefined();
    expect(ownLoop({ kind: 'none', cause: 'fits', ascentM: 200, askedM: 210 }, 'simple', 'simple')).toBeUndefined();
    expect(ownLoop(undefined, 'simple', 'simple')).toBeUndefined();
    // A drive or a closer hill keeps the map, so its advice stays too.
    for (const state of ['drive', 'nearer'] as const) expect(ownLoop({ ...away, state }, 'simple', 'simple')).toBeUndefined();
  });
});

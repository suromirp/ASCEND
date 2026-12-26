import { describe, expect, it } from 'vitest';
import { ASK_MAP_HINT, askMapCenter, locateAnswerCounts, planStart, resolveRouteStart, START_LINE_APPROX, START_LINE_EXACT, START_LINE_HOME_UNREAD, START_LINE_NO_HOME, START_LINE_TAP, askStartLine, startFailureReason, type StartFailure } from './routeStart';
import { homeFromStartPoint, startChoices } from './places';

// "Start bij". Made-up points.
const home = { lat: 51.5, lon: 4.5 };
const here = { lat: 50.1, lon: 6.2 };
const tap = { lat: 50.2, lon: 6.3 };
const fail = (reason: StartFailure) => ({ ok: false as const, reason });

describe('Start bij: which chip and which point', () => {
  it('on opening Waar je nu bent (advice), even when there is a Thuis', () => {
    const p = planStart({ mode: 'here', home });
    expect(p).toEqual({ kind: 'locate', chip: 'here', line: '' });
    expect(planStart({ mode: 'here', home, found: { ok: true, point: here } })).toEqual({ kind: 'here', chip: 'here', point: here, line: '' });
  });
  it('Thuis only with the Thuis setting or after a tap, and then without a line (the chip says it)', () => {
    expect(planStart({ mode: 'exact', home })).toEqual({ kind: 'home', chip: 'home', point: home, line: '' });
    expect(planStart({ mode: 'here', home, picked: 'home' })).toEqual({ kind: 'home', chip: 'home', point: home, line: '' });
  });
  it('a tap on Waar je nu bent beats the Thuis setting', () => {
    expect(planStart({ mode: 'exact', home, picked: 'here' }).chip).toBe('here');
  });
  it('an old back-up with routeStart exact reads as Thuis chosen', () => {
    const mode = resolveRouteStart('exact');
    expect(planStart({ mode, home }).chip).toBe('home');
    expect(startChoices(mode, [homeFromStartPoint(home, '2026-11-11')!]).chosen.kind).toBe('home');
  });
});

describe('location fails: never silently back to Thuis (decision geen-stille-thuis)', () => {
  for (const reason of ['denied', 'unavailable', 'timeout', 'coarse', 'unsupported', 'approximate'] as const) {
    it(`${reason}, with Thuis: ask (Opnieuw, Thuis, Andere plek), no point and so no search`, () => {
      const p = planStart({ mode: 'here', home, found: fail(reason) });
      expect(p).toEqual({ kind: 'ask', chip: 'here', line: askStartLine(reason, true), reason, homeOffered: true });
      expect('point' in p).toBe(false);
      expect(p.line).not.toContain(START_LINE_EXACT);
    });
    it(`${reason}, without Thuis: ask too, no silent Ongeveer`, () => {
      const p = planStart({ mode: 'here', home: undefined, found: fail(reason) });
      expect(p).toEqual({ kind: 'ask', chip: 'here', line: askStartLine(reason, false), reason, homeOffered: false });
      expect(p.line).not.toContain('afgerond');
    });
  }
  it('Thuis after a tap on the question: the loop begins at Thuis', () => {
    expect(planStart({ mode: 'here', home, picked: 'home', found: fail('denied') })).toEqual({ kind: 'home', chip: 'home', point: home, line: '' });
  });
  it('Andere plek after the question: the loop begins at that place', () => {
    expect(planStart({ mode: 'here', home, place: tap, found: fail('timeout') })).toMatchObject({ kind: 'place', point: tap });
  });
  it('the line: the reason briefly, then the question', () => {
    expect(askStartLine('denied', true)).toBe('Geen toegang tot je locatie. Probeer het opnieuw, of kies hierboven Andere plek of Thuis.');
    expect(askStartLine('timeout', false)).toBe('Je locatie kwam niet op tijd. Probeer het opnieuw, of kies hierboven Andere plek.');
  });
  it('too coarse (more than 50 m) has its own reason', () => {
    expect(startFailureReason('coarse')).toBe('Je plek is nog niet scherp genoeg. Probeer het buiten of bij een raam opnieuw.');
    expect(askStartLine('coarse', true)).toBe('Je plek is nog niet scherp genoeg. Probeer het buiten of bij een raam opnieuw, of kies hierboven Andere plek of Thuis.');
  });
  it('only approximate has its own reason, with what you have to turn on', () => {
    expect(startFailureReason('approximate')).toBe('Android geeft alleen je plek bij benadering. Zet Precieze locatie aan voor ASCEND in de instellingen van je telefoon.');
  });
  it('Thuis not read and your place too coarse: one retry in the line', () => {
    const p = planStart({ mode: 'here', home, homeUnread: true, found: fail('coarse') });
    expect(p.line).toBe('Je plek is nog niet scherp genoeg. Thuis kon niet gelezen worden. Probeer het buiten of bij een raam opnieuw, of kies hierboven Andere plek.');
  });
});

describe('no Thuis', () => {
  it('Thuis setting without Thuis: Waar je nu bent, with one line', () => {
    expect(planStart({ mode: 'exact', home: undefined })).toEqual({ kind: 'locate', chip: 'here', line: '' });
    expect(planStart({ mode: 'exact', home: null, found: { ok: true, point: here } }).line).toBe(START_LINE_NO_HOME);
  });
  it('Thuis setting without Thuis and your place fails: ask, without Thuis to choose', () => {
    const p = planStart({ mode: 'exact', home: undefined, found: fail('denied') });
    expect(p).toMatchObject({ kind: 'ask', homeOffered: false });
  });
  it('a tap on Thuis without Thuis picks Waar je nu bent', () => {
    expect(planStart({ mode: 'here', home: undefined, picked: 'home' }).chip).toBe('here');
  });
  it('a broken point counts as no Thuis', () => {
    expect(planStart({ mode: 'exact', home: { lat: 'x' } }).chip).toBe('here');
  });
});

describe('Ongeveer and a tapped point deviate: then a line', () => {
  it('Ongeveer setting: under the chip Waar je nu bent, without asking for your place', () => {
    expect(planStart({ mode: 'approx', home })).toEqual({ kind: 'approx', chip: 'here', line: START_LINE_APPROX });
  });
  it('with Ongeveer a tap on Waar je nu bent stays rounded: the exact place does not go out the door', () => {
    expect(planStart({ mode: 'approx', home, picked: 'here' })).toEqual({ kind: 'approx', chip: 'here', line: START_LINE_APPROX });
    // Also with a known place (Thuis and back): still rounded.
    expect(planStart({ mode: 'approx', home, picked: 'here', found: { ok: true, point: here } }).kind).toBe('approx');
  });
  it('with Ongeveer a tap on Thuis does pick Thuis', () => {
    expect(planStart({ mode: 'approx', home, picked: 'home' }).kind).toBe('home');
  });
  it('Start hier: the tapped point, with a line', () => {
    expect(planStart({ mode: 'exact', home, tap })).toEqual({ kind: 'tap', chip: 'home', point: tap, line: START_LINE_TAP });
  });
});

describe('Thuis not read (slow or broken storage)', () => {
  it('do not guess that there is no Thuis: an own line, with the Thuis setting too', () => {
    expect(planStart({ mode: 'exact', home: null, homeUnread: true })).toEqual({ kind: 'locate', chip: 'here', line: START_LINE_HOME_UNREAD });
    expect(planStart({ mode: 'here', home: null, homeUnread: true, found: { ok: true, point: here } })).toEqual({ kind: 'here', chip: 'here', point: here, line: START_LINE_HOME_UNREAD });
    expect(START_LINE_HOME_UNREAD).toBe('Thuis kon niet gelezen worden. De lus begint waar je nu bent.');
  });
  it('and your place fails too: ask without Thuis to choose, the line names both', () => {
    const p = planStart({ mode: 'exact', home: null, homeUnread: true, found: fail('timeout') });
    expect(p).toMatchObject({ kind: 'ask', homeOffered: false });
    expect(p.line).toContain('Thuis kon niet gelezen worden.');
    expect(p.line).toContain(startFailureReason('timeout'));
  });
  it('never "Je hebt nog geen Thuis" when Thuis is not read', () => {
    for (const found of [undefined, { ok: true as const, point: here }, fail('denied')]) {
      expect(planStart({ mode: 'exact', home: null, homeUnread: true, found }).line).not.toContain('nog geen Thuis');
    }
  });
});

describe('an answer to the question for your place counts only for the attempt that asked it', () => {
  it('a late answer of attempt 1 no longer counts when attempt 2 has asked', () => {
    expect(locateAnswerCounts(2, 1)).toBe(false);
    expect(locateAnswerCounts(2, 2)).toBe(true);
    expect(locateAnswerCounts(undefined, 0)).toBe(false);
  });
});

describe('a saved or searched place (Andere plek)', () => {
  const spot = { lat: 51.5, lon: 5.9 };
  const home = { lat: 52, lon: 5 };
  it('begins exactly there, without asking for your place and without a line, with Ongeveer and Thuis too', () => {
    for (const mode of ['here', 'exact', 'approx'] as const) {
      expect(planStart({ mode, home, place: spot })).toEqual({ kind: 'place', chip: mode === 'exact' ? 'home' : 'here', point: spot, line: '' });
    }
  });
  it('Thuis not read: the place simply works', () => {
    expect(planStart({ mode: 'here', home: null, homeUnread: true, place: spot }).kind).toBe('place');
  });
  it('a tapped point goes before the place', () => {
    expect(planStart({ mode: 'here', home, place: spot, tap: home }).kind).toBe('tap');
  });
  it('a broken place does not count', () => {
    expect(planStart({ mode: 'here', home, place: { lat: Number.NaN, lon: 5 } }).kind).toBe('locate');
  });
});

describe('the map without a loop: the middle', () => {
  const rough = { lat: 52.123456, lon: 5.654321 };
  const town = { lat: 52.0912, lon: 5.1199 };
  it('first the last coarse place of the device, to three decimals', () => {
    expect(askMapCenter({ rough, home, town })).toEqual({ kind: 'device', point: { lat: 52.123, lon: 5.654 }, line: ASK_MAP_HINT });
  });
  it('then Thuis, then your location to two decimals', () => {
    expect(askMapCenter({ home, town })).toEqual({ kind: 'home', point: home, line: ASK_MAP_HINT });
    expect(askMapCenter({ town })).toEqual({ kind: 'town', point: { lat: 52.09, lon: 5.12 }, line: ASK_MAP_HINT });
  });
  it('with nothing: an overview with the line', () => {
    expect(askMapCenter({})).toEqual({ kind: 'overview', line: 'Tik op de kaart waar je wilt beginnen, of kies hierboven Andere plek.' });
    expect(askMapCenter({ rough: { lat: 99, lon: 0 }, home: 'kapot' })).toMatchObject({ kind: 'overview' });
  });
  it('the middle is never a start point: the state stays ask, without a point, and nothing is searched', () => {
    const p = planStart({ mode: 'here', home, found: { ok: false, reason: 'coarse' } });
    expect(p.kind).toBe('ask');
    expect('point' in p).toBe(false);
  });
});

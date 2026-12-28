import { describe, expect, it } from 'vitest';
import { locateNow, maySearch, planStart, startReady, startView, START_LINE_EXACT, type StartFailure } from './routeStart';
import { OFFLINE_LINE, SEARCH_TIMEOUT_LINE, TERRAIN_TIMEOUT_LINE, TIMEOUT_LINE, routeSheetParts, routeSheetStage, searchFailLine } from './routeSheet';

// No silent fallback to Thuis. Made-up points.
const home = { lat: 51.5, lon: 4.5 };
const reasons: StartFailure[] = ['denied', 'unavailable', 'timeout', 'coarse', 'unsupported'];

describe('your place fails: ask, do not search', () => {
  for (const reason of reasons) {
    it(`${reason}: the state ask, no start point and so no search`, () => {
      const plan = planStart({ mode: 'here', home, found: { ok: false, reason } });
      expect(plan.kind).toBe('ask');
      expect(startReady(plan)).toBe(false);
      expect(plan.line).not.toContain(START_LINE_EXACT);
      const stage = routeSheetStage({ hasPlace: true, consent: true, asked: true, savedKnown: true, ask: true, search: 'busy' });
      expect(stage).toBe('ask');
      expect(routeSheetParts(stage)).toEqual(['ask']);
    });
  }

  it('Thuis chosen in the setting stays simply Thuis: an own choice', () => {
    const plan = planStart({ mode: 'exact', home });
    expect(plan).toMatchObject({ kind: 'home', point: home });
    expect(startReady(plan)).toBe(true);
  });

  it('Thuis after a tap on the question: it searches, at Thuis', () => {
    const plan = planStart({ mode: 'here', home, picked: 'home', found: { ok: false, reason: 'denied' } });
    expect(plan).toMatchObject({ kind: 'home', point: home });
    expect(startReady(plan)).toBe(true);
  });
});

describe('Opnieuw: exactly one new request for your place', () => {
  it('at the question nothing is requested; Opnieuw (a new attempt) asks once, after that no more', () => {
    // Attempt 0 asked and failed: the question does not ask again.
    expect(locateNow('ask', 0, 0)).toBe(false);
    // Retry: attempt 1 locates again.
    expect(locateNow('locate', 0, 1)).toBe(true);
    // Same attempt, another render: no second request.
    expect(locateNow('locate', 1, 1)).toBe(false);
  });
});

describe('searching failed: which step, and no connection', () => {
  it('offline says you have no connection, not "probeer het later"', () => {
    expect(searchFailLine('offline', undefined, true)).toBe(OFFLINE_LINE);
    expect(OFFLINE_LINE).toBe('Je hebt geen verbinding. Zonder netwerk is er geen route.');
    expect(OFFLINE_LINE).not.toMatch(/later/);
  });
  it('a time-out while you have no connection: also no connection', () => {
    expect(searchFailLine('timeout', 'routes', false)).toBe(OFFLINE_LINE);
  });
  it('a time-out says which step was not on time', () => {
    expect(searchFailLine('timeout', 'terrain', true)).toBe(TERRAIN_TIMEOUT_LINE);
    expect(searchFailLine('timeout', 'routes', true)).toBe(TIMEOUT_LINE);
    expect(searchFailLine('timeout', undefined, true)).toBe(SEARCH_TIMEOUT_LINE);
  });
});

describe('startView and maySearch: what the direction takes from the plan', () => {
  const base = { closing: false, enabled: true, asked: true, searchNeeded: true, hasPlace: true };
  it('the question: no search, the reason only in the box', () => {
    const view = startView(planStart({ mode: 'here', home, found: { ok: false, reason: 'denied' } }));
    expect(view.ready).toBe(false);
    expect(view.ask?.homeOffered).toBe(true);
    expect(view.line).toBe('');
    expect(maySearch({ ...base, ready: view.ready })).toBe(false);
  });
  it('a start point: searching is allowed, unless the sheet closes, the Briefing does not allow it yet or the answer is already there', () => {
    const view = startView(planStart({ mode: 'exact', home }));
    expect(maySearch({ ...base, ready: view.ready })).toBe(true);
    expect(maySearch({ ...base, ready: view.ready, closing: true })).toBe(false);
    expect(maySearch({ ...base, ready: view.ready, enabled: false })).toBe(false);
    expect(maySearch({ ...base, ready: view.ready, asked: false })).toBe(false);
    expect(maySearch({ ...base, ready: view.ready, searchNeeded: false })).toBe(false);
    expect(maySearch({ ...base, ready: view.ready, hasPlace: false })).toBe(false);
  });
});

describe('the Briefing of an endurance run, far from Thuis', () => {
  it('(a) a tap on Waar je nu bent: chip and line change at once, never again "De route begint bij Thuis."', () => {
    const plan = planStart({ mode: 'exact', home, picked: 'here' });
    expect(plan).toEqual({ kind: 'locate', chip: 'here', line: '' });
    expect(startView(plan).line).not.toContain(START_LINE_EXACT);
  });
  it('(b) Je plek bepalen is only a step for a fresh place of this attempt, not after a failed place and a tap on Thuis', () => {
    expect(startView(planStart({ mode: 'here', home })).hereMode).toBe(true);
    expect(startView(planStart({ mode: 'here', home, found: { ok: true, point: home } })).hereMode).toBe(true);
    expect(startView(planStart({ mode: 'here', home, picked: 'home', found: { ok: false, reason: 'timeout' } })).hereMode).toBe(false);
    expect(startView(planStart({ mode: 'here', home, found: { ok: false, reason: 'timeout' } })).hereMode).toBe(false);
  });
  it('(b) after a successful place too: if you then choose Thuis, a place or a point, your place is no step any more (on purpose)', () => {
    const ok = { ok: true as const, point: { lat: 50.1, lon: 6.2 } };
    expect(startView(planStart({ mode: 'here', home, picked: 'home', found: ok })).hereMode).toBe(false);
    expect(startView(planStart({ mode: 'here', home, place: { lat: 50.3, lon: 6.4 }, found: ok })).hereMode).toBe(false);
    expect(startView(planStart({ mode: 'here', home, tap: { lat: 50.3, lon: 6.4 }, found: ok })).hereMode).toBe(false);
    expect(startView(planStart({ mode: 'approx', home })).hereMode).toBe(false);
  });
  it('Thuis not read and your place fails: ask, without Thuis in the line and without the step Je plek bepalen', () => {
    const view = startView(planStart({ mode: 'here', home: null, homeUnread: true, found: { ok: false, reason: 'denied' } }));
    expect(view.ask?.homeOffered).toBe(false);
    expect(view.ask?.line).not.toContain('Andere plek of Thuis');
    expect(view.hereMode).toBe(false);
    expect(view.ready).toBe(false);
  });
});

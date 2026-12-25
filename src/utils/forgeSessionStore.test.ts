import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Made-up drafts, with a fake localStorage and a fake window.
function fakeStorage() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const KEY = 'ascend.afvinkconcept.ps_di17:forge';
const OTHER = 'ascend.afvinkconcept.ps_wo18:forge';
const POINTER = 'ascend.forge.sessie';
const start = Date.parse('2026-11-17T21:30:00Z');
const row = (id: string, done: boolean, kind = 'work') => ({ id, kind, done, weightKg: 40, reps: 8 });
const draft = (over: Record<string, unknown> = {}) => ({
  v: 1,
  savedAt: start + 40 * 60_000,
  startedAt: start,
  lastActionAt: start + 40 * 60_000,
  pauses: [],
  column: 'target',
  exercises: [
    { slot: 'a', rows: [row('w1', true, 'warmup'), row('r1', true), row('r2', true), row('r3', false)] },
    { slot: 'b', rows: [row('r4', true), row('r5', false)] },
  ],
  log: [{ id: 'fe1', kind: 'spotter', exerciseId: 'bench' }],
  ...over,
});
const pointer = { key: KEY, templateId: 'tpl_upper_a', name: 'Bovenlichaam A', plannedSessionId: 'ps_di17', scheduledDate: '2026-11-17' };

let store: ReturnType<typeof fakeStorage>;
let win: EventTarget;
async function fresh() {
  vi.resetModules();
  return import('./forgeSessionStore');
}

beforeEach(() => {
  store = fakeStorage();
  win = new EventTarget();
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('sessionStorage', fakeStorage());
  vi.stubGlobal('window', win);
});
afterEach(() => vi.unstubAllGlobals());

describe('reload and back: the draft stays', () => {
  it('reload in the middle of a set: the same session, with the ticked working sets (no warm-up set) and your last action', async () => {
    store.setItem(POINTER, JSON.stringify(pointer));
    store.setItem(KEY, JSON.stringify(draft()));
    const s1 = (await fresh()).readSession();
    // A new module stands for a reloaded app: everything comes from storage.
    const s2 = (await fresh()).readSession();
    expect(s2).toEqual(s1);
    expect(s2?.doneSets).toBe(3);
    expect(s2?.lastActionAt).toBe(start + 40 * 60_000);
    expect(s2?.pointer.plannedSessionId).toBe('ps_di17');
  });

  it('a draft without lastActionAt falls back to savedAt; a broken draft is no session', async () => {
    store.setItem(POINTER, JSON.stringify(pointer));
    store.setItem(KEY, JSON.stringify(draft({ lastActionAt: undefined, savedAt: start + 5 * 60_000 })));
    expect((await fresh()).readSession()?.lastActionAt).toBe(start + 5 * 60_000);
    store.setItem(KEY, '{kapot');
    expect((await fresh()).readSession()).toBeUndefined();
  });
});

describe('parkSession: Verder and Afronden with a draft', () => {
  it('the silence becomes a pause; sets and course stay exactly as they were', async () => {
    store.setItem(POINTER, JSON.stringify(pointer));
    store.setItem(KEY, JSON.stringify(draft()));
    const m = await fresh();
    const morning = Date.parse('2026-11-18T08:05:00Z');
    const fired = vi.fn();
    m.subscribeSession(fired);
    expect(m.parkSession(pointer, morning)).toBe(true);
    const after = JSON.parse(store.getItem(KEY)!);
    const before = draft();
    expect(after.exercises).toEqual(before.exercises);
    expect(after.log).toEqual(before.log);
    expect(after.startedAt).toBe(start);
    expect(after.pauses).toEqual([{ from: start + 40 * 60_000, to: morning }]);
    expect(after.lastActionAt).toBe(morning);
    expect(fired).toHaveBeenCalled();
  });

  it('without a draft nothing changes', async () => {
    const m = await fresh();
    expect(m.parkSession(pointer, Date.now())).toBe(false);
    expect(store.getItem(KEY)).toBeNull();
  });
});

describe('discardSession: Verwijderen after confirmation', () => {
  it('only the draft and the pointer of this session go away', async () => {
    store.setItem(POINTER, JSON.stringify(pointer));
    store.setItem(KEY, JSON.stringify(draft()));
    store.setItem(OTHER, JSON.stringify(draft()));
    store.setItem('ascend.iets.anders', 'blijft');
    const m = await fresh();
    m.discardSession(pointer);
    expect(store.getItem(KEY)).toBeNull();
    expect(store.getItem(POINTER)).toBeNull();
    expect(store.getItem(OTHER)).not.toBeNull();
    expect(store.getItem('ascend.iets.anders')).toBe('blijft');
    expect(m.readSession()).toBeUndefined();
  });
});

describe('starting another training while one is running', () => {
  it('one session at a time: the second pointer is refused until the first is gone', async () => {
    store.setItem(POINTER, JSON.stringify(pointer));
    store.setItem(KEY, JSON.stringify(draft()));
    const m = await fresh();
    const second = { ...pointer, key: OTHER, plannedSessionId: 'ps_wo18', scheduledDate: '2026-11-18' };
    expect(m.writeSessionPointer(second)).toBe(false);
    expect(m.readPointer()?.key).toBe(KEY);
    m.discardSession(pointer);
    expect(m.writeSessionPointer(second)).toBe(true);
    expect(m.readPointer()?.key).toBe(OTHER);
  });
});

describe('two tabs', () => {
  it('another tab that ticks off or deletes comes in here through the storage event', async () => {
    store.setItem(POINTER, JSON.stringify(pointer));
    store.setItem(KEY, JSON.stringify(draft()));
    const m = await fresh();
    const fired = vi.fn();
    m.subscribeSession(fired);
    expect(m.readSession()?.doneSets).toBe(3);
    // The other tab ticks a set.
    const more = draft();
    more.exercises[0].rows[3].done = true;
    store.setItem(KEY, JSON.stringify(more));
    win.dispatchEvent(Object.assign(new Event('storage'), { key: KEY }));
    expect(fired).toHaveBeenCalledTimes(1);
    expect(m.readSession()?.doneSets).toBe(4);
    // The other tab removes the training.
    store.removeItem(KEY);
    store.removeItem(POINTER);
    win.dispatchEvent(Object.assign(new Event('storage'), { key: POINTER }));
    expect(fired).toHaveBeenCalledTimes(2);
    expect(m.readSession()).toBeUndefined();
    // Another key of the app leaves the pill alone.
    win.dispatchEvent(Object.assign(new Event('storage'), { key: 'ascend.iets.anders' }));
    expect(fired).toHaveBeenCalledTimes(2);
  });
});

describe('opening on Afronden', () => {
  it('requestOpenSession("finish") opens Forge on the finish sheet; an ordinary request does not', async () => {
    const m = await fresh();
    m.requestOpenSession('finish');
    expect(m.openRequestSnapshot()).toBe(true);
    expect(m.openRequestFinishes()).toBe(true);
    m.clearOpenRequest();
    expect(m.openRequestFinishes()).toBe(false);
    m.requestOpenSession();
    expect(m.openRequestFinishes()).toBe(false);
  });
});

describe('an open Forge in another tab does not undo Verwijderen', () => {
  it('after discardSession a session that had already written does not write back anymore; a new session may', async () => {
    store.setItem(POINTER, JSON.stringify(pointer));
    store.setItem(KEY, JSON.stringify(draft()));
    const m = await fresh();
    expect(m.mayWriteDraft(true, KEY)).toBe(true);
    m.discardSession(pointer);
    // Tab B had Forge open on the same session: its next write is stopped.
    expect(m.mayWriteDraft(true, KEY)).toBe(false);
    // A session that never wrote may write its first draft and pointer.
    expect(m.mayWriteDraft(false, KEY)).toBe(true);
    // When another session runs elsewhere the old one does not write either.
    store.setItem(POINTER, JSON.stringify({ ...pointer, key: OTHER }));
    expect(m.mayWriteDraft(true, KEY)).toBe(false);
  });
});

describe('saveSessionDraft: "already wrote" follows the outcome of the pointer', () => {
  const pB = { ...pointer, key: OTHER, plannedSessionId: 'ps_wo18', scheduledDate: '2026-11-18' };

  it('Gedaan on training B while A is running: B keeps its draft at every turn, also after a refused pointer', async () => {
    store.setItem(POINTER, JSON.stringify(pointer));
    store.setItem(KEY, JSON.stringify(draft()));
    const m = await fresh();
    let wrote = false;
    wrote = m.saveSessionDraft(pB, { v: 1, n: 1 }, wrote);
    expect(wrote).toBe(false);
    expect(JSON.parse(store.getItem(OTHER)!).n).toBe(1);
    wrote = m.saveSessionDraft(pB, { v: 1, n: 2 }, wrote);
    expect(JSON.parse(store.getItem(OTHER)!).n).toBe(2);
    // A stays the running session.
    expect(m.readPointer()?.key).toBe(KEY);
  });

  it('a session that got the pointer does not write back anymore after Verwijderen elsewhere', async () => {
    const m = await fresh();
    let wrote = m.saveSessionDraft(pointer, { v: 1, n: 1 }, false);
    expect(wrote).toBe(true);
    m.discardSession(pointer);
    wrote = m.saveSessionDraft(pointer, { v: 1, n: 2 }, wrote);
    expect(store.getItem(KEY)).toBeNull();
    expect(store.getItem(POINTER)).toBeNull();
    expect(wrote).toBe(true);
  });
});

describe('sessionStillThere and the sheet that opens by itself', () => {
  it('knows whether this session is still there (same key and start)', async () => {
    store.setItem(POINTER, JSON.stringify(pointer));
    store.setItem(KEY, JSON.stringify(draft()));
    const m = await fresh();
    expect(m.sessionStillThere(KEY, start)).toBe(true);
    expect(m.sessionStillThere(KEY, start + 1)).toBe(false);
    m.discardSession(pointer);
    expect(m.sessionStillThere(KEY, start)).toBe(false);
  });

  it('once per draft: a following night (another last action) counts again', async () => {
    const m = await fresh();
    const s = { pointer, startedAt: start };
    const k1 = m.promptKey(s, start + 1);
    expect(m.wasPrompted(k1)).toBe(false);
    m.markPrompted(k1);
    expect(m.wasPrompted(k1)).toBe(true);
    expect(m.wasPrompted(m.promptKey(s, start + 2))).toBe(false);
  });
});

describe('calibration set in another draft', () => {
  it('another running training with a calibration set blocks a second; your own training, without a calibration set or broken, does not', async () => {
    const m = await fresh();
    expect(m.otherDraftHasCalibration(OTHER)).toBe(false);
    store.setItem(POINTER, JSON.stringify(pointer));
    store.setItem(KEY, JSON.stringify(draft()));
    expect(m.otherDraftHasCalibration(OTHER)).toBe(false);
    store.setItem(KEY, JSON.stringify(draft({ exercises: [{ slot: 'a', rows: [row('r1', true), row('a:aijk', false)] }] })));
    expect(m.otherDraftHasCalibration(OTHER)).toBe(true);
    expect(m.otherDraftHasCalibration(KEY)).toBe(false);
    store.setItem(KEY, '{kapot');
    expect(m.otherDraftHasCalibration(OTHER)).toBe(false);
  });
});

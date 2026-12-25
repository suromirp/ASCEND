import { describe, expect, it } from 'vitest';
// oxlint-disable-next-line import/no-duplicates -- flip.ts is read as text too
import { applyOverride, flipDeltas, flipDuration, flipStyle, isArmed, waitForClear, FLIP_WAIT_MS, FLIP_ARM_MS, FLIP_MAX_MS, FLIP_MIN_MS, type Rect } from './flip';
import flipSource from './flip.ts?raw';

const rect = (top: number, left = 0): Rect => ({ left, top, width: 358, height: 64 });
const map = (entries: [string, Rect][]) => new Map(entries);

describe('flipDeltas', () => {
  it('gives a row that shifts a day the difference, old place minus new place', () => {
    const d = flipDeltas(map([['a', rect(300)]]), map([['a', rect(100)]]));
    expect(d.get('a')).toEqual({ dx: 0, dy: 200 });
  });

  it('gives a row that does not move nothing', () => {
    expect(flipDeltas(map([['a', rect(300)]]), map([['a', rect(300)]])).size).toBe(0);
  });

  it('gives a new or vanished row nothing', () => {
    const d = flipDeltas(map([['a', rect(0)], ['gone', rect(64)]]), map([['a', rect(0)], ['new', rect(128)]]));
    expect(d.size).toBe(0);
  });

  it('lets two rows that swap places both move', () => {
    const d = flipDeltas(map([['a', rect(0)], ['b', rect(64)]]), map([['a', rect(64)], ['b', rect(0)]]));
    expect(d.get('a')).toEqual({ dx: 0, dy: -64 });
    expect(d.get('b')).toEqual({ dx: 0, dy: 64 });
  });

  it('counts only from 4 px', () => {
    expect(flipDeltas(map([['a', rect(100)]]), map([['a', rect(103)]])).size).toBe(0);
    expect(flipDeltas(map([['a', rect(100)]]), map([['a', rect(104)]])).size).toBe(1);
    expect(flipDeltas(map([['a', rect(100)]]), map([['a', rect(102)]]), 2).size).toBe(1);
  });

  it('does not count the scroll of the page: the same rectangle in page space is no shift', () => {
    // The row is at page height 800, also when the page has scrolled 300 further.
    const viewportBefore = 800 - 0;
    const viewportAfter = 800 - 300;
    const before = map([['a', rect(viewportBefore + 0)]]);
    const after = map([['a', rect(viewportAfter + 300)]]);
    expect(flipDeltas(before, after).size).toBe(0);
  });
});

describe('flipDuration', () => {
  it('starts at 220 ms and stops at 400 ms', () => {
    expect(flipDuration(0)).toBe(FLIP_MIN_MS);
    expect(flipDuration(1)).toBeGreaterThanOrEqual(FLIP_MIN_MS);
    expect(flipDuration(5000)).toBe(FLIP_MAX_MS);
    expect(flipDuration(Number.NaN)).toBe(FLIP_MIN_MS);
  });

  it('only rises', () => {
    let last = 0;
    for (let d = 0; d <= 1000; d += 25) {
      const ms = flipDuration(d);
      expect(ms).toBeGreaterThanOrEqual(last);
      last = ms;
    }
  });

  it('counts a distance up and down the same', () => {
    expect(flipDuration(-300)).toBe(flipDuration(300));
  });
});

describe('applyOverride', () => {
  it('sets the starting point of an id to the place of the floating row', () => {
    const before = map([['a', rect(300)], ['b', rect(364)]]);
    const next = applyOverride(before, 'a', 520);
    expect(next.get('a')?.top).toBe(520);
    expect(next.get('b')?.top).toBe(364);
    expect(before.get('a')?.top).toBe(300);
  });

  it('leaves the map untouched for an unknown id', () => {
    const before = map([['a', rect(300)]]);
    expect(applyOverride(before, 'x', 10)).toBe(before);
  });

  it('gives with the override the difference from the finger', () => {
    const before = applyOverride(map([['a', rect(300)]]), 'a', 520);
    expect(flipDeltas(before, map([['a', rect(100)]])).get('a')).toEqual({ dx: 0, dy: 420 });
  });
});

describe('flipStyle', () => {
  it('slides in Normaal, fades in Rustig and does nothing in Uit', () => {
    expect(flipStyle('full')).toBe('slide');
    expect(flipStyle('calm')).toBe('fade');
    expect(flipStyle('off')).toBe('none');
  });
});

describe('isArmed', () => {
  it('holds for one second and no longer', () => {
    expect(isArmed(null, 100)).toBe(false);
    expect(isArmed(1000, 1000 + FLIP_ARM_MS)).toBe(true);
    expect(isArmed(1000, 1000 + FLIP_ARM_MS + 1)).toBe(false);
  });
});

describe('waitForClear', () => {
  function clock() {
    let t = 0;
    const queue: { at: number; fn: () => void }[] = [];
    return {
      now: () => t,
      later: (fn: () => void, ms: number) => { queue.push({ at: t + ms, fn }); },
      run: (until: number) => {
        while (queue.length > 0) {
          queue.sort((a, b) => a.at - b.at);
          const next = queue[0];
          if (next.at > until) break;
          queue.shift();
          t = next.at;
          next.fn();
        }
        t = until;
      },
    };
  }

  it('plays as soon as the sheet is gone', () => {
    const c = clock();
    let busy = true;
    const calls: string[] = [];
    waitForClear({ busy: () => busy, play: () => calls.push('play'), giveUp: () => calls.push('giveUp'), current: () => true, now: c.now, later: c.later });
    c.run(100);
    busy = false;
    c.run(200);
    expect(calls).toEqual(['play']);
  });

  it('gives up after the limit', () => {
    const c = clock();
    const calls: string[] = [];
    waitForClear({ busy: () => true, play: () => calls.push('play'), giveUp: () => calls.push('giveUp'), current: () => true, now: c.now, later: c.later });
    c.run(FLIP_WAIT_MS + 200);
    expect(calls).toEqual(['giveUp']);
  });

  it('an old round does nothing anymore once a new one has started', () => {
    const c = clock();
    let round = 1;
    let busy = true;
    const calls: string[] = [];
    const mine = round;
    waitForClear({ busy: () => busy, play: () => calls.push('oud'), giveUp: () => calls.push('oud-op'), current: () => mine === round, now: c.now, later: c.later });
    c.run(80);
    round = 2;
    busy = false;
    c.run(FLIP_WAIT_MS + 200);
    expect(calls).toEqual([]);
  });
});

describe('teksten', () => {
  it('contain no dashes', () => {
    expect(flipSource).not.toMatch(/[–—]/);
  });
});

import { describe, expect, it } from 'vitest';
import { LAYER_MARK, createBackLayers, layerIdOf, type HistoryHost, type PopEvent } from './backLayers';

// A made-up browser history: pushState cuts off what lay ahead, back() is asynchronous (settle() carries it out) and
// popstate passes the listeners in order and respects stopImmediatePropagation.
class FakeBrowser {
  entries: Record<string, unknown>[] = [{ idx: 0, key: 'k0', url: '/a' }];
  index = 0;
  private traversals: number[] = [];
  private listeners: ((e: PopEvent) => void)[] = [];
  private timers: { fn: () => void; handle: number }[] = [];
  private timerSeq = 0;
  routerEvents: Record<string, unknown>[] = [];
  backCalls = 0;

  get state() {
    return this.entries[this.index];
  }

  host: HistoryHost = {
    getState: () => this.state,
    pushState: (state) => this.push(state as Record<string, unknown>),
    back: () => {
      this.backCalls++;
      this.traversals.push(-1);
    },
    onPop: (handler) => {
      this.listeners.push(handler);
      return () => {
        this.listeners = this.listeners.filter((l) => l !== handler);
      };
    },
    setTimer: (fn) => {
      const handle = ++this.timerSeq;
      this.timers.push({ fn, handle });
      return handle;
    },
    clearTimer: (handle) => {
      this.timers = this.timers.filter((t) => t.handle !== handle);
    },
    now: () => 1_000_000,
  };

  push(state: Record<string, unknown>) {
    this.entries.splice(this.index + 1);
    this.entries.push(state);
    this.index++;
  }

  // The router: a real navigation to another page, without a mark.
  routerPush(url: string) {
    this.push({ idx: (this.state.idx as number) + 1, key: `k${this.entries.length}`, url });
  }

  // The router listens after the layers and sees only what they let through.
  attachRouter() {
    this.listeners.push(() => this.routerEvents.push(this.state));
  }

  // The back button of the device.
  pressBack() {
    this.traversals.push(-1);
    this.settle();
  }

  traverse(delta: number) {
    this.traversals.push(delta);
    this.settle();
  }

  settle() {
    while (this.traversals.length > 0) {
      const delta = this.traversals.shift()!;
      const next = Math.min(Math.max(this.index + delta, 0), this.entries.length - 1);
      if (next === this.index) continue;
      this.index = next;
      let stopped = false;
      const event: PopEvent = { stopImmediatePropagation: () => { stopped = true; } };
      for (const listener of [...this.listeners]) {
        if (stopped) break;
        listener(event);
      }
    }
  }

  fireTimers() {
    const due = this.timers;
    this.timers = [];
    for (const t of due) t.fn();
  }
}

function setup() {
  const browser = new FakeBrowser();
  const layers = createBackLayers(browser.host);
  browser.attachRouter();
  return { browser, layers };
}

function layer() {
  const log = { closed: 0, allow: true };
  return {
    log,
    layer: { close: () => { log.closed++; }, canClose: () => log.allow },
  };
}

describe('opening a layer', () => {
  it('adds one step with the same page and a marker', () => {
    const { browser, layers } = setup();
    layers.open(layer().layer);
    expect(browser.entries).toHaveLength(2);
    expect(layerIdOf(browser.state)).toBeGreaterThan(0);
    // The state of the router (idx, key, url) stays, only the mark is added.
    expect(browser.state).toMatchObject({ idx: 0, key: 'k0', url: '/a', [LAYER_MARK]: layerIdOf(browser.state) });
    expect(layerIdOf(browser.entries[0])).toBe(0);
  });

  it('the back button closes the layer and the router notices nothing', () => {
    const { browser, layers } = setup();
    const a = layer();
    layers.open(a.layer);
    browser.pressBack();
    expect(a.log.closed).toBe(1);
    expect(browser.index).toBe(0);
    expect(browser.routerEvents).toHaveLength(0);
    expect(layers.openCount()).toBe(0);
  });

  it('a second time back is just back for the router', () => {
    const { browser, layers } = setup();
    browser.routerPush('/b');
    layers.open(layer().layer);
    browser.pressBack();
    expect(browser.routerEvents).toHaveLength(0);
    browser.pressBack();
    expect(browser.routerEvents).toHaveLength(1);
    expect(browser.state).toMatchObject({ url: '/a' });
  });
});

describe('closing yourself', () => {
  it('removes the step again without the layer closing once more', () => {
    const { browser, layers } = setup();
    const a = layer();
    const release = layers.open(a.layer);
    release();
    browser.settle();
    expect(browser.index).toBe(0);
    // The step above still lies ahead.
    expect(browser.entries).toHaveLength(2);
    expect(a.log.closed).toBe(0);
    expect(browser.routerEvents).toHaveLength(0);
    expect(browser.backCalls).toBe(1);
  });

  it('closing or unregistering a second time does nothing extra', () => {
    const { browser, layers } = setup();
    const release = layers.open(layer().layer);
    release();
    release();
    browser.settle();
    expect(browser.backCalls).toBe(1);
  });

  it('after the back button unregistering does nothing anymore (no double back)', () => {
    const { browser, layers } = setup();
    const release = layers.open(layer().layer);
    browser.pressBack();
    release();
    browser.settle();
    expect(browser.backCalls).toBe(0);
    expect(browser.index).toBe(0);
  });
});

describe('layers on layers', () => {
  it('the back button closes the top one first', () => {
    const { browser, layers } = setup();
    const a = layer();
    const b = layer();
    layers.open(a.layer);
    layers.open(b.layer);
    expect(browser.entries).toHaveLength(3);
    browser.pressBack();
    expect([a.log.closed, b.log.closed]).toEqual([0, 1]);
    browser.pressBack();
    expect([a.log.closed, b.log.closed]).toEqual([1, 1]);
    expect(browser.index).toBe(0);
    expect(browser.routerEvents).toHaveLength(0);
  });

  it('closing the top one yourself and then back closes the bottom one', () => {
    const { browser, layers } = setup();
    const a = layer();
    const b = layer();
    layers.open(a.layer);
    const releaseB = layers.open(b.layer);
    releaseB();
    browser.settle();
    expect(browser.index).toBe(1);
    browser.pressBack();
    expect(a.log.closed).toBe(1);
    expect(b.log.closed).toBe(0);
    expect(browser.index).toBe(0);
  });

  it('closing the bottom one yourself leaves the top one; back then cleans up everything', () => {
    const { browser, layers } = setup();
    const a = layer();
    const b = layer();
    const releaseA = layers.open(a.layer);
    layers.open(b.layer);
    releaseA();
    browser.settle();
    // The step of A lies below that of B and stays.
    expect(browser.index).toBe(2);
    browser.pressBack();
    expect(b.log.closed).toBe(1);
    // The leftover step of A is skipped, so this lands on the page.
    expect(browser.index).toBe(0);
    expect(browser.routerEvents).toHaveLength(1);
    expect(browser.state).toMatchObject({ key: 'k0' });
  });

  it('two steps back at once closes both, the top one first', () => {
    const { browser, layers } = setup();
    const order: string[] = [];
    layers.open({ close: () => order.push('a') });
    layers.open({ close: () => order.push('b') });
    browser.traverse(-2);
    expect(order).toEqual(['b', 'a']);
    expect(browser.index).toBe(0);
  });
});

describe('a layer that may not close', () => {
  it('stays open and gets its step back', () => {
    const { browser, layers } = setup();
    const a = layer();
    a.log.allow = false;
    layers.open(a.layer);
    browser.pressBack();
    expect(a.log.closed).toBe(0);
    expect(browser.index).toBe(1);
    expect(layerIdOf(browser.state)).toBeGreaterThan(0);
    expect(browser.routerEvents).toHaveLength(0);
    a.log.allow = true;
    browser.pressBack();
    expect(a.log.closed).toBe(1);
    expect(browser.index).toBe(0);
  });

  it('a top layer that refuses also keeps the layer under it open', () => {
    const { browser, layers } = setup();
    const a = layer();
    const b = layer();
    b.log.allow = false;
    layers.open(a.layer);
    layers.open(b.layer);
    browser.traverse(-2);
    expect([a.log.closed, b.log.closed]).toEqual([0, 0]);
    expect(browser.index).toBe(2);
  });
});

describe('layers navigated away from', () => {
  it('a step without a layer is skipped on back', () => {
    const { browser, layers } = setup();
    const release = layers.open(layer().layer);
    // A button in the sheet navigates away and the sheet disappears with the page.
    browser.routerPush('/b');
    release();
    browser.settle();
    expect(browser.backCalls).toBe(0);
    expect(browser.entries).toHaveLength(3);
    browser.pressBack();
    // Over the stale step to the page from before the sheet.
    expect(browser.index).toBe(0);
    expect(browser.state).toMatchObject({ url: '/a' });
    // The router hears only the final step, not the stop in between.
    expect(browser.routerEvents).toHaveLength(1);
    expect(layerIdOf(browser.routerEvents[0])).toBe(0);
  });
});

describe('the queue', () => {
  it('closing and opening a new sheet right away (React StrictMode) leaves one step', () => {
    const { browser, layers } = setup();
    const first = layer();
    const release = layers.open(first.layer);
    release();
    const second = layer();
    layers.open(second.layer);
    // The back() of the first sheet is still on its way and the second one waits for it.
    expect(browser.entries).toHaveLength(2);
    browser.settle();
    expect(browser.index).toBe(1);
    expect(browser.entries).toHaveLength(2);
    expect(layerIdOf(browser.state)).toBeGreaterThan(0);
    browser.pressBack();
    expect(second.log.closed).toBe(1);
    expect(first.log.closed).toBe(0);
    expect(browser.index).toBe(0);
  });

  it('a back() that never answers does not block the queue', () => {
    const { browser, layers } = setup();
    const release = layers.open(layer().layer);
    release();
    layers.open(layer().layer);
    expect(browser.entries).toHaveLength(2);
    // No settle(), so the popstate never comes: the queue goes on after the waiting time.
    browser.fireTimers();
    expect(browser.index).toBe(browser.entries.length - 1);
    expect(browser.entries.length).toBeGreaterThanOrEqual(2);
  });

  it('a layer that is gone before its step was added puts no step down anymore', () => {
    const { browser, layers } = setup();
    const first = layer();
    const releaseFirst = layers.open(first.layer);
    releaseFirst();
    const second = layer();
    // Waits for the back().
    const releaseSecond = layers.open(second.layer);
    releaseSecond();
    browser.settle();
    expect(browser.index).toBe(0);
    expect(browser.entries).toHaveLength(2);
  });
});

describe('a reload on an opened sheet', () => {
  it('cleans up the step left behind', () => {
    const browser = new FakeBrowser();
    browser.push({ idx: 0, key: 'k0', url: '/a', [LAYER_MARK]: 5 });
    createBackLayers(browser.host);
    browser.attachRouter();
    expect(browser.backCalls).toBe(1);
    browser.settle();
    expect(browser.index).toBe(0);
    expect(browser.routerEvents).toHaveLength(0);
  });
});

describe('back past the page of the layer', () => {
  it('two steps back from a sheet on another page: the sheet closes and the router hears the new page', () => {
    const { browser, layers } = setup();
    browser.routerPush('/b');
    const a = layer();
    layers.open(a.layer);
    // A long press on back or the history list: straight to /a.
    browser.traverse(-2);
    expect(a.log.closed).toBe(1);
    expect(browser.state).toMatchObject({ url: '/a' });
    expect(browser.routerEvents).toHaveLength(1);
    expect(browser.routerEvents[0]).toMatchObject({ url: '/a' });
  });

  it('without router state (key or idx) it stays as it was: the layer closes, the router hears nothing', () => {
    const browser = new FakeBrowser();
    browser.entries = [{ url: '/a' }];
    const layers = createBackLayers(browser.host);
    browser.attachRouter();
    const a = layer();
    layers.open(a.layer);
    browser.pressBack();
    expect(a.log.closed).toBe(1);
    expect(browser.routerEvents).toHaveLength(0);
  });
});

// The back button first closes what lies over the page. Every sheet, dialog or screen ("layer") adds one history step
// with the same URL and a mark in the state; back removes that step and closes the layer. The router must not see a
// pop that only closes a layer. The React hook is in useBackToClose.ts.

import { layerOpened } from './openLayers';

export const LAYER_MARK = 'ascendLayer';

export interface BackLayer {
  /** Closes the layer with its own animation. It must not call history.back(). */
  close: () => void;
  /** No means that the layer stays open on the back button. */
  canClose?: () => boolean;
}

export interface PopEvent {
  stopImmediatePropagation: () => void;
}

/** What this module needs from the browser: window in the app, a made-up history in the tests. */
export interface HistoryHost {
  getState: () => unknown;
  /** Adds a step with the same URL and this state. */
  pushState: (state: unknown) => void;
  back: () => void;
  onPop: (handler: (e: PopEvent) => void) => () => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  now: () => number;
}

interface Entry {
  id: number;
  layer: BackLayer;
  /** Whether a step with this id is in the history now. */
  pushed: boolean;
  /** The router step (key or idx) the layer was opened on. */
  routerKey?: string;
}

// How long to wait for the popstate of our own back(): a back() without effect must not block the queue.
const BACK_TIMEOUT_MS = 400;

export function layerIdOf(state: unknown): number {
  if (typeof state !== 'object' || state === null) return 0;
  const mark = (state as Record<string, unknown>)[LAYER_MARK];
  return typeof mark === 'number' && Number.isFinite(mark) ? mark : 0;
}

// react-router puts key and idx in history.state.
function routerKeyOf(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null) return undefined;
  const { key, idx } = state as Record<string, unknown>;
  if (typeof key === 'string') return `key:${key}`;
  if (typeof idx === 'number') return `idx:${idx}`;
  return undefined;
}

export function createBackLayers(host: HistoryHost) {
  // Ids rise within a session and start above those of earlier sessions, so a step from before a reload is never
  // taken for a layer of now.
  let counter = 0;
  const idBase = Math.floor(host.now()) * 1000;
  const live: Entry[] = [];
  const queue: (() => void)[] = [];
  let waiting = false;
  // Whether the pop we wait for is ours alone. A skip over a stale step ends on another page, and the router has to
  // hear that one.
  let waitingIsOurs = false;
  // The router step our own back() should land on.
  let waitingKey: string | undefined;
  let waitTimer: unknown;

  function run() {
    while (!waiting) {
      const op = queue.shift();
      if (!op) return;
      op();
    }
  }

  function startBack(ours: boolean) {
    waiting = true;
    waitingIsOurs = ours;
    waitingKey = routerKeyOf(host.getState());
    waitTimer = host.setTimer(() => {
      waiting = false;
      run();
    }, BACK_TIMEOUT_MS);
    host.back();
  }

  function stateWithMark(id: number): unknown {
    const current = host.getState();
    const base = typeof current === 'object' && current !== null ? (current as Record<string, unknown>) : {};
    return { ...base, [LAYER_MARK]: id };
  }

  function pushEntry(entry: Entry) {
    if (!live.includes(entry)) return;
    entry.routerKey = routerKeyOf(host.getState());
    host.pushState(stateWithMark(entry.id));
    entry.pushed = true;
  }

  function dropEntry(entry: Entry) {
    // Only when our step is on top. After a navigation it stays, and going back skips it.
    if (layerIdOf(host.getState()) === entry.id) startBack(true);
    entry.pushed = false;
  }

  function onPop(e: PopEvent) {
    const expected = waiting && waitingIsOurs;
    if (waiting) {
      waiting = false;
      host.clearTimer(waitTimer);
    }
    const landedOn = layerIdOf(host.getState());
    const landedKey = routerKeyOf(host.getState());
    // Ours alone only when we are still on the router step we expected.
    let handled = expected && landedKey === waitingKey;

    const above = live.filter((l) => l.pushed && l.id > landedOn);
    if (above.length > 0) {
      // The router hears it only when you land on another router step than the one the layers were opened on.
      if (above.every((l) => l.routerKey === landedKey)) handled = true;
      const remaining = [...above];
      while (remaining.length > 0) {
        const top = remaining[remaining.length - 1];
        if (top.layer.canClose && !top.layer.canClose()) break;
        remaining.pop();
        top.pushed = false;
        live.splice(live.indexOf(top), 1);
        top.layer.close();
      }
      // What may not close gets its step back, and so does everything below it.
      for (const entry of remaining) {
        host.pushState(stateWithMark(entry.id));
        entry.pushed = true;
      }
    }

    // A step without a layer: go back one more.
    const stale = landedOn !== 0 && !live.some((l) => l.pushed && l.id === landedOn);
    if (stale) {
      handled = true;
      startBack(false);
    }

    if (handled) e.stopImmediatePropagation();
    run();
  }

  const stopListening = host.onPop(onPop);

  // A reload on an open sheet leaves its step behind; without this the first press on back would do nothing.
  if (layerIdOf(host.getState()) !== 0) startBack(true);

  return {
    // Registers a layer and returns the function that takes it off again.
    open(layer: BackLayer): () => void {
      const entry: Entry = { id: idBase + ++counter, layer, pushed: false };
      live.push(entry);
      queue.push(() => pushEntry(entry));
      run();
      return () => {
        const i = live.indexOf(entry);
        if (i >= 0) live.splice(i, 1);
        if (entry.pushed) {
          queue.push(() => dropEntry(entry));
          run();
        }
      };
    },
    // For the tests and for cleaning up.
    openCount: () => live.length,
    dispose: () => {
      stopListening();
      if (waitTimer !== undefined) host.clearTimer(waitTimer);
    },
  };
}

export type BackLayers = ReturnType<typeof createBackLayers>;

function windowHost(win: Window): HistoryHost {
  return {
    getState: () => win.history.state,
    pushState: (state) => win.history.pushState(state, ''),
    back: () => win.history.back(),
    // In the capture phase and before the router, so the router does not see what is handled here.
    onPop: (handler) => {
      const listener = (e: Event) => handler(e);
      win.addEventListener('popstate', listener, true);
      return () => win.removeEventListener('popstate', listener, true);
    },
    setTimer: (fn, ms) => win.setTimeout(fn, ms),
    clearTimer: (handle) => win.clearTimeout(handle as number),
    now: () => Date.now(),
  };
}

let shared: BackLayers | null = null;

/** Call this once at the start, before the router adds its own listener. */
export function installBackLayers(): BackLayers | null {
  if (shared) return shared;
  if (typeof window === 'undefined' || !window.history) return null;
  shared = createBackLayers(windowHost(window));
  return shared;
}

export function openBackLayer(layer: BackLayer): () => void {
  const layers = installBackLayers();
  const release = layerOpened();
  const close = layers ? layers.open(layer) : () => undefined;
  return () => {
    close();
    release();
  };
}

// The route planner behind one shape (RouteFn), with two public sources without a key or an account: BRouter first, and
// Valhalla of FOSSGIS when that does not answer. A source never throws: the outcome is a line or a reason. Only points
// go out, never a name.

import type { RouteAnswer, RouteFailure, RouteFn } from '../models/route';

export const ROUTE_TIMEOUT_MS = 12_000;

export const isOffline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

export interface HttpAnswer {
  status: number;
  text: string;
}

/** The time limit holds until the whole text is in. */
export async function requestText(url: string, timeoutMs: number, doFetch: typeof fetch, init: RequestInit = {}): Promise<HttpAnswer | RouteFailure> {
  if (isOffline()) return 'offline';
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const response = await doFetch(url, { ...init, signal: controller.signal });
    return { status: response.status, text: await response.text() };
  } catch {
    if (timedOut) return 'timeout';
    return isOffline() ? 'offline' : 'error';
  } finally {
    clearTimeout(timer);
  }
}

/** Too many requests, shut out for a while, or a fault at the service itself: the same question can go well later. */
export const refusal = (status: number, crowded = false): { ok: false; reason: 'busy' | 'none'; shut?: true } =>
  status === 403 || status === 429 ? { ok: false, reason: 'busy', shut: true } : { ok: false, reason: crowded || status >= 500 ? 'busy' : 'none' };

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// The services are run by volunteers and ask for at most one request per second.
const ROUTE_GAP_MS = 1_000;

// Lets jobs through one at a time, with `gapMs` between two starts. When `skip` gives a value at its turn, the job does
// not run and that value is the outcome.
export type Gate = <T>(job: () => Promise<T>, skip?: () => T | undefined) => Promise<T>;

export function createGate(gapMs = ROUTE_GAP_MS): Gate {
  let queue: Promise<unknown> = Promise.resolve();
  let lastStart = 0;
  return (job, skip) => {
    const next = queue.then(async () => {
      const skipped = skip?.();
      if (skipped !== undefined) return skipped;
      const wait = lastStart + gapMs - Date.now();
      if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
        // The panel can have closed during the wait: then the request still does not go out.
        const late = skip?.();
        if (late !== undefined) return late;
      }
      lastStart = Date.now();
      return job();
    });
    queue = next.catch(() => undefined);
    return next;
  };
}

// One gate for the whole app: two searches never ask at the same time either.
export const routeGate: Gate = createGate();

/**
 * The sources in order. When one does not answer, the same question goes to the next, and later questions skip the
 * silent one. Without a network, and at a point without a path (the same map at every source), it does not ask further.
 * `stopped`: after the time limit or after closing no request goes out any more.
 */
export function routeWithFallback(sources: RouteFn[], gate: Gate = routeGate, stopped: () => boolean = () => false): RouteFn {
  let from = 0;
  const halted = (): RouteAnswer | undefined => (stopped() ? { ok: false, reason: 'timeout' } : undefined);
  return async (waypoints, options) => {
    let last: RouteAnswer = { ok: false, reason: 'error' };
    for (let i = from; i < sources.length; i++) {
      last = await gate(() => sources[i](waypoints, options), halted);
      if (last.ok || last.reason === 'offline' || last.reason === 'unmapped' || stopped()) return last;
      if (i + 1 < sources.length) from = i + 1;
    }
    return last;
  };
}

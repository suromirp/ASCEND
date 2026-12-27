// The pure direction of route searches: a memory of successful answers per key, the last
// failure, and the adjustment still searching (`pending`). Rules: never search again for a known
// answer, failed ones included (retry is a tap); only successful answers are remembered; an
// answer for an old key is ignored; an adjustment for another start point lapses silently.

import type { RouteStyle } from '../../models/route';
import type { RoutePlans } from './planner/planInput';
import { NO_ADJUST, adjustKey, settleAdjust, type AdjustAction, type LoopAdjust } from './routeAdjust';
import { settleStep, type AdjustedFrom } from './loopStep';
import { takeBetter } from './earlyLoop';

export type SearchAnswer = { kind: 'plans'; plans: RoutePlans } | { kind: 'offline' } | { kind: 'timeout' };

// Successful answers kept: the current loop and a few adjustments back.
export const MEMORY_SIZE = 4;

interface PendingAdjust {
  base: string;
  attempt: number;
  keyBase: string;
  // The key of the adjusted search.
  key: string;
  prev: LoopAdjust;
  style: RouteStyle | undefined;
  action: AdjustAction;
  from?: AdjustedFrom;
}

export interface SearchState {
  memory: { key: string; plans: RoutePlans }[];
  failure?: { key: string; kind: 'offline' | 'timeout' };
  adjust: { base: string; adjust: LoopAdjust };
  pending?: PendingAdjust;
  // The line shown when adjusting failed, and the key it belongs to.
  failLine: string;
  failKey?: string;
}

export const INITIAL_SEARCH_STATE: SearchState = { memory: [], adjust: { base: '', adjust: NO_ADJUST }, failLine: '' };

// A search key: start point, training and attempt (`keyBase`) plus the adjustment.
export const searchKey = (keyBase: string, adjust: LoopAdjust): string => `${keyBase}|${adjustKey(adjust)}`;

export const currentAdjust = (s: SearchState, base: string): LoopAdjust => (s.adjust.base === base ? s.adjust.adjust : NO_ADJUST);

export function answerFor(s: SearchState, key: string): SearchAnswer | 'busy' {
  const hit = s.memory.find((m) => m.key === key);
  if (hit) return { kind: 'plans', plans: hit.plans };
  if (s.failure?.key === key) return { kind: s.failure.kind };
  return 'busy';
}

export const needsSearch = (s: SearchState, key: string): boolean => answerFor(s, key) === 'busy';

// The training's own answer is never evicted, or going back after some adjustments searches
// again.
const isBase = (key: string) => key.endsWith(`|${adjustKey(NO_ADJUST)}`);
function remember(s: SearchState, key: string, plans: RoutePlans): SearchState['memory'] {
  const list = [{ key, plans }, ...s.memory.filter((m) => m.key !== key)];
  const base = list.filter((m) => isBase(m.key));
  const rest = list.filter((m) => !isBase(m.key)).slice(0, Math.max(0, MEMORY_SIZE - base.length));
  return list.filter((m) => base.includes(m) || rest.includes(m));
}

// The failure line, only for its own key.
export const failLineFor = (s: SearchState, key: string): string => (s.failKey === key ? s.failLine : '');

export type SearchEvent =
  // An answer from findRoutes; `currentKey` is the key that applies now.
  | { type: 'answer'; key: string; answer: SearchAnswer; currentKey: string }
  // A new adjustment with its key.
  | { type: 'adjust'; base: string; attempt: number; keyBase: string; next: LoopAdjust; action: AdjustAction; style: RouteStyle | undefined; from?: AdjustedFrom }
  // You took the loop that fits better than the one on the screen (engine/route/earlyLoop.ts).
  | { type: 'take'; key: string }
  // The other way round: no search.
  | { type: 'reverse'; base: string; style: RouteStyle }
  | { type: 'reset'; base: string }
  | { type: 'failLine'; line: string; key: string }
  // Start point or attempt differ from the pending adjustment's.
  | { type: 'drop' };

// A finished adjustment (answer in, or already in memory): keep it, or go back with the line.
function settle(s: SearchState, p: PendingAdjust, answer: SearchAnswer): SearchState {
  const outcome: { keep: true; plans?: RoutePlans; lead?: RouteStyle } | { keep: false; line: string } = p.from && p.action !== 'avoid' && answer.kind === 'plans' ? settleStep(p.action, p.from, answer.plans) : settleAdjust(p.action, p.style, answer);
  if (outcome.keep) return { ...s, pending: undefined, ...(outcome.lead ? { adjust: { base: s.adjust.base, adjust: { ...s.adjust.adjust, lead: { key: p.key, style: outcome.lead } } } } : {}), memory: answer.kind === 'plans' ? remember(s, p.key, outcome.plans ?? answer.plans) : s.memory };
  return { ...s, pending: undefined, adjust: { base: p.base, adjust: p.prev }, failLine: outcome.line, failKey: searchKey(p.keyBase, p.prev) };
}

export function searchReducer(s: SearchState, e: SearchEvent): SearchState {
  switch (e.type) {
    case 'answer': {
      // A late answer for an old key is ignored.
      if (e.key !== e.currentKey) return s;
      if (s.pending && s.pending.key === e.key) return settle(s, s.pending, e.answer);
      const rest = { ...s, pending: undefined };
      if (e.answer.kind === 'plans') return { ...rest, memory: remember(s, e.key, e.answer.plans), failure: s.failure?.key === e.key ? undefined : s.failure };
      return { ...rest, failure: { key: e.key, kind: e.answer.kind } };
    }
    case 'adjust': {
      const prev = currentAdjust(s, e.base);
      const key = searchKey(e.keyBase, e.next);
      // A second tap while the first searches: going back returns to what held before the first,
      // never to an unchecked adjustment.
      const prevChecked = s.pending && s.pending.base === e.base && s.pending.attempt === e.attempt ? s.pending.prev : prev;
      const pending: PendingAdjust = { base: e.base, attempt: e.attempt, keyBase: e.keyBase, key, prev: prevChecked, style: e.style, action: e.action, ...(e.from ? { from: e.from } : {}) };
      const next: SearchState = { ...s, adjust: { base: e.base, adjust: { ...e.next, lead: e.action === 'avoid' && e.style ? { key, style: e.style } : undefined } }, pending, failLine: '' };
      // Succeeded before: done without searching.
      const known = s.memory.find((m) => m.key === key);
      return known ? settle(next, pending, { kind: 'plans', plans: known.plans }) : next;
    }
    case 'take':
      return { ...s, memory: s.memory.map((m) => (m.key === e.key ? { key: m.key, plans: takeBetter(m.plans) } : m)) };
    case 'reverse': {
      const a = currentAdjust(s, e.base);
      const on = a.reversed.includes(e.style);
      return { ...s, failLine: '', adjust: { base: e.base, adjust: { ...a, reversed: on ? a.reversed.filter((x) => x !== e.style) : [...a.reversed, e.style] } } };
    }
    case 'reset':
      return { ...s, failLine: '', pending: undefined, adjust: { base: e.base, adjust: NO_ADJUST } };
    case 'failLine':
      return { ...s, failLine: e.line, failKey: e.key };
    case 'drop':
      // Silently back to what held before it, or an unchecked adjustment stays at that start
      // point.
      return s.pending ? { ...s, pending: undefined, failLine: '', failKey: undefined, adjust: { base: s.pending.base, adjust: s.pending.prev } } : s;
  }
}

// Does the pending adjustment still belong to this start point and attempt?
export const pendingStale = (s: SearchState, base: string, attempt: number): boolean => !!s.pending && (s.pending.base !== base || s.pending.attempt !== attempt);

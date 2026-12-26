// Two advices that want to change the same day or planned training exclude each other, so one per conflict stays. The
// other gets `blockedBy` and hangs under the winner (`waiting`); after an answer the planner calculates again. This
// is the safety net after computeAdvice, on the full list with the planner, the waves and the ladder. Nothing is
// stored.

import { withWaiting, type Advice } from './adviceShared';
import { firstSheetRank } from './adviceFirst';

export const WAITING_LINE = 'Een ander advies voor dezelfde dag wacht tot dit is beantwoord.';

// Every planned training (`s:`) and day (`d:`) of the proposal and its options, plus the trainings of a calmer
// re-entry and what it holds back from catching up. The whole week of a re-entry does not count: making it shorter
// and moving a training do not exclude each other.
export function touchedKeys(a: Advice): Set<string> {
  const keys = new Set<string>();
  const session = (id: string | undefined) => id && keys.add(`s:${id}`);
  const day = (date: string | undefined) => date && keys.add(`d:${date}`);
  for (const p of [a.proposal, ...(a.options ?? []).map((o) => o.proposal)]) {
    for (const c of p?.changes ?? []) {
      session(c.plannedSessionId);
      session(c.pairedWithSessionId);
      day(c.fromDate);
      day(c.toDate);
      day(c.newSessionDraft?.scheduledDate);
    }
  }
  if (a.reentryFirstDay) {
    session(a.reentryFirstDay.restId);
    session(a.reentryFirstDay.trainingId);
    day(a.reentryFirstDay.date);
    day(a.reentryFirstDay.trainingDate);
  }
  if (a.reentryCatchUp) {
    session(a.reentryCatchUp.sessionId);
    day(a.reentryCatchUp.toDate);
  }
  for (const e of a.reentryEasy ?? []) {
    session(e.sessionId);
    day(e.date);
  }
  for (const id of a.heldCatchUpIds ?? []) session(id);
  return keys;
}

// Negative: a goes before b.
function answerOrder(a: Advice, b: Advice): number {
  return firstSheetRank(a.ruleId) - firstSheetRank(b.ruleId) || b.priority - a.priority || a.id.localeCompare(b.id);
}

export function oneAnswerPerDay(advice: readonly Advice[]): Advice[] {
  const keysOf = new Map(advice.map((a) => [a, touchedKeys(a)]));
  const kept: Advice[] = [];
  const blocked = new Map<Advice, Advice>();
  for (const a of [...advice].sort(answerOrder)) {
    const mine = keysOf.get(a)!;
    const winner = mine.size === 0 ? undefined : kept.find((k) => [...keysOf.get(k)!].some((key) => mine.has(key)));
    if (winner) blocked.set(a, winner);
    else kept.push(a);
  }
  if (blocked.size === 0) return [...advice];
  return advice.filter((a) => !blocked.has(a)).map((a) => {
    const waiting = [...blocked].filter(([, w]) => w === a).map(([b]) => ({ ...b, blockedBy: a.id }));
    return waiting.length > 0 ? { ...a, waiting: [...(a.waiting ?? []), ...waiting] } : a;
  });
}

// For the proposal after a heavy sport (todaySportRest, `taken`): it is not in the combined list, so it has to wait
// for these.
export function adviceTouchedSessions(advice: readonly Advice[]): Set<string> {
  const ids = new Set<string>();
  for (const a of withWaiting(advice)) {
    for (const key of touchedKeys(a)) if (key.startsWith('s:')) ids.add(key.slice(2));
  }
  return ids;
}

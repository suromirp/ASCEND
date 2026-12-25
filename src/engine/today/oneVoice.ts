// Two rules can read the same log and contradict each other ("houd het rustig" next to "een nieuwe poging"), so each
// log (Advice.relatedLogId) keeps one advice. A rule outside VOICE_RANK gives way to one inside it. A new rule that
// names a log needs a place in VOICE_RANK.

import type { Advice } from './adviceShared';

// Most important first. Pain goes before everything. A test retry goes before rest after a hard training, because a
// test has its own rest and follow-up. "Twice light" is last: it changes nothing in the plan.
export const VOICE_RANK: readonly string[] = ['PAIN-SPOT', 'TEST-RETRY', 'HARD-THEN-SPACE', 'LIGHT-TWICE'];

const rankOf = (a: Advice) => {
  const i = VOICE_RANK.indexOf(a.ruleId);
  return i < 0 ? VOICE_RANK.length : i;
};

// Negative: a goes before b.
const compare = (a: Advice, b: Advice) => rankOf(a) - rankOf(b) || b.priority - a.priority || a.id.localeCompare(b.id);

export function oneVoicePerLog(advice: Advice[]): Advice[] {
  const best = new Map<string, Advice>();
  for (const a of advice) {
    if (!a.relatedLogId) continue;
    const held = best.get(a.relatedLogId);
    if (!held || compare(a, held) < 0) best.set(a.relatedLogId, a);
  }
  return advice.filter((a) => !a.relatedLogId || best.get(a.relatedLogId) === a);
}

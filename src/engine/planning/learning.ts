// Two small ways of learning from you. A kind of advice you declined twice in a row comes last and says so; it is
// never hidden. And your answer about your legs at the start of a hard run is held against the leg index of that
// morning, so that you can see how far to trust it.

import type { Advice } from '../today/adviceEngine';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { addDays, localDateOf } from '../../utils/dates';
import { FATIGUE_THRESHOLDS, legFatigueOn } from '../body/legFatigue';
import { hasRole } from './templateRoles';

export interface StoredResponse {
  response: 'accepted' | 'declined';
  at: string;
  ruleId?: string;
  /** Answered through the card of this advice, which asked it in the same question. */
  with?: string;
}

// Advice that keeps you safe (pain, the morning check, the spacing of heavy days) never moves down, however often you
// decline it. A new rule of that kind belongs in this list.
const ALWAYS_COUNTS = new Set(['INJURY-LEGS', 'MORNING-CHECK', 'HARD-THEN-SPACE', 'SAME-MUSCLE-SPACING']);
const LOOKBACK_DAYS = 42;

export function declinedRules(responses: Record<string, StoredResponse>, today: string): Set<string> {
  const since = addDays(today, -LOOKBACK_DAYS);
  const byRule = new Map<string, StoredResponse[]>();
  for (const r of Object.values(responses)) {
    if (!r.ruleId || localDateOf(r.at) < since) continue;
    byRule.set(r.ruleId, [...(byRule.get(r.ruleId) ?? []), r]);
  }
  const quiet = new Set<string>();
  for (const [rule, list] of byRule) {
    const last = [...list].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 2);
    if (last.length === 2 && last.every((r) => r.response === 'declined') && !ALWAYS_COUNTS.has(rule)) quiet.add(rule);
  }
  return quiet;
}

export const DECLINED_NOTE = 'Je zei de laatste twee keer nee op dit soort voorstel. Daarom staat het onderaan. Zeg je weer ja, dan telt dat net zo goed.';

export function learnFromDeclines(advice: Advice[], quiet: Set<string>): Advice[] {
  if (quiet.size === 0) return advice;
  return advice
    .map((a) => (quiet.has(a.ruleId) ? { ...a, priority: -1, why: `${a.why} ${DECLINED_NOTE}` } : a))
    .sort((a, b) => b.priority - a.priority);
}

export type LegsAtStart = 'fris' | 'normaal' | 'zwaar';

/** Trainings where fresh legs matter, which are the ones the planner checks the index for. */
export const asksLegs = (template: SessionTemplate) => hasRole(template, 'ask_legs');

export interface IndexCheck {
  date: string;
  name: string;
  index: number;
  legs: LegsAtStart;
  agrees: boolean;
  // The index said fresh and your legs were heavy: the risky way round.
  indexTooLow: boolean;
}

/**
 * The limits leave room for the uncertainty of the index: fresh legs agree up to the doubt line of a test, heavy
 * legs from above the fresh line, and normal legs anywhere below the level for hard training.
 */
export function indexChecks(logs: SessionLog[], templates: SessionTemplate[], bodyKg?: number): IndexCheck[] {
  const byId = new Map(templates.map((t) => [t.id, t]));
  return logs
    .filter((l) => l.legsAtStart)
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate))
    .map((l) => {
      // Without this log itself, as the index was that morning.
      const index = legFatigueOn(l.completedDate, { logs: logs.filter((o) => o.id !== l.id), plannedSessions: [], templates, today: l.completedDate, bodyKg }).index;
      const legs = l.legsAtStart!;
      const agrees = legs === 'fris' ? index <= FATIGUE_THRESHOLDS.test.doubt : legs === 'zwaar' ? index > FATIGUE_THRESHOLDS.test.fresh : index <= FATIGUE_THRESHOLDS.hard.fresh;
      return { date: l.completedDate, name: byId.get(l.templateId)?.name ?? 'Training', index, legs, agrees, indexTooLow: legs === 'zwaar' && index <= FATIGUE_THRESHOLDS.test.fresh };
    });
}

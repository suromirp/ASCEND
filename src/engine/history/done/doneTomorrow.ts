// What stands on the plan tomorrow and whether it can go on, from the leg index. Words only: it moves nothing.

import type { Program } from '../../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { coreText } from '../../../text/core';
import { doneText as text } from '../../../text/doneScreen';
import { addDays, weekdayLongNL } from '../../../utils/dates';
import { fatigueWord, legFatigueOn, type LegFatigueInputs } from '../../body/legFatigue';
import { hasSignificantPain } from '../../body/pain';
import { plannedMinutesOf } from '../../planning/substitutions';
import { isBodyweightTemplate, sportKind, type SportKind } from '../sportKind';
import { isPlainWalk } from '../sports';

export interface DoneTomorrow {
  title: string;
  sessions: { id: string; name: string; note: string; sport: SportKind; bodyweight: boolean }[];
  /** Absent after pain: then the note about the pain decides, and nothing here says that you can go on. */
  verdict?: { kind: 'go' | 'easy' | 'rest'; title: string; text: string };
}

export interface TomorrowInput {
  log: SessionLog;
  today: string;
  plannedSessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  program: Program | null | undefined;
  legs: LegFatigueInputs;
}

/** Only for a training of today. */
export function doneTomorrow({ log, today, plannedSessions, templates, program, legs }: TomorrowInput): DoneTomorrow | undefined {
  if (log.completedDate !== today) return undefined;
  const date = addDays(today, 1);
  const byId = new Map(templates.map((t) => [t.id, t]));
  const sessions = plannedSessions
    .filter((s) => s.scheduledDate === date && s.status !== 'skipped')
    .sort((a, b) => a.order - b.order)
    .flatMap((s) => {
      const t = byId.get(s.templateId);
      if (!t || (t.type === 'recovery' && !isPlainWalk(t))) return [];
      const note = t.type === 'strength' ? text.tomorrow.strength : coreText.minutes(plannedMinutesOf(s, t, program));
      return [{ id: s.id, name: t.name, note, sport: sportKind(t), bodyweight: isBodyweightTemplate(t) }];
    });
  const title = text.tomorrow.title(weekdayLongNL(date));
  const w = text.tomorrow;
  if (sessions.length === 0) return { title, sessions, verdict: { kind: 'rest', title: w.rest, text: w.restText } };
  if (hasSignificantPain(log)) return { title, sessions };
  const fresh = fatigueWord(legFatigueOn(date, legs).index).level === 0;
  return { title, sessions, verdict: fresh ? { kind: 'go', title: w.go, text: w.goText } : { kind: 'easy', title: w.easy, text: w.easyText } };
}

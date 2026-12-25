// The concern in Week after your choice on Vandaag. When you answered "Benen fris" and a training of today stays, Week
// says at that concern that you chose so. It is derived from the morning answer and never stored, and holds only for
// today. The planning does not change, and the proposal stays within reach as a text button.

import type { MorningCheckIn } from '../../models/checkIn';
import type { AppSettings } from '../../storage/core/database';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { WeekConcern } from './weekConcerns';
import type { AdviceInputs } from '../today/adviceEngine';
import { morningConsequence } from '../body/morningCard';
import { easeTargetOf } from '../body/legDayEase';

export type WeekAfterChoice = NonNullable<AppSettings['weekAfterChoice']>;
const WEEK_AFTER_CHOICE_ADVICE: WeekAfterChoice = 'mine';

/** Absent or unknown is the advice, because old backups do not have the field. */
export function resolveWeekAfterChoice(s: Pick<AppSettings, 'weekAfterChoice'> | undefined): WeekAfterChoice {
  return s?.weekAfterChoice === 'plain' ? 'plain' : WEEK_AFTER_CHOICE_ADVICE;
}

/** Whether "Benen fris" is your answer today. Soreness in only the upper body is no answer about the legs. */
export function freshLegsToday(checkIns: readonly MorningCheckIn[] | undefined, today: string): boolean {
  const entry = (checkIns ?? []).find((c) => c.date === today);
  return !!entry && entry.legs === 'fris' && !entry.allNormal && entry.soreWhere !== 'upper';
}

export interface KeptContext {
  today: string;
  checkIns: readonly MorningCheckIn[] | undefined;
  sessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  setting: WeekAfterChoice;
  // What Vandaag says (`morningConsequence`). Only 'blijft' counts: with a proposal or the card about your legs,
  // Vandaag does not say that the training stays.
  inputs: AdviceInputs;
  answeredAdviceIds: ReadonlySet<string>;
}

/**
 * Sets `kept` on the leg concerns that hold a training of today, when you chose today that your legs are fresh. The
 * original concern stays as the second line.
 */
export function markKept<T extends WeekConcern>(concerns: T[], ctx: KeptContext): T[] {
  if (ctx.setting === 'plain' || !freshLegsToday(ctx.checkIns, ctx.today)) return concerns;
  const entry = (ctx.checkIns ?? []).find((c) => c.date === ctx.today)!;
  // The same outcome as the sentence on Vandaag, not the raw answer.
  if (morningConsequence(entry, { inputs: ctx.inputs, answeredAdviceIds: ctx.answeredAdviceIds }).kind !== 'blijft') return concerns;
  const byId = new Map(ctx.sessions.map((s) => [s.id, s]));
  const logged = new Set(ctx.inputs.logs.map((l) => l.plannedSessionId));
  return concerns.map((c) => {
    if (c.rule !== 'LEG-SPACING' || c.kept) return c;
    // The training that Vandaag leaves in place: of today, still open, and the heavy leg day that Vandaag spoke about.
    const mine = c.finding.sessionIds.map((id) => byId.get(id)).find((s) => {
      if (!s || s.scheduledDate !== ctx.today || s.status === 'skipped' || logged.has(s.id)) return false;
      // The leg day of the question about your legs, which is strength that is heavy for the legs, and not every heavy
      // training.
      return easeTargetOf(s, ctx.templates.find((x) => x.id === s.templateId))?.kind === 'beendag';
    });
    if (!mine) return c;
    const name = ctx.templates.find((t) => t.id === mine.templateId)?.name ?? 'je training';
    return { ...c, kept: true, headline: `Benen fris, je liet ${name} staan.`, fact: `${c.headline} ${c.fact}` } as T;
  });
}

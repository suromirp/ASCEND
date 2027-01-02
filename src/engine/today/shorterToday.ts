// "Minder tijd vandaag" is a proposal: accepting gives today's row a fixed length (`plannedMinutes`) on the same day
// with the same training, and undo puts it back. A test or race cannot be shorter, only moved.

import type { StrengthSettings } from '../forge/program/strengthSettings/strengthSettingsShape';
import { withForgeSlots } from '../forge/session/forgeSlots';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { PlanChangeProposal } from '../../models/planChange';
import type { Advice } from './adviceEngine';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { coachText } from '../../text/coach';
import { inDutch } from '../../text/language';
import { joinNL } from '../../utils/joinNL';

export type ShorterHow = 'kern' | 'volume';
export type ShorterSetting = ShorterHow | 'off';

export const SHORTER_RULE = 'SHORTER-TODAY';
const SHORTER_MINUTES = [30, 45, 60] as const;
const SHORTER_ADVICE: ShorterSetting = 'kern';

export const TEST_NOT_SHORTER = 'Een test kan niet korter: dan meet hij iets anders. Verplaatsen kan wel, dan zie je eerst wat er verschuift.';

const VOLUME_STRENGTH = 'Alle oefeningen blijven, met een set minder per oefening.';
export const FORGE_NOTE = 'In Forge staan alle oefeningen; je slaat zelf over wat vandaag niet past.';

export function resolveShorterToday(value: unknown): ShorterSetting {
  return value === 'kern' || value === 'volume' || value === 'off' ? value : SHORTER_ADVICE;
}

export function shorterChoices(fullMinutes: number): number[] {
  return SHORTER_MINUTES.filter((m) => m < fullMinutes);
}

export type ShorterPlan =
  | { kind: 'test' }
  | { kind: 'none' }
  | { kind: 'ok'; minutes: number; from: number; how: ShorterHow; lines: string[] };

/** `shown` names the exercises as Forge shows them on that day, with your swaps and steps. */
export function planShorter(args: { template: SessionTemplate; shown?: { model: StrengthSettings | undefined; date: string }; fullMinutes: number; available: number; how: ShorterHow }): ShorterPlan {
  const { fullMinutes, available } = args;
  const template = args.shown ? withForgeSlots(args.template, args.shown.model, args.shown.date) : args.template;
  if (isTestOrRace(template)) return { kind: 'test' };
  if (!(available > 0) || available >= fullMinutes) return { kind: 'none' };
  const lines = [`Duur: ${fullMinutes} min wordt ${available} min.`];
  let how = args.how;
  if (template.type === 'strength') {
    const exercises = template.exercises ?? [];
    const core = exercises.filter((e) => e.priority === 'core');
    // The core is measured by its share of the sets. When it does not fit in the chosen minutes, the core itself gets
    // less: fewer minutes never ask more exercises than more minutes do.
    const sets = (list: typeof exercises) => list.reduce((n, e) => n + Math.max(0, e.sets), 0);
    const coreFits = sets(exercises) > 0 && (sets(core) / sets(exercises)) * fullMinutes <= available;
    if (how === 'kern' && core.length > 0) {
      const rest = exercises.filter((e) => e.priority !== 'core').map((e) => e.exerciseName);
      lines.push(inDutch(() => coachText.shorterCore(joinNL(core.map((e) => e.exerciseName)), rest.length > 0 ? joinNL(rest) : undefined, !coreFits)));
    } else {
      how = 'volume';
      lines.push(VOLUME_STRENGTH);
    }
    lines.push(FORGE_NOTE);
  } else if (hasRole(template, 'blocks')) {
    lines.push(how === 'kern' ? 'Het hoofddeel blijft zoals het is; het inlopen en uitlopen worden korter.' : 'Minder herhalingen of een korter blok, in hetzelfde tempo.');
  } else {
    lines.push('Hetzelfde tempo en dezelfde zone, alleen korter.');
  }
  return { kind: 'ok', minutes: available, from: fullMinutes, how, lines };
}

export function shorterAdvice(args: { session: PlannedSession; template: SessionTemplate; plan: Extract<ShorterPlan, { kind: 'ok' }>; now: string }): Advice {
  const { session, template, plan, now } = args;
  const id = `shorter:${session.id}:${session.scheduledDate}:${plan.minutes}`;
  const summary = `${template.name} vandaag in ${plan.minutes} minuten in plaats van ${plan.from}.`;
  const why = 'Liever een kortere training dan geen training. Je doet dezelfde training, alleen korter; morgen gaat je planning gewoon verder.';
  // The moment is part of the proposal id: after undo and a second accept the first proposal stays in the log as it
  // was.
  const proposal: PlanChangeProposal = {
    id: `${id}:${now}`,
    trigger: 'no_time_today',
    issue: 'Minder tijd vandaag',
    changes: [{
      plannedSessionId: session.id,
      action: 'move',
      fromDate: session.scheduledDate,
      toDate: session.scheduledDate,
      plannedMinutes: plan.minutes,
      reason: `Minder tijd vandaag: ${plan.minutes} minuten.`,
      generatedBy: ['engine/shorterToday.ts', SHORTER_RULE],
    }],
    alternatives: [],
    consequences: summary,
    explanation: why,
    createdAt: now,
  };
  return {
    id,
    trigger: 'plan_update',
    ruleId: SHORTER_RULE,
    title: `${template.name} korter`,
    effect: summary,
    lead: summary,
    why,
    priority: 0,
    proposal,
  };
}

// An existing plan that does not run in waves only goes into neutral waves after your Akkoord on one proposal.
// "Liever niet" leaves everything as it is, and the proposal does not come back. A new plan that starts in waves
// needs none, and archiving a goal shows it in its own proposal.

import type { AppSettings } from '../../storage/core/database';
import type { EngineEvent } from '../../models/planChange';
import type { Program } from '../../models/program';
import type { Advice } from '../today/adviceEngine';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { isWavePhase } from '../planning/programLayout';
import { hasRole } from '../planning/templateRoles';

export const NO_GOAL_WAVES_ID = 'nogoal-waves';
export const NO_GOAL_WAVES_TITLE = 'Plannen zonder doel';
// For a list with a wish in it.
const WISH_WAVES_LINE = 'Je tocht zonder datum stuurt je planning niet meer. Met een datum telt het plan terug.';

/** The Akkoord, as it goes into the settings. */
export const wavesConsentPatch: Pick<AppSettings, 'noGoalWaves'> = { noGoalWaves: 'agreed' };

/**
 * Whether the planning pass keeps the old plan: only a plan that does not run in waves yet, without your Akkoord.
 * Whether you have a goal is decided by planDirection after this.
 */
export function wavesHeld(settings: { noGoalWaves?: unknown }, program: Pick<Program, 'phases'> | null | undefined): boolean {
  if (!program) return false;
  if (settings.noGoalWaves === 'agreed') return false;
  return !program.phases.some((p) => isWavePhase(p.id));
}

/** Whether the Akkoord is used up: a goal steers the plan again, so the next time without a goal is a new question. */
export const wavesConsentSpent = (settings: { noGoalWaves?: unknown }, free: boolean): boolean => settings.noGoalWaves === 'agreed' && !free;

/** Whether the card may show after an earlier answer. A no stays; an Akkoord that is spent does not answer the next time without a goal. */
export const asksWavesAgain = (answer: { response?: string } | undefined): boolean => !answer || answer.response === 'accepted';

// Proposals that already show the plan without a goal, so that their Akkoord also counts for the waves.
// horizonPlan.ts takes it off again when the plan does not run in waves after all. Closing a goal is never one of
// them, although it passes a goal: only its choice "Fit blijven" agrees to waves, and useGoalClosing.tsx adds that
// itself.
const SHOWS_WAVES: ReadonlySet<EngineEvent> = new Set<EngineEvent>(['goal_created', 'goal_changed', 'goal_removed', 'goal_paused', 'direction_changed', 'wave_review']);

export function withWavesConsent<T extends { trigger: EngineEvent; goals?: unknown; settings?: Partial<AppSettings> }>(input: T): T {
  if (input.trigger === 'goal_closed') return input;
  if (!SHOWS_WAVES.has(input.trigger) && input.goals === undefined) return input;
  return { ...input, settings: { ...(input.settings ?? {}), ...wavesConsentPatch } };
}

/**
 * Whether a mountain training is still open in the plan: a hike with a pack, or one that is not an ordinary long run,
 * a descent or a calibration trek. Read from the roles and the type, never from a template id.
 */
export function mountainStillPlanned(
  sessions: readonly Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'status'>[],
  templates: readonly SessionTemplate[] | ReadonlyMap<string, SessionTemplate>,
  today: string,
): boolean {
  const byId = templates instanceof Map ? templates : new Map((templates as readonly SessionTemplate[]).map((t) => [t.id, t]));
  return sessions.some((s) => {
    if (s.status !== 'planned' || s.scheduledDate < today) return false;
    const t = byId.get(s.templateId);
    if (!t) return false;
    if (hasRole(t, 'ruck')) return true;
    return t.type === 'hiking' && !hasRole(t, 'easy_pace') && !hasRole(t, 'descent') && !hasRole(t, 'calibration');
  });
}

/**
 * What changes, for the proposal. The lines about mountain hikes and the pack only when those sessions are still
 * planned (`mountain`).
 */
export function noGoalWavesLines(plan: { mountain: boolean; wish?: boolean }): string[] {
  return [
    'Je weken gaan in golven van een paar weken, met elke laatste week wat lichter.',
    ...(plan.mountain ? [
      'Je geplande bergtochten worden weer de lange loop en je wandeldagen weer de heuvelloop.',
      'Er komt geen rugzak meer in je planning, tot je een tocht als doel kiest.',
    ] : []),
    ...(plan.wish ? [WISH_WAVES_LINE] : []),
  ];
}

/**
 * Only for a plan that planDirection returns as `held`. It is silent (`quiet`, from
 * goalClosing.ts#closingSilencesWaves) while a goal waits for closing or the recovery after one runs, so that there
 * is one row and one question. `openGoal` is the name of a goal that has passed but is not closed; then it says that,
 * instead of "Je hebt nu geen doel".
 */
export function noGoalWavesAdvice(plan: { held?: boolean }, ctx: { mountain: boolean; quiet?: boolean; openGoal?: string }): Advice[] {
  if (!plan.held || ctx.quiet) return [];
  return [{
    id: NO_GOAL_WAVES_ID,
    trigger: 'plan_update',
    ruleId: 'NO-GOAL-WAVES',
    title: NO_GOAL_WAVES_TITLE,
    brief: ctx.openGoal
      ? `${ctx.openGoal} is voorbij en nog niet afgesloten. Je plan blijft zoals het is tot je kiest.`
      : 'Je hebt nu geen doel. Je plan blijft zoals het is tot je kiest.',
    effect: ctx.mountain
      ? 'Je plan bouwt nog op naar een tocht. Voorstel: weken in golven, zonder bergtocht en rugzak.'
      : 'Je plan loopt nog zoals voor je doel. Voorstel: weken in golven, een paar opbouwen en dan een lichtere.',
    why: 'Zonder doel is er niets om naartoe te bouwen. Golven houden je fit met een vaste week en af en toe een lichtere. Omdat dit je planning inhoudelijk verandert, gebeurt het alleen na jouw Akkoord. Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over; kies je later een richting op de Ascend-tab, dan kan het alsnog.',
    priority: 2,
    noGoalWaves: true,
  }];
}

// ASCEND: een bestaand plan zonder doel gaat pas in neutrale golven na jouw Akkoord
// (docs/beslissingen/2026-10-31-zonder-doel-golven-na-akkoord.md). Wie al een plan had dat niet in
// golven loopt (het oude programma met een bergtocht in de bergfase) en nu geen doel heeft, houdt dat
// plan tot hij Akkoord geeft op één voorstel. Liever niet laat alles staan, en het voorstel komt niet
// terug (het antwoord staat bij de adviezen, zoals elk ander). Een nieuw plan dat al in golven begint,
// en een doel archiveren (dat voorstel laat het vooraf zien), werken zoals ze deden.
// Puur: geen React, geen IndexedDB.

import type { AppSettings } from '../storage/database';
import type { EngineEvent } from '../models/planChange';
import type { Program } from '../models/program';
import type { Advice } from './adviceEngine';
import type { PlannedSession, SessionTemplate } from '../models/training';
import { isWavePhase } from './programLayout';
import { hasRole } from './templateRoles';

export const NO_GOAL_WAVES_ID = 'nogoal-waves';
export const NO_GOAL_WAVES_TITLE = 'Plannen zonder doel';
// Als er een wens in de lijst staat (engine/wishGoal.ts).
export const WISH_WAVES_LINE = 'Je tocht zonder datum stuurt je planning niet meer. Met een datum telt het plan terug.';

// Het Akkoord, zoals het in de instellingen komt.
export const wavesConsentPatch: Pick<AppSettings, 'noGoalWaves'> = { noGoalWaves: 'agreed' };

// Houdt de planningsronde het oude plan vast? Alleen als er een plan is dat nog niet in golven loopt
// en je nog geen Akkoord gaf. Of je een doel hebt, beslist planDirection daarna.
export function wavesHeld(settings: { noGoalWaves?: unknown }, program: Pick<Program, 'phases'> | null | undefined): boolean {
  if (!program) return false;
  if (settings.noGoalWaves === 'agreed') return false;
  return !program.phases.some((p) => isWavePhase(p.id));
}

// De voorstellen die het plan zonder doel al vooraf laten zien: een doel dat komt, verandert of
// verdwijnt, een richting kiezen en een keuze na een golf. Hun Akkoord is ook het Akkoord op de
// golven. storage/horizonPlan.ts haalt het er weer af als het plan daarna toch niet in golven loopt. Een doel
// afsluiten (goal_closed) hoort er in fase 1 nooit bij, ook niet omdat het een doel meegeeft: dat blad kiest geen
// golven en Niet nu verandert de week en de kop niet (Pathfinder en Lookout ronde 10).
const SHOWS_WAVES: ReadonlySet<EngineEvent> = new Set<EngineEvent>(['goal_created', 'goal_changed', 'goal_removed', 'goal_paused', 'direction_changed', 'wave_review']);

export function withWavesConsent<T extends { trigger: EngineEvent; goals?: unknown; settings?: Partial<AppSettings> }>(input: T): T {
  if (input.trigger === 'goal_closed') return input;
  if (!SHOWS_WAVES.has(input.trigger) && input.goals === undefined) return input;
  return { ...input, settings: { ...(input.settings ?? {}), ...wavesConsentPatch } };
}

// Staat er nog een bergtraining open in het plan: een tocht met rugzak, of een wandeltraining die geen gewone
// lange loop, afdaling of ijktocht is (bergtocht, wandeldag, bergconditie). Gelezen via rollen en de soort van
// het sjabloon, nooit via een sjabloon-id (ontwerp Doel afsluiten, stap 0). Alleen open trainingen vanaf vandaag.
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

// Wat er verandert, voor het voorstel. De regels over bergtochten, wandeldagen en de rugzak alleen als die
// trainingen nog gepland zijn (`mountain`).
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

// Het voorstel op Vandaag: alleen voor een plan dat de planningsronde vasthoudt terwijl je geen doel
// hebt, dus wat engine/direction.ts#planDirection als `held` teruggeeft. Wacht er een doel op afsluiten, of loopt
// het herstel na een afgesloten doel, dan zwijgt het (`quiet`, engine/goalClosing.ts#closingSilencesWaves): dan is
// er één rij en één vraag.
// `openGoal`: de naam van een doel dat voorbij is en nog niet afgesloten (engine/goalClosing.ts#closingName). Dan
// zegt het kort dat, niet "Je hebt nu geen doel" (ontwerp Doel afsluiten 4.7).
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

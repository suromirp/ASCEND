// One proposal with Akkoord to do a hard session later, when two of the three watch numbers are off. One number that
// is off stays a word on the morning card. Not for a race (its date is fixed) and not next to another proposal for
// the same session. Adjusting on morning numbers gave recreational runners slightly more progress (Nuuttila 2022,
// moderate evidence); two of three is a rule of thumb, not a measurement.

import type { MorningCheckIn } from '../../models/checkIn';
import type { IllnessEpisode } from '../../models/illness';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { laterMoveAdvice, legCardSessionOf, testMoveAdvice, type Advice, type AdviceInputs } from '../today/adviceEngine';
import { mayPropose } from '../week/dayRules';
import { checkInFor, morningSignals } from './wellbeing';
import type { MorningRule, MorningSignal } from './morningRule';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { hasRole } from '../planning/templateRoles';
import { PROPOSAL_LINE } from '../../data/proposalLine';

const MORNING_WATCH_RULE = 'MORNING-WATCH';

export interface MorningProposalCause {
  session: PlannedSession;
  template: SessionTemplate;
  // The numbers that are off, in the order of the morning card.
  off: MorningSignal[];
  isTest: boolean;
}

export interface MorningCauseInput {
  today: string;
  rule: MorningRule | undefined;
  plannedSessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  logs: readonly SessionLog[];
  checkIns?: readonly MorningCheckIn[];
  illnessEpisodes?: IllnessEpisode[];
  // The setting "Voorstel bij een slechte ochtend" and "Twee van drie".
  enabled: boolean;
}

export function morningProposalCause(input: MorningCauseInput): MorningProposalCause | undefined {
  const { today, rule } = input;
  if (!input.enabled || !rule || rule.date !== today || !rule.askTired) return undefined;
  // Ill or building back after illness: the gate of every proposal.
  if (!mayPropose(today, input.illnessEpisodes)) return undefined;
  const checkIn = input.checkIns?.find((c) => c.date === today);
  if (checkIn?.allNormal || checkIn?.energy === 'gewoon') return undefined;
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  for (const session of input.plannedSessions) {
    if (session.scheduledDate !== today || session.status === 'skipped' || logged.has(session.id)) continue;
    const template = byId.get(session.templateId);
    if (!template || template.type === 'recovery' || hasRole(template, 'race')) continue;
    const isTest = hasRole(template, 'test');
    if (!isTest && !isHardRun(template) && !isLegHeavyTemplate(template)) continue;
    return { session, template, off: rule.signals.filter((s) => s.off), isTest };
  }
  return undefined;
}

export function morningProposalId(sessionId: string, today: string): string {
  return `morning-watch:${today}:${sessionId}`;
}

const offText = (off: MorningSignal[]) => off.map((s) => s.text).join(off.length === 2 ? ' en ' : ', ');

const WHY = `Je rusthartslag, HRV en slaap samen zeggen meer dan één getal. Bij twee afwijkende kan het helpen om een zware training later in de week te doen; bijsturen op je ochtendgetallen gaf bij recreatieve lopers iets meer vooruitgang (Nuuttila e.a. 2022, matig bewijs). Twee van drie is een vuistregel, geen meting. ${PROPOSAL_LINE}`;

/**
 * Undefined when it was answered, when another proposal for this session shows or was answered, or when this week has
 * no good later day. `shownIds` are the ids of what Vandaag shows now. Pass `legEase` and `checkIns` in the inputs,
 * because the leg card speaks for the training legCardSessionOf picks.
 */
export function morningProposal(inputs: AdviceInputs, cause: MorningProposalCause | undefined, shownIds: ReadonlySet<string>): Advice | undefined {
  if (!cause) return undefined;
  const today = inputs.asOf;
  const id = morningProposalId(cause.session.id, today);
  if (inputs.respondedIds.has(id)) return undefined;
  const other = [`morning:${today}:${cause.session.id}`, `leg-ease:${today}:${cause.session.id}`];
  if (other.some((o) => shownIds.has(o) || inputs.respondedIds.has(o))) return undefined;
  // With sore legs the leg card speaks for the training legCardSessionOf picks. Without soreness that card follows
  // the leg index or a hard run earlier that day; the card on Vandaag (useLegEase) handles that.
  const checkIn = checkInFor(today, inputs.checkIns);
  const sig = checkIn && !checkIn.allNormal ? morningSignals(checkIn, inputs.logs) : undefined;
  if (sig && sig.sore !== 'none' && !sig.rest && legCardSessionOf(inputs)?.id === cause.session.id) return undefined;
  const reason = `Twee van de drie getallen van je horloge wijken af (${offText(cause.off)})`;
  const found = cause.isTest
    ? testMoveAdvice(inputs, { sessionId: cause.session.id, id, title: `${cause.template.name} later`, why: WHY })
    : laterMoveAdvice(inputs, cause.session.id, { id, ruleId: MORNING_WATCH_RULE, why: WHY, reason }, 1);
  if (!found?.proposal) return undefined;
  return { ...found, ruleId: MORNING_WATCH_RULE, effect: `Vanochtend: ${offText(cause.off)}. ${found.effect}` };
}

export function morningProposalLine(cause: MorningProposalCause, templateName: string = cause.template.name): string {
  return `Twee van de drie getallen van je horloge wijken vanochtend af, en vandaag staat ${templateName}. Er ligt een voorstel om hem later te doen.`;
}

/** Below the changes in the sheet: doing it lighter is a choice too, without moving anything. */
export const MORNING_LIGHTER_NOTE = 'Liever vandaag? Doe hem dan korter en rustiger, en stop als het inlopen zwaar voelt. Daarvoor hoeft er niets te veranderen.';

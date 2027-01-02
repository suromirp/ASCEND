// Why a training was skipped or lapsed, as one short line on its sheet. It comes from what is already stored: the
// proposal behind the lock, your own lock, or the period that dropped the row; otherwise from the same day rules as
// Vervallen in Week. When the app does not know, there is no line. It also says whether Toch doen is allowed while you
// are ill.

import type { PlannedSession } from '../../models/training';
import type { PlanChangeProposal } from '../../models/planChange';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import { DAY_CAUSE_TEXT, dayRules, type DayCause, type TemplateFacts } from '../week/dayRules';
import { trekWalkOn } from '../week/leave';
import { isDraftOpen, pauseRules, type DisplayStatus } from './sessionStatus';

type SkipReasonKind = 'proposal' | 'ill' | 'off' | 'trek' | 'nogym' | 'race' | 'yours';

export interface SkipReason {
  kind: SkipReasonKind;
  // Vervallen for illness, for a past day in a break and for a week with only what matters most, as in Week.
  word: 'Vervallen' | 'Overgeslagen';
  // The plain fact first.
  line: string;
}

export interface SkipReasonInput {
  session: PlannedSession;
  template?: TemplateFacts;
  today: string;
  // With a log the training is done, so there is no reason.
  logged: boolean;
  proposals: readonly PlanChangeProposal[];
  leave?: LeavePeriod[];
  illness?: IllnessEpisode[];
  // The days of the races in the plan.
  races?: readonly string[];
  // The planned session with a draft open in Forge.
  openDraft?: string;
}

const NO_CATCH_UP = 'Inhalen hoeft niet.';
// Stands next to "Overgeslagen", so it does not repeat that word. It covers both skipping and the answer Niet gedaan.
const YOURS_SKIP_LINE = 'Je koos dit zelf.';
export const ILL_TRIGGERS: readonly string[] = ['illness_reported', 'illness_resolved'];

// `past`: the day is over, for the past tense where it matters.
function causeLine(cause: DayCause, past: boolean): string | undefined {
  switch (cause) {
    case 'ill':
    case 'ill_light':
      return `Je meldde ziekte. ${NO_CATCH_UP}`;
    case 'off':
      return `Je meldde een vakantie. ${NO_CATCH_UP}`;
    case 'trek':
      return `Een dag van je tocht. ${NO_CATCH_UP}`;
    case 'nogym':
      return past ? 'Sportschool nodig, en je zat zonder sportschool.' : DAY_CAUSE_TEXT.nogym.line('');
    case 'taper':
      return `Viel in de afbouw voor je race. ${NO_CATCH_UP}`;
    default:
      return undefined;
  }
}

const KIND_OF: Partial<Record<DayCause, SkipReasonKind>> = { ill: 'ill', ill_light: 'ill', off: 'off', trek: 'trek', nogym: 'nogym', taper: 'race' };

function fromCause(cause: DayCause, past: boolean, word: SkipReason['word']): SkipReason | undefined {
  const kind = KIND_OF[cause];
  const line = causeLine(cause, past);
  if (!kind || !line) return undefined;
  return { kind, word: kind === 'ill' ? 'Vervallen' : word, line };
}

const PERIOD_CAUSE: Record<LeavePeriod['kind'], DayCause | undefined> = { no_training: 'off', trek: 'trek', no_gym: 'nogym', free_days: undefined };

// For a past training in a break, or a skipped row without another trace.
function pauseReason(input: SkipReasonInput, word: SkipReason['word']): SkipReason | undefined {
  const { session, today } = input;
  const rules = pauseRules({ leave: input.leave, illness: input.illness, races: input.races }, today);
  const v = rules.may({ date: session.scheduledDate, step: 'count', template: input.template });
  if (!v.ok) return fromCause(v.cause, session.scheduledDate < today, word);
  // An illness report that is still running also blocks today and tomorrow, where the count says nothing yet. Only for
  // a skipped row, never for an open training.
  if (session.status !== 'skipped') return undefined;
  const placed = rules.may({ date: session.scheduledDate, step: 'place', template: input.template });
  if (placed.ok || (placed.cause !== 'ill' && placed.cause !== 'ill_light')) return undefined;
  return fromCause(placed.cause, false, word);
}

export function skipReason(input: SkipReasonInput): SkipReason | undefined {
  const { session, today } = input;
  if (input.logged) return undefined;
  const past = session.scheduledDate < today;

  if (session.status !== 'skipped') {
    // Vervallen only exists for a day that is over, and not while the training is still going in Forge.
    if (!past || isDraftOpen(session, input.openDraft, today)) return undefined;
    return pauseReason(input, 'Vervallen');
  }

  const lock = session.lock;
  if (lock?.by === 'proposal' && lock.proposalId) {
    const proposal = input.proposals.find((p) => p.id === lock.proposalId);
    if (proposal) {
      const ill = ILL_TRIGGERS.includes(proposal.trigger);
      const item = [...proposal.changes].reverse().find((c) => c.plannedSessionId === session.id && c.reason?.trim());
      const line = item?.reason?.trim() ?? `Via het voorstel "${proposal.issue}".`;
      return { kind: ill ? 'ill' : 'proposal', word: ill || proposal.trigger === 'week_floor' ? 'Vervallen' : 'Overgeslagen', line };
    }
  }
  if (lock?.by === 'user') return { kind: 'yours', word: 'Overgeslagen', line: YOURS_SKIP_LINE };

  if (session.leave?.role === 'dropped') {
    const period = input.leave?.find((p) => p.id === session.leave!.periodId);
    const cause = period ? PERIOD_CAUSE[period.kind] : undefined;
    const reason = cause ? fromCause(cause, past, 'Overgeslagen') : undefined;
    if (reason) return reason;
  }

  return pauseReason(input, 'Overgeslagen');
}

// The same word as the sheet: Vervallen after an illness report or in a week with only what matters most.
export function skipWord(reason: SkipReason | undefined): SkipReason['word'] {
  return reason?.word ?? 'Overgeslagen';
}

// Display only: a row skipped because of illness is called Vervallen, as on the sheet. The count of missed trainings
// reads deriveSessionStatus itself, and neither of the two counts there.
export function shownStatus(status: DisplayStatus, reason: SkipReason | undefined): DisplayStatus {
  return status === 'skipped' && reason?.word === 'Vervallen' ? 'away' : status;
}

export type BackOnPlanCheck =
  | { kind: 'ok' }
  // Asks first, as dragging does: Liever niet is the main button.
  | { kind: 'ask'; line: string }
  // The day is closed (fever, stomach flu), so Toch doen is not offered.
  | { kind: 'refuse'; line: string };

const BACK_CAUSES: readonly DayCause[] = ['ill', 'ill_light', 'ramp', 'off', 'trek', 'light'];

// For the day rules, putting a skipped training back is a move by you to its own day. Only illness, a holiday and
// a trek count here; the planner decides about the rest of the day afterwards.
export function backOnPlanCheck(args: { session: PlannedSession; template?: TemplateFacts; today: string; illness?: IllnessEpisode[]; leave?: LeavePeriod[] }): BackOnPlanCheck {
  // A walk of the trek itself belongs on that day.
  const leave = trekWalkOn(args.session, args.leave) ? undefined : args.leave;
  const v = dayRules({ today: args.today, illness: args.illness, leave }).may({ date: args.session.scheduledDate, step: 'move', actor: 'you', template: args.template });
  if (v.ok || !BACK_CAUSES.includes(v.cause)) return { kind: 'ok' };
  if (v.outcome !== 'warn') return { kind: 'refuse', line: v.reason };
  const asks = [v.cause, ...v.more.map((m) => m.cause)].filter((c) => BACK_CAUSES.includes(c)).flatMap((c) => DAY_CAUSE_TEXT[c].ask ?? []);
  return { kind: 'ask', line: asks.join(' ') };
}

// While you are ill, or when the row itself lapsed through illness, Toch doen is never the mint main button:
// everything on the sheet is a quiet row. Ill means a report that is still running, with or without a fever.
export function quietWhileIll(args: { reason?: SkipReason; check: BackOnPlanCheck; today: string; illness?: IllnessEpisode[] }): boolean {
  const illToday = dayRules({ today: args.today, illness: args.illness }).facts(args.today).some((f) => (f.cause === 'ill' || f.cause === 'ill_light') && !!f.illness?.running);
  return illToday || args.reason?.kind === 'ill' || args.check.kind !== 'ok';
}

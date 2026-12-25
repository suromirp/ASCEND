// When to propose moving a test because of what you noted. Your paces follow from the test, and after an evening
// with many drinks a test is often slower, so everything built on it is off. Only a test, because the date of a
// race cannot move, and never after 1 or 2 glasses. It is a proposal like any other and never a judgement about the
// evening. The search for a new day is the one of the test proposal, with the same spacing for the legs.

import type { AlcoholAmount, InfluenceEntry } from '../../models/influence';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { RecoveryMetric } from '../../models/metrics';
import { AMOUNT_LABEL } from '../../data/influenceReasons';
import { addDays, formatDateNL, weekdayInTextNL } from '../../utils/dates';
import { testMoveAdvice, type Advice, type AdviceInputs } from '../today/adviceEngine';
import { morningOf } from './influenceEffects';
import { MIN_BASELINE_DAYS, baselineValues } from '../body/wellnessCheck';
import { PROPOSAL_LINE } from '../../data/proposalLine';

const TEST_TEMPLATE_ID = 'tpl_test_run';
const TEST_NAME = 'Testloop 5 km';

export interface InfluenceMoveCause {
  session: PlannedSession;
  reason: 'alcohol' | 'wiet';
  amount?: AlcoholAmount;
  // Otherwise tomorrow.
  today: boolean;
}

export interface MoveCauseInput {
  today: string;
  plannedSessions: PlannedSession[];
  logs: SessionLog[];
  entries: InfluenceEntry[];
  // The setting `influenceTestMove`; absent counts as on.
  enabled: boolean;
}

const AMOUNT_RANK: Record<AlcoholAmount, number> = { weinig: 1, matig: 2, veel: 3 };

function isDone(session: PlannedSession, logs: SessionLog[]): boolean {
  return logs.some((l) => l.plannedSessionId === session.id || (l.templateId === session.templateId && l.completedDate === session.scheduledDate));
}

function alcoholFor(entries: InfluenceEntry[], morning: string): AlcoholAmount | undefined {
  let best: AlcoholAmount | undefined;
  for (const entry of entries) {
    if (morningOf(entry) !== morning) continue;
    for (const note of entry.reasons) {
      if (note.reason === 'alcohol' && note.amount && (!best || AMOUNT_RANK[note.amount] > AMOUNT_RANK[best])) best = note.amount;
    }
  }
  return best;
}

export function influenceMoveCause(input: MoveCauseInput): InfluenceMoveCause | undefined {
  if (!input.enabled || input.entries.length === 0) return undefined;
  const tomorrow = addDays(input.today, 1);
  const tests = input.plannedSessions
    .filter((s) => s.templateId === TEST_TEMPLATE_ID && s.status !== 'skipped' && (s.scheduledDate === input.today || s.scheduledDate === tomorrow) && !isDone(s, input.logs))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  for (const session of tests) {
    const date = session.scheduledDate;
    const isToday = date === input.today;
    const amount = alcoholFor(input.entries, date);
    // For a test today 3 glasses or more the evening before, for a test tomorrow only 6 or more.
    if (amount && AMOUNT_RANK[amount] >= (isToday ? 2 : 3)) return { session, reason: 'alcohol', amount, today: isToday };
    // Weed only counts on the day itself, noted on that day or at that training.
    if (isToday && input.entries.some((e) => e.date === date && e.reasons.some((r) => r.reason === 'wiet'))) return { session, reason: 'wiet', today: true };
  }
  return undefined;
}

export interface MorningNumber {
  restingHr: number;
  // Against your own average, once there are enough days of your own.
  diff?: number;
}

/** `skip` must hold the mornings you left out, so that the average equals the one on the morning card. */
export function morningNumber(today: string, metrics: RecoveryMetric[], skip?: ReadonlySet<string>): MorningNumber | undefined {
  const record = metrics.find((m) => m.date === today && m.restingHeartRate !== undefined);
  if (!record || record.restingHeartRate === undefined) return undefined;
  const base = baselineValues(today, metrics, (m) => m.restingHeartRate, skip);
  if (base.length < MIN_BASELINE_DAYS) return { restingHr: record.restingHeartRate };
  const avg = Math.round(base.reduce((a, b) => a + b, 0) / base.length);
  return { restingHr: record.restingHeartRate, diff: record.restingHeartRate - avg };
}

export function noteWords(cause: Pick<InfluenceMoveCause, 'reason' | 'amount'>): string {
  if (cause.reason === 'wiet') return 'wiet';
  return cause.amount ? `alcohol, ${AMOUNT_LABEL[cause.amount]} glazen` : 'alcohol';
}

const short = (iso: string) => `${weekdayInTextNL(iso)} ${formatDateNL(iso)}`;

/** The name follows the test in your planning: "Testloop 5 km" becomes "testloop van 5 km". */
export function influenceMoveLine(cause: InfluenceMoveCause, testName: string = TEST_NAME): string {
  const m = /^(.+?)\s+(\d+(?:[.,]\d+)?\s*km)$/i.exec(testName.trim());
  const name = m ? `${m[1].toLowerCase()} van ${m[2]}` : testName.trim().toLowerCase();
  return `Je ${name} staat ${cause.today ? 'vandaag' : 'morgen'}. Er ligt een voorstel om hem te verschuiven.`;
}

export function influenceMoveSummary(cause: InfluenceMoveCause, morning?: MorningNumber, targetDate?: string): string {
  const parts = [`Je legde vast: ${noteWords(cause)}.`];
  if (cause.today && morning) {
    const { restingHr, diff } = morning;
    const relation = diff === undefined ? '' : diff === 0 ? ', zoals je gemiddelde' : `, ${Math.abs(diff)} ${diff > 0 ? 'boven' : 'onder'} je gemiddelde`;
    parts.push(`Vanochtend is je rusthartslag ${restingHr}${relation}.`);
  }
  parts.push(
    cause.reason === 'wiet'
      ? 'Een rustig tempo kost na wiet vaak meer hartslag.'
      : 'Een test na zo\'n avond valt vaak trager uit.',
  );
  parts.push(`Je tempo's komen uit de uitkomst van deze test.${targetDate ? ` Op ${short(targetDate)} zegt de uitkomst meer over je.` : ''}`);
  return parts.join(' ');
}

export function influenceMoveId(sessionId: string, today: string): string {
  return `testinfluence:${sessionId}:${today}`;
}

export interface InfluenceMove {
  advice: Advice;
  cause: InfluenceMoveCause;
  // Only when there is one choice.
  targetDate?: string;
}

/** Undefined when you already answered it today, when no day respects the rules for the legs, or without a cause. */
export function influenceMove(inputs: AdviceInputs, cause: InfluenceMoveCause | undefined): InfluenceMove | undefined {
  if (!cause) return undefined;
  const id = influenceMoveId(cause.session.id, inputs.asOf);
  if (inputs.respondedIds.has(id)) return undefined;
  const advice = testMoveAdvice(inputs, {
    sessionId: cause.session.id,
    id,
    title: `${TEST_NAME} verschuiven`,
    why: `De testloop is het meetpunt voor je tempo: je tempo's volgen uit de uitkomst. ${PROPOSAL_LINE}`,
  });
  if (!advice?.proposal) return undefined;
  const single = !advice.options || advice.options.length <= 1;
  const target = advice.proposal.changes.find((c) => c.plannedSessionId === cause.session.id && c.action === 'move')?.toDate;
  const targetDate = single ? target : undefined;
  return { advice: { ...advice, effect: influenceMoveSummary(cause, undefined, targetDate) }, cause, targetDate };
}

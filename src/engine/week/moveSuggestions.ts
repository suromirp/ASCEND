// A few days to move a session to with one tap. Each is checked against the same rules as a manual move, and the
// nearest good day comes first. A suggestion is never a day that the planning keeps free (`MoveContext`).

import { dayIsOpen } from './openDays';
import { weekText } from '../../text/week';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import { findHeavyConflict } from '../planning/scheduler';
import { dayHasTime, proposeMove, type ScheduleProposal } from '../planning/scheduleProposals';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import { addDays, daysBetween, formatDateNL, mondayOfWeek, weekdayLongNL, weekdayOf } from '../../utils/dates';
import { capitalize } from '../../utils/capitalize';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import { DAY_CAUSE_TEXT, dayRules, type DayOutcome, type DayRules } from './dayRules';
import { countedBudget } from './timeBudget';
import { twiceAfterMove } from './twiceInWeek';

const UNSET_DAY_PAIRING_CAP_MINUTES = 120;

export interface MoveSuggestion {
  date: string;
  // Nothing else is planned that day.
  free: boolean;
  // Why this day: "Vrije dag", or for example "Met Rustige duurloop, samen 105 min".
  note: string;
  // The question before Akkoord when that week already holds the same training (`twiceInWeek.ts`).
  twice?: string;
  proposal: ScheduleProposal;
}

/**
 * The days that the planning keeps free and that a suggestion must keep free too: a suggestion gets your lock, so
 * the week check could never put it right afterwards.
 */
export interface MoveContext {
  // Never a day of a holiday or trek, and nothing heavy on a light day around a trek.
  leave?: LeavePeriod[];
  // The weekday of the rest day, 1 (Monday) to 7 (Sunday).
  restDay?: number;
  // Nothing on this day or after it.
  goalDay?: string;
  // While you are ill, today and tomorrow are closed, which are the days that reporting ill cleared.
  illness?: IllnessEpisode[];
}

/**
 * Why the planning keeps a day free for this training. Suggestions skip every reason. Dragging and swapping ask
 * first for the reasons in `ASK_REASONS`, with Liever niet as the main button, and keep the day closed for the
 * others.
 * 'nogym': the training needs the gym and the day has none. 'ill_light': a heavy training while you have a cold.
 * 'ramp': a heavy training while you build back up after an illness.
 */
export type KeptReason = 'off' | 'trek' | 'light' | 'rest' | 'goal' | 'ill' | 'nogym' | 'ill_light' | 'ramp';
export const ASK_REASONS: readonly KeptReason[] = ['off', 'trek', 'light', 'rest', 'nogym', 'ill_light', 'ramp'];
const KEPT: readonly string[] = ['off', 'trek', 'light', 'rest', 'goal', 'ill', 'nogym', 'ill_light', 'ramp'];

export function moveRules(context: MoveContext, asOf: string): DayRules {
  return dayRules({ today: asOf, leave: context.leave, illness: context.illness, goalDay: context.goalDay, restDay: context.restDay });
}

export interface KeptDay {
  reason: KeptReason;
  // Every reason that asks, strongest first. The sheet names at most two.
  asks: KeptReason[];
}

export function keptDay(context: MoveContext, template: SessionTemplate, date: string, asOf: string, rules: DayRules = moveRules(context, asOf)): KeptDay | undefined {
  const v = rules.may({ date, step: 'move', actor: 'you', template });
  if (v.ok) return undefined;
  const all = [{ cause: v.cause, outcome: v.outcome }, ...v.more].filter((c) => KEPT.includes(c.cause)) as { cause: KeptReason; outcome: DayOutcome }[];
  if (all.length === 0) return undefined;
  // The rule already gives the strongest reason first.
  const asks = all.filter((c) => c.outcome === 'warn').map((c) => c.cause);
  const block = all.find((c) => c.outcome !== 'warn');
  // A closed day stays closed. Otherwise a holiday or trek decides the chip, then the rest day, while the sentences keep
  // the order of strength.
  const reason = block?.cause ?? (asks.includes('rest') && !asks.includes('off') && !asks.includes('trek') ? 'rest' : asks[0]);
  return { reason, asks: block ? [] : asks };
}

export function keptDayReason(context: MoveContext, template: SessionTemplate, date: string, asOf: string, rules?: DayRules): KeptReason | undefined {
  return keptDay(context, template, date, asOf, rules)?.reason;
}

/**
 * The question before Akkoord. At most two sentences, the two strongest reasons with one sentence each. The rest
 * day alone keeps its second sentence.
 */
export function keptAskLine(asks: readonly KeptReason[]): string {
  const said = asks.filter((c) => DAY_CAUSE_TEXT[c].ask).slice(0, 2);
  if (said.length === 1) return DAY_CAUSE_TEXT[said[0]].ask!;
  return said.map((c) => firstSentence(DAY_CAUSE_TEXT[c].ask!)).join(' ');
}

export const firstSentence = (text: string) => { const i = text.indexOf('. '); return i < 0 ? text : text.slice(0, i + 1); };

/**
 * Picking a date on a closed day gives the same sentence as dragging, and the move does not happen. Nothing when
 * the day is possible or asks first.
 */
export function keptRefusal(context: MoveContext, template: SessionTemplate | undefined, date: string, asOf: string): string | undefined {
  if (!template) return undefined;
  const kept = keptDay(context, template, date, asOf);
  if (!kept || kept.asks.length > 0) return undefined;
  return DAY_CAUSE_TEXT[kept.reason].line(`${capitalize(weekdayLongNL(date))} ${formatDateNL(date)}`);
}

/**
 * The question when you pick a date, without the rest day, because the sheet names that one itself. Nothing when
 * the day is possible or closed.
 */
export function keptAsk(context: MoveContext, template: SessionTemplate | undefined, date: string, asOf: string): string | undefined {
  if (!template) return undefined;
  const asks = keptDay(context, template, date, asOf)?.asks.filter((c) => c !== 'rest') ?? [];
  return asks.length ? keptAskLine(asks) : undefined;
}

// You may choose a day you do not train, but it only comes after every other day.
const CLOSED_DAY_LAST = 100;

export function suggestMoveDates(
  // The week of the session and the weeks around it.
  sessions: PlannedSession[],
  templates: SessionTemplate[],
  sessionId: string,
  recentLogs: SessionLog[],
  program: Program | null | undefined,
  dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>> | undefined,
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'],
  asOf: string,
  max = 3,
  context: MoveContext = {},
): MoveSuggestion[] {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const session = sessions.find((s) => s.id === sessionId);
  const template = session ? templateById.get(session.templateId) : undefined;
  if (!session || !template) return [];

  const ownWeek = mondayOfWeek(session.scheduledDate);
  const firstDay = asOf > ownWeek ? asOf : ownWeek;
  // Up to the end of next week.
  const lastDay = addDays(ownWeek, 13);
  const others = sessions.filter((s) => s.id !== sessionId && s.status !== 'skipped');

  const minutesOn = (date: string) => others
    .filter((s) => s.scheduledDate === date)
    .reduce((sum, s) => { const t = templateById.get(s.templateId); return t ? sum + resolveEffectiveFullDuration(t, date, program) : sum; }, 0);
  const ownMinutes = (date: string) => resolveEffectiveFullDuration(template, date, program);

  const fitsNormally = (date: string) => dayHasTime(date, template, others, templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf);
  // ASCEND_HEURISTIC(UNSET-DAY-PAIRING-CAP): a day without a time setting is full for the planning once it holds one
  // session. That is right for automatic planning, but it can leave nothing to suggest. When you ask to move, such a
  // day may still take the session if the two together stay within 120 minutes and pairing is not off. It ranks below a
  // day that fits normally.
  const fitsWhenAsked = (date: string) => sameDayPairingPreference !== 'never'
    && !countedBudget(dailyTimeBudget, weekdayOf(date))
    && minutesOn(date) + ownMinutes(date) <= UNSET_DAY_PAIRING_CAP_MINUTES;

  const rules = moveRules(context, asOf);
  const kept = (date: string) => keptDayReason(context, template, date, asOf, rules) !== undefined;

  const candidates: { date: string; score: number }[] = [];
  for (let date = firstDay; date <= lastDay; date = addDays(date, 1)) {
    if (date === session.scheduledDate || kept(date)) continue;
    // Never a third session on one day, whatever the time allows.
    if (others.filter((s) => s.scheduledDate === date).length >= 2) continue;
    const normal = fitsNormally(date);
    if (!normal && !fitsWhenAsked(date)) continue;
    if (findHeavyConflict(sessionId, template, date, others, templateById, recentLogs)) continue;
    const distance = Math.abs(daysBetween(session.scheduledDate, date));
    const sameWeek = mondayOfWeek(date) === ownWeek;
    // ASCEND_HEURISTIC(FREE-DAY-FIRST): sharing a day costs two days of distance, so a free day close by wins from a
    // day that already holds a training.
    const shared = others.some((s) => s.scheduledDate === date);
    candidates.push({ date, score: (dayIsOpen(date) ? 0 : CLOSED_DAY_LAST) + (sameWeek ? 0 : 7) + distance + (date < session.scheduledDate ? 0.5 : 0) + (normal ? 0 : 3) + (shared ? 2 : 0) });
  }

  return candidates
    .sort((a, b) => a.score - b.score || a.date.localeCompare(b.date))
    .slice(0, max)
    .map(({ date }) => ({ date, sameDay: others.filter((s) => s.scheduledDate === date).map((s) => templateById.get(s.templateId)?.name).filter((n): n is string => !!n) }))
    // Free days first, then the days it can share, each by date, and a day you do not train last of all.
    .sort((a, b) => Number(dayIsOpen(b.date)) - Number(dayIsOpen(a.date)) || Number(a.sameDay.length > 0) - Number(b.sameDay.length > 0) || a.date.localeCompare(b.date))
    .map(({ date, sameDay }) => {
      const [now, then] = [ownMinutes(session.scheduledDate), ownMinutes(date)];
      const shorter = session.plannedMinutes === undefined && then < now;
      const twice = twiceAfterMove(session, date, { sessions, logs: recentLogs, templateById, today: asOf, leave: context.leave, illness: context.illness });
      return {
        date,
        free: sameDay.length === 0,
        note: [...(dayIsOpen(date) ? (sameDay.length === 0 ? ['Vrije dag'] : []) : [weekText.closedDay]), ...(sameDay.length > 0 ? [`Met ${sameDay.join(' en ')}, samen ${minutesOn(date) + then} min`] : []), ...(shorter ? [weekText.shorterThen(then, now)] : []), ...(twice ? [twice.short] : [])].join('. '),
        ...(twice ? { twice: twice.ask } : {}),
        proposal: proposeMove(sessions, templates, sessionId, date, recentLogs, program, dailyTimeBudget, sameDayPairingPreference, asOf),
      };
    });
}

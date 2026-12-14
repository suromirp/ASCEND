// ASCEND — one-tap move suggestions (production feedback: "je wil gewoon
// een paar suggesties [...] waar je één keer op kan klikken en dan fixt
// hij dat voor je"). Replaces the separate "Geen tijd vandaag" flow and the
// bare date picker as the main way to move a session: the session sheet
// shows the best few days, each already checked against the same rules a
// manual move uses (time per day / pairing via dayHasRoomFor, 48 hours
// between heavy work for the same muscles via findHeavyConflict, never a
// day in the past). Deterministic, no guessing: nearest good day first,
// the session's own week before the next one. Never a day the planning keeps
// free: a holiday or trek day, the rest day, the main goal's day or later, or
// the days you are ill (MoveContext). Never a day without a gym for a training that needs one.

import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { Program } from '../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../models/goalEngineConfig';
import { dayHasRoomFor, findHeavyConflict, proposeMove, type ScheduleProposal } from './scheduler';
import { resolveEffectiveFullDuration } from './substitutions';
import { addDays, daysBetween, formatDateNL, mondayOfWeek, weekdayLongNL, weekdayOf } from '../utils/dates';
import { capitalize } from '../utils/capitalize';
import type { LeavePeriod } from '../models/leave';
import type { IllnessEpisode } from '../models/illness';
import { DAY_CAUSE_TEXT, dayRules, type DayOutcome, type DayRules } from './dayRules';
import { countedBudget } from './timeBudget';

const UNSET_DAY_PAIRING_CAP_MINUTES = 120;

export interface MoveSuggestion {
  date: string;
  // Nothing else planned that day.
  free: boolean;
  // Why this day, in plain words: "Vrije dag", or "Met Rustige duurloop,
  // samen 105 min" (what already stands there, and the day's minutes).
  note: string;
  proposal: ScheduleProposal;
}

// The days the planning keeps free, which a one-tap suggestion must keep free
// too (Warden Logica punt 6): the suggestion gets your lock, so the week check
// could never put it right afterwards.
export interface MoveContext {
  // Free days, holidays and treks (engine/leave.ts): never a day of a holiday
  // or a trek, and nothing heavy on the light day before or after a trek.
  leave?: LeavePeriod[];
  // Weekday 1 to 7 of the rest day: kept free.
  restDay?: number;
  // The main goal's day: nothing on or after it.
  goalDay?: string;
  // While ill (an episode without an end): not today or tomorrow, the days
  // reporting ill cleared (engine/illness.ts).
  illness?: IllnessEpisode[];
}

// Why the planning keeps a day free for this training, or nothing when it may land there. One source for the one-tap
// suggestions and for dragging and swapping in Week (engine/weekDrag.ts, engine/weekSwap.ts): the step verplaatsen of
// the one rule (engine/dayRules.ts). The suggestions skip every reason; dragging and swapping ask first for the reasons
// in ASK_REASONS (Akkoord, Liever niet as the main button) and keep the day closed for the others.
// 'nogym': a training that needs the gym on a day without one (engine/noGymGuard.ts). 'ill_light': a heavy training
// while you have a cold, 'ramp': a heavy training while you build back after illness (gat 5 en 6 van I-67).
export type KeptReason = 'off' | 'trek' | 'light' | 'rest' | 'goal' | 'ill' | 'nogym' | 'ill_light' | 'ramp';
export const ASK_REASONS: readonly KeptReason[] = ['rest', 'nogym', 'ill_light', 'ramp'];
const KEPT: readonly string[] = ['off', 'trek', 'light', 'rest', 'goal', 'ill', 'nogym', 'ill_light', 'ramp'];

export function moveRules(context: MoveContext, asOf: string): DayRules {
  return dayRules({ today: asOf, leave: context.leave, illness: context.illness, goalDay: context.goalDay, restDay: context.restDay });
}

export interface KeptDay {
  reason: KeptReason;
  // Every reason that asks, strongest first (the order of the rule); the sheet says at most two.
  asks: KeptReason[];
}

export function keptDay(context: MoveContext, template: SessionTemplate, date: string, asOf: string, rules: DayRules = moveRules(context, asOf)): KeptDay | undefined {
  const v = rules.may({ date, step: 'move', actor: 'you', template });
  if (v.ok) return undefined;
  const all = [{ cause: v.cause, outcome: v.outcome }, ...v.more].filter((c) => KEPT.includes(c.cause)) as { cause: KeptReason; outcome: DayOutcome }[];
  if (all.length === 0) return undefined;
  // De sterkste reden eerst, in de volgorde van de regel (verkouden, opbouw, zonder sportschool, rustdag).
  const asks = all.filter((c) => c.outcome === 'warn').map((c) => c.cause);
  const block = all.find((c) => c.outcome !== 'warn');
  // Een dichte dag blijft dicht. Anders is de rustdag de soort dag (chip Je rustdag), maar de zinnen staan op sterkte:
  // de sterkste eerst (`asks`), en het blad noemt er hoogstens twee (keptAskLine).
  const reason = block?.cause ?? (asks.includes('rest') ? 'rest' : asks[0]);
  return { reason, asks: block ? [] : asks };
}

export function keptDayReason(context: MoveContext, template: SessionTemplate, date: string, asOf: string, rules?: DayRules): KeptReason | undefined {
  return keptDay(context, template, date, asOf, rules)?.reason;
}

// The question before Akkoord for the reasons that ask, in one go: "Dit is je rustdag. ... Sportschool nodig, ..."
// Hoogstens twee zinnen, het droge feit eerst (Lookout op 360, 16 november): de twee sterkste redenen, elk in één zin;
// je rustdag alleen houdt zijn tweede zin.
export function keptAskLine(asks: readonly KeptReason[]): string {
  const said = asks.filter((c) => DAY_CAUSE_TEXT[c].ask).slice(0, 2);
  if (said.length === 1) return DAY_CAUSE_TEXT[said[0]].ask!;
  return said.map((c) => firstSentence(DAY_CAUSE_TEXT[c].ask!)).join(' ');
}

export const firstSentence = (text: string) => { const i = text.indexOf('. '); return i < 0 ? text : text.slice(0, i + 1); };

// Een datum kiezen (Week, Vandaag) op een dag die dicht is: dezelfde zin als slepen ("Dinsdag 17 november valt nog in je
// ziekte."), en de verplaatsing gaat niet door (Warden, 16 november). Niets als de dag kan of eerst vraagt.
export function keptRefusal(context: MoveContext, template: SessionTemplate | undefined, date: string, asOf: string): string | undefined {
  if (!template) return undefined;
  const kept = keptDay(context, template, date, asOf);
  if (!kept || kept.asks.length > 0) return undefined;
  return DAY_CAUSE_TEXT[kept.reason].line(`${capitalize(weekdayLongNL(date))} ${formatDateNL(date)}`);
}

// De vraag bij een datum kiezen (Week, Vandaag), naast je rustdag die het blad zelf noemt (DecideOptions.restDay): zonder
// sportschool, verkouden of opbouw na ziekte. Niets als de dag kan of dicht is.
export function keptAsk(context: MoveContext, template: SessionTemplate | undefined, date: string, asOf: string): string | undefined {
  if (!template) return undefined;
  const asks = keptDay(context, template, date, asOf)?.asks.filter((c) => c !== 'rest') ?? [];
  return asks.length ? keptAskLine(asks) : undefined;
}

export function suggestMoveDates(
  sessions: PlannedSession[], // the session's week and the weeks around it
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
  const lastDay = addDays(ownWeek, 13); // through the end of next week
  const others = sessions.filter((s) => s.id !== sessionId && s.status !== 'skipped');

  const minutesOn = (date: string) => others
    .filter((s) => s.scheduledDate === date)
    .reduce((sum, s) => { const t = templateById.get(s.templateId); return t ? sum + resolveEffectiveFullDuration(t, date, program) : sum; }, 0);
  const ownMinutes = (date: string) => resolveEffectiveFullDuration(template, date, program);

  const fitsNormally = (date: string) => dayHasRoomFor(date, template, others, templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf);
  // ASCEND_HEURISTIC(UNSET-DAY-PAIRING-CAP): with no time set for a day,
  // planning treats it as full once it holds one session. Right for
  // automatic planning, but it leaves a 7-day week with nothing to suggest.
  // When the user asks to move, a day without its own time setting may
  // still take this session if the two together stay within 120 minutes
  // (unless pairing is switched off), ranked a little below a day that
  // fits normally.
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
    // ASCEND_HEURISTIC(FREE-DAY-FIRST): production feedback, a sheet offered two
    // days that already held a long training before the free day after them.
    // Sharing a day costs two days of distance, so a free day close by wins.
    const shared = others.some((s) => s.scheduledDate === date);
    candidates.push({ date, score: (sameWeek ? 0 : 7) + distance + (date < session.scheduledDate ? 0.5 : 0) + (normal ? 0 : 3) + (shared ? 2 : 0) });
  }

  return candidates
    .sort((a, b) => a.score - b.score || a.date.localeCompare(b.date))
    .slice(0, max)
    .map(({ date }) => ({ date, sameDay: others.filter((s) => s.scheduledDate === date).map((s) => templateById.get(s.templateId)?.name).filter((n): n is string => !!n) }))
    // Free days first, then the days it can share; each by date.
    .sort((a, b) => Number(a.sameDay.length > 0) - Number(b.sameDay.length > 0) || a.date.localeCompare(b.date))
    .map(({ date, sameDay }) => {
      return {
        date,
        free: sameDay.length === 0,
        note: sameDay.length === 0 ? 'Vrije dag' : `Met ${sameDay.join(' en ')}, samen ${minutesOn(date) + ownMinutes(date)} min`,
        proposal: proposeMove(sessions, templates, sessionId, date, recentLogs, program, dailyTimeBudget, sameDayPairingPreference, asOf),
      };
    });
}

// Rule SLEEP-PATTERN. Trigger: two weeks of short sleep (`sleepPattern.ts`), never one night. Effect: the hardest run
// of the coming seven days becomes an easy run on the same day, as long as it was. Research finds the harm of short
// sleep in intensity and says nothing about a share of volume, so the volume stays. Always a proposal with Akkoord. It
// gives way to every other open proposal and leaves a test, a race and the last two weeks before a race alone.

import type { PlanChangeItem } from '../../models/planChange';
import type { SessionTemplate } from '../../models/training';
import { addDays, daysBetween, formatWeekdayDateNL, localDateOf, mondayOfWeek } from '../../utils/dates';
import { shortSleepLabel } from '../body/shortNight';
import type { SleepPattern } from '../body/sleepPattern';
import { activeReentry } from '../body/reentry';
import { isHardRun } from '../planning/scheduler';
import { plannedMinutesOf } from '../planning/substitutions';
import { idIsTestOrRace, isTestOrRace } from '../planning/templateRoles';
import { dayRules, mayPropose } from '../week/dayRules';
import { isFloorWeek } from '../week/floorWeeks';
import { coachText } from '../../text/coach';
import { proposal, recoveryWeekGuard, type Advice, type AdviceInputs } from './adviceShared';

const SLEEP_RULE = 'SLEEP-PATTERN' as const;
const text = coachText.sleep;
const EASY_RUN_ID = 'tpl_easy_run';
const AHEAD_DAYS = 6;
// The taper: what stands in the last two weeks before a race stays.
const RACE_DAYS = 14;
// After Akkoord the effect of an easier week has to show first, after Liever niet the answer holds for longer. Both
// are own choices, because research gives none.
const QUIET_AFTER_YES = 14;
const QUIET_AFTER_NO = 28;

const sleepAdviceId = (today: string) => `sleep:${mondayOfWeek(today)}`;

/** Whether an earlier answer still holds. */
export function sleepAdviceQuiet(responses: Readonly<Record<string, { response?: unknown; at?: unknown } | null | undefined>>, today: string): boolean {
  return Object.entries(responses).some(([id, r]) => {
    if (!id.startsWith('sleep:') || !r || typeof r.at !== 'string' || !r.at) return false;
    return daysBetween(localDateOf(r.at), today) < (r.response === 'declined' ? QUIET_AFTER_NO : QUIET_AFTER_YES);
  });
}

function fact(p: SleepPattern): string {
  if (p.averageMinutes !== undefined && p.averageMinutes < p.needMinutes) return text.average(shortSleepLabel(p.averageMinutes));
  return text.shortNights(p.shortInLastWeek);
}

const lower = (s: string) => `${s.charAt(0).toLowerCase()}${s.slice(1)}`;

/** `others`: every other open proposal of today. With one that touches these days this rule waits. */
export function sleepAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, others: readonly Advice[]): Advice[] {
  const sleep = inputs.sleep;
  if (!sleep || sleep.quiet || sleep.pattern.state !== 'short') return [];
  const today = inputs.asOf;
  const id = sleepAdviceId(today);
  if (inputs.respondedIds.has(id)) return [];
  const easyRun = templateById.get(EASY_RUN_ID);
  if (!inputs.program || !easyRun) return [];
  if (!mayPropose(today, inputs.illnessEpisodes) || recoveryWeekGuard(inputs)) return [];
  // A calmer return after a break already makes these days lighter.
  if (activeReentry(inputs.reentry?.weeks, today) || others.some((a) => a.ruleId === 'REENTRY')) return [];

  const from = inputs.placeFrom ?? today;
  const until = addDays(today, AHEAD_DAYS);
  const inWindow = (d: string | undefined) => !!d && d >= today && d <= until;
  const rowById = new Map(inputs.plannedSessions.map((s) => [s.id, s]));
  const touches = others.flatMap((a) => [a.proposal, ...(a.options ?? []).map((o) => o.proposal)]).flatMap((p) => p?.changes ?? [])
    .some((c) => [c.fromDate, c.toDate, c.newSessionDraft?.scheduledDate, c.plannedSessionId ? rowById.get(c.plannedSessionId)?.scheduledDate : undefined].some(inWindow));
  if (touches) return [];

  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const open = inputs.plannedSessions.filter((s) => s.status !== 'skipped' && !loggedIds.has(s.id) && s.scheduledDate >= today);
  // The user wants to be fresh for a test, and the taper has its own rest.
  if (open.some((s) => s.scheduledDate <= until && idIsTestOrRace(s.templateId, templateById))) return [];
  const races = [...(inputs.raceGoals ?? []).map((r) => r.raceDate), ...open.filter((s) => idIsTestOrRace(s.templateId, templateById)).map((s) => s.scheduledDate)];
  const nearRace = (d: string) => races.some((r) => r >= d && daysBetween(d, r) <= RACE_DAYS);

  const rules = dayRules({ today, leave: inputs.leave });
  const run = open
    .flatMap((s) => {
      const template = templateById.get(s.templateId);
      // A kind the user chose, a fixed appointment and a day of a holiday or trek stay as they are.
      if (!template || !isHardRun(template) || isTestOrRace(template) || s.scheduledDate < from || s.scheduledDate > until || s.fixed || s.kindFrom || s.leave) return [];
      if (nearRace(s.scheduledDate) || rules.holds(s.scheduledDate, 'off', 'trek') || isFloorWeek(s.scheduledDate, inputs.extraSession?.planChangeLog ?? [], inputs.plannedSessions)) return [];
      return [{ s, template, minutes: plannedMinutesOf(s, template, inputs.program), high: template.baseStressProfile?.intensity === 'high' }];
    })
    .sort((a, b) => Number(b.high) - Number(a.high) || b.minutes - a.minutes || a.s.scheduledDate.localeCompare(b.s.scheduledDate) || a.s.id.localeCompare(b.s.id))[0];
  if (!run) return [];

  const day = run.s.scheduledDate;
  const when = formatWeekdayDateNL(day);
  const lead = fact(sleep.pattern);
  const change = `${text.change(lower(run.template.name), when, lower(easyRun.name), run.minutes)} ${text.rest}`;
  const { title, why } = text;
  const item: PlanChangeItem = {
    plannedSessionId: run.s.id, action: 'move', fromDate: day, toDate: day, templateId: EASY_RUN_ID, plannedMinutes: run.minutes,
    reason: text.reason, generatedBy: ['engine/today/adviceSleep.ts', SLEEP_RULE],
  };
  return [{ id, trigger: 'plan_update', ruleId: SLEEP_RULE, title, lead, brief: text.brief(`${when.charAt(0).toUpperCase()}${when.slice(1)}`), effect: `${lead} ${change}`, why, priority: 1, proposal: proposal(title, [item], change, why) }];
}

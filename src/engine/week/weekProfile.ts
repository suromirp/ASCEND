// The mountain profile of the week: the load of each day, and one sentence about the heaviest day and the room between
// leg days. The load is minutes times effort (session RPE, Foster et al. 2001), as in `weeklyLoad`, split per day here.
// The unit means nothing by itself, the height only compares days and weeks. Room between leg days follows
// `legSpacingDays`, as in the planner. The planner places the weekend block on purpose, but the sentence still calls it
// too short.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, mondayOfWeek, weekDates, weekdayLongNL } from '../../utils/dates';
import { logDay, plannedByIdOf } from '../history/logDay';
import { countsAsTraining } from './weekLogs';
import { isIntentionalBackToBack, isWeekendBlockPair, legSpacingDays } from '../planning/scheduler';
import { isHeavyLegDay, makesHeavyLegDay } from '../planning/strengthStart';
import { weeklyLoad, type LoadInputs } from '../goals/standing';
import { capitalize } from '../../utils/capitalize';
import { weekText } from '../../text/week';

export interface DayLoad {
  date: string;
  // Minutes times effort, 0 on a rest day.
  load: number;
  minutes: number;
  // Something was done on this day (a log) or something still comes (planned).
  hasTraining: boolean;
  // A test with a warm-up counts in two parts (`LoadItem.split`), so the height is no longer simply minutes times
  // effort. The explanation says so.
  split?: boolean;
  // Planned strength on this day counts as you usually do it (`LoadItem.usual`), which the explanation says too.
  usual?: boolean;
  // The training that is heaviest for the legs, when there is one.
  legTemplate?: SessionTemplate;
  // A flat version stands here: no heavy leg day, but no rest for the legs either.
  flatLegs?: boolean;
  // A hike that the trek itself placed. Trek days follow each other on purpose, so they get no warning about rest.
  trekDay?: boolean;
  // A training of the light start with strength: the sentence then names the busiest day and not a heavy one.
  lightStart?: boolean;
}

export interface WeekProfileInputs extends Omit<LoadInputs, 'isRestWeek'> {
  weekStart: string;
  // The chosen way of training per planned training ("Waar train je?").
  places?: Readonly<Record<string, string>>;
}

/** The seven days of a week, from Monday to Sunday. */
export function dayLoads(inputs: WeekProfileInputs): DayLoad[] {
  const monday = mondayOfWeek(inputs.weekStart);
  const current = mondayOfWeek(inputs.today);
  const offset = Math.round(daysBetween(current, monday) / 7);
  // `weeklyLoad` runs from -weeksBack to +weeksAhead around the present week. For display, a log counts on the day of
  // its planned training (`logDay`). These are copies with another day, the log itself stays untouched.
  const plannedById = plannedByIdOf(inputs.plannedSessions);
  const shown = inputs.logs.map((l) => {
    const day = logDay(l, plannedById);
    return day === l.completedDate ? l : { ...l, completedDate: day };
  });
  const weeks = weeklyLoad({ ...inputs, logs: shown, usualLogs: inputs.usualLogs ?? inputs.logs }, Math.max(0, -offset), Math.max(0, offset));
  const week = weeks.find((w) => w.weekStart === monday);
  const byId = new Map(inputs.templates.map((t) => [t.id, t]));
  const logged = new Set(inputs.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const end = addDays(monday, 7);

  // Which templates stand on which day, for the leg days, with the same choice as `weeklyLoad`: what is done on the day
  // of doing, what still comes on its planned day, and nothing that was missed or skipped. When a loose log of a source
  // stands in for an open training, the load counts once, but the leg day stays that of the planned training.
  const rowsByDate = new Map<string, { t: SessionTemplate; heavy: boolean }[]>();
  const add = (date: string, t: SessionTemplate | undefined, log: SessionLog | undefined, place?: string) => {
    if (!t || t.type === 'recovery') return;
    rowsByDate.set(date, [...(rowsByDate.get(date) ?? []), { t, heavy: makesHeavyLegDay(t, log, place) }]);
  };
  for (const l of shown) if (l.completedDate >= monday && l.completedDate < end) add(l.completedDate, byId.get(l.templateId), l);
  for (const s of inputs.plannedSessions) {
    if (s.scheduledDate < monday || s.scheduledDate >= end || s.scheduledDate < inputs.today) continue;
    if (s.status === 'skipped' || logged.has(s.id)) continue;
    add(s.scheduledDate, byId.get(s.templateId), undefined, inputs.places?.[s.id]);
  }

  const trekDays = new Set(inputs.plannedSessions.filter((s) => s.leave?.role === 'placed' && s.status !== 'skipped').map((s) => s.scheduledDate));
  return weekDates(monday).map((date) => {
    const items = (week?.items ?? []).filter((i) => i.date === date);
    const rows = rowsByDate.get(date) ?? [];
    return {
      date,
      load: items.reduce((n, i) => n + i.load, 0),
      minutes: items.reduce((n, i) => n + i.minutes, 0),
      hasTraining: items.length > 0,
      ...(items.some((i) => i.split) ? { split: true } : {}),
      ...(items.some((i) => i.usual) ? { usual: true } : {}),
      legTemplate: rows.find((r) => r.heavy)?.t,
      ...(rows.some((r) => !r.heavy && isHeavyLegDay(r.t)) ? { flatLegs: true } : {}),
      ...(trekDays.has(date) ? { trekDay: true } : {}),
      ...(rows.some((r) => r.t.startStage) ? { lightStart: true } : {}),
    };
  });
}

/**
 * For "2 van 5 gedaan": what is planned, with a skipped training as planned and not done, and how much of it has a
 * log. Done is never a flag.
 */
export function weekProgress(sessions: PlannedSession[], logs: SessionLog[], templateById: Map<string, SessionTemplate>, leftOut?: (id: string) => boolean): { done: number; total: number } {
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  let done = 0;
  let total = 0;
  for (const s of sessions) {
    if (!countsAsTraining(s, templateById.get(s.templateId), leftOut)) continue;
    total++;
    if (logged.has(s.id)) done++;
  }
  return { done, total };
}

const NUMBER_WORDS = ['geen', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes'];
const words = (n: number) => NUMBER_WORDS[n] ?? String(n);
// "Benen A (zwaar)" becomes "Benen A": the addition belongs in the list and not in the sentence.
const shortName = (t: SessionTemplate) => t.name.replace(/\s*\([^)]*\)\s*$/, '');

/**
 * `around` holds the Sunday before and the Monday after the week. A leg day there counts for the room between
 * pairs, or the sentence would say there is enough while the long run of Sunday is followed by a leg day on Monday.
 * An edge counts only when it borders directly on the week.
 */
export function ridgeSentence(days: DayLoad[], today: string, around?: { before?: DayLoad; after?: DayLoad }): string {
  const peak = days.reduce<DayLoad | undefined>((best, d) => (d.load > (best?.load ?? 0) ? d : best), undefined);
  const past = (days.at(-1)?.date ?? today) < today;
  // A past week may have had trainings that did not count, such as a missed one, so "Deze week staat er geen training"
  // would not be true then.
  if (!peak) return past ? 'Die week telde geen training mee in de belasting.' : 'Deze week staat er geen training.';
  const heaviest = `${capitalize(weekdayLongNL(peak.date))} ${past || peak.date < today ? 'was' : 'is'} je zwaarste dag.`;

  if (days.some((d) => d.lightStart) && !days.some((d) => d.legTemplate)) return heaviest.replace('zwaarste', 'drukste');

  const own = days.filter((d) => d.legTemplate);
  const first = days[0];
  const last = days.at(-1);
  const before = around?.before?.legTemplate && first && daysBetween(around.before.date, first.date) === 1 ? around.before : undefined;
  const after = around?.after?.legTemplate && last && daysBetween(last.date, around.after.date) === 1 ? around.after : undefined;
  const legs = [...(before ? [before] : []), ...own, ...(after ? [after] : [])];
  // Without a leg day of its own, the edges can form no pair: they are more than a week apart.
  if (own.length === 0) return `${heaviest} Geen zware beendag.`;
  // Hard on the flat right beside a leg day leaves the legs no room, and the check in Week may say so.
  const beside = [around?.before, ...days, around?.after].some((d) => !!d?.flatLegs && legs.some((l) => Math.abs(daysBetween(d.date, l.date)) <= 1));
  if (legs.length === 1) return `${heaviest} ${weekText.oneLegDay(shortName(legs[0].legTemplate!), !beside)}`;

  // Per pair of leg days in a row: is there enough room by the rule of the planner?
  interface Pair { first: DayLoad; second: DayLoad; gap: number; need: number; intended: boolean; trek: boolean }
  const pairs: Pair[] = [];
  for (let i = 1; i < legs.length; i++) {
    const first = legs[i - 1];
    const second = legs[i];
    pairs.push({
      first, second,
      gap: daysBetween(first.date, second.date),
      // As the planner: the day after the long run only when the day before it was not a heavy leg day too.
      need: Math.max(legSpacingDays(first.legTemplate!, second.legTemplate!), i >= 2 && daysBetween(legs[i - 2].date, first.date) === 1 ? 1 : 0),
      // Two days of one trek follow each other by design.
      trek: !!first.trekDay && !!second.trekDay,
      // A pair is on purpose only when the days really follow each other. With a day between them the normal rule
      // holds.
      intended: (daysBetween(first.date, second.date) === 1 && isIntentionalBackToBack(first.legTemplate!, second.legTemplate!)) || (!!first.trekDay && !!second.trekDay),
    });
  }
  const names = (p: Pair) => `${shortName(p.first.legTemplate!)} en ${shortName(p.second.legTemplate!)}`;
  // "zit één dag" and "zitten vier dagen": the verb follows the number of days.
  const between = (p: Pair) => {
    const d = p.gap - 1;
    const verb = d > 1 ? (past ? 'zaten' : 'zitten') : past ? 'zat' : 'zit';
    return `${verb} ${d === 0 ? 'geen hele dag' : d === 1 ? 'één dag' : `${words(d)} dagen`}`;
  };

  // The worst pair first: what is too short, also the weekend block, and only then the tightest pair that still has
  // enough. The days of one trek, and a pair on purpose that is not the weekend block, are left out because you cannot
  // change them.
  const fixed = (p: Pair) => p.trek || (p.intended && !isWeekendBlockPair(p.first.legTemplate!, p.second.legTemplate!));
  const short = pairs.filter((p) => !fixed(p) && p.gap <= p.need)
    .sort((a, b) => (a.gap - a.need) - (b.gap - b.need) || a.gap - b.gap || Number(a.intended) - Number(b.intended))[0];
  if (short) {
    const hours = (short.need + 1) * 24;
    const line = `${heaviest} Let op: tussen ${names(short)} ${between(short)}, liefst ${hours} uur.`;
    return short.intended && isWeekendBlockPair(short.first.legTemplate!, short.second.legTemplate!) ? `${line} Dat ${past ? 'was' : 'is'} het weekendblok, instelbaar bij Mijn week.` : line;
  }
  const regular = pairs.filter((p) => !fixed(p)).sort((a, b) => (a.gap - a.need) - (b.gap - b.need))[0];
  if (regular) {
    const margin = regular.gap - regular.need - 1;
    const verdict = margin >= 1 ? 'ruim genoeg' : 'net genoeg';
    return `${heaviest} Tussen ${names(regular)} ${between(regular)}${beside ? '' : `, ${verdict}`}.`;
  }
  if (pairs.every((p) => p.trek)) return `${heaviest} De tochtdagen liggen bewust achter elkaar.`;
  return `${heaviest} ${names(pairs.find((p) => !p.trek) ?? pairs[0])} liggen bewust achter elkaar, op vermoeide benen.`;
}

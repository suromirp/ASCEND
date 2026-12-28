// A running race: whether the goal time fits, or how your longest run grows toward the day. While you still walk and jog
// it is about how long you jog in one go. Pure.

import { standingText } from '../../../text/standing';
import { daysBetween, formatDayMonthNL } from '../../../utils/dates';
import { formatRaceTime } from '../../running/racePrediction';
import { goalDetailsOf } from '../goalLabels';
import { TEST_RUN_ID } from '../../today/adviceTestRun';
import { formatNumberNL } from '../../../utils/number';
import { withoutLog } from '../../history/logDay';
import { jogWeeks, longestWeeks, type JogLine, type WeekLine } from './weekLines';
import { longestRunRow, volumeRow } from './rows';
import type { GoalAnswer, StandingInputs, AnswerPicture, AnswerRow } from './answerTypes';
import { comingDay, onComingDay, timeText } from './words';

/** `verdict` when the answer is not simply being on course. */
export interface OwnAnswer { answer: Omit<GoalAnswer, 'answer' | 'line'> & { verdict?: string }; lines: string[]; rows: (AnswerRow | undefined)[] }

const text = standingText.run;

/** A week without this training is no gap in what you can do: the line goes straight to the next one. */
function bridged(values: readonly (number | null)[]): (number | null)[] {
  return values.map((v, n) => {
    if (v !== null) return v;
    const before = values.findLastIndex((x, k) => k < n && x !== null);
    const after = values.findIndex((x, k) => k > n && x !== null);
    const [a, b] = [values[before] ?? null, values[after] ?? null];
    return a === null || b === null ? null : a + ((b - a) * (n - before)) / (after - before);
  });
}

/** The end of a chart is the last week it shows, or the day itself when the plan reaches it. */
export function linePicture(line: WeekLine, o: { sport: 'run' | 'mountain'; label: string; goal?: number; until?: string; end?: string }): AnswerPicture | undefined {
  const { values } = line;
  const known = values.filter((v) => v !== null);
  if (known.length < 2) return undefined;
  const lastWeek = new Date(Date.parse(`${line.from}T12:00:00Z`) + (values.length - 1) * 7 * 86_400_000).toISOString().slice(0, 10);
  const goal = o.goal !== undefined && line.complete ? o.goal : undefined;
  const { longest } = line;
  return {
    kind: 'line', sport: o.sport, label: o.label, values: bridged(values), planned: line.nowIndex + 1, startLabel: timeText(known[0]), endLabel: timeText(goal ?? known[known.length - 1]),
    axis: { start: formatDayMonthNL(line.from), end: formatDayMonthNL(o.end ?? (goal !== undefined && o.until ? o.until : lastWeek)) },
    ...(longest ? { now: { index: longest.index, label: text.nowAt(timeText(longest.minutes)) } } : {}), ...(goal === undefined ? {} : { goal }),
  };
}

function jogging(jog: JogLine, i: StandingInputs, line: WeekLine | undefined): OwnAnswer {
  const now = jog.longest.minutes;
  const picture = linePicture(jog, { sport: 'run', label: text.jogChart, ...(jog.whole ? { end: jog.whole.date } : {}) });
  const out = line?.longest?.minutes;
  return {
    answer: { state: 'jog', ...(picture ? { picture } : {}) },
    lines: [text.jog(now), jog.whole ? text.jogTo(comingDay(jog.whole.date, i.today), jog.whole.minutes) : jog.first < now ? text.jogFrom(jog.first) : ''].filter(Boolean),
    rows: [out ? { id: 'out', question: standingText.rows.longestOut, answer: timeText(out) } : undefined],
  };
}

/** The place of the range and of your goal on one line, with room beside both. */
function timeBand(fast: number, slow: number, goal: number): { from: number; width: number; mark: number } {
  const [lo, hi] = [Math.min(fast, goal), Math.max(slow, goal)];
  const span = Math.max(hi - lo, 0.01);
  // The outer labels stay on the screen.
  const place = (v: number) => 14 + (72 * (v - lo)) / span;
  return { from: place(fast), width: Math.max(place(slow) - place(fast), 3), mark: place(goal) };
}

const upcomingTest = (i: StandingInputs): string | undefined => withoutLog(i.plannedSessions, i.logs)
  .filter((s) => s.templateId === TEST_RUN_ID && s.status !== 'skipped' && s.scheduledDate >= i.today).map((s) => s.scheduledDate).sort()[0];

export function raceAnswer(i: StandingInputs): OwnAnswer | undefined {
  const { goal, expected } = i;
  if (!goal) return undefined;
  if (!goal.targetDate) return { answer: { state: 'course' }, lines: [], rows: [longestRunRow(i, longestWeeks(i, 'running', i.today)), volumeRow(i)] };
  const line = longestWeeks(i, 'running', goal.targetDate);
  const jog = jogWeeks(i);
  if (jog) return jogging(jog, i, line);
  const longest = longestRunRow(i, line);
  // "Nooit" at the gap to your goal time keeps the verdict on Ascend.
  const target = i.gapShown === false ? undefined : goalDetailsOf(goal).targetMinutes;
  const due = i.advice.find((a) => a.ruleId === 'TEST-DUE');
  const step = due && { kind: 'advice' as const, label: text.step, adviceId: due.id };
  const { forecast } = expected ?? {};
  if (forecast && target) {
    const time = formatRaceTime(target);
    const { ends, verdict } = forecast;
    const beyond = verdict === 'beyond';
    const hi = ends.unit ? standingText.run[ends.unit](ends.to) : ends.to;
    const lines = [text.expect(formatDayMonthNL(goal.targetDate), ends.from, hi), beyond ? text.stays : verdict === 'solid' ? '' : text.keepRunning].filter(Boolean);
    const often = forecast.habit;
    return {
      answer: {
        state: beyond ? 'beyond' : verdict === 'edge' ? 'edge' : 'possible', verdict: beyond ? text.beyond(time) : verdict === 'edge' ? text.tight(time) : text.possible(time), warn: beyond,
        picture: { kind: 'time', ...timeBand(forecast.fast, forecast.slow, target), goal: text.goal(time), lo: ends.from, hi: ends.unit === 'hours' ? standingText.hours(ends.to) : ends.unit ? standingText.minutes(ends.to) : ends.to, out: target < forecast.fast },
        ...(step ? { step } : {}),
      },
      lines,
      rows: [often && often.done < 0.8 * often.planned && daysBetween(i.today, goal.targetDate) >= 21
        ? { id: 'helps', question: text.helps, answer: text.often(often.planned, formatNumberNL(often.done, 1)), picture: { kind: 'part', share: Math.min(1, often.done / often.planned), color: 'run' }, target: { to: '/stand/ritme', from: true } } : undefined,
      longest, volumeRow(i)],
    };
  }
  const picture = line && linePicture(line, { sport: 'run', label: text.chart, until: goal.targetDate });
  const now = line?.longest?.minutes;
  const grown = line?.first !== undefined && now !== undefined && now > line.first && now >= (line.peak ?? 0) ? text.grew(timeText(line.first), timeText(now)) : now === undefined ? undefined : text.longest(timeText(now));
  const test = upcomingTest(i);
  const unsure = target && expected?.status === 'none' ? (test ? text.planned(formatRaceTime(target), onComingDay(test, i.today)) : text.noTest(formatRaceTime(target))) : undefined;
  const next = line?.ahead !== undefined && now !== undefined && line.ahead > now ? text.ahead(timeText(line.ahead)) : undefined;
  const lines = [grown, unsure ?? next].filter((l) => l !== undefined);
  return {
    answer: { state: unsure ? 'noTest' : 'course', ...(picture ? { picture } : {}), ...(step ? { step } : {}) },
    lines, rows: unsure ? [longest, volumeRow(i)] : [i.strengthOn ? undefined : longest, undefined],
  };
}


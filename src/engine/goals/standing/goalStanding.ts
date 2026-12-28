// The one answer of "Je stand". The first that holds wins: being ill, the day itself, pain, a plan that has yet to begin,
// a pause, and only then how you are doing. It reads what the app already works out and changes nothing. Every sentence
// says only what is in the logs or the plan. Decision: ascend-admin/docs/decisions/2026-12-28-stand-one-answer.md. Pure.

import { standingText } from '../../../text/standing';
import { PHASE_TAPER } from '../../../models/program';
import type { InjuryNote } from '../../../models/injury';
import { capitalize } from '../../../utils/capitalize';
import { daysBetween, resolveProgramWeek } from '../../../utils/dates';
import { activeIllness, rampDays, recoveryRamp } from '../../body/illness';
import { openComplaints } from '../../body/bodyMap';
import { PAIN_SPOT_RULE } from '../../body/painProposal';
import { activeReentry } from '../../body/reentry';
import { isLegSpot } from '../../body/legSpots';
import { isPauseDay } from '../../week/leave';
import { withoutLog } from '../../history/logDay';
import { isPlainWalk, isRestTemplate } from '../../history/sports';
import { notStartedYet } from '../../planning/freshStart';
import { adherenceStatus } from '../../route/onCourse';
import { goalTiming } from '../goalRoute';
import { goalKindOf } from '../goalLabels';
import { bodyRow, heldRow, missedRow, longestRunRow, spotRoute, spotWord, strengthRow, thisWeekRow } from './rows';
import { longestWeeks } from './history';
import { raceAnswer } from './race';
import { directionAnswer } from './direction';
import { liftsAnswer } from './lifts';
import { trekAnswer } from './trek';
import type { GoalStanding, GoalAnswer, StandingInputs, AnswerRow } from './types';
import { comingDay, pastDay } from './words';

const text = standingText;

/** After this a complaint that is still open no longer comes first; the row about your body keeps naming it. */
const PAIN_FIRST_DAYS = 14;
const MOST_ROWS = 3;

interface Found { answer: GoalAnswer; rows: (AnswerRow | undefined)[]; body?: false }

const adviceOf = (i: StandingInputs, rule: string) => i.advice.find((a) => a.ruleId === rule);

function ill(i: StandingInputs): Found | undefined {
  const episode = activeIllness(i.illness);
  if (!episode) return undefined;
  const t = text.ill;
  const line = { above_neck: t.above, below_neck: t.below, stomach: t.stomach }[episode.kind];
  const day = pastDay(episode.startDate, i.today);
  return {
    answer: { state: 'ill', answer: t.answer, line: line(day), warn: true, step: { kind: 'recover', label: t.step } },
    rows: [
      { id: 'since', question: t.since, answer: t.sinceDays(capitalize(day), daysBetween(episode.startDate, i.today)) },
      { id: 'after', question: t.after, answer: t.calm(rampDays(episode, i.today)) },
      ...(i.goal ? [{ id: 'goal', question: t.goal, answer: t.goalStays }] : []),
    ],
    body: false,
  };
}

function underway(i: StandingInputs): Found | undefined {
  const { goal } = i;
  if (!goal || goalTiming(goal, i.today).state !== 'underway') return undefined;
  const t = text.underway;
  const race = goalKindOf(goal) === 'run_race';
  return { answer: { state: 'underway', answer: race ? t.race : t.trek, line: race ? t.raceLine : t.trekLine }, rows: [] };
}

/** The score you gave with a log that names this spot, newest first. An older log without a score has none. */
function scores(i: StandingInputs, note: InjuryNote): number[] {
  const spot = spotWord(note);
  return i.logs.filter((l) => l.completedDate <= i.today && daysBetween(l.completedDate, i.today) <= 28)
    .flatMap((l) => (l.painReports ?? []).filter((p) => p.area.toLowerCase().includes(spot) && p.score > 0).map((p) => ({ at: l.completedAt, day: l.completedDate, score: p.score })))
    .sort((a, b) => b.at.localeCompare(a.at)).map((p) => p.score);
}

function pain(i: StandingInputs): Found | undefined {
  const note = openComplaints([...i.injuries], i.today).find((n) => n.severity !== 'licht' && daysBetween(n.date, i.today) <= PAIN_FIRST_DAYS);
  if (!note) return undefined;
  const t = text.pain;
  const spot = spotWord(note);
  const found = scores(i, note);
  const fromLog = i.logs.find((l) => l.id === note.fromLogId);
  const score = fromLog?.painReports?.find((p) => p.area.toLowerCase().includes(spot))?.score;
  const day = pastDay(note.date, i.today);
  const calmer = adviceOf(i, PAIN_SPOT_RULE);
  const [now, was] = found;
  const target = { to: spotRoute(note) };
  const can = isLegSpot(note.bodyPart) ? (i.strengthOn ? t.upper : t.bike) : t.walk;
  return {
    answer: {
      state: 'pain', answer: t.answer(spot), warn: true,
      line: `${score ? t.scored(day, score) : t.noted(day)} ${calmer ? t.proposal : t.careful}`,
      ...(calmer ? { step: { kind: 'advice' as const, label: t.step, adviceId: calmer.id } } : {}),
    },
    rows: [
      { id: 'pain', question: t.question(spot), answer: now === undefined ? t.level[note.severity] : was === undefined || was === now ? t.score(now) : t.scoreWas(now, was), target,
        ...(now === undefined ? {} : { picture: { kind: 'bars' as const, shares: found.slice(0, 4).reverse().map((s) => s / 10), color: 'warning' as const } }) },
      { id: 'can', question: t.can, answer: can, target },
      { id: 'look', question: note.severity === 'ernstig' ? t.bad : t.longer, answer: t.look, target },
    ],
    body: false,
  };
}

/** The first training still to come that is no rest and no plain walk. */
function nextTraining(i: StandingInputs): { name: string; day: string } | undefined {
  const names = new Map(i.templates.filter((t) => !isRestTemplate(t) && !isPlainWalk(t)).map((t) => [t.id, t.name]));
  return withoutLog(i.plannedSessions, i.logs)
    .filter((s) => s.scheduledDate >= i.today && s.status !== 'skipped')
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order)
    .flatMap((s) => { const name = names.get(s.templateId); return name === undefined ? [] : [{ name, day: s.scheduledDate }]; })[0];
}

function begin(i: StandingInputs): Found | undefined {
  const t = text.begin;
  const waits = notStartedYet(i.program, i.today, i.plannedSessions, i.logs);
  const next = nextTraining(i);
  const first = next && { id: 'next', question: i.logs.length === 0 ? t.next : t.nextAgain, answer: t.what(next.name, comingDay(next.day, i.today)), target: { to: '/week' } };
  if (waits) return { answer: { state: 'notYet', answer: t.notYet, line: t.notYetLine(comingDay(waits.from, i.today)) }, rows: [first], body: false };
  if (i.logs.length === 0) return { answer: { state: 'first', answer: t.first, line: t.firstLine }, rows: [first, thisWeekRow(i)], body: false };
  return undefined;
}

/** Days since the last training that is no rest. */
function daysOff(i: StandingInputs): number | undefined {
  const rest = new Set(i.templates.filter(isRestTemplate).map((t) => t.id));
  const last = i.logs.filter((l) => l.completedDate <= i.today && !rest.has(l.templateId)).map((l) => l.completedDate).sort().at(-1);
  return last === undefined ? undefined : daysBetween(last, i.today);
}

function away(i: StandingInputs): Found | undefined {
  const t = text.away;
  if (isPauseDay(i.today, i.leave)) return { answer: { state: 'awayNow', answer: t.now, line: t.nowLine }, rows: [heldRow(i, 'progress')] };
  const back = adviceOf(i, 'REENTRY');
  const line = longestWeeks(i, 'running', i.goal?.targetDate ?? i.today);
  const rows = [heldRow(i, 'progress'), i.goal && goalKindOf(i.goal) === 'run_race' ? longestRunRow(i, line) : undefined];
  if (back) {
    const days = daysOff(i);
    return {
      answer: { state: 'back', answer: t.was, line: days !== undefined && days > 7 ? t.wasDays(days) : t.wasLittle, step: { kind: 'advice', label: t.step, adviceId: back.id } }, rows,
    };
  }
  const until = [activeReentry(i.reentryWeeks, i.today)?.until, recoveryRamp(i.illness, i.today)?.until].filter((d) => d !== undefined).sort().at(-1);
  return until ? { answer: { state: 'building', answer: t.back, line: t.backLine(comingDay(until, i.today)) }, rows } : undefined;
}

/** Every plan with a goal, by what was done of what was planned. */
function course(i: StandingInputs): Found | undefined {
  const { adherence: a, goal } = i;
  if (!goal) return undefined;
  const kind = goalKindOf(goal);
  if (!a.enough) {
    const race = kind === 'run_race' ? raceAnswer(i) : undefined;
    // A test already says whether the time fits, also in the first weeks.
    if (race?.answer.verdict) return { answer: { ...race.answer, answer: race.answer.verdict, line: race.lines.join(' ') }, rows: [thisWeekRow(i), race.rows[1]] };
    const picture = race?.answer.picture;
    const rest = new Set(i.templates.filter(isRestTemplate).map((t) => t.id));
    const done = i.logs.filter((l) => !rest.has(l.templateId)).length;
    const next = nextTraining(i);
    return {
      answer: { state: 'started', answer: text.begin.going, line: text.begin.goingLine(done), ...(picture ? { picture } : {}) },
      rows: [thisWeekRow(i), next && { id: 'next', question: text.begin.nextAgain, answer: text.begin.what(next.name, comingDay(next.day, i.today)), target: { to: '/week' } }],
    };
  }
  const did = text.course.did(a.done, a.planned, a.weeks);
  const longest = () => (kind === 'run_race' ? longestRunRow(i, longestWeeks(i, 'running', goal.targetDate ?? i.today)) : undefined);
  if (adherenceStatus(a) === 'behind') {
    return {
      answer: { state: 'behind', answer: text.course.behind, line: `${did} ${text.course.catchUp}`, warn: true, step: { kind: 'go', label: text.course.fewer, to: 'planning', jumpTo: 'bundel-dagen' } },
      rows: [missedRow(i), longest(), heldRow(i, 'warning')],
    };
  }
  if (kind === 'stronger' && i.strengthOn) return liftsAnswer(i);
  const own = kind === 'run_race' ? raceAnswer(i) : trekAnswer(i);
  if (!own) return undefined;
  const nearly = adherenceStatus(a) === 'nearly';
  const phase = i.program ? resolveProgramWeek(i.program, i.today)?.phase.id : undefined;
  // The first sentence stays: the second one gives way to what this week is for.
  const [first, second] = own.lines;
  const last = phase === PHASE_TAPER ? text.course.taper : i.restWeek ? text.course.light : second;
  const lead = nearly && !own.answer.verdict ? did : first ?? did;
  const { verdict, ...answer } = own.answer;
  return {
    answer: { ...answer, answer: verdict ?? (nearly ? text.course.nearly : text.course.on), state: verdict ? answer.state : nearly ? 'nearly' : answer.state, line: [lead, ...(last && last !== lead ? [last] : [])].join(' ') },
    rows: [...own.rows, strengthRow(i), heldRow(i, kind === 'run_race' ? 'run' : 'mountain')],
  };
}

function whenOf(i: StandingInputs): string | undefined {
  const { goal, direction } = i;
  if (!goal) return direction ? text.week.per(direction.target) : undefined;
  const timing = goalTiming(goal, i.today);
  if (timing.state === 'past') return text.when.past;
  if (timing.state === 'underway') return timing.days > 1 ? text.when.dayOf(timing.day, timing.days) : text.when.today;
  if (timing.state !== 'ahead' || !goal.targetDate) return undefined;
  const days = daysBetween(i.today, goal.targetDate);
  return days < 14 ? text.when.days(days) : text.when.weeks(timing.weeksLeft);
}

function closing(i: StandingInputs): Found | undefined {
  if (i.goal || !i.closing) return undefined;
  const t = text.done;
  return { answer: { state: 'done', answer: t.answer, line: t.line, step: { kind: 'go', label: t.step, to: '/ascend' } }, rows: [] };
}

function direction(i: StandingInputs): Found {
  const own = i.direction && (i.direction.id === 'stronger' && i.strengthOn ? liftsAnswer(i) : directionAnswer(i, i.direction));
  return own ?? { answer: { state: 'first', answer: text.begin.first, line: text.begin.firstLine }, rows: [] };
}

export function goalStanding(i: StandingInputs): GoalStanding {
  const found = ill(i) ?? underway(i) ?? pain(i) ?? begin(i) ?? away(i) ?? closing(i) ?? course(i) ?? direction(i);
  const own = found.rows.filter((r) => r !== undefined).filter((r, n, all) => all.findIndex((o) => o.id === r.id) === n);
  const rows = found.body === false ? own.slice(0, MOST_ROWS) : [...own.slice(0, MOST_ROWS - 1), bodyRow(i)];
  const when = found.answer.state === 'done' ? text.when.past : whenOf(i);
  return { ...found.answer, name: (i.goal ?? (found.answer.state === 'done' ? i.closing : undefined))?.name ?? i.direction?.label ?? text.noGoal, ...(when ? { when } : {}), rows };
}


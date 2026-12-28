// Without a goal with a day: whether you keep up the week you chose. Doing enough is enough; it never asks for more. Pure.

import { standingText } from '../../../text/standing';
import { addDays, daysBetween, mondayOfWeek } from '../../../utils/dates';
import { logDay, plannedByIdOf } from '../../history/logDay';
import { isRestTemplate } from '../../history/sports';
import { loggedMinutes } from '../../history/sessionStatus';
import { heldRow, volumeRow } from './rows';
import type { DirectionWeeks, GoalAnswer, StandingInputs, AnswerRow } from './answerTypes';

const text = standingText.week;
// A week counts as held from this share of what it asked: a few minutes short is no missed week.
const HELD_SHARE = 0.9;
const LEAST_WEEKS = 2;
const LOOK_BACK = 6;
/** More than this apart is a change, less is the same week. */
const GREW = 1.1;

const mean = (list: number[]) => list.reduce((n, v) => n + v, 0) / list.length;
const round5 = (n: number) => Math.round(n / 5) * 5;

function moved(i: StandingInputs, from: string, days: number): { day: number; minutes: number; strength: boolean }[] {
  const byId = plannedByIdOf(i.plannedSessions);
  return i.logs.flatMap((l) => {
    const day = daysBetween(from, logDay(l, byId));
    return day >= 0 && day < days ? [{ day, minutes: loggedMinutes(l) ?? 0, strength: l.type === 'strength' }] : [];
  });
}

function easy(i: StandingInputs): { answer: GoalAnswer; rows: (AnswerRow | undefined)[] } {
  const monday = mondayOfWeek(i.today);
  const week = moved(i, monday, 7);
  const four = moved(i, addDays(monday, -21), 28);
  const done = Array.from({ length: 7 }, (_, d) => week.some((m) => m.day === d));
  const perWeek = [0, 1, 2, 3].map((w) => four.filter((m) => Math.floor(m.day / 7) === w).length);
  return {
    answer: {
      state: 'easy', answer: text.moved(week.length), line: week.length === 0 ? text.openLine : text.movedLine(Math.round(week.reduce((n, m) => n + m.minutes, 0))),
      picture: { kind: 'days', done, today: daysBetween(monday, i.today) },
    },
    rows: [{ id: 'four', question: text.fourWeeks, answer: text.times(four.length), picture: { kind: 'bars', shares: perWeek.map((n) => n / Math.max(1, ...perWeek)), color: 'progress' }, target: { to: '/history' } }],
  };
}

export function directionAnswer(i: StandingInputs, d: DirectionWeeks): { answer: GoalAnswer; rows: (AnswerRow | undefined)[] } {
  const now = d.weeks.at(-1);
  if (d.id === 'easy' || !now) return easy(i);
  const behind = d.weeks.slice(0, -1).slice(-LOOK_BACK);
  const full = behind.filter((w) => !w.off);
  const pause = full.length < behind.length;
  const held = full.filter((w) => w.minutes >= HELD_SHARE * w.target).length;
  // A lighter week is less on purpose, so it stays beside the comparison.
  const plain = full.filter((w) => !w.light);
  const [from, to] = plain.length >= 4 ? [round5(mean(plain.slice(0, 2).map((w) => w.minutes))), round5(mean(plain.slice(-2).map((w) => w.minutes)))] : [0, 0];
  const grew = d.id === 'improve' && from > 0 && to >= GREW * from;
  const most = held * 2 > full.length;
  const picture = { kind: 'weeks' as const, label: text.chart(Math.round(now.minutes)), minutes: d.weeks.map((w) => Math.round(w.minutes)), asks: now.target };
  const light = i.restWeek ? standingText.course.light : undefined;
  const say = (...lines: (string | undefined)[]) => lines.filter((l) => l !== undefined).join(' ');
  // What your week asks today, only when it asked that all along; else each week beside its own number.
  const heldLine = text.heldLine(held, full.length, full.every((w) => w.target === now.target) ? now.target : undefined);
  const answer: GoalAnswer = full.length < LEAST_WEEKS ? { state: 'week-first', answer: text.building, line: pause ? text.pause : text.first, picture }
    : grew ? { state: 'week-more', answer: text.more, line: say(text.moreLine(from, to), light), picture }
    : most ? { state: 'week-steady', answer: text.steady, line: say(heldLine, light ?? (pause ? text.pause : text.enough)), picture }
    : { state: 'week-less', answer: text.less, line: `${heldLine} ${pause ? text.pause : text.smaller}`, picture, step: { kind: 'go', label: text.step, to: 'doel', jumpTo: 'weekbudget' } };
  const recovery = new Set(i.templates.filter(isRestTemplate).map((t) => t.id));
  const four = moved({ ...i, logs: i.logs.filter((l) => !recovery.has(l.templateId)) }, addDays(mondayOfWeek(i.today), -21), 28);
  const strength = four.filter((m) => m.strength).length;
  return {
    answer,
    rows: [
      { id: 'week', question: text.row, answer: text.of(Math.round(now.minutes), now.target), picture: { kind: 'part', share: Math.min(1, now.minutes / Math.max(1, now.target)), color: 'progress' }, target: { to: '/ascend' } },
      i.strengthOn && four.length > 0 ? { id: 'kinds', question: text.kinds, answer: text.kindsOf(four.length - strength, strength), picture: { kind: 'split', share: (four.length - strength) / four.length }, target: { to: '/history' } } : heldRow(i, 'progress') ?? volumeRow(i),
    ],
  };
}

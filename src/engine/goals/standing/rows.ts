// The rows of "Je stand": each one question, one answer and at most one small picture, and each leads to the screen
// that shows more. At most three, and your body is always the last. Pure.

import { standingText } from '../../../text/standing';
import { formatNumberNL } from '../../../utils/number';
import { mondayOfWeek } from '../../../utils/dates';
import { plannedRaceMinutes } from '../../running/raceMinutes';
import { spotForComplaint } from '../../body/bodyMap';
import { openPain, spotWord } from './openPain';
import type { InjuryNote } from '../../../models/injury';
import { LAST_DESCENT, type MeterPart } from '../goalReadiness';
import { goalDetailsOf } from '../goalLabels';
import { raceKm } from '../runGoalView';
import { mostMissed, runVolume, type WeekLine } from './weekLines';
import type { PictureColor, StandingInputs, AnswerRow } from './answerTypes';
import { clock, timeText } from './words';

const text = standingText.rows;
const RHYTHM = { to: '/stand/ritme', from: true } as const;
const FORGE = { to: '/forge' } as const;
const GOAL = { to: '/ascend' } as const;

const share = (now: number, need: number) => (need > 0 ? Math.min(1, now / need) : 0);

export const spotRoute = (note: InjuryNote): string => { const spot = spotForComplaint(note); return spot ? `/lichaam/${spot.id}` : '/lichaam'; };

export function bodyRow(i: StandingInputs): AnswerRow {
  const legs = text.legs[i.legs.level];
  const pain = openPain(i)[0]?.note;
  return {
    id: 'body', question: text.body, answer: pain ? text.withPain(legs, spotWord(pain)) : text.noPain(legs),
    picture: { kind: 'legs', level: 4 - i.legs.level, warn: i.legs.warn },
    target: pain ? { to: spotRoute(pain) } : { to: '/stand/benen', from: true },
  };
}

/** What you did of what was planned, over the finished weeks. */
export function heldRow(i: StandingInputs, color: PictureColor): AnswerRow | undefined {
  const { adherence: a } = i;
  if (!a.enough) return undefined;
  const reviews = [...a.reviews].sort((x, y) => x.weekStart.localeCompare(y.weekStart));
  return {
    id: 'held', question: text.held(a.weeks), answer: text.heldOf(a.done, a.planned),
    picture: { kind: 'bars', shares: reviews.map((r) => share(r.plannedWeek.done, r.plannedWeek.planned)), color }, target: RHYTHM,
  };
}

export function missedRow(i: StandingInputs): AnswerRow | undefined {
  const most = mostMissed(i);
  return most && { id: 'often', question: text.often, answer: text.oftenOf(most.name, most.missed.filter(Boolean).length, most.missed.length), picture: { kind: 'bars', shares: most.missed.map((m) => (m ? 1 : 0)), color: 'run' }, target: { to: '/week' } };
}

/** In km beside what the race asks. Without a distance in the logs in time, beside the time the race takes. */
export function longestRunRow(i: StandingInputs, line: WeekLine | undefined): AnswerRow | undefined {
  const details = i.goal ? goalDetailsOf(i.goal) : {};
  const part = i.readiness?.meters.find((m) => m.key === 'langsteLoop')?.parts[0];
  if (part && part.best > 0) return { id: 'longest', question: text.longestRun, answer: partText([part]), picture: { kind: 'part', share: part.share, color: 'run' }, target: GOAL };
  const minutes = line?.longest?.minutes;
  if (!minutes) return undefined;
  const need = plannedRaceMinutes({ distanceKm: raceKm(details), targetMinutes: details.targetMinutes });
  return {
    id: 'longest', question: text.longestRun, answer: minutes >= need ? timeText(minutes) : standingText.ofTime(clock(minutes), standingText.hours(clock(need))),
    picture: { kind: 'part', share: share(minutes, need), color: 'run' }, target: GOAL,
  };
}

const UNIT = { km: standingText.km, kg: standingText.strength.kg, m: standingText.metres, dagen: text.days };
const amount = (unit: MeterPart['unit'], n: number, digits = 0): string => (unit === 'min' ? timeText(n) : UNIT[unit](formatNumberNL(n, digits)));
const plain = (part: MeterPart, n: number): string => (part.unit === 'min' ? timeText(n) : formatNumberNL(n, part.unit === 'km' || part.unit === 'kg' ? 1 : 0));

/** Climb and descent together when both ask the same. Nothing done yet is said in words: "0 en 0" tells nobody anything. */
function partText(parts: readonly MeterPart[]): string {
  // The last descent is a moment, not an amount.
  if (parts[0].name === LAST_DESCENT) return parts[0].bestDate === undefined ? text.noDescent(Math.round(parts[0].best / 7)) : text.daysAgo(parts[0].best);
  const need = amount(parts[0].unit, parts[0].need, parts[0].unit === 'km' || parts[0].unit === 'kg' ? 1 : 0);
  if (parts.every((p) => p.best === 0)) return text.nothingOf(need);
  const same = parts.every((p) => p.need === parts[0].need);
  return same ? standingText.ofTime(parts.map((p) => plain(p, p.best)).join(text.and), need) : parts.map((p) => standingText.ofTime(plain(p, p.best), amount(p.unit, p.need))).join(text.and);
}

export function volumeRow(i: StandingInputs): AnswerRow | undefined {
  const v = runVolume(i);
  if (!v) return undefined;
  const top = Math.max(...v.weeks);
  const say = (n: number) => (v.unit === 'km' ? standingText.km(formatNumberNL(n, 0)) : timeText(n));
  return {
    id: 'volume', question: v.unit === 'km' ? text.kmWeek : text.minutesWeek, answer: v.before === undefined || say(v.before) === say(v.now) ? say(v.now) : standingText.wasBefore(say(v.now), v.unit === 'km' ? formatNumberNL(v.before, 0) : timeText(v.before)),
    picture: { kind: 'bars', shares: v.weeks.map((w) => share(w, top)), color: 'run' },
  };
}

/** What the goal asks, as Ascend measures it: the pack, the climb, the longest day. */
export function meterRows(i: StandingInputs, skip: readonly string[], color: PictureColor): AnswerRow[] {
  return (i.readiness?.meters ?? []).filter((m) => !skip.includes(m.key) && m.parts.length > 0)
    .map((m) => ({ id: `meter-${m.key}`, question: m.parts[0].name === LAST_DESCENT ? text.lastDescent : (text.meters as Record<string, string>)[m.key] ?? m.label, answer: partText(m.parts), picture: { kind: 'part' as const, share: m.share, color }, target: GOAL }));
}

export type LiftTrend = 'up' | 'same' | 'down' | 'early';

/** Half of your exercises or more decide: one that goes up is not getting stronger. */
export function liftTrend(lifts: StandingInputs['lifts']): { trend: LiftTrend; up: number; of: number } {
  const compared = lifts.flatMap((l) => (l.then === undefined ? [] : [l.now - l.then]));
  const up = compared.filter((d) => d > 0).length;
  const down = compared.filter((d) => d < 0).length;
  const of = compared.length;
  return { up, of, trend: of === 0 ? 'early' : up * 2 >= of && up > down ? 'up' : down * 2 > of ? 'down' : 'same' };
}

/** Beside a goal that is not strength. */
export function strengthRow(i: StandingInputs): AnswerRow | undefined {
  if (!i.strengthOn) return undefined;
  const { trend, up, of } = liftTrend(i.lifts);
  if (trend === 'early') return undefined;
  const answer = { up: standingText.strength.rowUp, same: standingText.strength.rowSame, down: standingText.strength.rowDown }[trend];
  return { id: 'strength', question: standingText.strength.row, answer, picture: { kind: 'part', share: up / of, color: 'strength' }, target: FORGE };
}

export function stuckRow(i: StandingInputs): AnswerRow | undefined {
  const most = [...i.lifts].filter((l) => l.stuckWeeks >= 3).sort((a, b) => b.stuckWeeks - a.stuckWeeks || a.name.localeCompare(b.name))[0];
  return most && { id: 'stuck', question: standingText.strength.stuck, answer: standingText.strength.stuckAt(most.name, most.stuckWeeks), target: FORGE };
}

/** This week for who has only just begun: what is done of what is planned up to Sunday. */
export function thisWeekRow(i: StandingInputs): AnswerRow | undefined {
  const monday = mondayOfWeek(i.today);
  const rest = new Set(i.templates.filter((t) => t.type === 'recovery').map((t) => t.id));
  const week = i.plannedSessions.filter((s) => mondayOfWeek(s.scheduledDate) === monday && s.status !== 'skipped' && !s.leave && !s.fixed && !rest.has(s.templateId));
  if (week.length === 0) return undefined;
  const logged = new Set(i.logs.map((l) => l.plannedSessionId));
  const done = week.filter((s) => logged.has(s.id)).length;
  return { id: 'week', question: standingText.begin.week, answer: standingText.begin.weekOf(done, week.length), picture: { kind: 'part', share: done / week.length, color: 'progress' }, target: { to: '/week' } };
}


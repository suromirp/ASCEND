// The rows of "Je stand": each one question, one answer and at most one small picture, and each leads to the screen
// that shows more. At most three, and your body is always the last. Pure.

import { standingText } from '../../../text/standing';
import { formatNumberNL } from '../../../utils/number';
import { mondayOfWeek } from '../../../utils/dates';
import { plannedRaceMinutes } from '../../running/raceMinutes';
import { openComplaints, spotForComplaint } from '../../body/bodyMap';
import type { InjuryNote } from '../../../models/injury';
import type { MeterPart } from '../goalReadiness';
import { raceKm } from '../runGoalView';
import { mostMissed, runVolume, type WeekLine } from './history';
import type { PictureColor, StandingInputs, AnswerRow } from './types';
import { clock, timeText } from './words';

const text = standingText.rows;
const RHYTHM = { to: '/stand/ritme', from: true } as const;
const LOAD = { to: '/stand/belasting', from: true } as const;
const FORGE = { to: '/forge' } as const;
const GOAL = { to: '/ascend' } as const;

const share = (now: number, need: number) => (need > 0 ? Math.min(1, now / need) : 0);

/** The place of a complaint in running text, without its side. */
export const spotWord = (note: InjuryNote): string => (spotForComplaint(note)?.injuryParts[0] ?? note.bodyPart).toLowerCase();
export const spotRoute = (note: InjuryNote): string => { const spot = spotForComplaint(note); return spot ? `/lichaam/${spot.id}` : '/lichaam'; };

export function bodyRow(i: StandingInputs): AnswerRow {
  const legs = text.legs[i.legs.level];
  const pain = openComplaints([...i.injuries], i.today)[0];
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
  return most && { id: 'often', question: text.often, answer: text.oftenOf(most.name, most.times, most.weeks), picture: { kind: 'part', share: most.times / most.weeks, color: 'warning' }, target: { to: '/week' } };
}

/** In km beside what the race asks. Without a distance in the logs in time, beside the time the race takes. */
export function longestRunRow(i: StandingInputs, line: WeekLine | undefined): AnswerRow | undefined {
  const details = i.goal?.details ?? {};
  const part = i.readiness?.meters.find((m) => m.key === 'langsteLoop')?.parts[0];
  if (part && part.best > 0) return partRow('longest', text.longestRun, part, 'run', LOAD);
  const minutes = line?.longest?.minutes;
  if (!minutes) return undefined;
  const need = plannedRaceMinutes({ distanceKm: raceKm(details), targetMinutes: details.targetMinutes });
  return {
    id: 'longest', question: text.longestRun, answer: minutes >= need ? timeText(minutes) : standingText.ofTime(clock(minutes), standingText.hours(clock(need))),
    picture: { kind: 'part', share: share(minutes, need), color: 'run' }, target: LOAD,
  };
}

function partRow(id: string, question: string, part: MeterPart, color: PictureColor, target: AnswerRow['target']): AnswerRow {
  return { id, question, answer: part.text, picture: { kind: 'part', share: part.share, color }, target };
}

export function volumeRow(i: StandingInputs): AnswerRow | undefined {
  const v = runVolume(i);
  if (!v) return undefined;
  const top = Math.max(...v.weeks);
  const say = (n: number) => (v.unit === 'km' ? standingText.km(formatNumberNL(n, 0)) : timeText(n));
  return {
    id: 'volume', question: v.unit === 'km' ? text.kmWeek : text.minutesWeek, answer: v.before === undefined || say(v.before) === say(v.now) ? say(v.now) : standingText.wasBefore(say(v.now), v.unit === 'km' ? formatNumberNL(v.before, 0) : timeText(v.before)),
    picture: { kind: 'bars', shares: v.weeks.map((w) => share(w, top)), color: 'run' }, target: LOAD,
  };
}

/** What the goal asks, as Ascend measures it: the pack, the climb, the longest day. */
export function meterRows(i: StandingInputs, skip: readonly string[], color: PictureColor): AnswerRow[] {
  return (i.readiness?.meters ?? []).filter((m) => !skip.includes(m.key) && m.parts.length > 0)
    .map((m) => ({ id: `meter-${m.key}`, question: m.label, answer: m.text, picture: { kind: 'part' as const, share: m.share, color }, target: GOAL }));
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


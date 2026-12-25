// "Deze week nog een keer": when last week clearly fell short, ASCEND proposes that this week carries the load of last
// week instead of the step up. Only `Program.repeatedWeeks` changes. The weeks after it in the same wave also read one
// step lower, up to the rest week, so later waves, the taper and the race block stay where they are. The sessions are
// not rewritten, because their load follows from the program position when it is read.

import { plural } from '../../text/plural';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { PlanChangeProposal } from '../../models/planChange';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import { awayPeriods, isAwayDay, leaveDays } from './leave';
import { addDays, daysBetween, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';
import { PHASE_TAPER, WAVE_LENGTH } from '../planning/programLayout';
import { progressionTarget } from '../planning/programProgression';
import { phaseWaveLength } from '../../models/program';
import { mayPropose } from './dayRules';
import { buildWeekReview } from './weekReview';
import { plannedByIdOf } from '../history/logDay';
import { currentChoices, loadChange, type LoadChange, type WeekLoadContext } from './weekLoadChange';
import { weekKeySession, type KeyFocus } from '../planning/keySession';
import { kgLabel } from '../../utils/kg';
import { plannedMinutesOf } from '../planning/substitutions';

/**
 * Below this share of the planned trainings a week fell short. A round line that can be explained, not a number
 * from a study.
 */
export const REPEAT_SHARE_LIMIT = 0.6;
// With fewer planned trainings one miss decides the share, so only the key session counts then.
const REPEAT_MIN_PLANNED = 3;
// In days after Monday, so the question comes on Monday, Tuesday and Wednesday.
const OFFER_DAYS = 2;

export interface WeekOutcome {
  // Trainings that count: no rest sessions and no days of illness.
  planned: number;
  done: number;
  // 1 when the week had a key session.
  keyPlanned: number;
  keyDone: number;
}

export interface WeekVerdict {
  fellShort: boolean;
  // Below `REPEAT_SHARE_LIMIT`.
  fewDone: boolean;
  // The key session was planned and not done.
  keyMissed: boolean;
  // Done divided by planned.
  share?: number;
}

export function judgeWeek(outcome: WeekOutcome): WeekVerdict {
  const share = outcome.planned > 0 ? outcome.done / outcome.planned : undefined;
  const fewDone = outcome.planned >= REPEAT_MIN_PLANNED && share !== undefined && share < REPEAT_SHARE_LIMIT;
  const keyMissed = outcome.keyPlanned > 0 && outcome.keyDone === 0;
  return { fellShort: fewDone || keyMissed, fewDone, keyMissed, share };
}

export interface RepeatState {
  // This very week repeats the week before.
  repeated: boolean;
  // This week carries the load of the week before.
  shifted: boolean;
}

export function repeatState(program: Program, weekStart: string): RepeatState {
  // The week as you chose it now, not the days that were kept from before a change.
  const position = resolveProgramWeek(currentChoices(program), weekStart);
  return { repeated: !!position?.repeated, shifted: !!position?.loadShift };
}

/** With `repeat` false the repeat is taken back. */
export function withWeekRepeated(program: Program, weekStart: string, repeat: boolean): Program {
  const monday = mondayOfWeek(weekStart);
  const others = (program.repeatedWeeks ?? []).filter((w) => w !== monday);
  const next = repeat ? [...others, monday].sort() : others;
  return { ...program, repeatedWeeks: next.length ? next : undefined };
}

const waveOf = (weekInPhase: number, length = WAVE_LENGTH) => ((weekInPhase - 1) % length) + 1;

/**
 * Only week 2 or 3 of a wave, in the same phase as the week before it, never in the taper, and at most one repeat
 * per wave. After a poor last week the rest week follows anyway.
 */
export function canRepeatWeek(program: Program, weekStart: string): boolean {
  const monday = mondayOfWeek(weekStart);
  const current = currentChoices(program);
  const here = resolveProgramWeek(current, monday);
  const before = resolveProgramWeek(current, addDays(monday, -7));
  if (!here || !before || here.phase.id !== before.phase.id || here.phase.id === PHASE_TAPER) return false;
  if (here.loadShift || before.loadShift) return false;
  const len = phaseWaveLength(here.phase);
  const wave = waveOf(here.weekInPhase, len);
  return wave >= 2 && wave <= len - 1 && waveOf(before.weekInPhase, len) === wave - 1;
}

/**
 * What repeating this week, or taking the repeat back, changes: only open trainings, in this week and in the later
 * weeks of the same wave, up to the rest week.
 */
export function repeatWeekChange(program: Program, weekStart: string, repeat: boolean, ctx: WeekLoadContext): LoadChange {
  const monday = mondayOfWeek(weekStart);
  const position = resolveProgramWeek(currentChoices(program), monday);
  const len = position ? phaseWaveLength(position.phase) : WAVE_LENGTH;
  const wave = position ? waveOf(position.weekInPhase, len) : len - 1;
  const until = addDays(monday, 7 * Math.max(1, len - wave) - 1);
  return loadChange(program, monday, until, (p) => withWeekRepeated(p, monday, repeat), ctx);
}

interface LoadLine {
  minutes: number;
  elevationGainM?: number;
  backpackKg?: number;
}

export interface KeyImpact {
  name: string;
  thisWeek: { from: LoadLine; to: LoadLine };
  // The heaviest week of the wave, when it is not this week itself.
  peak?: { from: LoadLine; to: LoadLine };
}

// The load of a training on a day. The minutes come from `plannedMinutesOf`, as Week shows them, and never straight
// from the step of the plan: otherwise the proposal names another number than Week.
function loadAt(template: SessionTemplate, program: Program, session: { scheduledDate: string; plannedMinutes?: number }): LoadLine | undefined {
  const target = progressionTarget(template, program, session.scheduledDate);
  if (!target) return undefined;
  const { elevationGainM, backpackKg } = target.step;
  const minutes = Math.round(plannedMinutesOf(session, template, program));
  return { minutes, ...(elevationGainM ? { elevationGainM } : {}), ...(backpackKg ? { backpackKg } : {}) };
}

// The key session before and after the repeat: this week, and in the heaviest week of the wave.
function keyImpact(program: Program, weekStart: string, plannedSessions: PlannedSession[], templates: SessionTemplate[], focus?: KeyFocus): KeyImpact | undefined {
  const monday = mondayOfWeek(weekStart);
  const key = weekKeySession(plannedSessions.filter((s) => s.scheduledDate >= monday && s.scheduledDate <= addDays(monday, 6) && s.status !== 'skipped'), templates, focus, program);
  const template = key && templates.find((t) => t.id === key.templateId);
  const position = resolveProgramWeek(program, monday);
  if (!key || !template || !position) return undefined;
  const repeated = withWeekRepeated(program, monday, true);
  const line = (session: { scheduledDate: string; plannedMinutes?: number }) => {
    const from = loadAt(template, program, session);
    const to = loadAt(template, repeated, session);
    return from && to ? { from, to } : undefined;
  };
  const thisWeek = line(key);
  if (!thisWeek) return undefined;
  const len = phaseWaveLength(position.phase);
  const peakDate = addDays(key.scheduledDate, 7 * (len - 1 - waveOf(position.weekInPhase, len)));
  // The row of that training in the heaviest week when it exists, and otherwise only the date.
  const peakRow = plannedSessions.find((s) => s.templateId === template.id && s.scheduledDate === peakDate && s.status !== 'skipped') ?? { scheduledDate: peakDate };
  const peak = waveOf(position.weekInPhase, len) < len - 1 ? line(peakRow) : undefined;
  return { name: template.name, thisWeek, ...(peak ? { peak } : {}) };
}

export interface RepeatWeekProposal {
  // One id per week, so Liever niet holds for that week.
  id: string;
  // The week that would repeat.
  weekStart: string;
  previousWeek: string;
  done: number;
  planned: number;
  verdict: WeekVerdict;
  // The names of the key sessions that were not done.
  missedKey: string[];
  impact?: KeyImpact;
}

export interface RepeatWeekInputs {
  program: Program | null | undefined;
  plannedSessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  today: string;
  illnessEpisodes?: IllnessEpisode[];
  // A week with a holiday or trek did not fall short: you were away.
  leavePeriods?: LeavePeriod[];
  planChangeLog?: PlanChangeProposal[];
  // The Monday of the race week of every race before the main goal. The race block keeps its own taper, so there is no
  // repeat in the week before, during or after a race.
  raceWeeks?: string[];
  respondedIds: Set<string>;
  // Without it, the long run or the mountain hike is the key session.
  keyFocus?: KeyFocus;
  // The planned session with a draft open in Forge still runs and is not missed.
  openDraft?: string;
}

function repeatWeekId(weekStart: string): string {
  return `repeat-week:${weekStart}`;
}

function illBetween(episodes: IllnessEpisode[] | undefined, from: string, until: string, today: string): boolean {
  return (episodes ?? []).some((e) => e.startDate <= until && (e.endDate ?? today) >= from);
}

export function proposeRepeatWeek(inputs: RepeatWeekInputs): RepeatWeekProposal | undefined {
  const { program, today, illnessEpisodes } = inputs;
  if (!program) return undefined;
  const weekStart = mondayOfWeek(today);
  if (daysBetween(weekStart, today) > OFFER_DAYS) return undefined;
  const id = repeatWeekId(weekStart);
  if (inputs.respondedIds.has(id)) return undefined;
  if (!canRepeatWeek(program, weekStart)) return undefined;
  const previousWeek = addDays(weekStart, -7);

  // The way back from an illness has a schedule of its own.
  if (illBetween(illnessEpisodes, previousWeek, addDays(previousWeek, 6), today) || !mayPropose(today, illnessEpisodes)) return undefined;
  // After a holiday or trek ASCEND proposes a calmer return instead.
  const awayDays = leaveDays(awayPeriods(inputs.leavePeriods));
  if (Array.from({ length: 7 }, (_, i) => addDays(previousWeek, i)).some((d) => isAwayDay(d, inputs.leavePeriods, awayDays))) return undefined;
  // The race block has its own taper and short days around the race.
  if ((inputs.raceWeeks ?? []).some((w) => Math.abs(daysBetween(w, weekStart)) <= 7 || Math.abs(daysBetween(w, previousWeek)) <= 7)) return undefined;

  const review = buildWeekReview({
    plannedById: plannedByIdOf(inputs.plannedSessions), weekStart: previousWeek, plannedSessions: inputs.plannedSessions, logs: inputs.logs, templates: inputs.templates, program,
    planChangeLog: inputs.planChangeLog ?? [], asOf: today, illnessEpisodes, leavePeriods: inputs.leavePeriods, openDraft: inputs.openDraft, keyFocus: inputs.keyFocus,
  });
  if (!review) return undefined;
  // The judgement is about the planned week and not about the day of doing. Otherwise a proposal flips because of the
  // day of a log alone.
  const { done, planned } = review.plannedWeek;
  const verdict = judgeWeek({ done, planned, keyPlanned: review.keyPlanned, keyDone: review.keyDone });
  if (!verdict.fellShort) return undefined;

  // The key session of that week, when it was not done.
  const missedKey = verdict.keyMissed ? [review.keyName ?? 'sleuteltraining'] : [];
  return {
    id, weekStart, previousWeek, done, planned, verdict, missedKey,
    impact: keyImpact(program, weekStart, inputs.plannedSessions, inputs.templates, inputs.keyFocus),
  };
}

function describeLoad(l: LoadLine): string {
  const parts = [`${l.minutes} minuten`];
  if (l.elevationGainM) parts.push(`${Math.round(l.elevationGainM)} m omhoog`);
  if (l.backpackKg) parts.push(`${kgLabel(l.backpackKg, 2)} rugzak`);
  return parts.join(', ');
}

/** The sentence about what fell short last week. */
export function shortfallSentence(p: RepeatWeekProposal): string {
  const counted = `${p.done} van de ${p.planned} ${plural(p.planned, 'training', 'trainingen')}`;
  const key = p.missedKey.length > 0 ? p.missedKey.map((n) => n.toLowerCase()).join(' en de ') : '';
  if (p.verdict.fewDone && p.verdict.keyMissed) return `Vorige week deed je ${counted}, en de ${key} heb je gemist.`;
  if (p.verdict.fewDone) return `Vorige week deed je ${counted}.`;
  return `Vorige week miste je de ${key}, de belangrijkste training van de geplande week.`;
}

const sameLoad = (a: LoadLine, b: LoadLine) => describeLoad(a) === describeLoad(b);

/**
 * What the repeat costs, in the numbers of the key session as Week shows them. When the limit of 110% already holds
 * the training back, it stays the same and the sentence says so. The heaviest week of the wave is named only when
 * it changes too.
 */
export function costSentence(impact: KeyImpact | undefined): string {
  if (!impact) return 'De minuten van je lopen, de hoogtemeters en de rugzak blijven op het niveau van vorige week.';
  const name = impact.name.toLowerCase();
  const changes = !sameLoad(impact.thisWeek.from, impact.thisWeek.to);
  const first = changes
    ? `Je ${name} wordt deze week ${describeLoad(impact.thisWeek.to)} in plaats van ${describeLoad(impact.thisWeek.from)}.`
    : `Je ${name} blijft deze week ${describeLoad(impact.thisWeek.from)}.`;
  if (!impact.peak) return changes ? `${first} Dat is de zwaarste week van deze golf, die dus lichter wordt.` : first;
  if (sameLoad(impact.peak.from, impact.peak.to)) return first;
  const peak = `${describeLoad(impact.peak.to)} in plaats van ${describeLoad(impact.peak.from)}`;
  return changes
    ? `${first} De zwaarste week van deze golf wordt daardoor ook lichter: ${peak}.`
    : `${first} De zwaarste week van deze golf wordt wel lichter: ${peak}.`;
}

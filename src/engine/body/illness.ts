// The app gives no diagnosis. The neck check is expert practice, not validated: above the neck, without fever, easy
// training is fine; with fever, complaints below the neck or stomach flu it is rest. A session not done while ill
// never counts as missed and is never caught up.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { IllnessEpisode, IllnessKind } from '../../models/illness';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { heavyAxes } from '../planning/scheduler';
import type { DurationScope } from '../planning/substitutions';
import { resolveEffectiveStressProfile } from './stressProfile';
import { addDays, daysBetween, formatWeekdayDateNL } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { coachText } from '../../text/coach';
import { inDutch } from '../../text/language';

export const ILLNESS_LABEL: Record<IllnessKind, string> = {
  above_neck: 'Neus of keel, zonder koorts',
  below_neck: 'Koorts, ook als je verkouden bent',
  stomach: 'Buikgriep',
};

// Short enough for the title of a proposal at 360 px.
const ILLNESS_SHORT: Record<IllnessKind, string> = {
  above_neck: 'neus of keel',
  below_neck: 'koorts',
  stomach: 'buikgriep',
};

export const ILLNESS_HINT: Record<IllnessKind, string> = {
  above_neck: 'Rustig bewegen mag als je je goed voelt, niets zwaars.',
  below_neck: 'Ook bij spierpijn, hoesten of benauwd. Rust, niet trainen.',
  stomach: 'Overgeven of diarree. Rust, drink genoeg, niet trainen.',
};

// Beside the card and in the notice. It never says what went from the plan: that may be nothing.
export const ILLNESS_GUIDANCE: Record<IllnessKind, string> = {
  above_neck: 'Doe nu niets zwaars. Rustig wandelen of een rustige loop mag als je je goed voelt. Krijg je koorts of klachten op je borst? Meld dat.',
  below_neck: 'Train niet en neem rust. Wat je mist, telt niet als gemist en hoef je niet in te halen.',
  stomach: 'Rust en drink genoeg. Wat je mist, telt niet als gemist en hoef je niet in te halen.',
};

// What a report does to the planning, said before Akkoord. The guidance above is for after it.
const ILLNESS_PROPOSAL: Record<IllnessKind, string> = {
  above_neck: 'Met Akkoord gaan de zware trainingen van vandaag en morgen van je planning. Rustig bewegen mag als je je goed voelt. Wat je mist telt niet als gemist en haal je niet in.',
  below_neck: 'Met Akkoord gaan je trainingen van vandaag en morgen van je planning. Wat je mist terwijl je ziek bent telt niet als gemist en haal je niet in.',
  stomach: 'Met Akkoord gaan je trainingen van vandaag en morgen van je planning. Wat je mist telt niet als gemist en haal je niet in.',
};

export function activeIllness(episodes: IllnessEpisode[] | undefined): IllnessEpisode | undefined {
  return (episodes ?? []).find((e) => !e.endDate);
}

/** A session on such a day never counts as missed. */
export function isIllnessDay(date: string, episodes: IllnessEpisode[] | undefined, asOf: string): boolean {
  return (episodes ?? []).some((e) => date >= e.startDate && date <= (e.endDate ?? asOf));
}

export function isHeavySession(template: SessionTemplate): boolean {
  const p = resolveEffectiveStressProfile(template);
  return heavyAxes(template).length > 0 || p.intensity === 'high' || p.cardioLoad === 'heavy';
}

// The shortest build back after fever or stomach flu: three calm days with the day you are better, so nothing hard comes
// back after one day. A choice of the app: research only says to step up on how you feel.
const MIN_RAMP_AFTER_FEVER = 3;

export function rampDays(episode: IllnessEpisode, endDate: string): number {
  // The day you report better is the first good day, not an ill one.
  const daysIll = Math.max(1, daysBetween(episode.startDate, endDate));
  if (episode.kind === 'above_neck') return 2;
  return Math.min(14, Math.max(MIN_RAMP_AFTER_FEVER, Math.round(daysIll * 1.5)));
}

export interface RecoveryRamp {
  // The last day of building back.
  until: string;
  // The first day heavy sessions are back.
  heavyFrom: string;
  daysLeft: number;
}

function rampAfter(episode: IllnessEpisode, endDate: string, asOf: string): RecoveryRamp {
  const days = rampDays(episode, endDate);
  const until = addDays(endDate, days);
  return { until, heavyFrom: addDays(endDate, Math.ceil(days / 2) + 1), daysLeft: daysBetween(asOf, until) + 1 };
}

export function recoveryRamp(episodes: IllnessEpisode[] | undefined, asOf: string): RecoveryRamp | undefined {
  if (activeIllness(episodes)) return undefined;
  // Ill again while building back: the later date counts, so a short second report never brings heavy forward.
  const ramps = (episodes ?? []).filter((e) => e.endDate && e.endDate <= asOf).map((e) => rampAfter(e, e.endDate!, asOf)).filter((r) => asOf <= r.until);
  if (ramps.length === 0) return undefined;
  const latest = (pick: (r: RecoveryRamp) => string) => ramps.map(pick).sort()[ramps.length - 1];
  const until = latest((r) => r.until);
  return { until, heavyFrom: latest((r) => r.heavyFrom), daysLeft: daysBetween(asOf, until) + 1 };
}

/** The days from `from` up to `heavyFrom` take no heavy training: while you are ill today and tomorrow, after it the
 * first half of building back. The texts, the proposal and every step that looks for a day read this one date. */
export interface CalmDays {
  from: string;
  heavyFrom: string;
}

export function calmDays(episodes: IllnessEpisode[] | undefined, today: string): CalmDays | undefined {
  if (activeIllness(episodes)) return { from: today, heavyFrom: addDays(today, 2) };
  const ramp = recoveryRamp(episodes, today);
  return ramp && ramp.heavyFrom > today ? { from: today, heavyFrom: ramp.heavyFrom } : undefined;
}

// After illness the first sessions are at about three quarters of the usual volume. Only past episodes: an active one
// has no window yet.
const RETURN_VOLUME_FACTOR = 0.75;
export function recoveryDurationAdjustments(episodes: IllnessEpisode[] | undefined): { from: string; until: string; factor: number }[] {
  return (episodes ?? [])
    .filter((e) => e.endDate)
    .map((e) => ({ from: e.endDate!, until: addDays(e.endDate!, rampDays(e, e.endDate!)), factor: RETURN_VOLUME_FACTOR }));
}

function proposal(trigger: PlanChangeProposal['trigger'], issue: string, changes: PlanChangeItem[], consequences: string, explanation: string): PlanChangeProposal {
  return { id: makeId('planchange'), trigger, issue, changes, alternatives: [], consequences, explanation, createdAt: new Date().toISOString() };
}

const SOURCE = ['engine/illness.ts'];

/** Clears today and tomorrow: all sessions, or only the heavy ones for a cold above the neck. */
export function planIllnessStart(
  kind: IllnessKind,
  plannedSessions: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  asOf: string,
  // The training that moves instead of leaving the plan (`feverMove.ts`).
  move?: { sessionId: string; to: string },
): PlanChangeProposal {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const tomorrow = addDays(asOf, 1);
  const changes: PlanChangeItem[] = plannedSessions
    .filter((s) => s.status !== 'skipped' && !logged.has(s.id) && s.scheduledDate >= asOf && s.scheduledDate <= tomorrow)
    .filter((s) => {
      const t = templateById.get(s.templateId);
      return !!t && (kind !== 'above_neck' || isHeavySession(t));
    })
    .map((s) => (s.id === move?.sessionId ? {
      plannedSessionId: s.id,
      action: 'move' as const,
      fromDate: s.scheduledDate,
      toDate: move.to,
      reason: `Ziek: naar ${formatWeekdayDateNL(move.to)}.`,
      generatedBy: SOURCE,
    } : {
      plannedSessionId: s.id,
      action: 'remove' as const,
      reason: kind === 'above_neck'
        ? `Verkouden: niets zwaars op ${formatWeekdayDateNL(s.scheduledDate)}.`
        : `Ziek: rust op ${formatWeekdayDateNL(s.scheduledDate)}.`,
      generatedBy: SOURCE,
    }));
  return proposal(
    'illness_reported',
    `Ziek gemeld: ${ILLNESS_SHORT[kind]}`,
    changes,
    ILLNESS_GUIDANCE[kind],
    'Vuistregel: neus of keel zonder koorts is licht bewegen, koorts of klachten op je borst is rust. Gemiste trainingen tijdens ziekte worden niet ingehaald.',
  );
}

/**
 * Sessions missed while ill come off, so that they do not stay open as missed. The heavy sessions in the first half
 * of the build-back window come off too.
 */
export function planIllnessEnd(
  episode: IllnessEpisode,
  endDate: string,
  plannedSessions: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  // Reports before this one: a build back that still runs can hold heavy training longer.
  earlier: IllnessEpisode[] = [],
): { proposal: PlanChangeProposal; ramp: RecoveryRamp } {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const ramp = recoveryRamp([...earlier.filter((e) => e.endDate), { ...episode, endDate }], endDate) ?? rampAfter(episode, endDate, endDate);
  const open = plannedSessions.filter((s) => s.status !== 'skipped' && !logged.has(s.id));

  const missedWhileIll = open
    .filter((s) => s.scheduledDate >= episode.startDate && s.scheduledDate < endDate)
    .map((s): PlanChangeItem => ({ plannedSessionId: s.id, action: 'remove', reason: `Niet gedaan tijdens ziekte (${formatWeekdayDateNL(s.scheduledDate)}), niet inhalen.`, generatedBy: SOURCE }));
  const heavyInRamp = open
    .filter((s) => s.scheduledDate >= endDate && s.scheduledDate < ramp.heavyFrom)
    .filter((s) => { const t = templateById.get(s.templateId); return !!t && isHeavySession(t); })
    .map((s): PlanChangeItem => ({ plannedSessionId: s.id, action: 'remove', reason: `Rustig opbouwen na ziekte: nog niets zwaars op ${formatWeekdayDateNL(s.scheduledDate)}.`, generatedBy: SOURCE }));

  return {
    ramp,
    proposal: proposal(
      'illness_resolved',
      'Weer beter: rustig opbouwen',
      [...missedWhileIll, ...heavyInRamp],
      `Tot en met ${formatWeekdayDateNL(ramp.until)} bouw je rustig op: je trainingen zijn ongeveer een kwart korter en rustiger, zware trainingen pas weer vanaf ${formatWeekdayDateNL(ramp.heavyFrom)}. Daarna gaat je schema gewoon verder.`,
      inDutch(() => (episode.kind === 'above_neck' ? coachText.illness.whyCold : coachText.illness.whyFever)),
    ),
  };
}

// This only calculates: the period and the planning are stored after Akkoord, and Liever niet stores nothing.
export type IllnessChange = { action: 'report'; kind: IllnessKind; move?: { sessionId: string; to: string } } | { action: 'recover' };

export interface IllnessPlan {
  change: IllnessChange;
  proposal: PlanChangeProposal;
  episodesBefore: IllnessEpisode[];
  episodesAfter: IllnessEpisode[];
  // One line per training that gets another length while you build back.
  lengths: string[];
  // The durations as they become, so that the proposal shows the minutes of Week after Akkoord.
  scope?: DurationScope;
  // When neither a training nor a length changes, there is nothing to show.
  changesPlanning: boolean;
  // What the proposal says before Akkoord. Its own `consequences` are in the past tense, because they show afterwards
  // in the notice and in the log of changes.
  preview: string;
}

export function planIllnessChange(
  change: IllnessChange,
  current: IllnessEpisode[],
  plannedSessions: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  asOf: string,
  // The lengths as they become with these episodes, for what the proposal leaves on the plan.
  lengthsWith: (episodes: IllnessEpisode[], proposal: PlanChangeProposal) => { lengths: string[]; scope?: DurationScope } = () => ({ lengths: [] }),
): IllnessPlan | undefined {
  const active = activeIllness(current);
  const effects = (made: PlanChangeProposal, episodes: IllnessEpisode[]) => {
    const after = lengthsWith(episodes, made);
    return { ...after, changesPlanning: made.changes.length > 0 || after.lengths.length > 0 };
  };
  if (change.action === 'report') {
    const episodesAfter = active
      ? current.map((e) => (e.id === active.id ? { ...e, kind: change.kind } : e))
      : [...current, { id: makeId('illness'), kind: change.kind, startDate: asOf }];
    const proposal = planIllnessStart(change.kind, plannedSessions, templates, logs, asOf, change.move);
    return { change, proposal, episodesBefore: current, episodesAfter, ...effects(proposal, episodesAfter), preview: ILLNESS_PROPOSAL[change.kind] };
  }
  if (!active) return undefined;
  // The ended episode goes last, so that undo can reopen it.
  const episodesAfter = [...current.filter((e) => e.id !== active.id), { ...active, endDate: asOf }];
  const { proposal } = planIllnessEnd(active, asOf, plannedSessions, templates, logs, current.filter((e) => e.id !== active.id));
  return { change, proposal, episodesBefore: current, episodesAfter, ...effects(proposal, episodesAfter), preview: proposal.consequences };
}

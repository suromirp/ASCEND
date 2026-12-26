// The duration registers for a set of settings, as one object. The app sets them after every refresh. A proposal
// passes them to its planning round and leaves nothing behind on the module.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { TrainingGoal } from '../../models/goals';
import type { IllnessEpisode } from '../../models/illness';
import type { Ambition } from '../goals/ambitionLevels';
import { plannedMinutesOf, withDurationScope, type DurationScope } from '../planning/substitutions';
import { effectiveAmbition } from '../goals/ambition';
import { recoveryDurationAdjustments } from '../body/illness';
import { reentryAdjustments } from '../body/reentry';
import { learnedStrengthDurations, withoutReturnWeeks } from './durationLearning';
import type { EnabledSports } from './sports';
import { parseKindAmounts } from './kindAmount';
import { resolveStartBuild } from '../planning/beginnerStart';
import { raceLadderOf } from '../running/ladderRaces';
import { parseCalmStart } from '../today/calmStart';
import { acceptedLeadIn } from '../running/raceLeadIn';
import { aroundRaceDay, raceBuildUpOn, raceReturns, type RaceReturn } from '../running/raceBuildUp';
import { parseSessionCap } from '../planning/sessionCap';

export interface DurationSettings {
  ambition?: Ambition;
  kindAmount?: unknown;
  illnessEpisodes?: IllnessEpisode[];
  // An accepted gentler return after a break.
  reentryWeeks?: unknown;
  sessionDurationEstimates?: Record<string, number>;
  // The build of the start and your Akkoord on the ladder.
  beginnerBuild?: unknown;
  beginnerLadder?: unknown;
  // The calm start with a goal: the first Monday, from your answer at the start.
  calmStart?: unknown;
  // Your Akkoord on the ladder toward a race or a trek.
  calmLadder?: unknown;
  // Strength keeps its ordinary length on that ladder.
  calmStrength?: unknown;
  // Since when that plan has hikes.
  calmHikes?: unknown;
  // Whether the Sunday of a trek is a hike.
  longSundaySession?: unknown;
  enabledSports?: Partial<EnabledSports>;
  // Whether a trek without a date steers the plan.
  goalWithoutDate?: unknown;
  // The accepted lead-in to the race block.
  raceLeadIn?: unknown;
  // The time per training: an upper limit in minutes.
  sessionCap?: unknown;
  // Your Akkoord on the build-up around several races.
  raceBuildUp?: unknown;
}

/** The two registers the consent for the race build-up changes. */
export function raceDurationScope(settings: Pick<DurationSettings, 'raceBuildUp' | 'sessionDurationEstimates' | 'reentryWeeks'>, logs: readonly SessionLog[], templates: readonly SessionTemplate[], today: string, goals: readonly TrainingGoal[]): { learnedDurations: Record<string, number>; raceReturns: RaceReturn[] } {
  const on = raceBuildUpOn(settings);
  return {
    // Strength that is short for a race or after a break says nothing about how long the whole training takes.
    learnedDurations: learnedStrengthDurations([...templates], withoutReturnWeeks(logs, settings.reentryWeeks).filter((l) => !on || !aroundRaceDay(l.completedDate, goals)), settings.sessionDurationEstimates),
    raceReturns: on ? raceReturns(goals, logs, today) : [],
  };
}

export function durationScopeFor(settings: DurationSettings, logs: SessionLog[], templates: SessionTemplate[], program: Program | null | undefined, today: string, goals: readonly TrainingGoal[] = []): Required<Omit<DurationScope, 'hardSameDay' | 'longRunThenLegs' | 'weekendBlock' | 'testRest' | 'legFactor'>> {
  return {
    ambition: effectiveAmbition(settings.ambition, logs, new Map(templates.map((t) => [t.id, t])), program, today).effective,
    durationAdjustments: [...recoveryDurationAdjustments(settings.illnessEpisodes), ...reentryAdjustments(settings.reentryWeeks)],
    ...raceDurationScope(settings, logs, templates, today, goals),
    kindAmounts: parseKindAmounts(settings.kindAmount).value ?? {},
    startBuild: resolveStartBuild(settings),
    calmStart: parseCalmStart(settings.calmStart) ?? null,
    raceLadder: raceLadderOf(settings, goals, logs, today) ?? null,
    raceLeadIn: acceptedLeadIn(settings.raceLeadIn, goals, today) ?? null,
    sessionCap: parseSessionCap(settings.sessionCap) ?? 0,
  };
}

/** Whether an accepted return makes this training shorter than it would be without. A run can already be that short by what you ran lately. A day that is over is not counted again. */
export function returnShortens(settings: Pick<DurationSettings, 'illnessEpisodes'>, program: Program | null | undefined, templates: ReadonlyMap<string, SessionTemplate>, today: string): (s: PlannedSession) => boolean {
  const durationAdjustments = recoveryDurationAdjustments(settings.illnessEpisodes);
  return (s) => {
    const t = templates.get(s.templateId);
    if (!t || s.scheduledDate < today) return true;
    const minutes = () => plannedMinutesOf(s, t, program);
    return minutes() < withDurationScope({ durationAdjustments }, minutes);
  };
}

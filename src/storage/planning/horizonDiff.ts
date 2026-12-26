// What changes in the plan when a proposal goes through, worked out in memory. The proposal and "Akkoord" both read it
// here, so they never differ (horizonPlan.ts, horizonApply.ts).

import { resolveTestRest } from '../../engine/running/testRest';
import { legFactorsOf } from '../../engine/body/legIndexLearning';
import { pinGoalWithoutDate } from '../../engine/goals/wishGoal';
import type { PlannedSession } from '../../models/training';
import {
  PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo, previewProgramHorizon, type HorizonOverrides,
} from '../core/database';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { asKeptRaces } from '../../engine/goals/fixedRaceDays';
import { diffHorizon } from '../../engine/goals/horizonChange';
import { todayISO } from '../../utils/dates';
import { ladderMinutesOf, withDurationScope, type DurationScope } from '../../engine/planning/substitutions';
import { durationScopeFor } from '../../engine/history/durationScope';
import { goalsAsStored } from '../../engine/goals/goalsAfter';
import type { HorizonChangeInput } from './horizonTypes';

// Some steps only settle in a second round. The proposal must show where the planning ends up, and "Akkoord" runs
// the same number of rounds.
export const ROUNDS = 3;
export async function settledPreview(overrides: HorizonOverrides) {
  let run = await previewProgramHorizon(overrides);
  for (let i = 1; i < ROUNDS; i++) {
    const next = await previewProgramHorizon({ ...overrides, sessions: run.after, program: run.program ?? undefined });
    const same = JSON.stringify(next.after) === JSON.stringify(run.after);
    run = { ...next, before: run.before };
    if (same) break;
  }
  return run;
}

export function withPins(sessions: PlannedSession[], pins: HorizonChangeInput['pinMinutes']): PlannedSession[] {
  if (!pins?.length) return sessions;
  const byId = new Map(pins.map((p) => [p.id, p.minutes]));
  return sessions.map((s) => (byId.has(s.id) && s.plannedMinutes === undefined ? { ...s, plannedMinutes: byId.get(s.id) } : s));
}

export async function diffFor(input: HorizonChangeInput, registers?: DurationScope) {
  const [stored, logs, templates] = await Promise.all([PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll(input.settings)]);
  let drafts = 0;
  // A fixed length that only keeps what a training already had is no change to show, so the difference starts from
  // there.
  const base = asKeptRaces(withPins(stored, input.pinMinutes), input.keepRaces);
  const start = input.startItems?.length
    ? applyPlanChangeItems(input.startItems, base, () => `horizon-draft-${++drafts}`, { by: 'proposal', at: 'preview' }).sessions
    : (base !== stored ? base : undefined);
  // The first opening after "Akkoord" lets a goal without a date steer the plan (wishGoal.ts), so the proposal does too.
  const wish = input.firstPlan ? pinGoalWithoutDate(input.goals ?? [], await SettingsRepo.get(), true) : undefined;
  const overrides: HorizonOverrides = { settings: wish ? { goalWithoutDate: wish, ...input.settings } : input.settings, engineConfig: input.engineConfig, goals: input.goals, sessions: start, registers, program: input.program, milestones: input.firstPlan?.milestones, dropRaces: input.dropRaces, ...(input.firstPlan ? { openDays: { allowedDays: input.firstPlan.allowedDays, temporaryExceptions: [] } } : {}) };
  const run = await settledPreview(overrides);
  const diff = diffHorizon({ before: base, after: run.after, logs, templates, today: todayISO(), goalDay: run.anchor, reason: input.why, ...(run.rollEnd ? { rollEnd: run.rollEnd } : {}) });
  // The items of the proposal itself keep their own reason.
  const own = new Map((input.startItems ?? []).filter((i) => i.plannedSessionId).map((i) => [i.plannedSessionId!, i]));
  const items = diff.items.map((i) => (i.plannedSessionId && own.get(i.plannedSessionId)?.reason ? { ...i, reason: own.get(i.plannedSessionId)!.reason } : i));
  // In the first weeks the ladder sets the length, so the proposal shows the same number as Week after "Akkoord".
  const byTemplate = new Map(templates.map((t) => [t.id, t]));
  const withLadder = items.map((i) => {
    const t = i.action === 'add' && i.newSessionDraft && i.plannedMinutes === undefined ? byTemplate.get(i.newSessionDraft.templateId) : undefined;
    if (!t || !i.newSessionDraft) return i;
    // Around a race of the ladder the row has its own length.
    const eased = run.after.find((s) => s.raceEase && s.templateId === t.id && s.scheduledDate === i.newSessionDraft?.scheduledDate)?.plannedMinutes;
    if (eased !== undefined) return { ...i, plannedMinutes: eased };
    const minutes = withDurationScope(registers, () => ladderMinutesOf(t, i.newSessionDraft!.scheduledDate, run.program));
    return minutes === undefined ? i : { ...i, plannedMinutes: minutes };
  });
  return { diff: { ...diff, items: withLadder }, stored, run, templates, overrides };
}

// Nothing when the change has no settings, because the stored registers are right then.
export async function scopeFor(input: HorizonChangeInput): Promise<DurationScope | undefined> {
  if (!input.settings && !input.goals) return undefined;
  const [settings, logs, templates, programs, goals] = await Promise.all([SettingsRepo.get(), SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll(input.settings), ProgramsRepo.getAll(), TrainingGoalsRepo.getAll()]);
  // Another goal only changes the registers when the ladder of a beginner or an accepted preparation follows its race.
  if (!input.settings && !settings.calmLadder && !settings.raceLeadIn) return undefined;
  const merged = { ...settings, ...input.settings };
  return { ...durationScopeFor(merged, logs, templates, programs[0], todayISO(), goalsAsStored(goals, input.goals)), hardSameDay: !!merged.hardSameDay, longRunThenLegs: !!merged.longRunThenLegs, weekendBlock: merged.weekendBlock !== false, testRest: resolveTestRest(merged.testRest), legFactor: legFactorsOf(merged).safe };
}

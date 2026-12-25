// After a finished strength training: an exercise you left out goes to a later training of this week by itself, or
// after your yes. Decision: 2026-12-23-left-out-exercise-comes-back.md.

import { useCallback } from 'react';
import type { SessionLog } from '../models/training';
import { activeStrengthStrategy } from '../engine/forge/program/strengthProgram';
import { resolveStrengthSettings } from '../engine/forge/program/strengthSettings/strengthSettings';
import { strengthTrainingOn } from '../engine/forge/program/strengthTraining';
import { slimStrategy } from '../engine/forge/session/forgeSlim';
import { planLeftOut, type LeftOutMoment, type LeftOutPlan } from '../engine/forge/session/leftOutExercise';
import { leftOutInput } from '../engine/forge/session/leftOutFacts';
import { raceDatesOf } from '../engine/goals/raceWindow';
import { openDraftId } from '../engine/history/sessionStatus';
import { isFloorWeek } from '../engine/week/floorWeeks';
import { InjuryNotesRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo } from '../storage/core/database';
import { putLeftOut, takeLeftOut } from '../storage/forge/leftOutStore';
import { todayISO } from '../utils/dates';
import { readSession } from '../utils/forgeSessionStore';
import { makeId } from '../utils/id';
import { timeLimit } from '../utils/withTimeout';
import { bumpPlanRevision, planSettled } from './planningSync';

/** How long "Gedaan" waits for this. After that nothing comes back, because nobody would tell you. */
const LEFT_OUT_AFTER_MS = 3000;

const put = (plan: LeftOutPlan) => putLeftOut(plan, { id: makeId('leftout'), at: new Date().toISOString() });

async function chooseAndPut(log: SessionLog, late: () => boolean, onError: (err: unknown) => void): Promise<LeftOutMoment | undefined> {
  await planSettled();
  const [settings, sessions, templates, logs, programs, injuries, strategies] = await Promise.all([
    SettingsRepo.get(), PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SessionLogsRepo.getAll(), ProgramsRepo.getAll(), InjuryNotesRepo.getAll(), StrengthProgramStrategiesRepo.getAll(),
  ]);
  const model = settings.strengthModel;
  const mode = resolveStrengthSettings(model).leftOutMode;
  if (mode === 'off' || !strengthTrainingOn(settings)) return undefined;
  const today = todayISO();
  const program = programs[0] ?? null;
  const openDraft = openDraftId(readSession(), logs);
  const pause = { leave: settings.leavePeriods, templates, illness: settings.illnessEpisodes, races: raceDatesOf(sessions, templates), programStart: program?.startDate, openDraft };
  // In a week with only what matters most nothing comes on top.
  const source = sessions.find((s) => s.id === log.plannedSessionId);
  if (source && isFloorWeek(source.scheduledDate, await PlanChangeProposalsRepo.getAll(), sessions)) return undefined;
  const input = leftOutInput(log, { sessions, logs, injuries, illness: settings.illnessEpisodes, reentryWeeks: settings.reentryWeeks, program, model, pause, today });
  if (!input) return undefined;
  const strategy = activeStrengthStrategy(strategies);
  const results = planLeftOut(input, { sessions, templates, logs, settings, program, today, openDraft, slimOf: (date) => slimStrategy(strategy, templates, { program, date }) });
  if (mode === 'ask') return { mode, results };
  const kept: typeof results = [];
  for (const r of results) {
    if (r.kind !== 'back') kept.push(r);
    // One that fails does not hide the one that was already written.
    else if (!late() && (await put(r.plan).catch((err: unknown) => { onError(err); return false; }))) kept.push(r);
  }
  if (kept.some((r) => r.kind === 'back')) bumpPlanRevision();
  return { mode, results: kept };
}

/** Takes off again what was put on a training, for when nobody can be told. */
export async function takeBack(moment: LeftOutMoment | undefined, onError: (err: unknown) => void): Promise<void> {
  for (const r of moment?.mode === 'auto' ? moment.results : []) if (r.kind === 'back') await takeLeftOut(r.plan.host.id, r.plan.item).catch(onError);
}

/** Never throws and never keeps "Gedaan" waiting: an error goes to `onError`. */
export async function leftOutAfter(log: SessionLog, onError: (err: unknown) => void, withinMs = LEFT_OUT_AFTER_MS): Promise<LeftOutMoment | undefined> {
  if (!log.leftOut || log.leftOut.length === 0 || !log.plannedSessionId) return undefined;
  let late = false;
  const work = chooseAndPut(log, () => late, onError);
  try {
    const moment = await timeLimit(work, withinMs).result;
    if (moment !== 'slow') return moment && moment.results.length > 0 ? moment : undefined;
    late = true;
    // One that was being written at that moment goes off again.
    work.then((m) => takeBack(m, onError)).catch(onError);
  } catch (err) {
    onError(err);
  }
  return undefined;
}

export function useLeftOutActions(refresh: () => Promise<void>) {
  const after = useCallback(async (write: () => Promise<boolean>): Promise<boolean> => {
    await planSettled();
    const written = await write();
    if (written) bumpPlanRevision();
    await refresh();
    return written;
  }, [refresh]);
  const putBack = useCallback((plan: LeftOutPlan) => after(() => put(plan)), [after]);
  const takeOff = useCallback((hostId: string, item: { slot: string; fromId: string }) => after(() => takeLeftOut(hostId, item)), [after]);
  return { putBack, takeOff };
}

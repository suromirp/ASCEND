// What influenced you, sweat weighings and reporting sick.

import { useCallback, useRef } from 'react';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { SettingsRepo, type AppSettings } from '../storage/core/database';
import { planIllnessChange, type IllnessChange, type IllnessPlan } from '../engine/body/illness';
import { lengthsAfterIllness } from '../engine/body/illnessLengths';
import type { TrainingGoal } from '../models/goals';
import type { PlanChangeProposal } from '../models/planChange';
import type { Program } from '../models/program';
import { todayISO } from '../utils/dates';
import { makeId } from '../utils/id';
import type { InfluenceEntry } from '../models/influence';
import type { SweatEntry } from '../models/sweat';
import { clearSweatPre, setSweatPre } from '../engine/body/sweatMoments';
import { applyChange, blankEntry, type NoteTarget } from '../engine/planning/influence';
import type { CommitOutcome, UndoRestore } from './appDataTypes';
import { planSettled } from './planningSync';
import { PLAN_CHANGED_MEANWHILE, writePlanSettings, type PlanChangeExtra } from '../storage/week/planChangeWrite';
import type { Dispatch, SetStateAction } from 'react';

export function useNotesAndIllness(deps: {
  plannedSessions: PlannedSession[];
  sessionLogs: SessionLog[];
  setSettings: Dispatch<SetStateAction<AppSettings>>;
  settings: AppSettings;
  templates: SessionTemplate[];
  commitPlanChangeOutcome: (proposal: PlanChangeProposal, title: string, restore?: UndoRestore | undefined, extra?: PlanChangeExtra | undefined) => Promise<CommitOutcome>;
  showStatusOnlyChange: (proposal: PlanChangeProposal, restore?: UndoRestore | undefined, lengths?: string[]) => Promise<void>;
  program: Program | null;
  trainingGoals: TrainingGoal[];
}) {
  const { plannedSessions, sessionLogs, setSettings, settings, templates, commitPlanChangeOutcome, showStatusOnlyChange, program, trainingGoals } = deps;
  // "Wat speelde er" notes: one write at a time, each from the stored list.
  const influenceTail = useRef<Promise<unknown>>(Promise.resolve());
  const writeInfluences = useCallback((compute: (stored: InfluenceEntry[]) => InfluenceEntry[]): Promise<void> => {
    const job = influenceTail.current.then(async () => {
      const stored = await SettingsRepo.get();
      setSettings(await SettingsRepo.set({ influences: compute(stored.influences ?? []) }));
    });
    influenceTail.current = job.catch(() => undefined);
    return job;
  }, [setSettings]);
  const saveInfluence = useCallback(
    (target: NoteTarget, change: (entry: InfluenceEntry) => InfluenceEntry) =>
      writeInfluences((list) => {
        const now = new Date().toISOString();
        const found = list.find((e) => (target.logId ? e.logId === target.logId : !e.logId && e.date === target.date));
        return applyChange(list, found ?? blankEntry(target, makeId('influence'), now), change, now);
      }),
    [writeInfluences],
  );
  // Sweat weighings share the one-at-a-time lane of the notes.
  const saveSweat = useCallback(
    async (entry: SweatEntry | { logId: string; remove: true }) => {
      const job = influenceTail.current.then(async () => {
        const stored = await SettingsRepo.get();
        const rest = (stored.sweatEntries ?? []).filter((e) => e.logId !== entry.logId);
        setSettings(await SettingsRepo.set({ sweatEntries: 'remove' in entry ? rest : [...rest, entry] }));
      });
      influenceTail.current = job.catch(() => undefined);
      return job;
    },
    [setSettings],
  );
  const saveSweatPre = useCallback(
    async (date: string, weightKg: number | null) => {
      const job = influenceTail.current.then(async () => {
        const stored = await SettingsRepo.get();
        const list = weightKg === null ? clearSweatPre(stored.sweatPre, date) : setSweatPre(stored.sweatPre, { date, weightKg, updatedAt: new Date().toISOString() }, todayISO());
        setSettings(await SettingsRepo.set({ sweatPre: list }));
      });
      influenceTail.current = job.catch(() => undefined);
      return job;
    },
    [setSettings],
  );
  const removeInfluence = useCallback((id: string) => writeInfluences((list) => list.filter((e) => e.id !== id)), [writeInfluences]);
  const clearInfluences = useCallback(() => writeInfluences(() => []), [writeInfluences]);

  // Reporting sick and recovered are proposals: nothing is stored before Akkoord (applyIllness), and with
  // "Liever niet" everything stays.
  const planIllness = useCallback(
    (change: IllnessChange): IllnessPlan | undefined =>
      planIllnessChange(change, settings.illnessEpisodes ?? [], plannedSessions, templates, sessionLogs, todayISO(), (episodes, proposal) =>
        lengthsAfterIllness({ settings, sessions: plannedSessions, templates, logs: sessionLogs, program, goals: trainingGoals, today: todayISO() }, episodes, proposal)),
    [settings, plannedSessions, templates, sessionLogs, program, trainingGoals],
  );

  const applyIllness = useCallback(async (plan: IllnessPlan) => {
    await planSettled();
    const stored = await SettingsRepo.get();
    // Undo puts the periods back with the planning.
    const restore = { settings: { illnessEpisodes: stored.illnessEpisodes ?? [] } };
    const next = { illnessEpisodes: plan.episodesAfter };
    const outcome = await commitPlanChangeOutcome(plan.proposal, plan.proposal.issue, restore, { settings: next });
    if (outcome === 'stale') throw new Error(PLAN_CHANGED_MEANWHILE);
    if (outcome === 'nothing') {
      setSettings(await writePlanSettings(next));
      await showStatusOnlyChange(plan.proposal, restore, plan.lengths);
    }
  }, [commitPlanChangeOutcome, showStatusOnlyChange, setSettings]);

  return { saveInfluence, saveSweat, saveSweatPre, removeInfluence, clearInfluences, planIllness, applyIllness };
}

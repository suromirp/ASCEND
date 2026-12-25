// Which trainings get another length while you build back after being ill, for the proposal of "Ik ben weer beter".

import type { TrainingGoal } from '../../models/goals';
import type { IllnessEpisode } from '../../models/illness';
import type { PlanChangeProposal } from '../../models/planChange';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { durationScopeFor, type DurationSettings } from '../history/durationScope';
import { lengthChanges } from '../planning/lengthChanges';
import type { DurationScope } from '../planning/substitutions';

export interface LengthsInput {
  settings: DurationSettings;
  sessions: PlannedSession[];
  templates: SessionTemplate[];
  logs: SessionLog[];
  program: Program | null;
  goals: TrainingGoal[];
  today: string;
}

/** The trainings the proposal leaves on the plan, compared with the minutes Week shows now. */
export function lengthsAfterIllness({ settings, sessions, templates, logs, program, goals, today }: LengthsInput, illnessEpisodes: IllnessEpisode[], proposal: PlanChangeProposal): { lengths: string[]; scope: DurationScope } {
  const gone = new Set(proposal.changes.map((c) => c.plannedSessionId));
  const left = { sessions: sessions.filter((s) => s.status !== 'skipped' && !gone.has(s.id)), templates, program };
  const scope = durationScopeFor({ ...settings, illnessEpisodes }, logs, templates, program, today, goals);
  return { lengths: lengthChanges(left, { ...left, scope }, { today, listedUntil: '', logged: new Set(logs.map((l) => l.plannedSessionId)) }).lines, scope };
}

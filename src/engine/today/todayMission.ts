// The key numbers of today's training on Vandaag, from the training, your runs and your test.

import type { Program } from '../../models/program';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { flatChoice } from '../../data/modalities';
import { askedRunClimb } from '../route/routeTarget';
import type { RacePaces } from '../running/racePaces';
import { ownRunPace } from '../running/recentRunPace';
import { missionFacts, type MissionFacts } from './missionFacts';
import { buildSessionBrief } from './sessionBrief';

export interface TodayMissionInput {
  template: SessionTemplate;
  date: string;
  today: string;
  program: Program | null | undefined;
  templates: SessionTemplate[];
  logs: SessionLog[];
  paces: RacePaces | undefined;
  minutes: number;
  /** What Forge shows after the time limit. */
  exerciseCount: number | undefined;
  loweredAscentM: number | undefined;
  /** The way chosen for this training; only the flat version changes the words here. */
  place?: unknown;
}

export function todayMission({ template, date, today, program, templates, logs, paces, minutes, exerciseCount, loweredAscentM, place }: TodayMissionInput): MissionFacts {
  const flat = flatChoice(template.id, place);
  const brief = buildSessionBrief(template, date, program, { templates, ...(exerciseCount !== undefined ? { exerciseCount } : {}), ...(loweredAscentM !== undefined ? { loweredAscentM } : {}), ...(flat ? { modalityKey: flat } : {}) });
  const recent = ownRunPace(logs, template, today);
  return missionFacts(template.id, brief, paces, minutes, recent?.range, recent?.runs, askedRunClimb(template, date, program, loweredAscentM));
}

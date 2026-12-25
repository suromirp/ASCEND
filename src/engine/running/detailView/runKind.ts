// Which run this is.

import type { RunDetail, RunKm } from '../../../models/runDetail';
import type { SessionLog, SessionTemplate } from '../../../models/training';
import { idHasRole, idIsTestOrRace } from '../../planning/templateRoles';

// Which run this is.

export type RunKind = 'test' | 'race' | 'blocks' | 'long' | 'easy' | 'other';

/** From the role of the template, never a list of template ids. */
export function runKindOf(log: Pick<SessionLog, 'templateId'>, templates: SessionTemplate[]): RunKind {
  if (idHasRole(log.templateId, 'test', templates)) return 'test';
  if (idIsTestOrRace(log.templateId, templates)) return 'race';
  if (idHasRole(log.templateId, 'blocks', templates)) return 'blocks';
  if (idHasRole(log.templateId, 'long', templates)) return 'long';
  if (idHasRole(log.templateId, 'easy_pace', templates)) return 'easy';
  return 'other';
}

export const easyOrLong = (kind: RunKind) => kind === 'easy' || kind === 'long';

// For a test the five km of its best stretch.
export function verdictKms(rd: RunDetail, kind: RunKind): RunKm[] {
  return kind === 'test' && rd.bestFive ? rd.bestFive.kms : rd.kms;
}

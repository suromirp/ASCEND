// The day before a trek: no hike and no long run, but a short walk. Before your main trek only with your Akkoord
// (engine/planning/walkBeforeMain.ts). Pure.

import type { Program } from '../../models/program';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays } from '../../utils/dates';
import { idHasRole } from '../planning/templateRoles';
import { LADDER_SATURDAY } from '../today/calmStart';
import { fixedLengthOf } from '../week/madeShort';
import { isHike } from './ladderHikes';
import { free, WALK_BEFORE } from './ladderRaceDays';
import type { RaceBlock } from './raceBlock';

/** The days before a trek, from the blocks and from the program. */
export const daysBeforeTrek = (blocks: readonly RaceBlock[], program: Pick<Program, 'walkBefore'> | null | undefined): Set<string> =>
  new Set([...blocks.flatMap((b) => (b.until ? [addDays(b.raceDate, -1)] : [])), ...(program?.walkBefore ? [program.walkBefore] : [])]);

/** A row of the system that becomes the walk: a hike or a long training. */
export const asksWalkBefore = (row: PlannedSession, byId: Map<string, SessionTemplate>): boolean =>
  free(row) && !row.raceEase && (isHike(row.templateId) || idHasRole(row.templateId, 'long', byId));

/** A row that is that walk now. */
export const isWalkBefore = (row: PlannedSession, byId: Map<string, SessionTemplate>): boolean =>
  row.status !== 'skipped' && row.templateId === LADDER_SATURDAY && !!row.raceEase && (isHike(row.raceEase.templateId) || idHasRole(row.raceEase.templateId, 'long', byId));

// The row remembers what it was, so it comes back when the trek moves or goes.
export function walkBeforeTrek(open: readonly PlannedSession[], blocks: readonly RaceBlock[], program: Program | null | undefined, update: Map<string, PlannedSession>, remove: readonly PlannedSession[], byId: Map<string, SessionTemplate>): void {
  const eves = daysBeforeTrek(blocks, program);
  if (eves.size === 0 || !byId.has(LADDER_SATURDAY)) return;
  const gone = new Set(remove.map((r) => r.id));
  for (const s of open) {
    const row = update.get(s.id) ?? s;
    if (gone.has(s.id) || !eves.has(row.scheduledDate) || !asksWalkBefore(row, byId)) continue;
    const { plannedMinutes: _minutes, madeShort: _short, ...rest } = row;
    void _minutes; void _short;
    const was = fixedLengthOf(row);
    update.set(s.id, { ...rest, templateId: LADDER_SATURDAY, plannedMinutes: WALK_BEFORE, raceEase: { templateId: row.templateId, ...(was !== undefined ? { plannedMinutes: was } : {}) } });
  }
}

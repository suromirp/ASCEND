// Backup schema 8 leaves out or shrinks what the app can put back exactly. The steps here turn such a file into the
// form of schema 7, which the rest of the import reads. A file of an older schema passes unchanged.

import { buildTemplates } from '../../data/defaultProgram';
import type { SessionTemplate } from '../../models/training';
import { inflateStreams, isDeflated, loadDeflateCodec } from '../../engine/integrations/streamDeflate';
import { isRecord } from '../../utils/guards';
import { smallSteps } from '../../utils/smallSteps';

export const LEAN_BACKUP_SCHEMA = 8;

/** Whether the watch series still have to be opened with `openDeflatedStreams`. */
export function hasDeflatedStreams(payload: Record<string, unknown>): boolean {
  return Array.isArray(payload.activityStreams) && payload.activityStreams.some(isDeflated);
}

/**
 * Opens the watch series run by run. A damaged run becomes null, which `migrateActivityStreams` counts as skipped;
 * the other runs are restored. Throws only when the code for opening cannot be loaded.
 */
export async function openDeflatedStreams(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!hasDeflatedStreams(payload)) return payload;
  const codec = await loadDeflateCodec();
  const step = smallSteps();
  const opened: unknown[] = [];
  for (const row of payload.activityStreams as unknown[]) {
    opened.push(isDeflated(row) ? (inflateStreams(row, codec) ?? null) : row);
    await step();
  }
  return { ...payload, activityStreams: opened };
}

/**
 * Splits off the templates that are exactly what the app itself brings: only their ids go into the file. Whatever
 * differs in anything goes along whole: changed ones, generated ones (`tpl_kb_`) and ones this version does not know.
 */
export function leaveOutBuiltInTemplates(templates: readonly SessionTemplate[]): { templates: SessionTemplate[]; builtInTemplates: string[] } {
  const builtIn = new Map(buildTemplates().map((t) => [t.id, JSON.stringify(t)]));
  const isBuiltIn = (t: SessionTemplate) => builtIn.get(t.id) === JSON.stringify(t);
  return { templates: templates.filter((t) => !isBuiltIn(t)), builtInTemplates: templates.filter(isBuiltIn).map((t) => t.id) };
}

/**
 * Puts the templates back that the file only names, as this version of the app has them. An older file with the whole
 * row ends the same, because `ensureDefaultTemplates` writes the current one over it at the next start. A damaged list
 * gives all of them; an id this version does not know is counted.
 */
export function restoreBuiltInTemplates(payload: Record<string, unknown>): { payload: Record<string, unknown>; skipped: number } {
  const { builtInTemplates: ids, ...rest } = payload;
  if (ids === undefined) return { payload: rest, skipped: 0 };
  // Without the list itself the device keeps its own templates, but the file is damaged.
  if (!Array.isArray(rest.templates)) return { payload: rest, skipped: 1 };
  const own = rest.templates as unknown[];
  const have = new Set(own.map((t) => (isRecord(t) ? t.id : undefined)));
  const builtIn = buildTemplates();
  const readable = Array.isArray(ids) && ids.every((id) => typeof id === 'string');
  const wanted = new Set<unknown>(readable ? ids : builtIn.map((t) => t.id));
  const back = builtIn.filter((t) => wanted.has(t.id) && !have.has(t.id));
  const known = new Set<unknown>(builtIn.map((t) => t.id));
  const skipped = readable ? ids.filter((id) => !known.has(id)).length : 1;
  return { payload: { ...rest, templates: [...own, ...back] }, skipped };
}

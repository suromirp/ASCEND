// Puts an exercise you left out on a later training, and takes it off again. Only that one row of the planning
// changes, never a log. Looking and writing are one transaction, so a training you started or changed in the meantime
// stays as it is.

import type { PlannedSession } from '../../models/training';
import { withLeftOutItem, withoutLeftOutItem, withoutLeftOutOf, type LeftOutPlan } from '../../engine/forge/session/leftOutExercise';
import { getDB } from '../core/database';

async function changeOpenRow(id: string, change: (row: PlannedSession) => PlannedSession): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction(['plannedSessions', 'sessionLogs'], 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  const rows = tx.objectStore('plannedSessions');
  const [row, logs] = await Promise.all([rows.get(id), tx.objectStore('sessionLogs').getAll()]);
  const open = !!row && (row.status === 'planned' || row.status === 'moved') && !logs.some((l) => l.plannedSessionId === id);
  const next = open ? change(row) : row;
  const changed = !!next && next !== row;
  if (changed) await rows.put(next);
  await done;
  return changed;
}

/** False when the training is no longer what the choice was made for; then nothing is written. */
export function putLeftOut(plan: LeftOutPlan, change: { id: string; at: string }): Promise<boolean> {
  return changeOpenRow(plan.host.id, (row) => {
    const same = row.scheduledDate === plan.host.scheduledDate && row.templateId === plan.host.templateId && !row.mergedInto && (!row.forgeAdd || row.forgeAdd.kind === 'catchup');
    const twice = row.forgeAdd?.add.some((i) => 'slot' in i && 'slot' in plan.item && i.slot === plan.item.slot && i.fromId === plan.item.fromId);
    return same && !twice ? withLeftOutItem(row, plan.item, change) : row;
  });
}

export const takeLeftOut = (hostId: string, item: { slot: string; fromId: string }): Promise<boolean> =>
  changeOpenRow(hostId, (row) => withoutLeftOutItem(row, item));

/** For undoing a log: what it left out no longer comes back anywhere. True when a row changed. */
export async function dropLeftOutOf(logId: string): Promise<boolean> {
  const db = await getDB();
  const hosts = (await db.getAll('plannedSessions')).filter((s) => s.forgeAdd?.kind === 'catchup' && s.forgeAdd.from.includes(logId));
  let changed = false;
  for (const h of hosts) changed = (await changeOpenRow(h.id, (row) => withoutLeftOutOf(row, logId))) || changed;
  return changed;
}

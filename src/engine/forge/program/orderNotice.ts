// Once, above the first training you already knew and whose exercises changed places.

import type { SessionLog, SessionTemplate } from '../../../models/training';
import { strengthBlockText } from '../../../text/strengthBlock';
import { inDoingOrder } from './exerciseOrder';

/** From this moment the app does the exercises in this order (decision `2026-12-28-order-of-exercises.md`). */
const ORDER_SINCE = '2026-12-28T19:30:00.000Z';

const moved = (t: Pick<SessionTemplate, 'id' | 'exercises'>): boolean => {
  const own = t.exercises ?? [];
  return inDoingOrder(t.id, own).some((s, i) => s.id !== own[i].id);
};

/**
 * The line, or nothing. `given` and `order` are the slots by importance and as they stand in this training. Only a training
 * you did before in the old order gets it: a new or adjusted block makes trainings of its own. One you finished since then
 * means you have read it.
 */
export function orderNotice(a: {
  given: readonly string[];
  order: readonly string[] | undefined;
  templateId: string;
  templates: readonly Pick<SessionTemplate, 'id' | 'exercises'>[];
  logs: readonly Pick<SessionLog, 'templateId' | 'completedAt'>[];
}): string | undefined {
  if (!a.order || !a.logs.some((l) => l.templateId === a.templateId && l.completedAt < ORDER_SINCE)) return undefined;
  const now = a.order.filter((id) => a.given.includes(id));
  if (now.every((id, i) => id === a.given[i])) return undefined;
  const changed = new Set([a.templateId, ...a.templates.filter(moved).map((t) => t.id)]);
  return a.logs.some((l) => l.completedAt >= ORDER_SINCE && changed.has(l.templateId)) ? undefined : strengthBlockText.orderChanged;
}

// Once, above the first training whose exercises changed places in a block that already ran when the order came.

import type { SessionLog, SessionTemplate } from '../../../models/training';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { strengthBlockText } from '../../../text/strengthBlock';
import { inDoingOrder } from './exerciseOrder';

/** From this moment the app does the exercises in this order (decision `2026-12-28-order-of-exercises.md`). */
export const ORDER_SINCE = '2026-12-28T19:00:00.000Z';

const moved = (t: Pick<SessionTemplate, 'id' | 'exercises'>): boolean => {
  const own = t.exercises ?? [];
  return inDoingOrder(t.id, own).some((s, i) => s.id !== own[i].id);
};

/**
 * The line, or nothing. `given` and `order` are the slots by importance and as they stand in this training. A training of
 * the block in the new order that you finished means you have read it.
 */
export function orderNotice(a: {
  given: readonly string[];
  order: readonly string[] | undefined;
  block: Pick<StrengthProgramStrategy, 'createdAt' | 'sessionTemplateIds'> | undefined;
  templateId: string;
  templates: readonly Pick<SessionTemplate, 'id' | 'exercises'>[];
  logs: readonly Pick<SessionLog, 'templateId' | 'completedAt'>[];
}): string | undefined {
  const ids = a.block && a.block.createdAt < ORDER_SINCE ? a.block.sessionTemplateIds : [];
  if (!a.order || !ids.includes(a.templateId)) return undefined;
  const now = a.order.filter((id) => a.given.includes(id));
  if (now.every((id, i) => id === a.given[i])) return undefined;
  const seen = a.logs.some((l) => l.completedAt >= ORDER_SINCE && ids.includes(l.templateId) && a.templates.some((t) => t.id === l.templateId && moved(t)));
  return seen ? undefined : strengthBlockText.orderChanged;
}

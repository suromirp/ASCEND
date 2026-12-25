// The days on which a training may not keep the leg sets that came back in it. The choice looks at the day the training
// had then; the planning, a holiday or you yourself may still move the training or the run, so it is looked at again.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { legsFreshWith } from './forgeShortfall';

export function tightLegDaysOf(sessions: readonly PlannedSession[], templates: readonly SessionTemplate[], logs: readonly SessionLog[]): ReadonlySet<string> {
  const done = new Set(logs.map((l) => l.plannedSessionId));
  const hosts = sessions.filter((s) => s.forgeAdd?.kind === 'catchup' && s.status !== 'skipped' && !done.has(s.id));
  if (hosts.length === 0) return new Set();
  const ctx = { sessions: sessions.filter((s) => s.status !== 'skipped'), templates, logs };
  return new Set(hosts.flatMap((host) => {
    const template = templates.find((t) => t.id === host.templateId);
    return template && !legsFreshWith(host, template, ctx.sessions, ctx) ? [host.scheduledDate] : [];
  }));
}

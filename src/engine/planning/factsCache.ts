// A memo for `derivedFactEntries`, which walks hundreds of days. The key follows the content and not the array, so
// a tap on a chip, which rewrites the settings, does not start it over.

import type { IllnessEpisode } from '../../models/illness';
import type { NightJudgment } from '../../models/checkIn';
import type { InfluenceEntry } from '../../models/influence';
import type { RecoveryMetric } from '../../models/metrics';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { derivedFactEntries } from './influence';
import { isLegHeavyTemplate } from './scheduler';
import { stringHashKey } from '../../utils/stringHash';

// 32 bits are enough to tell one content from another. The hash lives only in memory and is never stored.
function hashOf(parts: (string | number | undefined)[]): string {
  return `${parts.length}:${stringHashKey(parts.map((p) => `${String(p)}|`).join(''), { multiplier: 33, seed: 5381 })}`;
}

export interface FactsCacheInput {
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  recovery: readonly RecoveryMetric[];
  illness: readonly IllnessEpisode[] | undefined;
  judgments: readonly NightJudgment[] | undefined;
}

function factsKey(input: FactsCacheInput): string {
  const c = (l: SessionLog) => l.detail?.conditions;
  return JSON.stringify([
    hashOf(input.logs.flatMap((l) => [l.id, l.completedAt, l.templateId, c(l)?.feelsC, c(l)?.tempC, l.cardioData ? 1 : 0, l.outdoorData ? 1 : 0])),
    hashOf(input.templates.flatMap((t) => [t.id, isLegHeavyTemplate(t) ? 1 : 0, t.name])),
    hashOf(input.recovery.flatMap((m) => [m.id, m.date, m.sleepMinutes])),
    (input.illness ?? []).map((e) => [e.id, e.startDate, e.endDate]),
    (input.judgments ?? []).map((j) => [j.date, j.verdict, j.minutes]),
  ]);
}

export function createFactsCache() {
  let last: { logs: unknown; templates: unknown; recovery: unknown; illness: unknown; judgments: unknown; key: string; value: InfluenceEntry[] } | undefined;
  return {
    computed: 0,
    get(input: FactsCacheInput): InfluenceEntry[] {
      if (last && last.logs === input.logs && last.templates === input.templates && last.recovery === input.recovery && last.illness === input.illness && last.judgments === input.judgments) return last.value;
      const key = factsKey(input);
      if (last && last.key === key) {
        last = { ...last, logs: input.logs, templates: input.templates, recovery: input.recovery, illness: input.illness, judgments: input.judgments };
        return last.value;
      }
      this.computed += 1;
      const value = derivedFactEntries({ ...input, judgments: input.judgments ? [...input.judgments] : undefined });
      last = { logs: input.logs, templates: input.templates, recovery: input.recovery, illness: input.illness, judgments: input.judgments, key, value };
      return value;
    },
  };
}

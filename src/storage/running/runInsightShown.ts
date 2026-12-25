// Which lines of the loopinzicht were shown, for the brake against repeating. One record under its own meta
// key, on this device only; a reminder, not training data, so not in a backup.

import { MetaRepo } from '../core/database';
import type { InsightTone, ShownInsight } from '../../engine/running/insight/insightModel';
import type { InsightTopic } from '../../engine/running/runComparison';

const KEY = 'runInsightShown';
// Older is of no use to the brake.
const KEEP = 24;

const TOPICS: InsightTopic[] = ['efficiency', 'drift', 'climb', 'descent', 'form'];
const TONES: InsightTone[] = ['better', 'watch', 'fact'];

function valid(s: unknown): s is ShownInsight {
  const r = s as Partial<ShownInsight> | null;
  return !!r && typeof r.logId === 'string' && typeof r.date === 'string' && typeof r.strength === 'number' && Number.isFinite(r.strength) && TOPICS.includes(r.topic as InsightTopic) && TONES.includes(r.tone as InsightTone);
}

export async function getShownInsights(): Promise<ShownInsight[]> {
  const stored = await MetaRepo.get<unknown>(KEY);
  return Array.isArray(stored) ? stored.filter(valid) : [];
}

/** Replaces what was recorded for this training, so a late line (details after the save) is not held back by
 * its own record. */
export async function recordShownInsights(logId: string, lines: Pick<ShownInsight, 'topic' | 'tone' | 'strength'>[], date: string): Promise<void> {
  const kept = (await getShownInsights()).filter((s) => s.logId !== logId);
  const next = [...kept, ...lines.map((l) => ({ logId, topic: l.topic, tone: l.tone, strength: l.strength, date }))].slice(-KEEP);
  await MetaRepo.set(KEY, next);
}

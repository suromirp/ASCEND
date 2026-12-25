import { isRecord } from '../../../../utils/guards';
import type { StrengthLevel } from '../../../../data/goalGrowth';
import type { StrengthPart } from '../../../../data/strengthMilestones';
import { isoMoment, isRealDay } from './storedValues';

// Where an entry in levelHistory comes from: the question at the start, a proposal with Akkoord, or your own choice.
const LEVEL_SOURCES = ['profiel', 'voorstel', 'zelf'] as const;
type LevelSource = (typeof LEVEL_SOURCES)[number];
export const STRENGTH_LEVELS: readonly StrengthLevel[] = ['beginner', 'gevorderd', 'ervaren'];
export const LEVEL_MODES = ['een', 'onderdeel'] as const;
export type LevelMode = (typeof LEVEL_MODES)[number];

export interface LevelEntry {
  level: StrengthLevel;
  /** YYYY-MM-DD: from which day. */
  from: string;
  source: LevelSource;
  /** Why, in one short sentence or as a reference to the milestone (`lift:squat:2|man`). May be empty. */
  reason?: string;
  /** Only with a level per part: `boven` or `benen`. An entry with `part` does not count with one level. */
  part?: StrengthPart;
  /**
   * When the entry was written (ISO). Older entries do not have it. It puts a milestone and a choice on the same day
   * in order.
   */
  at?: string;
}

// Undefined for a broken entry: no known level, no real day, no known source, or a `part` this version does not know.
// Otherwise the entry stays as it was.
const LEVEL_REASON_MAX = 200;
export function intactLevelEntry(raw: unknown): LevelEntry | undefined {
  if (!isRecord(raw) || !isRealDay(raw.from)) return undefined;
  const level = STRENGTH_LEVELS.find((v) => v === raw.level);
  const source = LEVEL_SOURCES.find((v) => v === raw.source);
  if (!level || !source) return undefined;
  if (raw.part !== undefined && raw.part !== 'boven' && raw.part !== 'benen') return undefined;
  if (raw.reason !== undefined && (typeof raw.reason !== 'string' || raw.reason.length > LEVEL_REASON_MAX)) return undefined;
  const at = isoMoment(raw.at);
  return { level, from: raw.from, source, ...(typeof raw.reason === 'string' ? { reason: raw.reason } : {}), ...(raw.part ? { part: raw.part as StrengthPart } : {}), ...(at ? { at } : {}) };
}

/** What a backup of levelHistory keeps: all entries that are not broken, in their own order. */
export function cleanLevelHistory(raw: unknown): LevelEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map(intactLevelEntry).filter((e): e is LevelEntry => !!e);
}

/** Only a text as key with a real day as value. */
export function cleanLevelAsked(raw: unknown): Record<string, string> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (k.length > 0 && k.length <= 200 && isRealDay(v)) out[k] = v;
  return out;
}

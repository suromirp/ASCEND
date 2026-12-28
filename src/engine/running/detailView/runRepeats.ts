import type { RunDetail, RunLap } from '../../../models/runDetail';
import { isNum } from '../../../utils/guards';
import { BLOCK_FADE_PCT, MIN_REPEAT_M, blockFade, type BlockFade } from '../runDetailRules';
import { sum, pct } from './detailText';

// Blocks and hills: how alike they were and how fast the heart came down after each.

const workLaps = (rd: RunDetail): RunLap[] => (rd.laps ?? []).filter((l) => l.kind === 'work');

export interface RunRepeats {
  work: RunLap[];
  /** Mean moving seconds of one. */
  meanSec: number;
  /** Undefined when they are too short for a pace each. */
  spread?: { slowest: number; fastest: number; diffSec: number; even: boolean };
  fade?: BlockFade;
}

/** Undefined under two. */
export function runRepeats(rd: RunDetail): RunRepeats | undefined {
  const work = workLaps(rd);
  if (work.length < 2) return undefined;
  const meanSec = sum(work.map((l) => l.sec)) / work.length;
  const paces = work.map((l) => l.paceSecKm).filter(isNum);
  if (paces.length < work.length || work.some((l) => l.distanceM < MIN_REPEAT_M)) return { work, meanSec };
  const slowest = Math.max(...paces);
  const fastest = Math.min(...paces);
  const fade = blockFade(rd.laps);
  return { work, meanSec, spread: { slowest, fastest, diffSec: slowest - fastest, even: pct(slowest, fastest) < BLOCK_FADE_PCT }, ...(fade ? { fade } : {}) };
}

/** Beats the heart rate fell in the first minute of each recovery, with the number of the repeat before it. Empty under
 * two, or when it did not fall. */
export function heartDrops(rd: RunDetail): { after: number; beats: number }[] {
  const laps = rd.laps ?? [];
  const seen = new Set<number>();
  const list = laps.flatMap((l, i) => {
    const after = laps.slice(0, i).filter((w) => w.kind === 'work').length;
    if (l.kind !== 'recovery' || after === 0 || seen.has(after)) return [];
    // Only the first recovery starts right after the repeat.
    seen.add(after);
    return isNum(l.hrDropFirstMinute) ? [{ after, beats: l.hrDropFirstMinute }] : [];
  });
  return list.length >= 2 && sum(list.map((d) => d.beats)) >= list.length ? list : [];
}

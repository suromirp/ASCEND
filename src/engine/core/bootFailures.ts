// Counts for the diagnosis how many starts in a row a repair step at opening failed. The step itself is tried again
// at every start, and leaves the count once it works.

export const BOOT_FAILURES_KEY = 'bootStepFailures';

interface BootFailure {
  count: number;
  firstAt: string;
  lastAt: string;
}

export type BootFailureRecord = Record<string, BootFailure>;

function clean(rec: unknown): BootFailureRecord {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return {};
  const out: BootFailureRecord = {};
  for (const [id, v] of Object.entries(rec as Record<string, unknown>)) {
    const f = v as Partial<BootFailure> | null;
    if (f && typeof f.count === 'number' && Number.isFinite(f.count) && f.count > 0 && typeof f.firstAt === 'string' && typeof f.lastAt === 'string') {
      out[id] = { count: f.count, firstAt: f.firstAt, lastAt: f.lastAt };
    }
  }
  return out;
}

// Returns the same value when nothing changes, so that nothing has to be written, and undefined when no failure is
// left.
export function noteBootOutcomes(
  rec: BootFailureRecord | undefined,
  outcome: { failed: string[]; succeeded: string[] },
  at: string,
): BootFailureRecord | undefined {
  const before = clean(rec);
  const touched = outcome.failed.length > 0 || outcome.succeeded.some((id) => id in before);
  if (!touched && (rec === undefined || Object.keys(before).length === Object.keys(rec as object).length)) {
    return Object.keys(before).length > 0 ? rec : undefined;
  }
  const next: BootFailureRecord = { ...before };
  for (const id of outcome.succeeded) delete next[id];
  for (const id of outcome.failed) {
    const prev = next[id];
    next[id] = prev ? { count: prev.count + 1, firstAt: prev.firstAt, lastAt: at } : { count: 1, firstAt: at, lastAt: at };
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

function sorted(rec: BootFailureRecord | undefined): [string, BootFailure][] {
  return Object.entries(clean(rec)).sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));
}

function startsText(count: number): string {
  return count === 1 ? 'de laatste start' : `de laatste ${count} starts op rij`;
}

// One sentence without the name of the step; that is in `bootFailureDetails`, for someone who passes it on.
export function bootFailureLine(rec: BootFailureRecord | undefined): string | undefined {
  const list = sorted(rec);
  if (list.length === 0) return undefined;
  const [, worst] = list[0];
  const what = list.length === 1 ? 'Een herstelstap' : `${list.length} herstelstappen`;
  const verb = list.length === 1 ? 'mislukte' : 'mislukten';
  return `${what} bij het openen ${verb} ${startsText(worst.count)}. Je gegevens blijven staan; de volgende start probeert het opnieuw.`;
}

// The steps by their name in the code, one line per step.
export function bootFailureDetails(rec: BootFailureRecord | undefined): string[] {
  return sorted(rec).map(([id, f]) => `${id}: ${startsText(f.count)}`);
}

// Which ladders you answered with "Liever niet" when the app proposed to add one to a strength training. Only a
// reminder not to ask again, so it is not in the backup. Without storage the proposal simply returns.

const KEY = 'ascend.ladder.erbij.nee';
const MAX = 12;
const ID = /^[a-z-]{1,30}$/;

export function readLadderAddDeclines(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((d): d is string => typeof d === 'string' && ID.test(d));
  } catch {
    return [];
  }
}

export function rememberLadderAddDecline(ladderId: string): string[] {
  const next = [...readLadderAddDeclines().filter((d) => d !== ladderId), ladderId].slice(-MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // No storage: the proposal returns next time.
  }
  return next;
}

/** "Alles verwijderen" clears this reminder too. */
export function clearLadderAddDeclines(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // No storage: nothing to clear.
  }
}

// Which ladder steps you answered with "Liever niet", per proposal (ladder, from and to), so only another step
// returns. Only a reminder not to ask again, so it is not in the backup. Without storage the proposal simply returns.

const KEY = 'ascend.stap.nee';
const MAX = 24;
const ID = /^[a-z-]{1,30}:[a-z-]{1,40}>[a-z-]{1,40}$/;

export function readStepDeclines(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((d): d is string => typeof d === 'string' && ID.test(d));
  } catch {
    return [];
  }
}

export function rememberStepDecline(id: string): string[] {
  const next = [...readStepDeclines().filter((d) => d !== id), id].slice(-MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // No storage: the proposal returns next time.
  }
  return next;
}

/** "Alles verwijderen" clears this reminder too. */
export function clearStepDeclines(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // No storage: nothing to clear.
  }
}

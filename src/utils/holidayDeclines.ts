// Which public holidays you answered with "Liever niet", per country and date. Only a reminder not to ask again, so
// it is not in the backup. Without storage the proposal simply returns.

const KEY = 'ascend.feestdag.nee';
const MAX = 40;
const ID = /^feestdag:[A-Z]{2}:\d{4}-\d{2}-\d{2}$/;

export function readHolidayDeclines(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((d): d is string => typeof d === 'string' && ID.test(d));
  } catch {
    return [];
  }
}

export function rememberHolidayDecline(id: string): string[] {
  if (!ID.test(id)) return readHolidayDeclines();
  const next = [...readHolidayDeclines().filter((d) => d !== id), id].slice(-MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // No storage: the proposal returns next time.
  }
  return next;
}

/** "Alles verwijderen" clears this reminder too. */
export function clearHolidayDeclines(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // No storage: nothing to clear.
  }
}

// "Zonder route": the kinds of training you run your own way, so the Briefing shows no map and searches nothing. The
// choice belongs to the kind of training (its template) and stays until you look for a loop again.

// More kinds than there are trainings with a route; the oldest falls off.
const KINDS_MAX = 100;

/** Reads the stored list. What is no id is dropped and counted; an id nothing knows matches nothing. */
export function parseWithoutRoute(raw: unknown): { list: string[] | undefined; skipped: number } {
  if (raw === undefined) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const good = raw.filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length <= 200);
  return { list: [...new Set(good)].slice(-KINDS_MAX), skipped: raw.length - good.length };
}

export const isWithoutRoute = (list: unknown, templateId: string): boolean => (parseWithoutRoute(list).list ?? []).includes(templateId);

/** The list with this kind of training in it (`on`) or out of it. */
export function setWithoutRoute(list: unknown, templateId: string, on: boolean): string[] {
  const others = (parseWithoutRoute(list).list ?? []).filter((id) => id !== templateId);
  return on ? [...others, templateId].slice(-KINDS_MAX) : others;
}

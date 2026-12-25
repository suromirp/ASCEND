/** Never cut off a list in silence: `more` is the number that is not shown, for a line below the list. */
export function capList<T>(items: readonly T[], max: number): { shown: T[]; more: number } {
  return { shown: items.slice(0, max), more: Math.max(0, items.length - max) };
}

/** "en nog 3"; `noun` says what they are ("andere", "oefeningen"). */
export function moreLine(more: number, noun?: string): string | null {
  if (more <= 0) return null;
  return `en nog ${more}${noun ? ` ${noun}` : ''}`;
}

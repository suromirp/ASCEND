// ASCEND: een lijst die we afkappen zegt dat er meer is (I-367). Nooit stil afkappen: onder de lijst staat
// hoeveel er nog zijn, zodat je weet dat je niet alles ziet.
export function capList<T>(items: readonly T[], max: number): { shown: T[]; more: number } {
  return { shown: items.slice(0, max), more: Math.max(0, items.length - max) };
}

// "en nog 3": het woord erachter zegt wat het zijn ("andere", "oefeningen"); zonder woord alleen het aantal.
export function moreLine(more: number, noun?: string): string | null {
  if (more <= 0) return null;
  return `en nog ${more}${noun ? ` ${noun}` : ''}`;
}

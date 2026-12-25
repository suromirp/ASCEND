// The user's order of the blocks on Je stand. The stored value can be damaged, outdated or from a newer version; the
// result always holds every block exactly once.

export type CardPage = 'stand';

export interface CardBlock {
  id: string;
  name: string;
  line: string;
  canBeFirst: boolean;
  // A setting of its own can switch the block off; it then keeps its place in the order.
  settingNote?: string;
}

// The order of Benen, Belasting and Ritme sets the lines at the top, that of the others the rows in the list
// (standingLayout).
export const STANDING_BLOCKS: CardBlock[] = [
  { id: 'benen', name: 'Benen', line: 'Regel bovenaan', canBeFirst: true },
  { id: 'belasting', name: 'Belasting', line: 'Regel bovenaan', canBeFirst: true },
  { id: 'kracht', name: 'Kracht', line: 'Rij in de lijst', canBeFirst: true },
  { id: 'ritme', name: 'Ritme', line: 'Regel bovenaan', canBeFirst: true },
  { id: 'lopen', name: 'Lopen', line: 'Rij in de lijst', canBeFirst: true },
  { id: 'invloed', name: 'Wat speelde er', line: 'Rij in de lijst', canBeFirst: true },
];

const BLOCKS: Record<CardPage, CardBlock[]> = { stand: STANDING_BLOCKS };

export const defaultOrder = (page: CardPage): string[] => BLOCKS[page].map((b) => b.id);

// A block that may not be first goes to second place.
function keepFirstAllowed(page: CardPage, order: string[]): string[] {
  const can = new Map(BLOCKS[page].map((b) => [b.id, b.canBeFirst]));
  const out = [...order];
  let guard = out.length;
  while (out.length > 1 && can.get(out[0]) === false && guard-- > 0) {
    [out[0], out[1]] = [out[1], out[0]];
  }
  return out;
}

export function resolveCardOrder(page: CardPage, raw: unknown): string[] {
  const std = defaultOrder(page);
  const known = new Set(std);
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>)[page] : raw;
  const out: string[] = [];
  if (Array.isArray(value)) {
    for (const raw of value) {
      // Stored orders can hold the old id 'vier-regels', which is now 'ritme'.
      const id = raw === 'vier-regels' ? 'ritme' : raw;
      if (typeof id === 'string' && known.has(id) && !out.includes(id)) out.push(id);
    }
  }
  // A missing block returns right after the block that stands before it in the default order.
  std.forEach((id, i) => {
    if (out.includes(id)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j -= 1) {
      const k = out.indexOf(std[j]);
      if (k >= 0) { at = k + 1; break; }
    }
    out.splice(at, 0, id);
  });
  return keepFirstAllowed(page, out);
}

export function moveBlock(page: CardPage, order: string[], id: string, to: number): string[] {
  const from = order.indexOf(id);
  if (from < 0) return order;
  const rest = order.filter((x) => x !== id);
  const at = Math.max(0, Math.min(rest.length, Math.trunc(to)));
  rest.splice(at, 0, id);
  return keepFirstAllowed(page, rest);
}

// Above the first row gives the first, below the last row gives the last.
export function blockIndexAtY(rects: { top: number; bottom: number }[], y: number): number {
  if (rects.length === 0) return 0;
  for (let i = 0; i < rects.length; i += 1) if (y < rects[i].bottom) return i;
  return rects.length - 1;
}

export const isDefaultOrder = (page: CardPage, order: string[]): boolean => {
  const std = defaultOrder(page);
  return order.length === std.length && order.every((id, i) => id === std[i]);
};

export function cleanCardOrder(raw: unknown): Record<string, string[]> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string[]> = {};
  for (const [page, list] of Object.entries(raw as Record<string, unknown>)) {
    if (page !== 'stand' || !Array.isArray(list) || !list.every((x) => typeof x === 'string')) continue;
    out[page] = list as string[];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const nameOf = (page: CardPage, id: string) => BLOCKS[page].find((b) => b.id === id)?.name ?? id;
const ORDINALS = ['eerste', 'tweede', 'derde', 'vierde', 'vijfde', 'zesde', 'zevende', 'achtste', 'negende', 'tiende'];

// For the screen reader.
export function orderAnnouncement(page: CardPage, order: string[], id: string, kind: 'moving' | 'dropped' | 'cancelled'): string {
  const name = nameOf(page, id);
  const i = order.indexOf(id);
  if (kind === 'cancelled') return `${name} blijft op zijn plek.`;
  if (kind === 'dropped') return `${name} staat nu ${ORDINALS[i] ?? `op plek ${i + 1}`}.`;
  return `Plek ${i + 1} van ${order.length}, ${name}.`;
}

export const handleLabel = (page: CardPage, order: string[], id: string): string =>
  `Verplaats ${nameOf(page, id)}, nu op plek ${order.indexOf(id) + 1}. Spatie pakt op, pijltjes verplaatsen, spatie laat los, Escape annuleert.`;

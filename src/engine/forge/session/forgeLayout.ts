// The setting "Oefeningen in een training": one exercise per screen with a swipe between them (`scherm`, the advice)
// or all of them in a list (`lijst`). The key is optional and has no migration: a missing or odd value gives the
// advice.
export type ForgeLayout = 'scherm' | 'lijst';
const FORGE_LAYOUTS: ForgeLayout[] = ['scherm', 'lijst'];
const DEFAULT_FORGE_LAYOUT: ForgeLayout = 'scherm';

export function resolveForgeLayout(raw: { forgeLayout?: unknown } | undefined | null): ForgeLayout {
  return FORGE_LAYOUTS.find((m) => m === raw?.forgeLayout) ?? DEFAULT_FORGE_LAYOUT;
}

export function pageAt(scrollLeft: number, pageWidth: number, count: number): number {
  if (count <= 0 || pageWidth <= 0) return 0;
  return Math.max(0, Math.min(count - 1, Math.round(Math.abs(scrollLeft) / pageWidth)));
}

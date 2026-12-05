// ASCEND: de dagsoorten van een krachtweek (docs/ontwerp/Forge slim ontwerp 2026-12-02.md, paragraaf 6; Krachtblok-wizard
// 2.3, 5.3 en 6.3). Hier en niet in weekFromRules.ts, omdat focusPlan.ts en forgeSlim.ts ze ook lezen en weekFromRules
// die twee importeert: zo blijft er geen importkring. Puur en deterministisch.

import type { StrengthAim } from './strengthSettings';

export type DayKind = 'heel_zwaar' | 'heel_licht' | 'heel_zonder_benen' | 'boven' | 'onder' | 'onder_licht' | 'zonder_benen';

// De opzet van de week (Krachtblok-wizard 2.3 en 6.3, ook de waarde van `splitType`). Automatisch is dayKindsFor.
// `upper_heavy` (boven, onder, boven, zonder benen) is geen keuze op de pagina maar de opzet die Automatisch bij 4
// trainingen met zwaar bovenlichaam oplost (focusPlan.ts#focusDayKinds): Akkoord slaat die op, zodat het blok niet
// bij elke berekening opnieuw kiest (besluit 2026-12-05-krachtblok-fase-3-invulling.md).
export type BlockLayout = 'auto' | 'full_body' | 'upper_lower' | 'upper_lower_upper' | 'upper_heavy';
const LAYOUTS: readonly BlockLayout[] = ['auto', 'full_body', 'upper_lower', 'upper_lower_upper', 'upper_heavy'];
export const UPPER_HEAVY_FOUR: readonly DayKind[] = ['boven', 'onder', 'boven', 'zonder_benen'];

// `splitType` uit de opslag is een vrije tekst; alleen een bekende opzet telt, de rest rekent als Automatisch.
export const asBlockLayout = (value: unknown): BlockLayout | undefined => (LAYOUTS as readonly unknown[]).includes(value) ? (value as BlockLayout) : undefined;

// 1. De indeling (paragraaf 6). Meer dan 5 dagen: 5 (de regel stopt bij "5 of meer"). R is het aantal beenzware loop-
// of tochtdagen.
export function dayKindsFor(days: number, r: number, aim: StrengthAim): DayKind[] {
  const n = Math.min(5, Math.max(2, Math.round(days)));
  if (n === 2) return r >= 3 ? ['heel_zwaar', 'heel_zonder_benen'] : ['heel_zwaar', 'heel_licht'];
  // Algemene fitheid: bij 3 dagen altijd heel lichaam (Krachtblok-wizard 5.3).
  if (n === 3) return (r <= 1 && aim !== 'lopen_bergen') || aim === 'fitheid' ? ['heel_zwaar', 'heel_zwaar', 'heel_zwaar'] : ['boven', 'onder', 'boven'];
  const fourth: DayKind = r >= 1 ? 'onder_licht' : 'onder';
  if (n === 4) return ['boven', 'onder', 'boven', fourth];
  return ['boven', 'onder', 'boven', fourth, 'zonder_benen'];
}

// De opzetten die bij een aantal trainingen passen (2.3): Automatisch, en bij 2 heel lichaam, bij 3 heel lichaam of
// boven, onder, boven, bij 4 en 5 boven en onder. Precies de uitkomsten van dayKindsFor.
export function layoutsFor(days: number): BlockLayout[] {
  const n = Math.min(5, Math.max(2, Math.round(days)));
  if (n === 2) return ['auto', 'full_body'];
  if (n === 3) return ['auto', 'full_body', 'upper_lower_upper'];
  return ['auto', 'upper_lower'];
}

// De dagsoorten bij een opzet. Een opzet die niet bij het aantal past rekent als Automatisch.
export function layoutKinds(layout: BlockLayout | undefined, days: number, r: number, aim: StrengthAim): DayKind[] {
  const n = Math.min(5, Math.max(2, Math.round(days)));
  if (n === 3 && layout === 'full_body') return ['heel_zwaar', 'heel_zwaar', 'heel_zwaar'];
  if (n === 3 && layout === 'upper_lower_upper') return ['boven', 'onder', 'boven'];
  if (n === 4 && layout === 'upper_heavy') return [...UPPER_HEAVY_FOUR];
  return dayKindsFor(days, r, aim);
}

// De opzet die bij dagsoorten hoort, om op te slaan: een vaste opzet in plaats van Automatisch. De dagsoorten komen
// uit layoutKinds of focusDayKinds (voor het licht maken van een zware beendag).
export function layoutOfKinds(kinds: readonly DayKind[]): BlockLayout {
  const n = Math.min(5, Math.max(2, kinds.length));
  if (n === 2) return 'full_body';
  if (n === 3) return kinds.every((k) => k === 'heel_zwaar') ? 'full_body' : 'upper_lower_upper';
  if (n === 4 && kinds[3] === 'zonder_benen') return 'upper_heavy';
  return 'upper_lower';
}

// Op welke dagsoorten een streek past (fase 2b, docs/beslissingen/2026-12-05-krachtblok-fase-2b-capaciteit.md):
// het bovenlichaam op boven-, heel- en zonder-benen-dagen, het onderlichaam (benen en bil) op onder- en heel-dagen
// met benen. Dezelfde verdeling als PATTERNS in weekFromRules.ts; kuit en romp passen op elke dag.
const UPPER_KINDS: ReadonlySet<DayKind> = new Set(['heel_zwaar', 'heel_licht', 'heel_zonder_benen', 'boven', 'zonder_benen']);
const LOWER_KINDS: ReadonlySet<DayKind> = new Set(['heel_zwaar', 'heel_licht', 'onder', 'onder_licht']);
export function regionDays(kinds: readonly DayKind[]): { upper: number; lower: number } {
  return { upper: kinds.filter((k) => UPPER_KINDS.has(k)).length, lower: kinds.filter((k) => LOWER_KINDS.has(k)).length };
}

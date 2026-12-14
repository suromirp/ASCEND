// De reden van de ene beendag (I-426, stap 2): bij drie trainingen en twee of meer zware loopdagen kiest Automatisch
// boven, onder, boven (blockLayout.ts#dayKindsFor). Dat is de loopweek, geen keuze voor het bovenlichaam, en de app
// zei dat nergens. Het droge feit, geen waarschuwing. Alleen tekst uit bestaande uitkomsten; er verandert niets aan het plan.
import type { StrengthAim } from './strengthSettings';
import { layoutKinds, regionDays, type BlockLayout } from './blockLayout';
import { legHeavyRunDays, type RunDay } from './weekFromRules';

const COUNT_WORDS = ['nul', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven'] as const;

export function oneLegDayLine(args: { layout?: BlockLayout | 'keep' | undefined; days: number; aim: StrengthAim; runs: readonly RunDay[] }): string | undefined {
  // Alleen als de app de opzet koos: wie zelf boven, onder, boven koos, kent de reden.
  if (args.layout !== undefined && args.layout !== 'auto') return undefined;
  if (Math.round(args.days) !== 3) return undefined;
  const r = legHeavyRunDays(args.runs);
  if (r < 2) return undefined;
  if (regionDays(layoutKinds('auto', args.days, r, args.aim)).lower !== 1) return undefined;
  return `Eén beendag, omdat je week ${COUNT_WORDS[r] ?? r} zware loopdagen heeft.`;
}

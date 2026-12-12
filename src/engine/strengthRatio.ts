// ASCEND: de persoonlijke verhouding tussen twee reeksen krachttrainingen. Pure; geen React.
// Gedeeld model voor I-383 (hetzelfde toestel in twee sportscholen, docs/beslissingen/2026-12-12-apparaten-per-sportschool.md)
// en I-236 (een verwant toestel): geen vaste factor, maar je eigen geschatte kracht op beide, uit de logs, nooit opgeslagen.
//
// Per training de geschatte kracht (`strengthModel.ts#sessionStrength`, de beste set van de dag). Elke training in de
// ene reeks hoort bij de dichtstbijzijnde in de andere, binnen RATIO_WINDOW_DAYS. Minstens RATIO_MIN_PAIRS paren,
// anders geen getal. De verhouding is de mediaan van de paren, alleen tussen RATIO_MIN en RATIO_MAX.

import type { SetLog } from '../models/training';
import { daysBetween } from '../utils/dates';
import { median } from '../utils/stats';
import { sessionStrength, type LoadContext } from './strengthModel';

// "Binnen een paar weken" (I-236): verder uit elkaar kan de kracht zelf veranderd zijn.
export const RATIO_WINDOW_DAYS = 28;
// Eén paar is één dag; twee is het minste dat een toeval dempt (Scout, kaart 11 december: een keuze, geen onderzoek).
export const RATIO_MIN_PAIRS = 2;
// Een verhouding buiten een kwart en vier keer is een tikfout of een ander toestel, geen meting.
export const RATIO_MIN = 0.25;
export const RATIO_MAX = 4;

export interface StrengthPoint {
  date: string;
  strengthKg: number;
}

export interface StrengthRatio {
  // Kracht in `to` gedeeld door kracht in `from`.
  ratio: number;
  pairs: number;
}

// De geschatte kracht per training van een reeks; trainingen zonder schatting vallen weg.
export function strengthPoints(sessions: { date: string; sets: SetLog[] }[], ctx: LoadContext): StrengthPoint[] {
  const out: StrengthPoint[] = [];
  for (const s of sessions) {
    const kg = sessionStrength(s.sets, ctx);
    if (kg !== undefined && kg > 0) out.push({ date: s.date, strengthKg: kg });
  }
  return out;
}

// De verhouding van `to` tegen `from`, of niets als er te weinig paren zijn.
export function strengthRatio(from: StrengthPoint[], to: StrengthPoint[]): StrengthRatio | undefined {
  if (from.length === 0 || to.length === 0) return undefined;
  const ratios: number[] = [];
  for (const t of to) {
    let best: StrengthPoint | undefined;
    let gap = Infinity;
    for (const f of from) {
      const d = Math.abs(daysBetween(f.date, t.date));
      if (d < gap) {
        gap = d;
        best = f;
      }
    }
    if (best && gap <= RATIO_WINDOW_DAYS) ratios.push(t.strengthKg / best.strengthKg);
  }
  if (ratios.length < RATIO_MIN_PAIRS) return undefined;
  const ratio = median(ratios);
  if (!(ratio >= RATIO_MIN && ratio <= RATIO_MAX)) return undefined;
  return { ratio, pairs: ratios.length };
}

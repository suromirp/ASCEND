// Water per GR5 stage: your sweat rate at the expected temperature times the stage hours. How
// much you lose, not a drinking rule; the aim is under 2% body weight lost (Sawka et al. 2007).
// Never medical advice. Hours are the official walking time without breaks. Temperatures are own
// estimates for a summer day, so the screen calls them an assumption. Pure.

import type { Gr5Stage, SectionId } from '../../data/gr5Stages';
import type { SweatEntry } from '../../models/sweat';
import { basisLabel, mlPerHourText, sweatRateAt, type SweatRate } from '../body/sweat';
import { locale } from '../../text/language';

const SECTION_TEMP_C: Record<SectionId, number> = { 1: 20, 2: 18, 3: 20, 4: 26 };

export function expectedStageTempC(stage: Pick<Gr5Stage, 'section'>): number {
  return SECTION_TEMP_C[stage.section];
}

export interface StageWater {
  // Approximate, rounded to half a litre.
  liters: number;
  hours: number;
  rate: SweatRate;
  // True when the temperature is the own summer estimate.
  tempAssumed: boolean;
}

// Undefined without a walking time: no guessing.
export function stageWater(stage: Pick<Gr5Stage, 'section' | 'minutes'>, entries: SweatEntry[] | undefined, tempC?: number): StageWater | undefined {
  if (stage.minutes === null || stage.minutes <= 0) return undefined;
  const hours = stage.minutes / 60;
  const rate = sweatRateAt(entries, tempC ?? expectedStageTempC(stage), 'walk');
  const liters = Math.max(0.5, Math.round(((rate.mlPerHour * hours) / 1000) * 2) / 2);
  return { liters, hours, rate, tempAssumed: tempC === undefined };
}

export function litersText(liters: number): string {
  return `${liters.toLocaleString(locale(), { minimumFractionDigits: liters % 1 === 0 ? 0 : 1, maximumFractionDigits: 1 })} liter`;
}

// The stage line.
export function stageWaterLine(w: StageWater): string {
  return `Je zweet op deze etappe ongeveer ${litersText(w.liters)}.`;
}

// What the number rests on.
export function stageWaterBasisLine(w: StageWater): string {
  const temp = Math.round(w.rate.tempC);
  const hours = w.hours.toLocaleString(locale(), { maximumFractionDigits: 1 });
  const rate = mlPerHourText(w.rate.mlPerHour);
  const base = `Dat is ${rate}, ${hours} uur lang, ${basisLabel(w.rate)}.`;
  const tempLine = w.tempAssumed
    ? ` De temperatuur is een aanname: bij ongeveer ${temp} graden, verwacht op een zomerdag.`
    : ` Gerekend bij ongeveer ${temp} graden.`;
  return w.rate.basis === 'default'
    ? `${base}${tempLine} Weeg jezelf voor en na een lange tocht op een warme dag om je eigen tempo te kennen.`
    : `${base}${tempLine}`;
}

// Short line for the list.
export function stageWaterShort(w: StageWater): string {
  return `water ± ${w.liters.toLocaleString(locale(), { minimumFractionDigits: w.liters % 1 === 0 ? 0 : 1, maximumFractionDigits: 1 })} l`;
}

// How the effect of a recorded reason reads on screen: names and units per measure, the headline, the facts below it
// and one line of research. The numbers come from influenceEffects.

import type { AlcoholAmount, InfluenceEntry } from '../../models/influence';
import { AMOUNT_LABEL } from '../../data/influenceReasons';
import { MIN_TIMES, MEASURES, recordedCounts } from './influenceEffects';
import type { InfluenceMeasure, ReasonGroup, ReasonEffect, LooksLike } from './influenceEffects';
import { locale } from '../../text/language';

export const MEASURE_LABEL: Record<InfluenceMeasure, string> = {
  restingHr: 'Rusthartslag',
  hrv: 'HRV',
  paceHr: 'Hartslag bij tempo',
  sleep: 'Slaap',
  effort: 'Zwaarte',
};

export const MEASURE_SUBTITLE: Record<InfluenceMeasure, string> = {
  restingHr: 'Rusthartslag de ochtend erna, in slagen boven of onder je gemiddelde.',
  hrv: 'HRV de ochtend erna, in milliseconden boven of onder je gemiddelde.',
  paceHr: 'Hartslag bij een rustig tempo op die dag, in slagen boven of onder je gewone lopen.',
  sleep: 'Slaap in de nacht naar die ochtend, in minuten meer of minder dan je gemiddelde.',
  effort: 'Hoe zwaar trainingen voelden op die dag, in punten boven of onder wat gepland stond.',
};

export const MEASURE_TITLE: Record<InfluenceMeasure, string> = {
  restingHr: 'Rusthartslag de ochtend erna',
  hrv: 'HRV de ochtend erna',
  paceHr: 'Hartslag bij een rustig tempo, die dag',
  sleep: 'Slaap in de nacht ervoor',
  effort: 'Hoe zwaar een training voelde, die dag',
};

export const MEASURE_UNIT: Record<InfluenceMeasure, { one: string; many: string }> = {
  restingHr: { one: 'slag', many: 'slagen' },
  hrv: { one: 'ms', many: 'ms' },
  paceHr: { one: 'slag', many: 'slagen' },
  sleep: { one: 'min', many: 'min' },
  effort: { one: 'punt', many: 'punten' },
};

export function tooFewLine(entries: InfluenceEntry[]): string | undefined {
  const few = recordedCounts(entries).filter((c) => c.count < MIN_TIMES);
  if (few.length === 0) return undefined;
  const text = few.map((c) => `${c.group.name.charAt(0).toLowerCase()}${c.group.name.slice(1)} (${c.count} keer)`).join(', ');
  return `Nog te weinig om iets te zeggen: ${text}. Vanaf ${MIN_TIMES} keer staan ze hier.`;
}

const MINUS = '−';

export function signed(value: number, decimals = 0): string {
  const f = 10 ** decimals;
  const r = Math.round(value * f) / f;
  const text = Math.abs(r).toLocaleString(locale(), { minimumFractionDigits: 0, maximumFractionDigits: decimals });
  return r === 0 ? text : `${r > 0 ? '+' : MINUS}${text}`;
}

export function decimalsFor(measure: InfluenceMeasure): number {
  return measure === 'effort' ? 1 : 0;
}

export function outsideSentence(e: ReasonEffect): string {
  if (e.outsideCount === 0) return `Alle ${e.count} keer binnen je schommeling.`;
  if (e.outsideCount === e.count) return `Alle ${e.count} keer buiten je schommeling.`;
  return `${e.outsideCount} van de ${e.count} keer buiten je schommeling.`;
}

function hoursMinutes(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m === 0 ? `${h} u` : `${h} u ${m}`;
}

/** Half of the scale for a list of reasons: enough for the largest deviation and for the band. */
export function scaleFor(effects: ReasonEffect[]): number {
  const largest = Math.max(0, ...effects.flatMap((e) => [e.halfBand, ...e.points.map((p) => Math.abs(p.diff)), Math.abs(e.meanDiff)]));
  return largest > 0 ? largest * 1.15 : 1;
}

export function describeEffect(e: ReasonEffect): string {
  const unit = MEASURE_UNIT[e.measure].many;
  return `${e.group.name}, ${MEASURE_LABEL[e.measure]}: ${e.count} keer, ${e.outsideCount} buiten je schommeling, gemiddeld ${signed(e.meanDiff, decimalsFor(e.measure))} ${unit}.`;
}

export function countLine(e: ReasonEffect): string {
  const tail = e.outsideCount === 0 ? 'binnen je schommeling' : e.outsideCount === e.count ? 'elke keer erbuiten' : `${e.outsideCount} keer erbuiten`;
  return `${e.count} keer \u00b7 ${tail}`;
}

const SLEEP_NOTE = 'Je horloge schat slaap ruw. De duur is betrouwbaarder dan de fasen.';

/** States the fact only, without a judgement. */
export function factSentence(e: ReasonEffect): string {
  const outside = outsideSentence(e);
  switch (e.measure) {
    case 'hrv': {
      const pct = e.meanCenter > 0 ? Math.round((Math.abs(e.meanDiff) / e.meanCenter) * 100) : 0;
      const share = pct >= 1 ? ` Dat is ${pct}% ${e.meanDiff < 0 ? 'onder' : 'boven'} je gemiddelde van ${Math.round(e.meanCenter)} ms.` : '';
      return `${outside}${share}`;
    }
    case 'sleep':
      return `Gemiddeld ${hoursMinutes(e.meanValue)} tegen ${hoursMinutes(e.meanCenter)}. ${outside} ${SLEEP_NOTE}`;
    case 'paceHr':
      return `Op ${e.count} rustige loopjes, vergeleken met je eerdere rustige lopen bij hetzelfde tempo. ${outside}`;
    case 'effort':
      return `${outside} Gemeten tegen wat er gepland stond.`;
    default:
      return outside;
  }
}

const FEW_NOUN: Record<InfluenceMeasure, [string, string]> = {
  restingHr: ['ochtend met een rusthartslag', 'ochtenden met een rusthartslag'],
  hrv: ['ochtend met een HRV', 'ochtenden met een HRV'],
  sleep: ['nacht met slaap', 'nachten met slaap'],
  paceHr: ['rustig loopje om mee te vergelijken', 'rustige loopjes om mee te vergelijken'],
  effort: ['training met een zwaarte', 'trainingen met een zwaarte'],
};

export function fewLine(measure: InfluenceMeasure, count: number): string {
  if (count === 0) return `Nog niets om te vergelijken. Vanaf ${MIN_TIMES} staat het hier.`;
  return `Nog te weinig: ${count} ${FEW_NOUN[measure][count === 1 ? 0 : 1]}. Vanaf ${MIN_TIMES} staat het hier.`;
}

export type HeadlinePart = { text: string } | { num: string };

const DIRECTION: Record<InfluenceMeasure, [string, string]> = {
  restingHr: ['hoger', 'lager'],
  hrv: ['hoger', 'lager'],
  paceHr: ['hoger', 'lager'],
  sleep: ['langer', 'korter'],
  effort: ['zwaarder', 'lichter'],
};

function lead(group: ReasonGroup): { before: string; num?: string; after: string } {
  switch (group.reason) {
    case 'alcohol':
      return group.amount ? { before: 'Na ', num: AMOUNT_LABEL[group.amount], after: ' glazen' } : { before: 'Na alcohol', after: '' };
    case 'wiet':
      return { before: 'Na wiet', after: '' };
    case 'ziek':
      return { before: 'Als je ziek was', after: '' };
    case 'kort_geslapen':
      return { before: 'Na een korte nacht', after: '' };
    case 'laat_gegeten':
      return { before: 'Na laat eten', after: '' };
    case 'cafeine':
      return { before: 'Met cafeïne', after: '' };
    case 'stress':
      return { before: 'Bij stress', after: '' };
    case 'warm':
      return { before: 'Bij warmte', after: '' };
    case 'zware_beendag':
      return { before: 'Na een zware beendag', after: '' };
    default:
      return { before: `Bij ${group.label ? `"${group.label}"` : 'iets anders'}`, after: '' };
  }
}

/**
 * The headline of the sheet, only with what clearly falls outside your band. The numbers come apart, because they
 * are set in another font.
 */
export function headline(group: ReasonGroup, byMeasure: Map<InfluenceMeasure, ReasonEffect>): HeadlinePart[] | undefined {
  const clear = MEASURES.map((m) => byMeasure.get(m)).filter((e): e is ReasonEffect => !!e && e.clear);
  if (clear.length === 0) return undefined;
  const parts: HeadlinePart[] = [];
  const l = lead(group);
  parts.push({ text: l.before });
  if (l.num) parts.push({ num: l.num });
  if (l.after) parts.push({ text: l.after });
  clear.forEach((e, i) => {
    const up = e.meanDiff > 0;
    const dir = DIRECTION[e.measure][up ? 0 : 1];
    const first = i === 0;
    const n = (v: number, d: number) => Math.abs(Math.round(v * 10 ** d) / 10 ** d).toLocaleString(locale(), { maximumFractionDigits: d });
    const sep = first ? ' ' : i === clear.length - 1 ? ' en ' : ', ';
    switch (e.measure) {
      case 'restingHr':
        parts.push({ text: `${sep}${first ? 'ligt je rusthartslag de ochtend erna gemiddeld ' : 'je rusthartslag '}` }, { num: n(e.meanDiff, 0) }, { text: ` ${dir}` });
        break;
      case 'hrv':
        parts.push({ text: `${sep}${first ? 'ligt je HRV gemiddeld ' : 'je HRV '}` }, { num: n(e.meanDiff, 0) }, { text: ` ms ${dir}` });
        break;
      case 'paceHr':
        parts.push({ text: `${sep}${first ? 'ligt je hartslag bij een rustig tempo gemiddeld ' : 'je hartslag bij een rustig tempo '}` }, { num: n(e.meanDiff, 0) }, { text: ` ${dir}` });
        break;
      case 'sleep':
        parts.push({ text: `${sep}${first ? 'slaap je gemiddeld ' : 'je slaapt '}` }, { num: n(e.meanDiff, 0) }, { text: ` minuten ${dir}` });
        break;
      case 'effort':
        parts.push({ text: `${sep}${first ? 'voelt een training gemiddeld ' : 'een training '}` }, { num: n(e.meanDiff, 1) }, { text: ` punt ${dir}` });
        break;
    }
  });
  parts.push({ text: '.' });
  return parts;
}

// Only for alcohol and weed, and only numbers that the research itself reports.

const ALCOHOL_RESEARCH: Partial<Record<AlcoholAmount, Partial<Record<InfluenceMeasure, string>>>> = {
  weinig: {
    restingHr: 'Onderzoek vindt bij 1 à 2 glazen 1 tot 3 slagen hoger.',
    hrv: 'Onderzoek vindt bij 1 à 2 glazen 2 tot 7 ms lager (ongeveer 3 tot 10%).',
  },
  matig: {
    restingHr: 'Onderzoek vindt bij 3 tot 5 glazen 4 tot 8 slagen hoger.',
    hrv: 'Onderzoek vindt bij 3 tot 5 glazen 6 tot 15 ms lager (10 tot 25%).',
  },
  veel: {
    restingHr: 'Onderzoek vindt bij 6 of meer glazen 8 tot 15 slagen hoger.',
    hrv: 'Onderzoek vindt bij 6 of meer glazen 13 tot 25 ms lager (20 tot 40%).',
  },
};

const CANNABIS_RESEARCH: Partial<Record<InfluenceMeasure, string>> = {
  paceHr: 'Onderzoek vindt bij wekelijkse gebruikers op de fiets 14 tot 18 slagen hoger bij een rustig tempo.',
  restingHr: 'Voor de ochtend erna geven cijfers van een fabrikant ongeveer 1 slag hoger. Dat is zwak bewijs.',
  hrv: 'Voor de ochtend erna geven cijfers van een fabrikant ongeveer 2,8 ms lager. Dat is zwak bewijs.',
};

export function researchLine(group: ReasonGroup, measure: InfluenceMeasure): string | undefined {
  if (group.reason === 'alcohol' && group.amount) return ALCOHOL_RESEARCH[group.amount]?.[measure];
  if (group.reason === 'wiet') return CANNABIS_RESEARCH[measure];
  return undefined;
}

/** No percentage and no "waarschijnlijk": only the number of times, and that it is not certain. */
export function looksLikeText(l: LooksLike): { title: string; line: string } {
  const name = l.group.label ? l.group.name : l.group.name.charAt(0).toLowerCase() + l.group.name.slice(1);
  return {
    title: `Lijkt op je lopen bij ${name}`,
    line: `Uit ${l.times} keer met die reden en ${l.otherTimes} keer zonder. Zeker is het niet.`,
  };
}

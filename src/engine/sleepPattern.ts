// ASCEND: slaap als patroon (docs/beslissingen/2026-12-14-slaap-als-patroon.md, ontwerp
// docs/visie/Ontwerp Slaap en doeltijd 2026-12-14.md, laag 1). De korte-nachtregels kijken naar één nacht, en het
// eigen gemiddelde van 28 dagen is precies wat een lang patroon onzichtbaar maakt: wie weken 5 u 45 slaapt heeft
// een gemiddelde van 5 u 45. Dit leest daarom de laatste 14 ochtenden tegen een vaste grens, nooit tegen je eigen
// gemiddelde.
//
// Alleen tonen: er wordt niets bewaard (het is afgeleid van wat er ligt, dus het kan geen log herschrijven) en er
// wordt niets voorgesteld. Het noemt alleen de duur: geen fasen, geen score, geen oorzaak (nooit alcohol of wiet raden).
// De getallen 14, 10 en 4 van 7 zijn eigen keuzes (afgeleid); 6 en 7 uur komen uit het onderzoek (regel C1 in
// docs/onderzoek/Aanvullend onderzoek GR5 voorbereiding.md en docs/onderzoek/Slaappatroon en doeltijd 2026-12-14.md).
//
// Puur: geen React, geen IndexedDB.

import type { RecoveryMetric } from '../models/metrics';
import { addDays } from '../utils/dates';
import { orderBySource } from './sourcePrecedence';
import { shortSleepLabel } from './shortNight';

export const SLEEP_PATTERN_RULES = {
  // Het venster in ochtenden, tot en met vandaag.
  windowDays: 14,
  // Minder gemeten nachten dan dit: te weinig om een patroon te zien.
  minNights: 10,
  // Een nacht onder deze duur telt als kort (de grens van de losse korte nacht, engine/wellnessCheck.ts).
  shortNightMinutes: 360,
  // Zoveel korte nachten in de laatste week maken het patroon kort, ook als het gemiddelde genoeg is.
  shortInLastWeek: 4,
  lastWeekDays: 7,
} as const;

// "Genoeg slaap voor jou": 7 uur (advies) of 6 u 30. Niets strengers dan 7 uur wordt aangeboden (onderzoek).
export const SLEEP_NEED_CHOICES = [420, 390] as const;
export type SleepNeedMinutes = (typeof SLEEP_NEED_CHOICES)[number];
export const DEFAULT_SLEEP_NEED: SleepNeedMinutes = 420;
export const resolveSleepNeed = (v: unknown): SleepNeedMinutes => (v === 390 ? 390 : DEFAULT_SLEEP_NEED);

// "Slaap als patroon": afwezig = aan.
export const sleepPatternOn = (s: { sleepPattern?: boolean } | undefined): boolean => s?.sleepPattern !== false;

export interface SleepNight {
  date: string;
  // Afwezig: geen gemeten nacht (horloge lag af, niet goed gemeten, of de soort staat uit).
  minutes?: number;
}

export type SleepPatternState = 'none' | 'few' | 'enough' | 'short';

export interface SleepPattern {
  // none: je horloge gaf nooit slaap door (of de soort staat uit); few: te weinig nachten in het venster.
  state: SleepPatternState;
  needMinutes: number;
  // Gemeten nachten in het venster.
  nights: number;
  // Gemiddeld per gemeten nacht, afgerond op hele minuten; alleen vanaf minNights.
  averageMinutes?: number;
  // Nachten onder de korte grens: in het hele venster (voor de zin) en in de laatste week (voor de regel).
  shortNights: number;
  shortInLastWeek: number;
  // Het venster, oudste eerst, één rij per ochtend.
  days: SleepNight[];
}

export interface SleepPatternInput {
  // De ochtenden zoals het horloge ze gaf, al gefilterd op wat je uitzette (components/useRecoveryMetrics.ts).
  metrics: readonly RecoveryMetric[];
  today: string;
  // Nachten die je Niet goed gemeten noemde (engine/shortNight.ts#ignoredNightDates). Een eigen schatting bij zo'n
  // nacht telt niet mee: dat is geen meting.
  ignored?: ReadonlySet<string>;
  needMinutes?: number;
}

const validMinutes = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1440;

// Eén waarde per dag: bij twee bronnen de eerste in de vaste volgorde van bronnen (zoals restFromMornings), zodat
// intervals.icu en Health Connect dezelfde nacht niet dubbel tellen.
export function nightsPerDay(metrics: readonly RecoveryMetric[], from: string, to: string, ignored?: ReadonlySet<string>): Map<string, number> {
  const perDay = new Map<string, number>();
  for (const m of orderBySource(metrics)) {
    if (!validMinutes(m.sleepMinutes)) continue;
    if (m.date < from || m.date > to || perDay.has(m.date) || ignored?.has(m.date)) continue;
    perDay.set(m.date, m.sleepMinutes);
  }
  return perDay;
}

export function sleepPattern(input: SleepPatternInput): SleepPattern {
  const rules = SLEEP_PATTERN_RULES;
  const need = input.needMinutes ?? DEFAULT_SLEEP_NEED;
  const from = addDays(input.today, -(rules.windowDays - 1));
  const perDay = nightsPerDay(input.metrics, from, input.today, input.ignored);
  const days: SleepNight[] = [];
  for (let i = 0; i < rules.windowDays; i++) {
    const date = addDays(from, i);
    const minutes = perDay.get(date);
    days.push(minutes === undefined ? { date } : { date, minutes });
  }
  const measured = days.filter((d): d is SleepNight & { minutes: number } => d.minutes !== undefined);
  const lastWeekFrom = addDays(input.today, -(rules.lastWeekDays - 1));
  const shortNights = measured.filter((d) => d.minutes < rules.shortNightMinutes).length;
  const shortInLastWeek = measured.filter((d) => d.date >= lastWeekFrom && d.minutes < rules.shortNightMinutes).length;
  const base = { needMinutes: need, nights: measured.length, shortNights, shortInLastWeek, days };

  if (measured.length < rules.minNights) {
    // Heeft het horloge ooit slaap gegeven (ook langer geleden)? Dan is het "te weinig", anders "geeft niets door".
    const ever = input.metrics.some((m) => validMinutes(m.sleepMinutes));
    return { ...base, state: ever || measured.length > 0 ? 'few' : 'none' };
  }
  const average = Math.round(measured.reduce((a, d) => a + d.minutes, 0) / measured.length);
  const short = average < need || shortInLastWeek >= rules.shortInLastWeek;
  return { ...base, state: short ? 'short' : 'enough', averageMinutes: average };
}

// Na een korte nacht zwijgt de zin over het gat tot je doeltijd (ontwerp, "Wanneer zwijgen"; samenhang punt 11): een
// patroon dat kort is, of een van de laatste twee nachten onder 6 uur. Een Niet goed gemeten nacht is al weggelaten.
export function shortSleepNow(p: SleepPattern | undefined): boolean {
  if (!p) return false;
  if (p.state === 'short') return true;
  return p.days.slice(-2).some((d) => d.minutes !== undefined && d.minutes < SLEEP_PATTERN_RULES.shortNightMinutes);
}

const nightsText = (n: number) => `${n} ${n === 1 ? 'nacht' : 'nachten'}`;

// De zin op het scherm Slaap en in de weekterugblik: het droge feit eerst, alleen de duur.
export function sleepPatternSentence(p: SleepPattern): string {
  if (p.state === 'none') return 'Je horloge geeft geen slaap door, dus hier staat niets.';
  if (p.state === 'few' || p.averageMinutes === undefined) return 'Nog te weinig nachten van je horloge om een patroon te zien.';
  const head = `De laatste twee weken sliep je gemiddeld ${shortSleepLabel(p.averageMinutes)}`;
  if (p.state === 'short' && p.shortNights > 0) return `${head}, en ${nightsText(p.shortNights)} onder 6 uur.`;
  return `${head}.`;
}

// De waarde in de rij Slaap op Je stand.
export function sleepRowValue(p: SleepPattern): string | undefined {
  if (p.state === 'none') return undefined;
  if (p.state === 'few' || p.averageMinutes === undefined) return 'nog te weinig nachten';
  return `gemiddeld ${shortSleepLabel(p.averageMinutes)} in twee weken`;
}

export const sleepPatternWarn = (p: SleepPattern): boolean => p.state === 'short';

// De uitleg achter de i: verband, geen bewijs, en alleen de duur.
export const SLEEP_INFO: string[] = [
  'Een korte nacht kost de volgende dag ongeveer 7 procent prestatie. Weken van minder dan 7 uur gaan samen met meer blessures en verkoudheid. Dat is een verband, geen bewijs dat het bij jou zo gaat.',
  'ASCEND telt alleen de duur; je horloge schat de fasen slecht. Een nacht die je Niet goed gemeten noemde, telt niet mee.',
  'Dit verandert je planning niet; het is alleen wat je horloge zag.',
];

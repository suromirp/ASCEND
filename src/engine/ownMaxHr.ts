// ASCEND: je maximale hartslag uit je eigen lopen (I-424 stap 3, besluit
// docs/beslissingen/2026-12-13-drempel-en-max-stellen-zich-bij.md, onderzoek "Hartslagankers getoetst aan echte
// data 2026-12-13" hoofdstuk 2).
//
// Puur: geen React, geen opslag. Per loop het hoogste getal dat in totaal minstens 10 seconden is gehaald (uit de
// seconden per hartslag die al op het log staan, `hrTime.bins`; een losse piek telt zo niet). Alleen lopen met een
// borstband, niet ingekort, van de laatste 24 maanden. De uitkomst is het hoogste getal dat een tweede loop binnen
// 3 slagen steunt. Regels uit de toets op echte data:
// - de borstband is `chestStrapSeen` van het log, niet de strenge testpoort van 90 procent (die keurt een
//   heuvelsessie met wandelpauzes af, juist de loop met het maximum);
// - niet selecteren op `cardioData`: een lange duurloop staat als tocht met `outdoorData`; de sport beslist;
// - geen cadansfilter: bij rustige lopen ligt hartslag van nature bij cadans, de band en de tweede loop volstaan;
// - alleen omhoog. Staat de uitkomst lager dan je maximum, dan is dat een regel, geen wijziging: een jaar zonder
//   voluit gaan bewijst niet dat je maximum lager is.
// De bins tellen seconden op of boven een slag, niet aaneen: daarom zegt de tekst nooit "aaneen".
// Elke wijziging is een regel in het verloop (models/heartAnchor.ts), er wordt niets gewist.

import type { AnchorEntry } from '../models/heartAnchor';
import type { OwnMaxMode } from '../models/sourceAnchors';
import type { SessionLog } from '../models/training';
import { addDays, formatDateNL } from '../utils/dates';
import { currentAnchor, typeAnchor, type AnchorPatch } from './heartAnchors';
import { readHrTime } from './hrTime';
import { heartRateProblem } from './inputLimits';
import { logSport } from './sports';
import { SOURCE_ANCHOR_RULES, readApplied } from './sourceAnchors';
import type { HeartRateSettings } from './heartRateZones';
import type { ZoneAnswer } from '../models/zoneAnswer';

// Alle grenzen op één plek. De getallen zijn een gok uit het onderzoek en horen na een half jaar nagekeken.
export const OWN_MAX_RULES = {
  // Zoveel seconden (in totaal) moet een slag gehaald zijn om te tellen.
  minSeconds: 10,
  // Hoe ver terug lopen meetellen, in dagen (24 maanden).
  windowDays: 730,
  // Een tweede loop steunt de top als zijn eigen top hoogstens zoveel slagen lager of hoger ligt.
  supportWithin: 3,
} as const;

// Het bron-veld van het verloop en van `sourceMaxApplied`.
export const OWN_MAX_SOURCE = 'eigen logs' as const;

export interface MeasuredMax {
  // Het hoogste getal dat een tweede loop steunt.
  value: number;
  // De dag van de loop met dat getal.
  day: string;
  // Hoeveel lopen binnen de marge van dat getal lagen (de loop zelf meegeteld).
  runs: number;
}

interface Settings {
  heartRate?: HeartRateSettings;
  heartRateHistory?: AnchorEntry[];
  zoneAnswers?: ZoneAnswer[];
  ownMaxHr?: unknown;
  sourceMaxApplied?: unknown;
}

// Absent of onbekend: het advies, zelf bijstellen.
export function resolveOwnMax(s: { ownMaxHr?: unknown } | undefined): OwnMaxMode {
  return s?.ownMaxHr === 'show' || s?.ownMaxHr === 'off' ? s.ownMaxHr : 'auto';
}

// Het hoogste getal dat in totaal minstens `minSeconds` is gehaald, uit de bins van één loop.
export function peakOfBins(bins: readonly (readonly [number, number])[], minSeconds: number = OWN_MAX_RULES.minSeconds): number | undefined {
  let total = 0;
  for (let i = bins.length - 1; i >= 0; i--) {
    total += bins[i][1];
    if (total >= minSeconds) return bins[i][0];
  }
  return undefined;
}

// De top van één loop, of undefined als dit log niet meetelt.
export function runPeak(log: SessionLog, today: string): { peak: number; day: string } | undefined {
  if (log.trim) return undefined;
  if (logSport(log) !== 'running') return undefined;
  if (log.detail?.quality.chestStrapSeen !== true) return undefined;
  if (log.completedDate > today || log.completedDate < addDays(today, -OWN_MAX_RULES.windowDays)) return undefined;
  const hrTime = readHrTime(log.hrTime);
  if (!hrTime) return undefined;
  const peak = peakOfBins(hrTime.bins);
  return peak === undefined ? undefined : { peak, day: log.completedDate };
}

// Je maximum uit je eigen lopen, of undefined zonder een loop die door een tweede wordt gesteund.
export function measuredMaxHr(logs: readonly SessionLog[], today: string): MeasuredMax | undefined {
  const peaks = logs.flatMap((l) => {
    const p = runPeak(l, today);
    return p ? [p] : [];
  });
  peaks.sort((a, b) => b.peak - a.peak || b.day.localeCompare(a.day));
  for (let i = 0; i < peaks.length; i++) {
    if (heartRateProblem('maxHr', peaks[i].peak, {})) continue;
    // Het steunt een andere loop: één van de overige ligt hoogstens 3 slagen verschil.
    const near = peaks.filter((q, j) => j !== i && Math.abs(q.peak - peaks[i].peak) <= OWN_MAX_RULES.supportWithin).length;
    if (near >= 1) return { value: peaks[i].peak, day: peaks[i].day, runs: near + 1 };
  }
  return undefined;
}

// Je maximum naar je eigen lopen. Alleen omhoog, alleen bij 3 slagen of meer, nooit over een labwaarde en nooit over een
// getal dat je zelf typte na die loop, en dezelfde waarde nooit twee keer. undefined als er niets verandert.
export function ownMaxPatch(settings: Settings, measured: MeasuredMax | undefined, today: string): (AnchorPatch & { sourceMaxApplied: Record<string, number> }) | undefined {
  if (resolveOwnMax(settings) !== 'auto' || !measured) return undefined;
  const hr = settings.heartRate ?? {};
  const now = hr.maxHr;
  // Zonder eigen getal valt er niets bij te stellen: een leeg veld blijft leeg, de regel toont wat je lopen zeggen.
  if (now === undefined) return undefined;
  const value = measured.value;
  if (value - now < SOURCE_ANCHOR_RULES.maxMinRise) return undefined;
  if (heartRateProblem('maxHr', value, hr)) return undefined;
  const top = currentAnchor(settings, 'maxHr');
  // Een labwaarde gaat voor. Een getal dat je zelf koos na die loop ook: dan koos je het met die loop in de hand.
  if (top?.source === 'labtest') return undefined;
  if (top && !top.auto && !top.baseline && top.source === 'zelf' && top.changedOn >= measured.day) return undefined;
  if (top?.back && top.changedOn >= measured.day) return undefined;
  const applied = readApplied(settings.sourceMaxApplied);
  const before = applied[OWN_MAX_SOURCE] === value || (settings.heartRateHistory ?? []).some((e) => e.field === 'maxHr' && e.source === OWN_MAX_SOURCE && e.value === value && e.auto);
  if (before) return undefined;
  const patch = typeAnchor(settings, 'maxHr', value, today, OWN_MAX_SOURCE, measured.day);
  if (!patch) return undefined;
  const list = patch.heartRateHistory;
  const marked = [...list.slice(0, -1), { ...list[list.length - 1], auto: true as const }];
  return { ...patch, heartRateHistory: marked, sourceMaxApplied: { ...applied, [OWN_MAX_SOURCE]: value } };
}

// De regel op het blad Hartslag: wat je eigen lopen zeggen. Bij Uit niets. Lager dan je maximum is alleen een regel.
export function ownMaxLine(settings: Settings, measured: MeasuredMax | undefined): string | undefined {
  if (resolveOwnMax(settings) === 'off') return undefined;
  if (!measured) return undefined;
  const base = `Je eigen lopen met borstband: ${measured.value}, ${measured.runs} lopen binnen ${OWN_MAX_RULES.supportWithin} slagen van elkaar, de hoogste op ${formatDateNL(measured.day)}.`;
  const now = settings.heartRate?.maxHr;
  if (now !== undefined && measured.value < now) return `${base} Je maximum blijft ${now}: daar zijn je lopen niet voluit voor gegaan, of hij ligt echt lager.`;
  return base;
}

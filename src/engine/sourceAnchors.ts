// ASCEND: de getallen van je bronnen naast je eigen hartslagankers (I-424 stap 2, besluit
// docs/beslissingen/2026-12-13-drempel-en-max-stellen-zich-bij.md, onderzoek "Hartslagankers en hoe ze automatisch
// kloppen" hoofdstuk 6 stap 2 en "Hartslagankers getoetst aan echte data" hoofdstuk 3).
//
// Puur: geen React, geen opslag. Drie dingen:
// - de regel met wat een bron zegt (drempel en maximum voor hardlopen), alleen tonen;
// - je maximum stelt zich bij naar de bron: alleen omhoog, alleen bij 3 slagen of meer, nooit over een labwaarde,
//   nooit buiten de grenzen, en dezelfde bronwaarde nooit twee keer (ook niet na Terugzetten of zelf typen);
// - je rusthartslag uit het midden van je ochtenden, per dag ontdubbeld, met een ondergrens aan dagen.
// De drempel van een bron wordt hier nergens overgenomen: de schatting van een horloge zit er per persoon 15 tot
// 20 slagen naast. Elke wijziging is een regel in het verloop (models/heartAnchor.ts), er wordt niets gewist.

import type { AnchorEntry, AnchorSource } from '../models/heartAnchor';
import { MAX_ANCHOR_ENTRIES } from '../models/heartAnchor';
import type { RecoveryMetric } from '../models/metrics';
import type { SourceAnchorMode, SourceHeartAnchors } from '../models/sourceAnchors';
import type { ZoneAnswer } from '../models/zoneAnswer';
import { addDays, formatDateNL, toISODate } from '../utils/dates';
import { ageText, anchorLine, backAnchor, currentAnchor, previousAnchor, typeAnchor, type AnchorPatch } from './heartAnchors';
import type { HeartRateSettings } from './heartRateZones';
import { heartRateProblem } from './inputLimits';
import { orderBySource } from './sourcePrecedence';

// Alle grenzen op één plek. De getallen zijn een gok uit het onderzoek en horen na een half jaar nagekeken.
export const SOURCE_ANCHOR_RULES = {
  // Het maximum beweegt pas als de bron minstens zoveel slagen hoger staat.
  maxMinRise: 3,
  // Rusthartslag: het venster in dagen, en hoeveel dagen daarvan een getal moeten hebben.
  restWindowDays: 28,
  restMinDays: 14,
  // Het getal verspringt pas bij zoveel slagen verschil met wat er staat.
  restMinShift: 2,
  // Een getal dat je zelf koos wijkt pas als je ochtenden zoveel slagen verschoven zijn sinds je keuze.
  restManualShift: 3,
} as const;

interface Settings {
  heartRate?: HeartRateSettings;
  heartRateHistory?: AnchorEntry[];
  zoneAnswers?: ZoneAnswer[];
  sourceAnchors?: unknown;
  anchorNoticeSeen?: string;
  sourceMaxApplied?: unknown;
}

// Absent of onbekend: het advies, zelf bijstellen.
export function resolveSourceAnchors(s: { sourceAnchors?: unknown } | undefined): SourceAnchorMode {
  return s?.sourceAnchors === 'show' || s?.sourceAnchors === 'off' ? s.sourceAnchors : 'auto';
}

// De bron als regel in het verloop: intervals.icu heeft een eigen naam, elke andere bron is je horloge.
export function anchorSourceOf(source: string): AnchorSource {
  return source === 'intervals.icu' ? 'intervals.icu' : 'horloge';
}

const dayOf = (iso: string | undefined): string | undefined => {
  if (!iso) return undefined;
  const t = new Date(iso);
  return Number.isFinite(t.getTime()) ? toISODate(t) : undefined;
};

function readText(day: string | undefined, today: string): string {
  if (!day) return '';
  if (day === today) return ', gelezen vandaag';
  if (day === addDays(today, -1)) return ', gelezen gisteren';
  return `, gelezen op ${formatDateNL(day)}`;
}

// "intervals.icu: drempel 172, maximum 191, gelezen vandaag." Zonder getal: niets, behalve bij een gekoppelde bron
// die nog nooit een getal gaf omdat lezen traag was of mislukte: dan staat er "Nog niet gelezen" (`linked` is de naam
// van die bron). Zo is er bij een eerste lezing zonder eerdere waarde altijd iets te zien.
export function sourceLine(src: SourceHeartAnchors | undefined, today: string, linked?: string): string | undefined {
  const parts = src ? [src.lthr !== undefined ? `drempel ${src.lthr}` : '', src.maxHr !== undefined ? `maximum ${src.maxHr}` : ''].filter(Boolean) : [];
  if (parts.length === 0) {
    // Een geslaagde lezing zonder getal is geen "nog niet": de bron heeft die instelling dan niet.
    if (src) return src.failed ? `${src.source}: nog niet gelezen. De laatste keer lezen lukte niet.` : undefined;
    return linked ? `${linked}: nog niet gelezen.` : undefined;
  }
  if (!src) return undefined;
  return `${src.source}: ${parts.join(', ')}${readText(dayOf(src.readAt), today)}.${src.failed ? ' De laatste keer lezen lukte niet.' : ''}`;
}

const withEntries = (settings: Settings, entries: AnchorEntry[]): AnchorEntry[] => [...(settings.heartRateHistory ?? []), ...entries].slice(-MAX_ANCHOR_ENTRIES);

// Markeer de laatste regel van een patch (de regel die net bijkwam).
function markLast(patch: AnchorPatch, mark: Partial<AnchorEntry>): AnchorPatch {
  const list = patch.heartRateHistory;
  if (list.length === 0) return patch;
  return { ...patch, heartRateHistory: [...list.slice(0, -1), { ...list[list.length - 1], ...mark }] };
}

// Je maximum naar de bron. undefined als er niets verandert.
export function sourceMaxPatch(settings: Settings, src: SourceHeartAnchors | undefined, today: string): (AnchorPatch & { sourceMaxApplied: Record<string, number> }) | undefined {
  if (resolveSourceAnchors(settings) !== 'auto' || !src || src.failed || src.maxHr === undefined) return undefined;
  const hr = settings.heartRate ?? {};
  const now = hr.maxHr;
  // Zonder eigen getal valt er niets bij te stellen: een leeg veld blijft leeg, de regel toont wat de bron zegt.
  if (now === undefined) return undefined;
  const value = Math.round(src.maxHr);
  // Alleen omhoog, en pas bij een verschil dat ertoe doet.
  if (value - now < SOURCE_ANCHOR_RULES.maxMinRise) return undefined;
  if (heartRateProblem('maxHr', value, hr)) return undefined;
  // Een labwaarde die je zelf invoerde gaat voor.
  if (currentAnchor(settings, 'maxHr')?.source === 'labtest') return undefined;
  const source = anchorSourceOf(src.source);
  // Dezelfde waarde van dezelfde bron komt maar één keer: zette je hem terug of typte je er iets overheen, dan blijft dat.
  // Het geheugen daarvoor is een eigen vast veld (`sourceMaxApplied`, de laatste doorgevoerde waarde per bron): het
  // verloop wordt op 100 regels afgesneden en mag dus niet het enige geheugen zijn.
  const applied = readApplied(settings.sourceMaxApplied);
  const before = applied[source] === value || (settings.heartRateHistory ?? []).some((e) => e.field === 'maxHr' && e.source === source && e.value === value && e.auto);
  if (before) return undefined;
  const patch = typeAnchor(settings, 'maxHr', value, today, source, dayOf(src.readAt) ?? today);
  return patch ? { ...markLast(patch, { auto: true }), sourceMaxApplied: { ...applied, [source]: value } } : undefined;
}

// De laatste waarde die per bron is doorgevoerd; al wat geen getal is valt weg.
export function readApplied(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v);
  return out;
}

export interface AnchorNotice {
  key: string;
  title: string;
  line: string;
  why: string;
  from?: number;
  to: number;
}

const SOURCE_NAME: Partial<Record<AnchorSource, string>> = { 'intervals.icu': 'intervals.icu', horloge: 'je horloge', 'eigen logs': 'je eigen lopen met borstband' };

// De melding na een bijgesteld maximum: oud en nieuw getal, bron en datum. Weg na Begrepen of Terugzetten.
export function maxNotice(settings: Settings): AnchorNotice | undefined {
  const top = currentAnchor(settings, 'maxHr');
  if (!top?.auto) return undefined;
  const key = `maxHr:${top.source}:${top.value}:${top.changedOn}`;
  if (settings.anchorNoticeSeen === key) return undefined;
  const from = previousAnchor(settings, 'maxHr')?.value;
  const day = top.measuredOn ?? top.changedOn;
  const zones = settings.heartRate?.lthr !== undefined ? 'Je zones hangen aan je drempel en blijven gelijk.' : 'Je zones komen uit je maximum en schuiven mee.';
  return {
    key,
    title: 'Maximale hartslag bijgesteld',
    line: `${from !== undefined ? `Van ${from} naar ${top.value}` : `Nu ${top.value}`}. Bron: ${SOURCE_NAME[top.source] ?? top.source}, ${formatDateNL(day)}.`,
    why: `${top.source === 'eigen logs' ? `Twee van je lopen met borstband kwamen daar, minstens ${SOURCE_ANCHOR_RULES.maxMinRise} slagen hoger dan je eigen getal.` : `Je bron staat ${SOURCE_ANCHOR_RULES.maxMinRise} slagen of meer hoger dan je eigen getal.`} ${zones}`,
    from,
    to: top.value,
  };
}

// Begrepen: de melding gaat weg, het getal blijft.
export function ackNotice(notice: AnchorNotice): { anchorNoticeSeen: string } {
  return { anchorNoticeSeen: notice.key };
}

// Terugzetten: één tik terug naar het getal van daarvoor. De bronwaarde komt daarna niet opnieuw.
export function undoMaxNotice(settings: Settings, notice: AnchorNotice, today: string): (AnchorPatch & { anchorNoticeSeen: string }) | undefined {
  const patch = backAnchor(settings, 'maxHr', today);
  return patch ? { ...patch, anchorNoticeSeen: notice.key } : undefined;
}

// --- rusthartslag uit je ochtenden -------------------------------------------------

export interface MorningRest {
  // Dagen in het venster met een getal.
  days: number;
  // Het midden van die dagen; undefined onder de ondergrens.
  value?: number;
  // De laatste dag met een getal.
  lastDay?: string;
}

// Eén getal per dag (bij twee bronnen de eerste in de vaste volgorde van bronnen), over het venster tot en met
// vandaag. De mediaan, niet het gemiddelde: een uitschieter van twintig slagen schuift hem niet.
export function restFromMornings(metrics: readonly RecoveryMetric[], today: string): MorningRest {
  const from = addDays(today, -SOURCE_ANCHOR_RULES.restWindowDays);
  const perDay = new Map<string, number>();
  for (const m of orderBySource(metrics)) {
    const v = m.restingHeartRate;
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) continue;
    if (m.date <= from || m.date > today || perDay.has(m.date)) continue;
    perDay.set(m.date, v);
  }
  const days = perDay.size;
  if (days === 0) return { days };
  const lastDay = [...perDay.keys()].sort().at(-1);
  if (days < SOURCE_ANCHOR_RULES.restMinDays) return { days, lastDay };
  const sorted = [...perDay.values()].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = Math.round(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
  return heartRateProblem('restingHr', value, {}) ? { days, lastDay } : { days, value, lastDay };
}

type RestState = { kind: 'empty' } | { kind: 'auto' | 'legacy'; value: number } | { kind: 'manual'; value: number; ref: number };

// Wie het getal zette dat er staat. `manual`: jij (getypt of teruggezet); `ref` is wat je ochtenden toen zeiden.
export function restState(settings: Settings): RestState {
  const value = settings.heartRate?.restingHr;
  if (value === undefined) return { kind: 'empty' };
  const last = (settings.heartRateHistory ?? []).filter((e) => e.field === 'restingHr').at(-1);
  if (!last || last.value !== value) return { kind: 'legacy', value };
  if (last.auto && !last.back) return { kind: 'auto', value };
  return { kind: 'manual', value, ref: last.against ?? value };
}

function autoRestEntry(settings: Settings, value: number, rest: MorningRest, today: string): AnchorPatch {
  const hr = settings.heartRate ?? {};
  const entries: AnchorEntry[] = [];
  // Stond er een getal zonder regel, dan krijgt het er eerst een, zodat één tik terug het getal van toen geeft.
  if (hr.restingHr !== undefined && !currentAnchor(settings, 'restingHr')) entries.push({ field: 'restingHr', value: hr.restingHr, source: 'zelf', changedOn: today, baseline: true });
  entries.push({ field: 'restingHr', value, source: 'ochtenden', ...(rest.lastDay ? { measuredOn: rest.lastDay } : {}), changedOn: today, auto: true });
  return { heartRate: { ...hr, restingHr: value }, heartRateHistory: withEntries(settings, entries) };
}

// Je rusthartslag volgt je ochtenden. undefined als er niets verandert.
export function restPatch(settings: Settings, rest: MorningRest, today: string): AnchorPatch | undefined {
  if (resolveSourceAnchors(settings) !== 'auto' || rest.value === undefined) return undefined;
  if (heartRateProblem('restingHr', rest.value, settings.heartRate ?? {})) return undefined;
  const state = restState(settings);
  if (state.kind === 'manual') {
    if (Math.abs(rest.value - state.ref) < SOURCE_ANCHOR_RULES.restManualShift || rest.value === state.value) return undefined;
  } else if (state.kind !== 'empty' && Math.abs(rest.value - state.value) < SOURCE_ANCHOR_RULES.restMinShift) {
    return undefined;
  }
  return autoRestEntry(settings, rest.value, rest, today);
}

// Een getal dat je typt gaat voor; de regel onthoudt wat je ochtenden toen zeiden. Leegmaken zet hem terug op Automatisch.
export function typeRest(settings: Settings, value: number | undefined, rest: MorningRest, today: string): AnchorPatch | undefined {
  const patch = typeAnchor(settings, 'restingHr', value, today);
  if (!patch || value === undefined || rest.value === undefined) return patch;
  return markLast(patch, { against: rest.value });
}

// Eén tik terug naar het getal van daarvoor; ook dat is jouw keuze en geldt tot je ochtenden verschuiven.
export function backRest(settings: Settings, rest: MorningRest, today: string): AnchorPatch | undefined {
  const patch = backAnchor(settings, 'restingHr', today);
  if (!patch || rest.value === undefined) return patch;
  return markLast(patch, { against: rest.value });
}

// "Automatisch": het midden van je ochtenden komt er nu in en volgt daarna vanzelf.
export function restToAuto(settings: Settings, rest: MorningRest, today: string): AnchorPatch | undefined {
  if (rest.value === undefined || restState(settings).kind !== 'manual') return undefined;
  if (heartRateProblem('restingHr', rest.value, settings.heartRate ?? {})) return undefined;
  return autoRestEntry(settings, rest.value, rest, today);
}

// De regel onder je rusthartslag: bron en leeftijd, en wat je ochtenden zeggen als dat iets anders is.
export function restLine(settings: Settings, rest: MorningRest, today: string): string | undefined {
  const mode = resolveSourceAnchors(settings);
  const state = restState(settings);
  const short = `Nog te weinig ochtenden voor een eigen getal: ${rest.days} van de ${SOURCE_ANCHOR_RULES.restMinDays} in vier weken.`;
  if (state.kind === 'empty') {
    if (mode === 'off') return undefined;
    if (rest.value === undefined) return short;
    return mode === 'show' ? `Je ochtenden wijzen op ${rest.value}.` : undefined;
  }
  const entry = currentAnchor(settings, 'restingHr');
  if (state.kind === 'auto' && entry?.source === 'ochtenden') {
    const day = entry.measuredOn ?? entry.changedOn;
    return `Het midden van je ochtenden in de vier weken tot ${formatDateNL(day)}, ${ageText(day, today)}.`;
  }
  const own = anchorLine(settings, 'restingHr', today) ?? '';
  if (mode === 'off' || rest.value === undefined || rest.value === state.value) return own;
  return `${own} Je ochtenden wijzen op ${rest.value}.`;
}

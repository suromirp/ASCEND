// ASCEND: herkomst en verloop van je drempelhartslag en je maximale hartslag (I-423, hartslagankers stap 1).
// Puur: geen React, geen opslag. Het verloop is een lijst naast de logs (models/heartAnchor.ts); de bestaande
// antwoorden op Zones bijwerken (`settings.zoneAnswers`) lezen hier mee als de eerste regels, zonder kopie.
// De drempel verandert hier nergens vanzelf: een regel komt erbij als jij een getal typt of één tik terug zet.

import { ANCHOR_FIELDS, ANCHOR_SOURCES, MAX_ANCHOR_ENTRIES, type AnchorEntry, type AnchorField, type AnchorSource } from '../models/heartAnchor';
import type { ZoneAnswer } from '../models/zoneAnswer';
import { daysBetween, formatDateNL } from '../utils/dates';
import type { HeartRateSettings } from './heartRateZones';
import { heartRateProblem } from './inputLimits';

interface AnchorSettings {
  heartRate?: HeartRateSettings;
  heartRateHistory?: AnchorEntry[];
  zoneAnswers?: ZoneAnswer[];
  // Absent: aan (het advies). Alleen de regel onder het getal; het verloop zelf wordt altijd bewaard.
  anchorLines?: boolean;
}

export function showAnchorLines(settings: Pick<AnchorSettings, 'anchorLines'>): boolean {
  return settings.anchorLines !== false;
}

// De regels van het verloop, oudste eerst: eerst de aanvaarde antwoorden op Zones bijwerken, dan wat erbij kwam
// (op dezelfde dag blijft deze volgorde staan).
export function anchorHistory(settings: Pick<AnchorSettings, 'heartRateHistory' | 'zoneAnswers'>): AnchorEntry[] {
  const fromAnswers: AnchorEntry[] = (settings.zoneAnswers ?? [])
    .filter((a) => a.answer === 'accepted')
    .map((a) => ({ field: 'lthr' as const, value: a.lthrTo, source: 'testloop' as const, measuredOn: a.date, changedOn: a.date }));
  const stored = settings.heartRateHistory ?? [];
  const all = [...fromAnswers, ...stored];
  // Stabiel sorteren op dag van de wijziging; Array.sort is stabiel.
  return all.map((e, i) => ({ e, i })).sort((a, b) => a.e.changedOn.localeCompare(b.e.changedOn) || a.i - b.i).map((x) => x.e);
}

// De lijst als stapel: een gewone regel komt erop, een regel met `back` haalt de bovenste eraf.
export function anchorStack(history: readonly AnchorEntry[], field: AnchorField): AnchorEntry[] {
  const stack: AnchorEntry[] = [];
  for (const e of history) {
    if (e.field !== field) continue;
    if (e.back) stack.pop();
    else stack.push(e);
  }
  return stack;
}

// De regel die bij het getal hoort dat nu staat; undefined als het getal geen regel heeft (een oude back-up,
// of een antwoord op Zones dat je ongedaan maakte).
export function currentAnchor(settings: AnchorSettings, field: AnchorField): AnchorEntry | undefined {
  const value = settings.heartRate?.[field];
  if (value === undefined) return undefined;
  const top = anchorStack(anchorHistory(settings), field).at(-1);
  return top && top.value === value ? top : undefined;
}

// Waar één tik terug naartoe gaat: de vorige regel, of de bovenste als het getal geen eigen regel heeft.
export function previousAnchor(settings: AnchorSettings, field: AnchorField): AnchorEntry | undefined {
  const value = settings.heartRate?.[field];
  const stack = anchorStack(anchorHistory(settings), field);
  const top = stack.at(-1);
  if (value === undefined) return top;
  if (top && top.value === value) return stack.at(-2);
  return top;
}

export interface AnchorPatch {
  heartRate: HeartRateSettings;
  heartRateHistory: AnchorEntry[];
}

// Hoogstens MAX_ANCHOR_ENTRIES regels; de oudste vallen weg. Een regel met `back` wijst naar de regel die hij van de
// stapel haalt: is die weggevallen, dan wordt hij een gewone regel met zijn eigen getal, bron en meetdag (die staan er
// al in), zodat de stapel klopt en het getal zijn herkomst houdt.
export function trimAnchors(list: readonly AnchorEntry[]): AnchorEntry[] {
  const kept = list.slice(-MAX_ANCHOR_ENTRIES);
  const depth: Record<string, number> = {};
  const out: AnchorEntry[] = kept.map((e): AnchorEntry => {
    if (!e.back) {
      depth[e.field] = (depth[e.field] ?? 0) + 1;
      return e;
    }
    if ((depth[e.field] ?? 0) > 0) {
      depth[e.field]--;
      return e;
    }
    const { back: _back, ...plain } = e;
    depth[e.field] = 1;
    return plain;
  });
  // De laatste regel van een veld is een back: het getal van nu moet bovenop de stapel liggen. Viel de regel waar hij
  // naar terugging weg, dan wordt hij zelf de regel van dat getal.
  for (const field of ANCHOR_FIELDS) {
    const at = out.map((e) => e.field).lastIndexOf(field);
    if (at < 0 || !out[at].back) continue;
    if (anchorStack(out, field).at(-1)?.value !== out[at].value) {
      const { back: _back, ...plain } = out[at];
      out[at] = plain;
    }
  }
  return out;
}

function appended(settings: AnchorSettings, entries: AnchorEntry[]): AnchorEntry[] {
  return trimAnchors([...(settings.heartRateHistory ?? []), ...entries]);
}

// Een getal dat je typt wordt een nieuwe regel, op de bron die je koos (standaard Zelf). Leegmaken of hetzelfde
// getal als nu maakt geen regel; een getal buiten de grenzen komt er niet in (heartRateProblem toetst eerst).
export function typeAnchor(settings: AnchorSettings, field: AnchorField, value: number | undefined, today: string, source: AnchorSource = 'zelf', measuredOn?: string): AnchorPatch | undefined {
  const hr = settings.heartRate ?? {};
  if (heartRateProblem(field, value, hr)) return undefined;
  const heartRate = { ...hr, [field]: value };
  if (value === undefined || value === hr[field]) {
    return value === hr[field] ? undefined : { heartRate, heartRateHistory: settings.heartRateHistory ?? [] };
  }
  const entries: AnchorEntry[] = [];
  // Stond er al een getal zonder regel, dan krijgt het er eerst een, zodat één tik terug het getal van toen geeft.
  if (hr[field] !== undefined && !currentAnchor(settings, field)) {
    entries.push({ field, value: hr[field], source: 'zelf', changedOn: today, baseline: true });
  }
  entries.push({ field, value, source, ...(measuredOn ? { measuredOn } : {}), changedOn: today });
  return { heartRate, heartRateHistory: appended(settings, entries) };
}

// Eén tik terug naar de vorige regel. Een nieuwe regel met het getal van toen; er wordt niets gewist.
export function backAnchor(settings: AnchorSettings, field: AnchorField, today: string): AnchorPatch | undefined {
  const prev = previousAnchor(settings, field);
  if (!prev) return undefined;
  const hr = settings.heartRate ?? {};
  const heartRate = { ...hr, [field]: prev.value };
  // De grenzen gelden ook terug: een getal dat nu niet meer past (de ander is intussen veranderd) blijft staan.
  if (heartRateProblem(field, prev.value, hr)) return undefined;
  const entry: AnchorEntry = { field, value: prev.value, source: prev.source, ...(prev.measuredOn ? { measuredOn: prev.measuredOn } : {}), changedOn: today, back: true };
  return { heartRate, heartRateHistory: appended(settings, [entry]) };
}

const SOURCE_PHRASE: Record<AnchorSource, string> = {
  zelf: 'Zelf ingevuld op',
  testloop: 'Uit je testloop van',
  labtest: 'Uit je labtest van',
  horloge: 'Van je horloge van',
  'intervals.icu': 'Van intervals.icu van',
  'eigen logs': 'Uit je eigen lopen van',
  ochtenden: 'Uit je ochtenden tot',
};

export const SOURCE_LABEL: Record<AnchorSource, string> = {
  zelf: 'Zelf',
  testloop: 'Testloop',
  labtest: 'Labtest',
  horloge: 'Horloge',
  'intervals.icu': 'intervals.icu',
  'eigen logs': 'Eigen logs',
  ochtenden: 'Ochtenden',
};

// "6 weken oud", "gisteren", "3 maanden oud".
export function ageText(fromDay: string, today: string): string {
  const days = Math.max(0, daysBetween(fromDay, today));
  if (days === 0) return 'van vandaag';
  if (days === 1) return 'van gisteren';
  if (days < 14) return `${days} dagen oud`;
  if (days < 60) return `${Math.floor(days / 7)} weken oud`;
  if (days < 730) return `${Math.floor(days / 30.4)} maanden oud`;
  return `${Math.floor(days / 365)} jaar oud`;
}

// De ene regel onder het getal. Zonder getal: niets. Met een getal zonder regel zegt hij dat eerlijk.
export function anchorLine(settings: AnchorSettings, field: AnchorField, today: string): string | undefined {
  if (settings.heartRate?.[field] === undefined) return undefined;
  const entry = currentAnchor(settings, field);
  if (!entry) return 'Waar dit getal vandaan komt is niet bekend.';
  if (entry.baseline) return 'Zelf ingevuld, de datum is niet bekend.';
  const day = entry.source === 'zelf' ? entry.changedOn : (entry.measuredOn ?? entry.changedOn);
  return `${SOURCE_PHRASE[entry.source]} ${formatDateNL(day)}, ${ageText(day, today)}.`;
}

// De knop onder het getal: "Terug naar 168". Alleen als er een vorige regel is.
export function backLabel(settings: AnchorSettings, field: AnchorField): string | undefined {
  const prev = previousAnchor(settings, field);
  return prev ? `Terug naar ${prev.value}` : undefined;
}

// Lees een regel zoals hij uit een back-up komt; undefined als hij niet deugt (storage/migrationsHeartAnchors.ts).
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export function readAnchorEntry(raw: unknown): AnchorEntry | undefined {
  if (!isObj(raw)) return undefined;
  const { field, value, source, measuredOn, changedOn } = raw;
  if (!(ANCHOR_FIELDS as readonly unknown[]).includes(field) || !(ANCHOR_SOURCES as readonly unknown[]).includes(source)) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  if (typeof changedOn !== 'string' || !ISO_DAY.test(changedOn.slice(0, 10))) return undefined;
  const f = field as AnchorField;
  const v = Math.round(value);
  if (heartRateProblem(f, v, {})) return undefined;
  const day = typeof measuredOn === 'string' && ISO_DAY.test(measuredOn.slice(0, 10)) ? measuredOn.slice(0, 10) : undefined;
  return {
    field: f, value: v, source: source as AnchorSource, ...(day ? { measuredOn: day } : {}), changedOn: changedOn.slice(0, 10),
    ...(raw.back === true ? { back: true as const } : {}), ...(raw.baseline === true ? { baseline: true as const } : {}),
    ...(raw.auto === true ? { auto: true as const } : {}),
    ...(typeof raw.against === 'number' && Number.isFinite(raw.against) && !heartRateProblem(f, Math.round(raw.against), {}) ? { against: Math.round(raw.against) } : {}),
  };
}

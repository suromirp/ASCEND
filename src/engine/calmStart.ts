// ASCEND: de rustige instap met een doel (I-242, testrapporten 1 december). Wie bij de start van een plan met een
// doel (een wedstrijd of een tocht) zegt dat hij weinig sportte of terugkomt, kreeg toch in week 1 heuvelintervallen,
// op dag 2 of 8 een testloop van 5 km en een lange duurloop van 50 minuten. De beginnersstart zonder doel
// (engine/beginnerStart.ts) hangt aan de fase "Rustig beginnen" van een richting, die een plan met een doel niet heeft.
//
// Wat het doet. De eerste twee weken vanaf de startmaandag (AppSettings.calmStart, alleen gezet door je antwoord in
// de start) wordt wat het systeem plande rustig: geen intervallen, geen heuvelintervallen, geen tempoloop en geen
// testloop; de zaterdag wordt een herstelloop, de plek van de tempoloop of de test een rustige duurloop, en de lange
// duurloop is hoogstens zo lang als de langste sessie van de beginnersladder in die week (data/beginnerLadder.ts:
// 30 en 35 minuten), en kracht hoogstens de krachtminuten van die ladder (35 en 45, I-264). Wat jij zelf vastzette,
// een wedstrijd en wat al gelogd is blijven zoals ze zijn. Na de twee weken loopt het plan zoals het was, behalve de
// lange duurloop: die groeit zonder log hoogstens 10 procent per week vanaf 35 (I-264,
// docs/beslissingen/2026-12-02-rustige-instap-opbouw.md); de testloop vier weken voor de race blijft het meetpunt.
//
// Een register, zoals de duurregisters (engine/substitutions.ts): de planningsronde, het voorbeeld van een voorstel
// en de opening zien hetzelfde (Warden Planning punt 3).
//
// Puur: geen React, geen IndexedDB.

import { BEGINNER_LADDER } from '../data/beginnerLadder';
import { addDays, daysBetween } from '../utils/dates';

// Twee weken rustig (testrapporten 1 december, I-242).
export const CALM_START_WEEKS = 2;

// Wat rustig wordt, en waarin: de harde zaterdag een herstelloop, de tempoloop en de test een rustige duurloop.
const CALM_TEMPLATE: Readonly<Record<string, string>> = {
  tpl_hill_intervals: 'tpl_recovery_run',
  tpl_hills_descent: 'tpl_recovery_run',
  tpl_intervals: 'tpl_recovery_run',
  tpl_tempo_run: 'tpl_easy_run',
  tpl_test_run: 'tpl_easy_run',
};
export const CALM_HARD_TEMPLATES: ReadonlySet<string> = new Set(Object.keys(CALM_TEMPLATE));
const LONG_RUN = 'tpl_long_run';

// Alleen een echte maandag (JJJJ-MM-DD) telt; de rest is geen rustige instap.
export function parseCalmStart(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const d = new Date(`${raw}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw || d.getUTCDay() !== 1) return undefined;
  return raw;
}

// De week van de rustige instap waarin een datum valt (0 of 1), of niets.
export function calmWeekOf(start: string | undefined, date: string): number | undefined {
  if (!start || date < start || date >= addDays(start, 7 * CALM_START_WEEKS)) return undefined;
  return Math.floor(daysBetween(start, date) / 7);
}

// Of de rustige instap nog loopt: een startmaandag en vandaag binnen de twee weken. Alleen dan staat de rij in
// Instellingen (Doel en tochten, blad Programma); daarna sluit het venster vanzelf.
export function calmStartOpen(raw: unknown, today: string): boolean {
  const start = parseCalmStart(raw);
  return !!start && today < addDays(start, 7 * CALM_START_WEEKS);
}

// Het sjabloon dat een training in de rustige instap krijgt; een sjabloon dat al rustig is blijft.
export function calmTemplateFor(templateId: string): string {
  return CALM_TEMPLATE[templateId] ?? templateId;
}

// Hoe lang de lange duurloop in deze week van de instap hoogstens duurt (de langste sessie van de beginnersladder).
export function calmLongRunCap(templateId: string, week: number): number | undefined {
  if (templateId !== LONG_RUN) return undefined;
  return BEGINNER_LADDER[Math.min(week, BEGINNER_LADDER.length - 1)].longMinutes.value;
}

// Na de instap (I-264, docs/beslissingen/2026-12-02-rustige-instap-opbouw.md): de week na de instap waarin een datum
// valt (0 is de eerste week erna), of niets. De lange duurloop groeit daar vanaf de laatste grens van de instap.
export function weeksAfterCalm(start: string | undefined, date: string): number | undefined {
  if (!start) return undefined;
  const end = addDays(start, 7 * CALM_START_WEEKS);
  return date < end ? undefined : Math.floor(daysBetween(end, date) / 7);
}

// De grens van de lange duurloop na de instap, zonder log dat meetelt: vanaf de laatste grens van de instap elke week
// één stap (`step`, de rem van 10 procent in engine/substitutions.ts). Tot het plan het niet meer raakt.
export function calmLongRunAfter(templateId: string, date: string, step: (minutes: number) => number): number | undefined {
  const after = weeksAfterCalm(calmStart, date);
  if (templateId !== LONG_RUN || after === undefined) return undefined;
  let cap = calmLongRunCap(LONG_RUN, CALM_START_WEEKS - 1)!;
  for (let week = 0; week <= after; week++) cap = step(cap);
  return cap;
}

// De krachtminuten van de beginnersladder in een week van de instap (35 en 45).
function ladderStrength(week: number): number {
  return BEGINNER_LADDER[Math.min(week, BEGINNER_LADDER.length - 1)].strengthMinutes.value;
}

// Kracht in de rustige weken (I-264): hoogstens de minuten van de beginnersladder in die week (35 en 45).
export function calmStrengthCap(type: string, date: string): number | undefined {
  const week = calmWeekOf(calmStart, date);
  if (type !== 'strength' || week === undefined) return undefined;
  return ladderStrength(week);
}

// De zin in het eerste voorstel bij de rustige instap (engine/firstPlan.ts).
// Eén zin (I-288): ook kracht, met dezelfde getallen als calmStrengthCap.
export const CALM_START_LINE = `De eerste twee weken rustig: geen intervallen, geen testloop, de lange duurloop hoogstens ${calmLongRunCap(LONG_RUN, 0)} en ${calmLongRunCap(LONG_RUN, 1)} minuten en kracht ${ladderStrength(0)} en ${ladderStrength(1)} minuten.`;

// Het register: de startmaandag van de rustige instap zoals hij bewaard is (state/planningSync.ts), of zoals een
// voorstel hem zou zetten (withDurationScope in engine/substitutions.ts).
let calmStart: string | undefined;
export function setCalmStart(raw: unknown): void {
  calmStart = parseCalmStart(raw);
}
export function currentCalmStart(): string | undefined {
  return calmStart;
}

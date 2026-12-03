// ASCEND: "Je dag" op Vandaag: wat er morgen komt, in één regel.
//
// Pure: no React, no IndexedDB.

import type { Program } from '../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { resolveEffectiveFullDuration } from './substitutions';
import { addDays, mondayOfWeek } from '../utils/dates';
import { weekPlan, type PlanDay } from './dayPlan';

export interface TomorrowEntry {
  kind: 'training' | 'rest' | 'none';
  name?: string;
  minutes?: number;
}

// De eerste training van morgen; een rustdag alleen als er niets anders is.
// Wat is overgeslagen telt niet mee, net als op de Vandaag-kaart zelf.
export function tomorrowEntry(
  today: string,
  planned: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  program: Program | null | undefined,
  logs: readonly SessionLog[] = [],
): TomorrowEntry {
  const date = addDays(today, 1);
  return tomorrowEntryOf(weekPlan({ weekStart: mondayOfWeek(date), sessions: planned, logs, templateById, today }).day(date), program);
}

// Morgen uit het dagbeeld (engine/dayPlan.ts), zoals de balk het toont: wat je vandaag al deed staat er niet meer,
// ook niet over de weekgrens. De eerste training die nog open is, anders de rustdag, anders niets.
export function tomorrowEntryOf(day: Pick<PlanDay, 'date' | 'strip' | 'stripRest'>, program: Program | null | undefined): TomorrowEntry {
  const training = day.strip.find((e) => !e.done);
  if (training) return { kind: 'training', name: training.template.name, minutes: resolveEffectiveFullDuration(training.template, day.date, program) };
  if (day.strip.length === 0 && day.stripRest) return { kind: 'rest' };
  return { kind: 'none' };
}

// "Bovenlichaam B, 60 min", "Rustdag, wandelen mag", "Niets gepland".
export function tomorrowText(entry: TomorrowEntry): string {
  if (entry.kind === 'training') return `${entry.name}, ${entry.minutes} min`;
  if (entry.kind === 'rest') return 'Rustdag, wandelen mag';
  return 'Niets gepland';
}

// De stand van een trainingsregel in "Je dag": gedaan, overgeslagen (gedimd, dus
// niet te verwarren met iets dat nog moet), de training van nu, of nog te doen.
export type TrainingRowState = 'done' | 'skipped' | 'now' | 'todo';

export function trainingRowState(status: string, isPrimary: boolean): TrainingRowState {
  if (status === 'completed') return 'done';
  if (status === 'skipped') return 'skipped';
  return isPrimary ? 'now' : 'todo';
}

// --- Je dag: wat je vandaag naast je training zelf nog doet (docs/visie/Ontwerp Je dag.md) ---

// Een rij in Je dag. `word` is hoe de rij heet in de regel onder "Nog 2" ("Gewicht, reis").
// `watch`: Hoe ging het? na een training die je horloge afvinkte (engine/afterRun.ts): bovenaan, nooit achter Nog.
export type YourDayKind = 'watch' | 'checkin' | 'training' | 'stretch' | 'weight' | 'journey';
export interface YourDayItem {
  key: string;
  kind: YourDayKind;
  done: boolean;
  // De vraag naar een pijnplek: veiligheid, nooit achter "Nog".
  pain?: boolean;
  word: string;
}

export const YOUR_DAY_MAX = 4;
const KIND_ORDER: Record<YourDayKind, number> = { watch: -1, checkin: 0, training: 1, stretch: 2, weight: 3, journey: 4 };

// Open rijen eerst, gedane eronder; binnen elk deel gevoel, training, rekken, gewicht, reis.
// Hoogstens vier rijen: zijn er meer, dan staan de eerste drie er en komt de rest achter "Nog".
// Gedane rijen vallen dus als eerste achter Nog, de pijnplekvraag en Hoe ging het? na je horloge nooit: de app
// vinkte zelf iets af, en dat moet je kunnen zien en terugdraaien.
export function arrangeYourDay<T extends YourDayItem>(items: T[], max = YOUR_DAY_MAX): { shown: T[]; more: T[] } {
  const sorted = items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => Number(a.item.done) - Number(b.item.done) || KIND_ORDER[a.item.kind] - KIND_ORDER[b.item.kind] || a.i - b.i)
    .map(({ item }) => item);
  if (sorted.length <= max) return { shown: sorted, more: [] };
  const pinned = (i: T) => !!i.pain || i.kind === 'watch';
  const keep = new Set(sorted.slice(0, max - 1));
  for (const pain of sorted.filter((i) => pinned(i) && !keep.has(i))) {
    const last = [...keep].reverse().find((i) => !pinned(i));
    if (!last) break;
    keep.delete(last);
    keep.add(pain);
  }
  return { shown: sorted.filter((i) => keep.has(i)), more: sorted.filter((i) => !keep.has(i)) };
}

// "Nog 2" met eronder wat het is: "Gewicht, reis".
export function moreRowText(more: YourDayItem[]): { title: string; line: string } {
  const line = more.map((i) => i.word).join(', ');
  return { title: `Nog ${more.length}`, line: line.charAt(0).toUpperCase() + line.slice(1) };
}

// De trainingen van vandaag als rij: niet de training die al op de grote kaart staat
// (`primaryId`, zolang hij niet gedaan of overgeslagen is). Een tweede, een gedane of een
// overgeslagen training blijft: die rij is de weg naar zijn actieblad.
// De regel Morgen in Stand en morgen. Alleen naast de kaart van een training: de rustdag, een stille dag en Vandaag
// zit erop noemen morgen al zelf, of zeggen dat er niets staat (besluit 2026-11-12-missiekaart.md).
export function standTomorrow<T>(tomorrow: T, trainingMission: boolean): T | undefined {
  return trainingMission ? tomorrow : undefined;
}

// Een training die de ziekteregel vandaag tegenhoudt (`PlanDay.illHeld`) staat er niet als Training: de kaart zegt dan al
// "Vandaag geen training" (I-250).
export function trainingRowsForYourDay<T extends { id: string }>(sessions: T[], primaryId: string | undefined, statusOf: (s: T) => string, illHeld: readonly { id: string }[] = []): T[] {
  const held = new Set(illHeld.map((s) => s.id));
  return sessions.filter((s) => {
    if (held.has(s.id)) return false;
    if (s.id !== primaryId) return true;
    const status = statusOf(s);
    return status === 'completed' || status === 'skipped';
  });
}

// --- De reistaak op Vandaag (instelling "Reistaak op Vandaag") ---

export type JourneyOnToday = 'last-week' | 'every-week' | 'never';
export const JOURNEY_ON_TODAY_DEFAULT: JourneyOnToday = 'last-week';

export function resolveJourneyOnToday(raw: unknown): JourneyOnToday {
  return raw === 'every-week' || raw === 'never' || raw === 'last-week' ? raw : JOURNEY_ON_TODAY_DEFAULT;
}

// De laatste week van een taak: het aantal weken tot het doel is het eind van zijn venster.
export function isLastJourneyWeek(window: [number, number], weeksLeft: number): boolean {
  return weeksLeft === window[1];
}

// Of de taak van deze week als rij in Je dag staat. Uitgesteld blijft weg; een taak waarvan het
// venster voorbij is komt in de laatste-weekstand niet, die blijft op de Reisplanner.
export function journeyRowOnToday(
  pick: { task: { window: [number, number] }; state: 'todo' | 'done' | 'postponed' } | undefined,
  weeksLeft: number,
  mode: JourneyOnToday,
): boolean {
  if (!pick || pick.state === 'postponed' || mode === 'never') return false;
  if (mode === 'every-week') return true;
  return isLastJourneyWeek(pick.task.window, weeksLeft);
}

// De regel naast "Reis": "kan nog tot zondag" in de laatste week, anders "kan tot 6 december".
// Een taak waarvan het venster voorbij is krijgt niets: nooit "te laat".
export function journeyWhenText(window: [number, number], weeksLeft: number, closesOn: string, weekday: (iso: string) => string, date: (iso: string) => string): string | undefined {
  if (weeksLeft < window[1]) return undefined;
  if (isLastJourneyWeek(window, weeksLeft)) return `kan nog tot ${weekday(closesOn)}`;
  return `kan tot ${date(closesOn)}`;
}

// --- Stand en morgen: de rustige regels onder Je dag ---

export interface StandLine {
  key: 'legs' | 'week' | 'tomorrow';
  label: string;
  value: string;
  // Let op: een amber stip voor het vaste woord, nooit een gekleurd woord.
  warn: boolean;
  // Benen en Week openen hun eigen scherm op Je stand, niet de bovenkant (docs/visie/Ontwerp Stand minimaal.md, 3).
  to: '/stand/benen' | '/stand/belasting' | '/week';
}

// Benen altijd; de week alleen als je al duidelijk meer deed dan de weken ervoor (een
// waarschuwing staat nooit weggestopt); morgen tenzij de grote kaart al zegt dat er niets staat.
export function standLines(input: {
  legsWord: string;
  legsLevel: number;
  load?: { doneRatio: number };
  loadJump: number;
  tomorrow?: TomorrowEntry;
}): StandLine[] {
  const lines: StandLine[] = [{ key: 'legs', label: 'Benen', value: input.legsWord, warn: input.legsLevel >= 2, to: '/stand/benen' }];
  if (input.load && input.load.doneRatio > input.loadJump) {
    lines.push({ key: 'week', label: 'Week', value: `${Math.round((input.load.doneRatio - 1) * 100)}% zwaarder dan de 4 weken ervoor`, warn: true, to: '/stand/belasting' });
  }
  if (input.tomorrow) lines.push({ key: 'tomorrow', label: 'Morgen', value: tomorrowText(input.tomorrow), warn: false, to: '/week' });
  return lines;
}

// De rij Reisplanner op Ascend: de taak van nu met hoe lang hij nog kan ("Nu: Besluit hoeveel
// dagen je loopt · kan tot 6 december"). Is er geen open taak van deze week, dan de telling.
export function journeyNowLine(
  pick: { task: { title: string; window: [number, number] }; state: 'todo' | 'done' | 'postponed' } | undefined,
  weeksLeft: number,
  closesOn: string | undefined,
  progress: { done: number; total: number },
  weekday: (iso: string) => string,
  date: (iso: string) => string,
): string {
  if (!pick || pick.state === 'done') return `${progress.done} van ${progress.total} taken gedaan`;
  const when = closesOn ? journeyWhenText(pick.task.window, weeksLeft, closesOn, weekday, date) : undefined;
  return when ? `Nu: ${pick.task.title} · ${when}` : `Nu: ${pick.task.title}`;
}

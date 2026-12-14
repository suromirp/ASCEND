// ASCEND: Forge week per spier, fase 1 (docs/ontwerp/Forge week per spier 2026-12-03.md, paragraaf 3, 4, 6, 9 en 12).
// Wat het blad toont, als gegevens en zinnen: het oordeel, de volgende training, het weeklint en de balken per
// spier. Puur: geen React, geen opslag, geen klok (`today` komt van buiten). De rekenkern staat in muscleBudget.ts
// (budgetLine, legsForRunLoad); dit bestand rekent zelf niets uit wat daar al staat en leest alleen.
// Alle zinnen van het blad staan hier als functies, zodat de tests ze letterlijk kunnen vergelijken.

import { LIGHT_MUSCLE_LINE, RESTART_MUSCLE_LINE } from './lightWeek';
import { MUSCLE_GROUPS, MUSCLE_LABEL, type MuscleGroup } from '../models/exercise';
import { addDays, isoWeekday, mondayOfWeek, weekDates } from '../utils/dates';
import { BUDGET_ADVICE, TARGET_MUSCLES, budgetLine, legsForRunLoad, type Budget } from './muscleBudget';
import type { WeekVolume } from './muscleVolume';

// Het oordeel Scheef: de volste doelspier eindigt op 1,3 keer zijn doel of meer en de leegste op 0,7 of minder.
// [Gok voor de grenzen, ontwerp 3.3.]
export const SKEW_FULL = 1.3;
export const SKEW_EMPTY = 0.7;
// De schaal van de balken is minstens zoveel sets (ontwerp 3.5).
export const MIN_SCALE = 14;
// Het maandgetal: de laatste vier volle weken.
const MONTH_WEEKS = 4;

export const MUSCLE_WEEK_GROUPS: readonly { key: 'rug' | 'borst' | 'armen' | 'benen'; title: string; muscles: readonly MuscleGroup[] }[] = [
  { key: 'rug', title: 'Rug', muscles: ['lats', 'upper_back', 'rear_delts'] },
  { key: 'borst', title: 'Borst en schouders', muscles: ['chest', 'side_delts'] },
  { key: 'armen', title: 'Armen', muscles: ['biceps', 'triceps'] },
  { key: 'benen', title: 'Benen', muscles: ['quadriceps', 'hamstrings', 'glutes', 'calves'] },
];

export interface WeekDayIn {
  date: string;
  // Krachttrainingen op deze dag. `done`: er wijst een SessionLog naar. `perSet` is de waarde van één set per spier
  // van die oefening (om een helper te herkennen), `soft` het aantal werksets dat niet zwaar genoeg was.
  strength: { id: string; name: string; done: boolean; value: Budget; parts: { name: string; value: Budget; perSet?: Budget; soft?: number }[] }[];
  // Andere sport: 1 beenzwaar, 0,5 matig, 0 licht of bovenlichaam. `picto` is een eigen pictogram (zwemmen, padel).
  other: { kind: 'loop' | 'wandeling' | 'tocht' | 'sport'; label: string; done: boolean; legLoad: 0 | 0.5 | 1; picto?: string }[];
}

export interface MuscleWeekRow {
  muscle: MuscleGroup;
  label: string;
  done: number;
  planned: number;
  target: number;
  belowMin: boolean;
  off: boolean; // doel 0 op een doelspier
  segments: { kind: 'done' | 'planned'; value: number; selected: boolean }[];
  // Per dag wat er telde, in de volgorde van de week; `line` is de zin van de open rij.
  days: { date: string; done: boolean; parts: { name: string; sets: number; helper: boolean }[]; line: string }[];
  numberText: string; // "6 / 10", "3,5" of ""
  ariaLabel: string;
  // De open rij: "Gedaan 6, gepland 5, doel 10." en, als het speelt, "3 sets telden niet: meer dan 3 over."
  totalsLine: string;
  softLine?: string;
}

export type VerdictWord = 'Een gat' | 'Gaten' | 'Scheef' | 'In balans' | 'Nog leeg';

export interface MuscleWeekView {
  verdict: { word: VerdictWord; line: string; warn: boolean; firstMuscle?: MuscleGroup };
  next?: { id: string; dayLabel: string; name: string; line: string; missed?: boolean };
  // Er is geen krachttraining meer om te kiezen: de zin die op de plek van de volgende training staat.
  noNext?: string;
  strip: {
    date: string;
    dayLabel: string;
    today: boolean;
    strengthIds: string[];
    strengthNames: string[];
    // De training die een tik kiest: de eerste die nog niet gedaan is, anders de eerste.
    tapId?: string;
    state: 'done' | 'planned' | 'missed' | 'none';
    other?: { kind: string; picto?: string; legHeavy: boolean; done: boolean; line: string };
  }[];
  // Alleen in de maandkeuze: vier smalle cellen met het weeknummer en het aantal krachttrainingen.
  monthWeeks?: { weekStart: string; label: string; trainings: number }[];
  groups: { key: string; title: string; note?: string; rows: MuscleWeekRow[] }[];
  others: MuscleWeekRow[];
  scale: number;
  legDays: number;
  unknownSets: number;
  // De naam van de eerste onbekende oefening, als de week er een had.
  unknownName?: string;
  // Een regel onder het oordeel, alleen in de maandkeuze met minder dan vier weken: "Over 2 weken, nog geen 4."
  monthNote?: string;
  // Een lichte week (Krachtblok-wizard fase 5): de doelen zijn lager en deze regel zegt het, zodat de week niet als
  // tekort kleurt.
  lightNote?: string;
}

// ---- Zinnen -----------------------------------------------------------------------------------------------------

// Sets in halven, met een komma: 6,25 wordt "6,5", 6 wordt "6".
export function formatSets(n: number): string {
  const halves = Math.round(n * 2) / 2;
  return String(Number.isInteger(halves) ? halves : halves.toFixed(1)).replace('.', ',');
}

const lowerLabel = (m: MuscleGroup): string => MUSCLE_LABEL[m].toLowerCase();
const DAY_LETTERS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];
export const dayLetters = (iso: string): string => DAY_LETTERS[isoWeekday(iso) - 1];
const lowerFirst = (s: string): string => (s.length > 1 && s[1] === s[1].toUpperCase() && s[1] !== s[1].toLowerCase() ? s : s.charAt(0).toLowerCase() + s.slice(1));

const listOf = (names: string[]): string => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}`);

// 3.3: de feitregel bij een gat. Bij drie of meer: het aantal.
export const gapLine = (muscles: readonly MuscleGroup[], below: number = BUDGET_ADVICE.minimum, sayEnds = true): string =>
  sayEnds ? (muscles.length >= 3 ? `Eindigt onder ${formatSets(below)} sets: ${muscles.length} spieren.` : `Eindigt onder ${formatSets(below)} sets: ${listOf(muscles.map(lowerLabel))}.`) : muscles.length >= 3 ? `Onder ${formatSets(below)} sets: ${muscles.length} spieren.` : `Onder ${formatSets(below)} sets: ${listOf(muscles.map(lowerLabel))}.`;

export const skewLine = (most: { muscle: MuscleGroup; value: number; target: number }, least: { muscle: MuscleGroup; value: number; target: number }): string =>
  `Meeste: ${lowerLabel(most.muscle)} ${formatSets(most.value)} van ${formatSets(most.target)}. Minste: ${lowerLabel(least.muscle)} ${formatSets(least.value)} van ${formatSets(least.target)}.`;

export const balancedLine = (everyTarget: boolean, below: number = BUDGET_ADVICE.minimum): string =>
  everyTarget ? 'Elke spier haalt zijn doel.' : `Elke spier eindigt op ${formatSets(below)} sets of meer.`;

// 9: nog leeg.
export const planLine = (skipped: readonly MuscleGroup[], below: number = BUDGET_ADVICE.minimum): string =>
  skipped.length === 0 ? `Je plan geeft elke spier ${formatSets(below)} sets of meer.` : `Je plan slaat over: ${listOf(skipped.map(lowerLabel))}.`;
export const NO_PLAN_LINE = 'Plan een krachttraining, dan zie je hier wat elke spier krijgt.';
export const NO_TARGETS_LINE = 'Je traint nu geen enkele spier op doel.';
// Tijdens de opbouw (I-430, Lookout): de doelen beginnen bij wat je de laatste vier weken deed, en dat kan nul zijn.
// Dan geen zin die als een fout leest, maar wat er gebeurt.
export const rampEmptyLine = (week: number): string => `Opbouw, week ${week}. Je doelen beginnen bij wat je de laatste vier weken deed en groeien elke week.`;
export const NO_MONTH_LINE = 'Nog geen krachttrainingen in de laatste 4 weken.';

// 3.4: de volgende training.
export const closeGapLine = (muscle: MuscleGroup): string => `Dicht het gat bij ${lowerLabel(muscle)}.`;
export const mostlyLine = (muscles: readonly MuscleGroup[]): string => (muscles.length === 0 ? 'Geen set voor je doelspieren.' : `Vooral ${listOf(muscles.map(lowerLabel))}.`);
export const gaveLine = (muscles: readonly MuscleGroup[]): string => (muscles.length === 0 ? 'Gaf geen set voor je doelspieren.' : `Gaf vooral ${listOf(muscles.map(lowerLabel))}.`);
export const MISSED_LINE = 'Gemist. Telt niet mee.';
export const NOT_IN_PROGRAM_LINE = 'Niet in je programma.';
export const NO_NEXT_LINE = 'Geen krachttraining meer deze week.';

// 6: andere sport. Beenzwaar telt als beendag, niet als sets.
export function otherDayLine(date: string, other: { kind: string; label: string; legLoad: 0 | 0.5 | 1 }): string {
  const day = dayLetters(date);
  const label = lowerFirst(other.label);
  if (other.legLoad === 1) return `${day}, ${label}. Telt als beendag, niet als sets.`;
  if (other.legLoad === 0.5) return `${day}, ${label}. Telt als halve beendag, niet als sets.`;
  if (other.kind === 'sport') return `${day}, ${label}. Telt niet als sets.`;
  return `${day}, ${label}. Telt niet mee voor je benen.`;
}
export const legNote = (legDays: number): string | undefined => {
  if (legDays <= 0) return undefined;
  const text = `${formatSets(legDays)} ${legDays === 1 ? 'beendag' : 'beendagen'} buiten kracht`;
  return Math.floor(legDays) >= 3 ? `${text}, benen op onderhoud.` : text;
};

// 9: randen.
export const unknownLine = (sets: number, name?: string): string =>
  name ? `${sets} ${sets === 1 ? 'set' : 'sets'} van ${name} ${sets === 1 ? 'telt' : 'tellen'} niet mee: onbekende oefening.` : sets === 1 ? '1 set van een onbekende oefening telt niet mee.' : `${sets} sets van een onbekende oefening tellen niet mee.`;
export const softSetsLine = (sets: number): string => `${sets} ${sets === 1 ? 'set telde' : 'sets telden'} niet: meer dan 3 over.`;
export const monthShortLine = (weeks: number): string => `Over ${weeks} ${weeks === 1 ? 'week' : 'weken'}, nog geen ${MONTH_WEEKS}.`;

const dayPartsLine = (date: string, parts: readonly { name: string; sets: number; helper: boolean }[]): string =>
  `${dayLetters(date)}: ${parts.map((p) => `${p.name} ${formatSets(p.sets)}${p.helper ? ' (helper)' : ''}`).join(', ')}.`;

// ---- Rekenen ----------------------------------------------------------------------------------------------------

const emptyBudget = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
const CORE_INDEX = MUSCLE_GROUPS.indexOf('core');
const FIXED = new Set<MuscleGroup>(MUSCLE_WEEK_GROUPS.flatMap((g) => g.muscles));

// Een doelspier: een doel boven 0, of een van de elf (dan `off` bij doel 0).
const isTarget = (m: MuscleGroup, targets: Budget): boolean => targets[m] > 0 || TARGET_MUSCLES.includes(m);

// De groep van een meelifter met een doel: voor `core` in MUSCLE_GROUPS is het Benen, anders Rug.
const groupOfExtra = (m: MuscleGroup): 'rug' | 'benen' => (MUSCLE_GROUPS.indexOf(m) < CORE_INDEX ? 'benen' : 'rug');

// De schaal: van 0 tot het hoogste getal op het scherm, minstens 14, naar boven op een even getal.
export function scaleOf(highest: number): number {
  const up = Math.ceil(Math.max(MIN_SCALE, highest) - 1e-9);
  return up % 2 === 0 ? up : up + 1;
}

interface Placed {
  id: string;
  date: string;
  name: string;
  done: boolean;
  value: Budget;
  parts: WeekDayIn['strength'][number]['parts'];
  // Een training van voor vandaag die niet gedaan is: gemist, telt niet als gepland.
  missed: boolean;
}

function placeTrainings(days: readonly WeekDayIn[], today: string): Placed[] {
  return [...days]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((d) => d.strength.map((s) => ({ id: s.id, date: d.date, name: s.name, done: s.done, value: s.value, parts: s.parts, missed: !s.done && d.date < today })));
}

const countsPlanned = (t: Placed): boolean => !t.done && !t.missed;

interface RowIn {
  muscle: MuscleGroup;
  trainings: readonly Placed[];
  selectedId?: string;
  targets: Budget;
  // Alleen in de keuze Volgende telt het getal rechts gepland.
  numbersPlanned: boolean;
  // Het gedaan getal en de reken-eenheid voor budgetLine (de maand deelt door het aantal weken).
  doneOverride?: number;
  perWeek?: number;
}

function buildRow({ muscle, trainings, selectedId, targets, numbersPlanned, doneOverride, perWeek }: RowIn): MuscleWeekRow {
  const done = doneOverride ?? trainings.filter((t) => t.done).reduce((n, t) => n + t.value[muscle], 0);
  const planned = trainings.filter(countsPlanned).reduce((n, t) => n + t.value[muscle], 0);
  const target = targets[muscle];
  const target11 = isTarget(muscle, targets);
  const off = target11 && target <= 0;
  const week = perWeek ?? 1;
  // belowMin komt uit budgetLine en nergens anders vandaan; de maand rekent per gemiddelde week.
  const one = emptyBudget();
  one[muscle] = done / week;
  const planBudget = emptyBudget();
  planBudget[muscle] = planned / week;
  const weekTargets = emptyBudget();
  weekTargets[muscle] = target / week;
  const line = budgetLine(one, weekTargets, muscle, planBudget);

  const raw = trainings
    .filter((t) => t.value[muscle] > 0 && (t.done || countsPlanned(t)))
    .map((t) => ({ kind: (t.done ? 'done' : 'planned') as 'done' | 'planned', value: t.value[muscle], selected: t.id === selectedId }));
  // Naast elkaar liggende stukken van dezelfde soort die niet gekozen zijn, worden één stuk.
  const segments: MuscleWeekRow['segments'] = [];
  for (const s of raw) {
    const last = segments[segments.length - 1];
    if (last && !last.selected && !s.selected && last.kind === s.kind) last.value += s.value;
    else segments.push({ ...s });
  }

  const dayMap = new Map<string, MuscleWeekRow['days'][number]>();
  let soft = 0;
  for (const t of trainings) {
    if (t.value[muscle] <= 0 || t.missed) continue;
    const parts = t.parts
      .filter((p) => p.value[muscle] > 0)
      .map((p) => ({ name: p.name, sets: p.value[muscle], helper: !!p.perSet && p.perSet[muscle] > 0 && p.perSet[muscle] < 1 }));
    if (t.done) soft += t.parts.filter((p) => p.value[muscle] > 0).reduce((n, p) => n + (p.soft ?? 0), 0);
    const existing = dayMap.get(t.date);
    if (existing) {
      existing.parts.push(...parts);
      existing.done = existing.done && t.done;
      existing.line = dayPartsLine(t.date, existing.parts);
    } else {
      dayMap.set(t.date, { date: t.date, done: t.done, parts, line: dayPartsLine(t.date, parts) });
    }
  }

  const shown = numbersPlanned ? planned : done;
  const numberText = off ? '' : target > 0 ? `${formatSets(shown)} / ${formatSets(target)}` : formatSets(shown);
  const label = MUSCLE_LABEL[muscle];
  const ariaLabel = off
    ? `${label}: je traint hem niet. Toon per dag.`
    : target > 0
      ? `${label}: ${formatSets(done)} gedaan, ${formatSets(planned)} gepland, doel ${formatSets(target)}. Toon per dag.`
      : `${label}: ${formatSets(done)} gedaan, ${formatSets(planned)} gepland. Toon per dag.`;
  const totalsLine = target > 0 ? `Gedaan ${formatSets(done)}, gepland ${formatSets(planned)}, doel ${formatSets(target)}.` : `Gedaan ${formatSets(done)}, gepland ${formatSets(planned)}.`;
  return {
    muscle,
    label,
    done,
    planned,
    target,
    belowMin: !off && line.belowMin,
    off,
    segments,
    days: [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    numberText,
    ariaLabel,
    totalsLine,
    ...(soft > 0 ? { softLine: softSetsLine(soft) } : {}),
  };
}

// Groepen en overig uit de rijen, met de meelifters met een doel op hun plek.
function assemble(rows: Map<MuscleGroup, MuscleWeekRow>, targets: Budget, notes: Partial<Record<string, string>>) {
  const extras = MUSCLE_GROUPS.filter((m) => !FIXED.has(m) && isTarget(m, targets));
  const groups = MUSCLE_WEEK_GROUPS.map((g) => ({
    key: g.key as string,
    title: g.title,
    ...(notes[g.key] ? { note: notes[g.key] } : {}),
    rows: [...g.muscles, ...extras.filter((m) => groupOfExtra(m) === g.key)].map((m) => rows.get(m)!),
  }));
  const others = MUSCLE_GROUPS.filter((m) => !FIXED.has(m) && !isTarget(m, targets)).map((m) => rows.get(m)!);
  return { groups, others };
}

// Alle doelrijen in de volgorde van het blad.
const targetRowsOf = (groups: ReturnType<typeof assemble>['groups']): MuscleWeekRow[] => groups.flatMap((g) => g.rows).filter((r) => !r.off);

// Het oordeel (3.3) uit de rijen. `below` is het minimum waaronder een gat begint (4 per week).
function judge(rows: readonly MuscleWeekRow[], below: number, sayEnds = true): { word: VerdictWord; line: string; warn: boolean; firstMuscle?: MuscleGroup } {
  const gaps = rows.filter((r) => r.belowMin);
  if (gaps.length > 0) {
    return { word: gaps.length === 1 ? 'Een gat' : 'Gaten', line: gapLine(gaps.map((r) => r.muscle), below, sayEnds), warn: true, firstMuscle: gaps[0].muscle };
  }
  const ends = rows.map((r) => ({ muscle: r.muscle, value: r.done + r.planned, target: r.target, ratio: (r.done + r.planned) / r.target }));
  if (ends.length > 0) {
    const most = ends.reduce((a, b) => (b.ratio > a.ratio ? b : a));
    const least = ends.reduce((a, b) => (b.ratio < a.ratio ? b : a));
    if (most.ratio >= SKEW_FULL - 1e-9 && least.ratio <= SKEW_EMPTY + 1e-9) return { word: 'Scheef', line: skewLine(most, least), warn: false, firstMuscle: most.muscle };
  }
  return { word: 'In balans', line: balancedLine(ends.every((e) => e.value >= e.target - 1e-9), below), warn: false };
}

const noTargets = (rows: readonly MuscleWeekRow[]): boolean => rows.length === 0;

// `fresh`: er is nog nooit een krachtlog geweest.
// `lightFactor`: de week is een lichte week; de doelen gaan met dezelfde factor omlaag als de sets in Forge.
// `lightRestart`: die week is Rustig terug beginnen (fase 6), met een eigen regel.
export function weekPerMuscle(args: { today: string; weekStart: string; days: readonly WeekDayIn[]; targets: Budget; selectedId?: string; unknownSets?: number; unknownName?: string; fresh?: boolean; lightFactor?: number; lightRestart?: boolean; rampWeek?: number }): MuscleWeekView {
  const { today, weekStart } = args;
  const trainings = placeTrainings(args.days, today);
  const next = weekStart > mondayOfWeek(today);
  const upcoming = trainings.filter(countsPlanned);
  const chosen = trainings.find((t) => t.id === args.selectedId) ?? upcoming[0];

  // Beendagen buiten kracht: de som van legLoad; de regel K1 rekent met het afgeronde aantal.
  const others = args.days.flatMap((d) => d.other.map((o) => ({ ...o, date: d.date })));
  const legDays = others.reduce((n, o) => n + o.legLoad, 0);
  const light = args.lightFactor !== undefined && args.lightFactor > 0 && args.lightFactor < 1 ? args.lightFactor : undefined;
  const baseTargets = light ? (Object.fromEntries(Object.entries(args.targets).map(([m, v]) => [m, v * light])) as Budget) : args.targets;
  const targets = legsForRunLoad(baseTargets, Math.floor(legDays + 1e-9));

  const rows = new Map<MuscleGroup, MuscleWeekRow>();
  for (const m of MUSCLE_GROUPS) rows.set(m, buildRow({ muscle: m, trainings, selectedId: chosen?.id, targets, numbersPlanned: next }));
  // In een lichte week gaat ook het minimum met de factor omlaag: de helft van de sets is dan geen gat.
  if (light) {
    for (const r of rows.values()) {
      if (!r.belowMin) continue;
      r.belowMin = r.done + r.planned < Math.min(BUDGET_ADVICE.minimum, r.target / light) * light - 1e-9;
    }
  }
  const note = legNote(legDays);
  const { groups, others: rest } = assemble(rows, targets, note ? { benen: note } : {});
  // Een groep die geen enkele gedane of geplande oefening raakt, is geen gat maar niet in je programma: geen amberstip.
  if (trainings.some((t) => t.done || countsPlanned(t))) {
    for (const g of groups) {
      if (g.rows.some((r) => r.done > 0 || r.planned > 0)) continue;
      for (const r of g.rows) r.belowMin = false;
      if (!g.note) g.note = NOT_IN_PROGRAM_LINE;
    }
  }
  const targetRows = targetRowsOf(groups);
  const doneAny = trainings.some((t) => t.done);
  const planAny = upcoming.length > 0;

  let verdict: MuscleWeekView['verdict'];
  if (!doneAny && !planAny) {
    verdict = { word: 'Nog leeg', line: NO_PLAN_LINE, warn: false };
  } else if (noTargets(targetRows)) {
    verdict = { word: 'Nog leeg', line: args.rampWeek ? rampEmptyLine(args.rampWeek) : NO_TARGETS_LINE, warn: false };
  } else if (args.fresh && !doneAny && !next) {
    // Een nieuwe gebruiker met een plan en nog geen enkel log: het oordeel is wat het plan geeft (ontwerp 9). Wie al logs
    // heeft en deze week nog niets deed, krijgt het gewone oordeel op gedaan plus gepland, dus nooit Gaten alleen omdat
    // er nog niets gedaan is.
    const skipped = targetRows.filter((r) => r.belowMin).map((r) => r.muscle);
    verdict = { word: 'Nog leeg', line: planLine(skipped), warn: false, ...(skipped[0] ? { firstMuscle: skipped[0] } : {}) };
  } else {
    verdict = judge(targetRows, BUDGET_ADVICE.minimum);
  }
  const empty = !doneAny && !planAny;

  // De volgende training.
  let nextTraining: MuscleWeekView['next'];
  let noNext: string | undefined;
  if (chosen) {
    const value = chosen.value;
    const main = targetRows.filter((r) => value[r.muscle] > 0).sort((a, b) => value[b.muscle] - value[a.muscle]).slice(0, 2).map((r) => r.muscle);
    let line: string;
    if (chosen.missed) line = MISSED_LINE;
    else if (chosen.done) line = gaveLine(main);
    else {
      // Alleen een gat dat deze training dicht: de spier had al sets zonder haar, stond onder het minimum en komt er door erboven.
      const closes = targetRows.find((r) => {
        const without = r.done + r.planned - value[r.muscle];
        return value[r.muscle] > 0 && without > 1e-9 && without < Math.min(BUDGET_ADVICE.minimum, r.target) - 1e-9 && !r.belowMin;
      });
      line = closes ? closeGapLine(closes.muscle) : mostlyLine(main);
    }
    nextTraining = { id: chosen.id, dayLabel: dayLetters(chosen.date), name: chosen.name, line, ...(chosen.missed ? { missed: true } : {}) };
  } else if (!next && trainings.length > 0 && !empty) noNext = NO_NEXT_LINE;

  const strip = weekDates(weekStart).map((date) => {
    const day = args.days.find((d) => d.date === date);
    const own = trainings.filter((t) => t.date === date);
    const otherOnDay = day?.other[0];
    const state: MuscleWeekView['strip'][number]['state'] =
      own.length === 0 ? 'none' : own.every((t) => t.done) ? 'done' : own.some(countsPlanned) ? 'planned' : 'missed';
    const tap = own.find((t) => !t.done && !t.missed) ?? own.find((t) => !t.done) ?? own[0];
    return {
      date,
      dayLabel: dayLetters(date),
      today: date === today,
      strengthIds: own.map((t) => t.id),
      strengthNames: own.map((t) => t.name),
      ...(tap ? { tapId: tap.id } : {}),
      state,
      ...(otherOnDay
        ? { other: { kind: otherOnDay.kind, ...(otherOnDay.picto ? { picto: otherOnDay.picto } : {}), legHeavy: otherOnDay.legLoad > 0, done: otherOnDay.done, line: otherDayLine(date, otherOnDay) } }
        : {}),
    };
  });

  const all = [...groups.flatMap((g) => g.rows), ...rest];
  const scale = scaleOf(Math.max(0, ...all.map((r) => Math.max(r.done + r.planned, r.target))));
  return {
    verdict,
    ...(nextTraining ? { next: nextTraining } : {}),
    ...(noNext ? { noNext } : {}),
    strip,
    groups: empty ? [] : groups,
    others: empty ? [] : rest,
    scale,
    legDays,
    unknownSets: args.unknownSets ?? 0,
    ...(args.unknownName ? { unknownName: args.unknownName } : {}),
    ...(light ? { lightNote: args.lightRestart ? RESTART_MUSCLE_LINE : LIGHT_MUSCLE_LINE } : {}),
  };
}

// ISO-weeknummer (donderdag bepaalt het jaar).
function weekNumberOf(mondayIso: string): number {
  const thursday = addDays(mondayIso, 3);
  const [year] = thursday.split('-').map(Number);
  const jan1 = `${year}-01-01`;
  const first = addDays(jan1, 1 - isoWeekday(jan1) + (isoWeekday(jan1) > 4 ? 7 : 0));
  const diff = Math.round((Date.parse(`${thursday}T00:00:00Z`) - Date.parse(`${addDays(first, 3)}T00:00:00Z`)) / 86_400_000);
  return 1 + Math.floor(diff / 7);
}

// De keuze 4 weken (ontwerp 4): de som van de laatste vier volle weken tegen vier keer het weekdoel. Een lichte week
// telt voor de helft van het doel. Met minder dan vier weken logs: de som van wat er is, tegen het doel van zoveel
// weken, en `monthNote` zegt het.
export function monthPerMuscle(args: { today: string; weeks: readonly WeekVolume[]; targets: Budget; lightWeeks?: readonly string[]; trainingsByWeek?: Readonly<Record<string, number>>; rampWeek?: number }): MuscleWeekView {
  const thisWeek = mondayOfWeek(args.today);
  const window = args.weeks.filter((w) => w.weekStart < thisWeek && w.weekStart >= addDays(thisWeek, -7 * MONTH_WEEKS));
  const weekCount = window.length;
  const light = new Set(args.lightWeeks ?? []);
  const eff = window.reduce((n, w) => n + (light.has(w.weekStart) ? 0.5 : 1), 0);
  const sum = emptyBudget();
  for (const w of window) for (const m of MUSCLE_GROUPS) sum[m] += w.sets[m] ?? 0;
  const targets: Budget = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, args.targets[m] * eff])) as Budget;
  const monthWeeks = Array.from({ length: MONTH_WEEKS }, (_, i) => {
    const weekStart = addDays(thisWeek, -7 * (MONTH_WEEKS - i));
    return { weekStart, label: `Wk ${weekNumberOf(weekStart)}`, trainings: args.trainingsByWeek?.[weekStart] ?? 0 };
  });

  const rows = new Map<MuscleGroup, MuscleWeekRow>();
  for (const m of MUSCLE_GROUPS) {
    rows.set(m, buildRow({ muscle: m, trainings: [], targets: weekCount === 0 ? args.targets : targets, numbersPlanned: false, doneOverride: sum[m], perWeek: Math.max(eff, 1e-9) }));
  }
  const { groups, others } = assemble(rows, args.targets, {});
  const targetRows = targetRowsOf(groups);
  const empty = weekCount === 0;
  const below = BUDGET_ADVICE.minimum * eff;
  const verdict: MuscleWeekView['verdict'] = empty
    ? { word: 'Nog leeg', line: NO_MONTH_LINE, warn: false }
    : noTargets(targetRows)
      ? { word: 'Nog leeg', line: args.rampWeek ? rampEmptyLine(args.rampWeek) : NO_TARGETS_LINE, warn: false }
      : judge(targetRows, below, false);
  const all = [...groups.flatMap((g) => g.rows), ...others];
  return {
    verdict,
    strip: [],
    monthWeeks,
    groups: empty ? [] : groups,
    others: empty ? [] : others,
    scale: scaleOf(Math.max(0, ...all.map((r) => Math.max(r.done, r.target)))),
    legDays: 0,
    unknownSets: window.reduce((n, w) => n + w.unknownSets, 0),
    ...(weekCount > 0 && weekCount < MONTH_WEEKS ? { monthNote: monthShortLine(weekCount) } : {}),
  };
}

// What the sheet Week per spier shows, as data and sentences: the judgement, the next training, the days and the
// bars. The calculation is in muscleBudget.ts. Every sentence of the sheet is a function here, so the tests can
// compare it literally.

import { LIGHT_MUSCLE_LINE, RESTART_MUSCLE_LINE } from '../program/lightWeek';
import { MUSCLE_GROUPS, MUSCLE_LABEL, type MuscleGroup } from '../../../models/exercise';
import { addDays, isoWeekday, mondayOfWeek, weekDates } from '../../../utils/dates';
import { BUDGET_ADVICE, TARGET_MUSCLES, budgetLine, legsForRunLoad, type Budget } from './muscleBudget';
import type { WeekVolume } from './muscleVolume';
import { HARD_SET_MAX_RIR } from './muscleVolume';

// Skewed: the fullest target muscle ends at 1.3 times its target or more and the emptiest at 0.7 or less. Both limits
// are a guess.
const SKEW_FULL = 1.3;
const SKEW_EMPTY = 0.7;
// The scale of the bars is at least this many sets.
const MIN_SCALE = 14;
// The month number covers the last four full weeks.
const MONTH_WEEKS = 4;

const MUSCLE_WEEK_GROUPS: readonly { key: 'rug' | 'borst' | 'armen' | 'benen'; title: string; muscles: readonly MuscleGroup[] }[] = [
  { key: 'rug', title: 'Rug', muscles: ['lats', 'upper_back', 'rear_delts'] },
  { key: 'borst', title: 'Borst en schouders', muscles: ['chest', 'side_delts'] },
  { key: 'armen', title: 'Armen', muscles: ['biceps', 'triceps'] },
  { key: 'benen', title: 'Benen', muscles: ['quadriceps', 'hamstrings', 'glutes', 'calves'] },
];

export interface WeekDayIn {
  date: string;
  // The strength trainings of this day. `done`: a SessionLog points at it. `perSet` is the value of one set per
  // muscle, to recognise a helper; `soft` counts the work sets that were not hard enough.
  strength: { id: string; name: string; done: boolean; value: Budget; parts: { name: string; value: Budget; perSet?: Budget; soft?: number }[] }[];
  // Other sport: 1 is heavy for the legs, 0.5 moderate, 0 light or upper body. `picto` names a pictogram of its own.
  other: { kind: 'loop' | 'wandeling' | 'tocht' | 'sport'; label: string; done: boolean; legLoad: 0 | 0.5 | 1; picto?: string }[];
}

export interface MuscleWeekRow {
  muscle: MuscleGroup;
  label: string;
  done: number;
  planned: number;
  target: number;
  belowMin: boolean;
  /** A target of 0 on a target muscle. */
  off: boolean;
  segments: { kind: 'done' | 'planned'; value: number; selected: boolean }[];
  /** What counted per day, in the order of the week; `line` is the sentence of the open row. */
  days: { date: string; done: boolean; parts: { name: string; sets: number; helper: boolean }[]; line: string }[];
  /** "6 / 10", "3,5" or "". */
  numberText: string;
  ariaLabel: string;
  /** The open row: "Gedaan 6, gepland 5, doel 10." and, when it applies, "3 sets telden niet: meer dan 3 over." */
  totalsLine: string;
  softLine?: string;
}

type VerdictWord = 'Een gat' | 'Gaten' | 'Scheef' | 'In balans' | 'Nog leeg';

export interface MuscleWeekView {
  verdict: { word: VerdictWord; line: string; warn: boolean; firstMuscle?: MuscleGroup };
  next?: { id: string; dayLabel: string; name: string; line: string; missed?: boolean };
  /** The sentence in the place of the next training when there is none left to choose. */
  noNext?: string;
  strip: {
    date: string;
    dayLabel: string;
    today: boolean;
    strengthIds: string[];
    strengthNames: string[];
    /** The training a tap chooses: the first that is not done yet, else the first. */
    tapId?: string;
    state: 'done' | 'planned' | 'missed' | 'none';
    other?: { kind: string; picto?: string; legHeavy: boolean; done: boolean; line: string; /** `line` without the day in front. */ what: string };
  }[];
  /** Only in the month choice: four cells with the week number and the number of strength trainings. */
  monthWeeks?: { weekStart: string; label: string; trainings: number }[];
  groups: { key: string; title: string; note?: string; rows: MuscleWeekRow[] }[];
  others: MuscleWeekRow[];
  scale: number;
  legDays: number;
  unknownSets: number;
  /** The name of the first unknown exercise, when the week had one. */
  unknownName?: string;
  /** A line below the judgement, only in the month choice with less than four weeks. */
  monthNote?: string;
  /** In a light week the targets are lower and this line says so, so the week does not colour as a shortage. */
  lightNote?: string;
}

const inHalves = (n: number): number => Math.round(n * 2) / 2;

// A gap has to be visible in the numbers of the row: 3.9 planned sets read as 4, and are no gap under 4.
const shortOnScreen = (done: number, planned: number, minimum: number): boolean => inHalves(done) + inHalves(planned) < inHalves(minimum) - 1e-9;

/** Sets in halves, with a comma: 6.25 becomes "6,5" and 6 becomes "6". */
export function formatSets(n: number): string {
  const halves = inHalves(n);
  return String(Number.isInteger(halves) ? halves : halves.toFixed(1)).replace('.', ',');
}

const lowerLabel = (m: MuscleGroup): string => MUSCLE_LABEL[m].toLowerCase();
const DAY_LETTERS = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];
const dayLetters = (iso: string): string => DAY_LETTERS[isoWeekday(iso) - 1];
const lowerFirst = (s: string): string => (s.length > 1 && s[1] === s[1].toUpperCase() && s[1] !== s[1].toLowerCase() ? s : s.charAt(0).toLowerCase() + s.slice(1));

const listOf = (names: string[]): string => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}`);

/** With three muscles or more the line gives the number instead of the names. */
export const gapLine = (muscles: readonly MuscleGroup[], below: number = BUDGET_ADVICE.minimum, sayEnds = true): string =>
  sayEnds ? (muscles.length >= 3 ? `Eindigt onder ${formatSets(below)} sets: ${muscles.length} spieren.` : `Eindigt onder ${formatSets(below)} sets: ${listOf(muscles.map(lowerLabel))}.`) : muscles.length >= 3 ? `Onder ${formatSets(below)} sets: ${muscles.length} spieren.` : `Onder ${formatSets(below)} sets: ${listOf(muscles.map(lowerLabel))}.`;

const skewLine = (most: { muscle: MuscleGroup; value: number; target: number }, least: { muscle: MuscleGroup; value: number; target: number }): string =>
  `Meeste: ${lowerLabel(most.muscle)} ${formatSets(most.value)} van ${formatSets(most.target)}. Minste: ${lowerLabel(least.muscle)} ${formatSets(least.value)} van ${formatSets(least.target)}.`;

const balancedLine = (everyTarget: boolean, below: number = BUDGET_ADVICE.minimum): string =>
  everyTarget ? 'Elke spier haalt zijn doel.' : `Elke spier eindigt op ${formatSets(below)} sets of meer.`;

export const planLine = (skipped: readonly MuscleGroup[], below: number = BUDGET_ADVICE.minimum): string =>
  skipped.length === 0 ? `Je plan geeft elke spier ${formatSets(below)} sets of meer.` : `Je plan slaat over: ${listOf(skipped.map(lowerLabel))}.`;
export const NO_PLAN_LINE = 'Plan een krachttraining, dan zie je hier wat elke spier krijgt.';
export const NO_TARGETS_LINE = 'Je traint nu geen enkele spier op doel.';
/**
 * During the build-up the targets start at what you did in the last four weeks, and that can be nothing. This says
 * what happens instead of a sentence that reads as an error.
 */
export const rampEmptyLine = (week: number): string => `Opbouw, week ${week}. Je doelen beginnen bij wat je de laatste vier weken deed en groeien elke week.`;
export const NO_MONTH_LINE = 'Nog geen krachttrainingen in de laatste 4 weken.';

export const closeGapLine = (muscle: MuscleGroup): string => `Dicht het gat bij ${lowerLabel(muscle)}.`;
export const mostlyLine = (muscles: readonly MuscleGroup[]): string => (muscles.length === 0 ? 'Geen set voor je doelspieren.' : `Vooral ${listOf(muscles.map(lowerLabel))}.`);
export const gaveLine = (muscles: readonly MuscleGroup[]): string => (muscles.length === 0 ? 'Gaf geen set voor je doelspieren.' : `Gaf vooral ${listOf(muscles.map(lowerLabel))}.`);
const MISSED_LINE = 'Gemist. Telt niet mee.';
export const NOT_IN_PROGRAM_LINE = 'Niet in je programma.';
export const NO_NEXT_LINE = 'Geen krachttraining meer deze week.';

/** Another sport counts as a leg day when it is heavy, never as sets. */
export function otherDayLine(date: string, other: { kind: string; label: string; legLoad: 0 | 0.5 | 1 }): string {
  return `${dayLetters(date)}, ${otherDayWhat(other)}`;
}

function otherDayWhat(other: { kind: string; label: string; legLoad: 0 | 0.5 | 1 }): string {
  const label = lowerFirst(other.label);
  if (other.legLoad === 1) return `${label}. Telt als beendag, niet als sets.`;
  if (other.legLoad === 0.5) return `${label}. Telt als halve beendag, niet als sets.`;
  if (other.kind === 'sport') return `${label}. Telt niet als sets.`;
  return `${label}. Telt niet mee voor je benen.`;
}
export const legNote = (legDays: number): string | undefined => {
  if (legDays <= 0) return undefined;
  const text = `${formatSets(legDays)} ${legDays === 1 ? 'beendag' : 'beendagen'} buiten kracht`;
  return Math.floor(legDays) >= 3 ? `${text}, benen op onderhoud.` : text;
};

export const unknownLine = (sets: number, name?: string): string =>
  name ? `${sets} ${sets === 1 ? 'set' : 'sets'} van ${name} ${sets === 1 ? 'telt' : 'tellen'} niet mee: onbekende oefening.` : sets === 1 ? '1 set van een onbekende oefening telt niet mee.' : `${sets} sets van een onbekende oefening tellen niet mee.`;
export const softSetsLine = (sets: number): string => `${sets} ${sets === 1 ? 'set telde' : 'sets telden'} niet: meer dan ${HARD_SET_MAX_RIR} over.`;
export const monthShortLine = (weeks: number): string => `Over ${weeks} ${weeks === 1 ? 'week' : 'weken'}, nog geen ${MONTH_WEEKS}.`;

const dayPartsLine = (date: string, parts: readonly { name: string; sets: number; helper: boolean }[]): string =>
  `${dayLetters(date)}: ${parts.map((p) => `${p.name} ${formatSets(p.sets)}${p.helper ? ' (helper)' : ''}`).join(', ')}.`;

const emptyBudget = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
const CORE_INDEX = MUSCLE_GROUPS.indexOf('core');
const FIXED = new Set<MuscleGroup>(MUSCLE_WEEK_GROUPS.flatMap((g) => g.muscles));

// A target muscle has a target above 0, or is one of the fixed ones (then `off` at a target of 0).
const isTarget = (m: MuscleGroup, targets: Budget): boolean => targets[m] > 0 || TARGET_MUSCLES.includes(m);

// A muscle outside the fixed groups that has a target: before `core` in MUSCLE_GROUPS it belongs to Benen, after it
// to Rug.
const groupOfExtra = (m: MuscleGroup): 'rug' | 'benen' => (MUSCLE_GROUPS.indexOf(m) < CORE_INDEX ? 'benen' : 'rug');

/** From 0 to the highest number on the screen, at least 14, rounded up to an even number. */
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
  // A training before today that is not done is missed and does not count as planned.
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
  // Only in the choice Volgende the number on the right counts what is planned.
  numbersPlanned: boolean;
  // The number done and the unit for budgetLine; the month divides by the number of weeks.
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
  // belowMin comes only from budgetLine; the month calculates per average week.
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
  // Neighbouring parts of the same kind that are not chosen become one part.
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
    belowMin: !off && line.belowMin && shortOnScreen(done, planned, Math.min(BUDGET_ADVICE.minimum, target / week) * week),
    off,
    segments,
    days: [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    numberText,
    ariaLabel,
    totalsLine,
    ...(soft > 0 ? { softLine: softSetsLine(soft) } : {}),
  };
}

// Groups and the rest from the rows; a helper muscle with a target goes to its own group.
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

// All target rows in the order of the sheet.
const targetRowsOf = (groups: ReturnType<typeof assemble>['groups']): MuscleWeekRow[] => groups.flatMap((g) => g.rows).filter((r) => !r.off);

// `below` is the minimum under which a gap begins (4 per week).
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

/**
 * `fresh`: there has never been a strength log. `lightFactor`: in a light week the targets go down by the same factor
 * as the sets in Forge. `lightRestart`: that week is an easy restart after a break, with a line of its own.
 */
export function weekPerMuscle(args: { today: string; weekStart: string; days: readonly WeekDayIn[]; targets: Budget; selectedId?: string; unknownSets?: number; unknownName?: string; fresh?: boolean; lightFactor?: number; lightRestart?: boolean; rampWeek?: number }): MuscleWeekView {
  const { today, weekStart } = args;
  const trainings = placeTrainings(args.days, today);
  const next = weekStart > mondayOfWeek(today);
  const upcoming = trainings.filter(countsPlanned);
  const chosen = trainings.find((t) => t.id === args.selectedId) ?? upcoming[0];

  // Leg days outside strength are the sum of legLoad; legsForRunLoad gets the rounded number.
  const others = args.days.flatMap((d) => d.other.map((o) => ({ ...o, date: d.date })));
  const legDays = others.reduce((n, o) => n + o.legLoad, 0);
  const light = args.lightFactor !== undefined && args.lightFactor > 0 && args.lightFactor < 1 ? args.lightFactor : undefined;
  const baseTargets = light ? (Object.fromEntries(Object.entries(args.targets).map(([m, v]) => [m, v * light])) as Budget) : args.targets;
  const targets = legsForRunLoad(baseTargets, Math.floor(legDays + 1e-9));

  const rows = new Map<MuscleGroup, MuscleWeekRow>();
  for (const m of MUSCLE_GROUPS) rows.set(m, buildRow({ muscle: m, trainings, selectedId: chosen?.id, targets, numbersPlanned: next }));
  // In a light week the minimum goes down too: half the sets is then no gap.
  if (light) {
    for (const r of rows.values()) {
      if (!r.belowMin) continue;
      const minimum = Math.min(BUDGET_ADVICE.minimum, r.target / light) * light;
      r.belowMin = r.done + r.planned < minimum - 1e-9 && shortOnScreen(r.done, r.planned, minimum);
    }
  }
  const note = legNote(legDays);
  const { groups, others: rest } = assemble(rows, targets, note ? { benen: note } : {});
  // A group that no exercise touches, done or planned, is not a gap but not in your programme, so it gets no amber.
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
    // A new user with a plan and no log yet gets a judgement on what the plan gives. Whoever has logs but did nothing
    // yet this week gets the ordinary judgement on done plus planned, so never "Gaten" only because nothing is done
    // yet.
    const below = targetRows.filter((r) => r.belowMin);
    const skipped = below.filter((r) => r.planned === 0).map((r) => r.muscle);
    // A muscle with a set or two is short, not skipped.
    const line = skipped.length === 0 && below.length > 0 ? gapLine(below.map((r) => r.muscle)) : planLine(skipped);
    const first = skipped[0] ?? below[0]?.muscle;
    verdict = { word: 'Nog leeg', line, warn: false, ...(first ? { firstMuscle: first } : {}) };
  } else {
    verdict = judge(targetRows, BUDGET_ADVICE.minimum);
  }
  const empty = !doneAny && !planAny;

  let nextTraining: MuscleWeekView['next'];
  let noNext: string | undefined;
  if (chosen) {
    const value = chosen.value;
    const main = targetRows.filter((r) => value[r.muscle] > 0).sort((a, b) => value[b.muscle] - value[a.muscle]).slice(0, 2).map((r) => r.muscle);
    let line: string;
    if (chosen.missed) line = MISSED_LINE;
    else if (chosen.done) line = gaveLine(main);
    else {
      // Only a gap that this training closes: the muscle already had sets without it, stood below the minimum and now
      // gets above it.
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
        ? { other: { kind: otherOnDay.kind, ...(otherOnDay.picto ? { picto: otherOnDay.picto } : {}), legHeavy: otherOnDay.legLoad > 0, done: otherOnDay.done, line: otherDayLine(date, otherOnDay), what: otherDayWhat(otherOnDay) } }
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

// ISO week number: the Thursday decides the year.
function weekNumberOf(mondayIso: string): number {
  const thursday = addDays(mondayIso, 3);
  const [year] = thursday.split('-').map(Number);
  const jan1 = `${year}-01-01`;
  const first = addDays(jan1, 1 - isoWeekday(jan1) + (isoWeekday(jan1) > 4 ? 7 : 0));
  const diff = Math.round((Date.parse(`${thursday}T00:00:00Z`) - Date.parse(`${addDays(first, 3)}T00:00:00Z`)) / 86_400_000);
  return 1 + Math.floor(diff / 7);
}

/**
 * The choice of 4 weeks: the sum of the last four full weeks against four times the weekly target. A light week
 * counts for half the target. With less than four weeks of logs the target is for as many weeks as there are, and
 * `monthNote` says so.
 */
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

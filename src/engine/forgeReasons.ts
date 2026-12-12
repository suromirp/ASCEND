// ASCEND: wat de gebruiker leest bij een wijziging door Forge slim (docs/ontwerp/Forge slim ontwerp 2026-12-02.md, 14.4
// en F6). Eén plek voor de zinnen: de engine geeft een redencode en de getallen, hier komt de tekst. Eén zin per
// wijziging: wat verandert met het getal, dubbele punt, de spier met gedaan tegen doel. Geen uitleg van de regel.
// Hoogstens 3 zinnen; de rest achter "Nog N wijzigingen".
// Puur: geen React, geen opslag. Nog nergens getoond (stap 4 is alleen de rekenkern).

import type { MuscleGroup } from '../models/exercise';
import type { ExercisePrescription } from '../models/training';
import { cleanExerciseName } from './exerciseMatch';
import { prescribedSets } from './forgeTimeCap';
import { TARGET_MUSCLES, sessionValue, slotValue, type Budget, type FillResult, type TrimResult } from './muscleBudget';

export type ReasonCode = 'overschot' | 'volst' | 'meeste' | 'tekort' | 'onder_minimum' | 'ruil' | 'rand_gebroken' | 'grens_niet_haalbaar';

// Eén wijziging zoals de zin hem nodig heeft. `done` en `target` zijn harde sets in de week.
export type ForgeChange =
  // Set eraf. Zonder spier: de oefening raakt geen doelspier.
  | { code: 'overschot' | 'volst' | 'meeste'; exercise: string; from: number; to: number; muscle?: MuscleGroup }
  // Set erbij op een bestaande oefening, of een nieuwe oefening (from 0), eventueel met de dag.
  | { code: 'tekort' | 'onder_minimum'; exercise: string; from: number; to: number; muscle: MuscleGroup; done: number; target: number; day?: string }
  // Ruil (V5): sets van `exercise` gaan naar `to`, betaald door een spier boven doel.
  | { code: 'ruil'; exercise: string; sets: number; toExercise: string; paidMuscle?: MuscleGroup; muscle: MuscleGroup; done: number; target: number }
  // Rand gebroken (I6, trede 2): de spier komt onder zijn minimum.
  | { code: 'rand_gebroken'; minutes?: number; muscle: MuscleGroup; done: number; target: number }
  // Trede 3: korter dan zoveel sets kan niet.
  | { code: 'grens_niet_haalbaar'; sets: number };

// De spier zoals je hem zegt, enkelvoud waar dat kan. `many`: werkwoord in het meervoud.
const SPOKEN: Record<MuscleGroup, { name: string; many?: true }> = {
  quadriceps: { name: 'bovenbeen' },
  hamstrings: { name: 'hamstrings', many: true },
  glutes: { name: 'bil' },
  calves: { name: 'kuit' },
  tibialis: { name: 'scheen' },
  hip_abductors: { name: 'heup' },
  hip_adductors: { name: 'binnenkant dij' },
  lower_back: { name: 'onderrug' },
  core: { name: 'romp' },
  chest: { name: 'borst' },
  lats: { name: 'brede rugspier' },
  upper_back: { name: 'rug' },
  front_delts: { name: 'voorkant schouder' },
  side_delts: { name: 'schouder' },
  rear_delts: { name: 'achterkant schouder' },
  biceps: { name: 'biceps' },
  triceps: { name: 'triceps' },
  forearms: { name: 'onderarm' },
  traps: { name: 'nek' },
};

export const spokenMuscle = (m: MuscleGroup): string => SPOKEN[m].name;
export const verb = (m: MuscleGroup, one: string, many: string): string => (SPOKEN[m].many ? many : one);

// Een getal zoals in de app: hele sets zonder komma, anders één decimaal met een komma (2,5).
export function setsText(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : String(r).replace('.', ',');
}

// Midden in een zin met een kleine letter, behalve een afkorting ("EZ-bar curl" blijft).
function inSentence(name: string): string {
  const clean = cleanExerciseName(name);
  if (clean.length > 1 && clean[1] === clean[1].toUpperCase() && clean[1] !== clean[1].toLowerCase()) return clean;
  return clean.charAt(0).toLowerCase() + clean.slice(1);
}
const atStart = (name: string): string => {
  const clean = cleanExerciseName(name);
  return clean.charAt(0).toUpperCase() + clean.slice(1);
};
const setWord = (n: number): string => (n === 1 ? 'set' : 'sets');
const countWord = (n: number): string => (n === 1 ? 'Eén' : setsText(n));
const state = (m: MuscleGroup, done: number, target: number): string => (done <= 1e-9 ? `${verb(m, 'krijgt', 'krijgen')} nu niets` : `${verb(m, 'zit', 'zitten')} op ${setsText(done)} van ${setsText(target)}`);

// De zin voor één wijziging (14.4).
export function reasonSentence(c: ForgeChange): string {
  switch (c.code) {
    case 'overschot':
      return c.muscle
        ? `${atStart(c.exercise)} van ${c.from} naar ${c.to} ${setWord(c.to)}: je ${spokenMuscle(c.muscle)} ${verb(c.muscle, 'zit', 'zitten')} deze week boven doel.`
        : `${atStart(c.exercise)} van ${c.from} naar ${c.to} ${setWord(c.to)}: telt voor geen spier met een doel.`;
    case 'volst':
      return c.muscle
        ? `${atStart(c.exercise)} van ${c.from} naar ${c.to} ${setWord(c.to)}: je ${spokenMuscle(c.muscle)} ${verb(c.muscle, 'houdt', 'houden')} het meeste over.`
        : `${atStart(c.exercise)} van ${c.from} naar ${c.to} ${setWord(c.to)}: telt voor geen spier met een doel.`;
    case 'meeste':
      return c.muscle
        ? `${atStart(c.exercise)} van ${c.from} naar ${c.to} ${setWord(c.to)}: je ${spokenMuscle(c.muscle)} ${verb(c.muscle, 'krijgt', 'krijgen')} deze week al het meest.`
        : `${atStart(c.exercise)} van ${c.from} naar ${c.to} ${setWord(c.to)}: telt voor geen spier met een doel.`;
    case 'tekort':
    case 'onder_minimum':
      if (c.from === 0) return `${atStart(c.exercise)} erbij${c.day ? ` op ${c.day}` : ''}, ${c.to} ${setWord(c.to)}: je ${spokenMuscle(c.muscle)} ${state(c.muscle, c.done, c.target)}.`;
      return `${atStart(c.exercise)} van ${c.from} naar ${c.to} ${setWord(c.to)}: je ${spokenMuscle(c.muscle)} ${state(c.muscle, c.done, c.target)}.`;
    case 'ruil': {
      const paid = c.paidMuscle ? `${spokenMuscle(c.paidMuscle)} boven doel, ` : '';
      return `${countWord(c.sets)} ${setWord(c.sets)} ${inSentence(c.exercise)} ${c.sets === 1 ? 'wordt' : 'worden'} ${inSentence(c.toExercise)}: ${paid}${spokenMuscle(c.muscle)} op ${setsText(c.done)} van ${setsText(c.target)}.`;
    }
    case 'rand_gebroken':
      return `${c.minutes !== undefined ? `Ingekort tot ${c.minutes} minuten` : 'Ingekort'}: je ${spokenMuscle(c.muscle)} ${verb(c.muscle, 'komt', 'komen')} deze week op ${setsText(c.done)} van ${setsText(c.target)}.`;
    case 'grens_niet_haalbaar':
      return `Korter dan ${c.sets} sets kan niet: elke hoofdoefening houdt 2 sets.`;
  }
}

// Hoe groot een wijziging is, voor de keuze van de 3 zinnen: wat de grens raakt eerst, dan het aantal sets.
function weightOfChange(c: ForgeChange): number {
  switch (c.code) {
    case 'grens_niet_haalbaar':
      return 1000;
    case 'rand_gebroken':
      return 500 + Math.max(0, c.target - c.done);
    case 'ruil':
      return c.sets;
    default:
      return Math.abs(c.to - c.from);
  }
}

export const REASON_LIMIT = 3;

// Hoogstens 3 zinnen (de grootste, gelijk in de volgorde van binnenkomst) en de rest als "Nog N wijzigingen".
// De zinnen staan in de volgorde van binnenkomst, zodat ze de training volgen.
export function reasonLines(changes: readonly ForgeChange[]): { lines: string[]; more?: string } {
  const ranked = changes.map((c, i) => ({ c, i, w: weightOfChange(c) })).sort((a, b) => b.w - a.w || a.i - b.i);
  const shown = ranked.slice(0, REASON_LIMIT).sort((a, b) => a.i - b.i);
  const rest = changes.length - shown.length;
  return { lines: shown.map((x) => reasonSentence(x.c)), ...(rest > 0 ? { more: `Nog ${rest} ${rest === 1 ? 'wijziging' : 'wijzigingen'}` } : {}) };
}

const add = (a: Budget, b: Budget): Budget => Object.fromEntries(Object.keys(a).map((m) => [m, a[m as MuscleGroup] + b[m as MuscleGroup]])) as Budget;

// De doelspier die een oefening als hoofdspier raakt (gewicht 1); bij meer dan één de volste in de week.
function mainMuscle(slot: ExercisePrescription, week: Budget, targets: Budget): MuscleGroup | undefined {
  const one = slotValue({ ...slot, sets: 1, setTargets: undefined });
  const mains = TARGET_MUSCLES.filter((m) => targets[m] > 0 && one[m] >= 1 - 1e-9);
  return mains.sort((a, b) => week[b] / targets[b] - week[a] / targets[a])[0];
}

// Van inkorten (trimByBudget) naar zinnen. Per oefening één wijziging met de reden van zijn eerste set; per spier die
// de rand brak (trede 2) één zin, en bij trede 3 de zin over de grens. `minutes`: de grens in minuten, als bekend.
export function changesFromTrim(args: { before: readonly ExercisePrescription[]; result: TrimResult; targets: Budget; weekSoFar: Budget; maxSets: number; minutes?: number }): ForgeChange[] {
  const { before, result } = args;
  const out: ForgeChange[] = [];
  const firstStep = new Map<string, TrimResult['steps'][number]>();
  for (const s of result.steps) if (!firstStep.has(s.id)) firstStep.set(s.id, s);
  for (const r of result.removed) {
    const slot = before.find((s) => s.id === r.id);
    const step = firstStep.get(r.id);
    if (!slot) continue;
    const from = prescribedSets(slot);
    // Een gebroken rand noemt de spier in zijn eigen zin; de oefening zelf leest als "houdt het meeste over".
    const code = step?.reason === 'overschot' ? 'overschot' : step?.reason === 'meeste' ? 'meeste' : 'volst';
    out.push({ code, exercise: slot.exerciseName, from, to: from - r.sets, ...(step?.muscle ? { muscle: step.muscle } : {}) });
  }
  const after = add(args.weekSoFar, sessionValue(result.slots));
  for (const m of result.broken) out.push({ code: 'rand_gebroken', muscle: m, done: after[m], target: Math.min(4, args.targets[m]), ...(args.minutes !== undefined ? { minutes: args.minutes } : {}) });
  if (result.over > 0) out.push({ code: 'grens_niet_haalbaar', sets: args.maxSets });
  return out;
}

// Van aanvullen (fillByBudget) naar zinnen. Per oefening één wijziging; `done` is wat de spier had voor het aanvullen.
// Een ruil wordt per betalende oefening één zin. `day`: de dag van de training ("dinsdag"), voor een nieuwe oefening.
export function changesFromFill(args: { before: readonly ExercisePrescription[]; result: FillResult; targets: Budget; weekSoFar: Budget; day?: string }): ForgeChange[] {
  const { before, result, targets } = args;
  const week = add(args.weekSoFar, sessionValue([...before]));
  const out: ForgeChange[] = [];
  const seen = new Set<string>();
  for (const step of result.steps) {
    const slot = result.slots.find((s) => s.id === step.id) ?? before.find((s) => s.id === step.id);
    if (!slot) continue;
    if (step.reason === 'ruil' && step.paidBy && step.paidBy.length > 0) {
      const counts = new Map<string, number>();
      for (const id of step.paidBy) counts.set(id, (counts.get(id) ?? 0) + 1);
      for (const [id, sets] of counts) {
        const payer = before.find((s) => s.id === id);
        if (!payer) continue;
        const paidMuscle = mainMuscle(payer, week, targets);
        out.push({ code: 'ruil', exercise: payer.exerciseName, sets, toExercise: slot.exerciseName, muscle: step.muscle, done: week[step.muscle], target: targets[step.muscle], ...(paidMuscle ? { paidMuscle } : {}) });
      }
      continue;
    }
    if (seen.has(step.id)) continue;
    seen.add(step.id);
    const was = before.find((s) => s.id === step.id);
    const from = was ? prescribedSets(was) : 0;
    const added = result.added.find((a) => a.id === step.id)?.sets ?? step.sets;
    const code = step.reason === 'onder_minimum' ? 'onder_minimum' : 'tekort';
    out.push({ code, exercise: slot.exerciseName, from, to: from + added, muscle: step.muscle, done: week[step.muscle], target: targets[step.muscle], ...(from === 0 && args.day ? { day: args.day } : {}) });
  }
  return out;
}

// F6: wat Forge erbij zegt over de rest van de week bij een focus, één regel per gevolg. `legsAllowed`: de fase laat
// focus benen toe (basis of opbouw, focusAdvice.ts#focusAllowed). `sports`: andere sport die meetelt deze periode.
// Uitleg waar het ontwerp open is: F6 noemt alleen focus benen; bil is ook een zware beenfocus en krijgt dezelfde
// regels. Kuit, rug, borst, schouders en armen: lopen blijft zoals het is.
export type FocusGroupId = 'rug' | 'borst' | 'schouders' | 'armen' | 'benen' | 'bil' | 'kuit';
export function focusNoteLines(args: { group: FocusGroupId; legsAllowed?: boolean; sports?: readonly ('swimming' | 'padel' | 'cycling' | 'football' | string)[] }): string[] {
  const { group } = args;
  if (group === 'benen' || group === 'bil') {
    if (args.legsAllowed === false) return ['Focus op benen past niet in deze fase: kies hem in basis of opbouw.'];
    return [
      'Harde loop minstens 48 uur na de beendag, 72 uur na een nieuwe oefening.',
      'Lange loop niet op de dag na de beendag.',
      'Hoogstens één intervaltraining per week zolang deze focus loopt.',
    ];
  }
  const lines = ['Je lopen blijft zoals het is.'];
  const shoulderSport = (args.sports ?? []).find((s) => s === 'swimming' || s === 'padel');
  if ((group === 'armen' || group === 'schouders') && shoulderSport) lines.push(`Naast ${shoulderSport === 'swimming' ? 'zwemmen' : 'padel'} krijgen je schouders veel: bij pijn een set minder.`);
  return lines;
}

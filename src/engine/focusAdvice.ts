// ASCEND: het focusblok van Forge slim (docs/ontwerp/Forge slim ontwerp 2026-12-02.md, paragraaf 4: F1, F5 en F6).
// Een focus loopt 6 tot 8 weken (advies 8). Aan het eind een voorstel voor een nieuwe focus. Dit bestand rekent en
// stelt voor; het plant nooit zelf en schrijft niets op (A3: focus is altijd een voorstel met Akkoord). Wat er na
// Akkoord gebeurt (een nieuwe forgePlan-focus) is aan de aanroeper.
// Puur: geen React, geen opslag. Nog nergens getoond.

import type { MuscleGroup } from '../models/exercise';
import { PHASE_TAPER } from '../models/program';
import { addDays } from '../utils/dates';
import { focusNoteLines, setsText, spokenMuscle, type FocusGroupId } from './forgeReasons';
import type { Budget } from './muscleBudget';
import { PHASE_BERG, PHASE_EXPEDITIE } from './programLayout';

export type { FocusGroupId } from './forgeReasons';

// F1: één focus tegelijk, uit deze groepen, in deze volgorde (ook de laatste gelijkspelbreker).
export const FOCUS_GROUPS: Readonly<Record<FocusGroupId, readonly MuscleGroup[]>> = {
  rug: ['lats', 'upper_back', 'rear_delts'],
  borst: ['chest'],
  schouders: ['side_delts', 'rear_delts'],
  armen: ['biceps', 'triceps'],
  benen: ['quadriceps', 'hamstrings', 'glutes'],
  bil: ['glutes'],
  kuit: ['calves'],
};
export const FOCUS_ORDER: readonly FocusGroupId[] = ['rug', 'borst', 'schouders', 'armen', 'benen', 'bil', 'kuit'];
export const FOCUS_LABEL: Record<FocusGroupId, string> = { rug: 'Rug', borst: 'Borst', schouders: 'Schouders', armen: 'Armen', benen: 'Benen', bil: 'Bil', kuit: 'Kuit' };

// F5: looptijd 6 tot 8 weken, advies 8 (gelijk aan het blok).
export const FOCUS_WEEKS = { min: 6, max: 8, advice: 8 } as const;
export const focusWeeks = (weeks: number | undefined): number =>
  Math.min(FOCUS_WEEKS.max, Math.max(FOCUS_WEEKS.min, Math.round(Number.isFinite(weeks) ? (weeks as number) : FOCUS_WEEKS.advice)));

// Een opgeslagen focus (forgePlan[strategyId].focus).
export interface StoredFocus {
  muscles: readonly MuscleGroup[];
  from: string;
}

// De groep van een opgeslagen focus: precies dezelfde spieren, anders geen groep (een eigen keuze).
export function groupOfFocus(muscles: readonly MuscleGroup[]): FocusGroupId | undefined {
  const set = new Set(muscles);
  return FOCUS_ORDER.find((g) => FOCUS_GROUPS[g].length === set.size && FOCUS_GROUPS[g].every((m) => set.has(m)));
}

// F6 en G8, G10: focus benen (en bil, zie forgeReasons.ts) niet in Bergcapaciteit, Expeditieklaar of de afbouw.
// Uitleg waar het ontwerp open is: zonder fase, en in onderhoud of een golf zonder doel, mag het wel.
const NO_LEG_FOCUS = new Set<string>([PHASE_BERG, PHASE_EXPEDITIE, PHASE_TAPER]);
export function focusAllowed(group: FocusGroupId, phaseId?: string): boolean {
  if (group !== 'benen' && group !== 'bil') return true;
  return !phaseId || !NO_LEG_FOCUS.has(phaseId);
}

export type FocusState = 'geen' | 'loopt' | 'bijna_klaar' | 'klaar';
export interface FocusBlock {
  state: FocusState;
  group?: FocusGroupId;
  // Week van het blok (1 is de eerste), 0 zonder focus of voor het begin.
  week: number;
  weeks: number;
  // De eerste dag na het blok.
  endsOn?: string;
}

// Waar een focusblok staat op `date`. De laatste week is bijna klaar: dan komt het voorstel, zodat je kunt kiezen
// voor het blok afloopt.
export function focusBlock(args: { focus: StoredFocus | undefined; date: string; weeks?: number }): FocusBlock {
  const weeks = focusWeeks(args.weeks);
  const f = args.focus;
  if (!f || f.muscles.length === 0) return { state: 'geen', week: 0, weeks };
  const group = groupOfFocus(f.muscles);
  const endsOn = addDays(f.from, weeks * 7);
  const base = { weeks, endsOn, ...(group ? { group } : {}) };
  if (args.date < f.from) return { state: 'geen', week: 0, ...base };
  if (args.date >= endsOn) return { state: 'klaar', week: weeks, ...base };
  const days = Math.round((Date.parse(`${args.date}T00:00:00Z`) - Date.parse(`${f.from}T00:00:00Z`)) / 86_400_000);
  const week = Math.floor(days / 7) + 1;
  return { state: week >= weeks ? 'bijna_klaar' : 'loopt', week, ...base };
}

export interface FocusProposal {
  // Alleen een voorstel: pas Akkoord maakt er een focus van.
  kind: 'voorstel';
  group: FocusGroupId;
  muscles: MuscleGroup[];
  from: string;
  weeks: number;
  // De zin bij het voorstel, en wat Forge erbij zegt over de rest van de week (F6).
  line: string;
  notes: string[];
  // De volledige rangorde, voor wie een andere wil kiezen.
  ranking: FocusGroupId[];
}

// F5: aan het eind van een blok een voorstel voor een nieuwe focus. Rangorde:
// 1. de groep die het langst geen focus had (nooit gehad eerst);
// 2. dan wat het verst onder zijn getal zit (de spier van de groep met de laagste vulgraad, `value` tegen `targets`);
// 3. dan de volgorde van F1.
// De huidige groep doet niet mee (een nieuwe focus brengt variatie), en benen of bil niet in een fase die dat niet
// toelaat. `value`: wat elke spier gemiddeld per week kreeg (bijvoorbeeld muscleBudget.ts#currentLevel). `targets`:
// het eigen getal zonder focus. Alleen bij bijna klaar of klaar; anders undefined.
export function nextFocusProposal(args: {
  current: StoredFocus | undefined;
  past?: readonly StoredFocus[];
  value: Budget;
  targets: Budget;
  date: string;
  weeks?: number;
  phaseId?: string;
  sports?: readonly string[];
}): FocusProposal | undefined {
  const block = focusBlock({ focus: args.current, date: args.date, weeks: args.weeks });
  if (block.state !== 'bijna_klaar' && block.state !== 'klaar') return undefined;
  const lastFocus = new Map<FocusGroupId, string>();
  for (const f of [...(args.past ?? []), ...(args.current ? [args.current] : [])]) {
    const g = groupOfFocus(f.muscles);
    if (g && (lastFocus.get(g) ?? '') < f.from) lastFocus.set(g, f.from);
  }
  const fill = (m: MuscleGroup) => (args.targets[m] > 0 ? args.value[m] / args.targets[m] : Infinity);
  const lowest = (g: FocusGroupId) => [...FOCUS_GROUPS[g]].sort((a, b) => fill(a) - fill(b))[0];
  const ranking = FOCUS_ORDER
    .filter((g) => g !== block.group && focusAllowed(g, args.phaseId) && FOCUS_GROUPS[g].some((m) => args.targets[m] > 0))
    .map((g, i) => ({ g, i, last: lastFocus.get(g) ?? '', fill: fill(lowest(g)) }))
    .sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : 0) || a.fill - b.fill || a.i - b.i)
    .map((x) => x.g);
  const group = ranking[0];
  if (!group) return undefined;
  const weeks = focusWeeks(args.weeks);
  const from = block.state === 'klaar' ? args.date : block.endsOn!;
  const m = lowest(group);
  const line = `Voorstel: focus ${FOCUS_LABEL[group].toLowerCase()}, ${weeks} weken: ${spokenMuscle(m)} op ${setsText(args.value[m])} van ${setsText(args.targets[m])} sets per week.`;
  return {
    kind: 'voorstel',
    group,
    muscles: [...FOCUS_GROUPS[group]],
    from,
    weeks,
    line,
    notes: focusWeekNotes({ group, phaseId: args.phaseId, sports: args.sports }),
    ranking,
  };
}

// F6 voor een groep in een fase: de regels uit forgeReasons.ts.
export function focusWeekNotes(args: { group: FocusGroupId; phaseId?: string; sports?: readonly string[] }): string[] {
  return focusNoteLines({ group: args.group, legsAllowed: focusAllowed(args.group, args.phaseId), ...(args.sports ? { sports: args.sports } : {}) });
}

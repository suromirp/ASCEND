// ASCEND: de opbouw van een nieuw Krachtblok (I-385, besluit docs/beslissingen/2026-12-12-opbouw-krachtblok.md).
// Het blok wordt bij Akkoord vastgelegd met het volle volume; zonder opbouw is week 1 meteen de eindstand. Met opbouw
// begint week 1 bij je echte volume (de mediaan van de laatste vier weken met logs, muscleBudget.ts#currentLevel) en
// stijgt het doel per spier per week hooguit het ingestelde percentage of 1 set, gerekend op wat je de week ervoor echt
// deed. Het minimum van 4 per spier geldt tijdens de opbouw niet. De opbouw hoort bij het Akkoord op het blok
// (`forgePlan[blok].ramp`); "Deze week volle volume" markeert één week (`rampFull`).
//
// Twee lezers, één rekenregel (`rampWeek`):
// - het doel per spier (muscleWeekTargets.ts, via forgeSlim.ts#weekAimTargets): Forge slim en Week per spier;
// - Forge bij Vast en Slim: per oefening het deel van de werksets (`rampSlotFactor`), langs dezelfde weg als de lichte
//   week (lightWeek.ts#lightRows, zonder reserve erbij).
// I-430 (besluit 2026-12-14-opbouw-per-training.md): de opbouw begrenst ook per training. Een training groeit per week
// hooguit 2 sets of het ingestelde percentage op wat je de laatste keer in die training deed (`rampTrainingCap`); de
// strengste van die grens en die per spier wint (`rampSlots`). Alleen voor een opbouw met `perTraining`.
// I-430 stap 2 (besluit 2026-12-14-opbouw-voorstellen.md): een lopend blok kan met Akkoord alsnog een opbouw krijgen
// (rij `start` in `rampRows`) of vastgezet worden (rij `vast`): dan groeit het doel niet verder dan de week van
// vastzetten en krijgt elke training hooguit het vastgezette aantal sets. `rampEntryOf` en `activeRampRow` zijn de
// enige lezers van die rijen; rampOn rekent ermee, dus Forge en Week per spier zien hetzelfde.
// Puur: geen React, geen opslag, geen klok.

import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription, SessionLog } from '../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../utils/dates';
import { currentLevel, slotValue, workSetsOfLog, type Budget } from './muscleBudget';
import { muscleVolumeByWeek, type WeekVolume } from './muscleVolume';
import { lightSlot, lightWeekOn } from './lightWeek';
import { prescribedSets, setsOf, withoutLastSet } from './prescribedSets';
import { resolveStrengthSettings, type ForgePlanEntry, type RampEntry, type RampRow, type RampRowKind, type StrengthSettings } from './strengthSettings';

const EPS = 1e-9;
// Langer dan een jaar rekent de opbouw niet door; dan is hij allang klaar of het blok voorbij.
const MAX_WEEKS = 52;

const mapBudget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const musclesOf = (entry: RampEntry): MuscleGroup[] => MUSCLE_GROUPS.filter((m) => (entry.full[m] ?? 0) > 0);

// Eén week verder: hooguit `step` (0,1 tot 0,2) of 1 set erbij, naar beneden afgerond op hele sets, zodat de stap nooit
// groter is dan gevraagd (5,4 plus 20 procent is 6, geen 7).
export function rampGrow(level: number, step: number): number {
  const now = Math.max(0, level);
  return Math.floor(now + Math.max(1, now * step) + EPS);
}

// De opbouw bij Akkoord: vanaf de maandag van vandaag, je echte volume en het volle volume van de trainingen van het blok
// (`full`, muscleBudget.ts#weekValue). Zit elke spier al op of boven het volle volume, dan is er geen opbouw.
// `trainingStart` (I-430): de mediaan van de werksets per krachttraining (muscleBudget.ts#currentTrainingSets); de
// opbouw die hier ontstaat begrenst dan ook per training.
export function rampEntryFor(args: { weeks: readonly WeekVolume[]; today: string; full: Budget; at: string; trainingStart?: number }): RampEntry | undefined {
  const level = currentLevel(args.weeks, args.today);
  const muscles = MUSCLE_GROUPS.filter((m) => args.full[m] > EPS);
  if (muscles.length === 0 || muscles.every((m) => level[m] >= args.full[m] - EPS)) return undefined;
  const start: Partial<Record<MuscleGroup, number>> = {};
  const full: Partial<Record<MuscleGroup, number>> = {};
  for (const m of muscles) {
    start[m] = round2(level[m]);
    full[m] = round2(args.full[m]);
  }
  const per = args.trainingStart !== undefined && args.trainingStart > 0 ? { start: round2(args.trainingStart) } : {};
  return { from: mondayOfWeek(args.today), start, full, at: args.at, perTraining: per };
}

// Een training groeit per week hooguit 2 sets of het ingestelde percentage, wat het meest is, naar beneden afgerond
// op hele sets (zoals `rampGrow`, met 2 in plaats van 1 als ondergrens).
export const TRAINING_STEP_SETS = 2;
export function trainingGrow(level: number, step: number): number {
  const now = Math.max(0, level);
  return Math.floor(now + Math.max(TRAINING_STEP_SETS, now * step) + EPS);
}

// De grens in sets voor één training in de week van `date`, of undefined (geen grens). Week 1: de mediaan van je
// laatste vier weken met logs (`perTraining.start`) plus de stap. Daarna: wat je de laatste keer in déze training deed
// (een log van dit sjabloon vanaf de start van de opbouw), anders weer de start. Zonder basis geen grens.
export function rampTrainingCap(args: { entry: RampEntry; week: number; templateId?: string; logs: readonly SessionLog[]; date: string; step: number }): number | undefined {
  const per = args.entry.perTraining;
  if (!per) return undefined;
  let base = per.start;
  if (args.week > 1 && args.templateId) {
    const last = args.logs
      .filter((l) => l.type === 'strength' && l.templateId === args.templateId && l.completedDate >= args.entry.from && l.completedDate < args.date && workSetsOfLog(l) > 0)
      .sort((a, b) => a.completedAt.localeCompare(b.completedAt))
      .at(-1);
    if (last) base = workSetsOfLog(last);
  }
  return base === undefined ? undefined : trainingGrow(base, args.step);
}

export interface RampWeek {
  // Week 1 is de week van `from`.
  week: number;
  // Het doel per spier deze week, alleen voor de spieren van het blok; de andere staan op 0 en tellen niet (`ratio` 1).
  targets: Budget;
  // Deze week gedeeld door het volle volume, hoogstens 1. Een spier buiten het blok: 1.
  ratio: Budget;
  // I-430: hooguit zoveel werksets in deze training, alleen uit `rampOn` met een `templateId` en een opbouw met
  // `perTraining`. Zonder: geen grens per training.
  cap?: number;
}

// Het doel per spier in de week van `date`. Week 1: het echte volume (hoogstens het volle). Elke week daarna: een stap
// op wat je de week ervoor echt deed, nooit lager dan de week ervoor en nooit boven het volle volume. Een week zonder
// krachtlog houdt het doel. Klaar (elke spier op het volle volume) of voor het begin: undefined.
export function rampWeek(args: { entry: RampEntry; weeks: readonly WeekVolume[]; date: string; step: number }): RampWeek | undefined {
  const { entry, step } = args;
  const monday = mondayOfWeek(args.date);
  if (monday < entry.from) return undefined;
  const muscles = musclesOf(entry);
  if (muscles.length === 0) return undefined;
  const byWeek = new Map(args.weeks.map((w) => [w.weekStart, w]));
  const full = (m: MuscleGroup) => entry.full[m] ?? 0;
  let target = new Map(muscles.map((m) => [m, Math.min(full(m), Math.max(0, entry.start[m] ?? 0))]));
  let week = 1;
  for (let at = entry.from; at < monday; at = addDays(at, 7)) {
    if (week >= MAX_WEEKS) return undefined;
    const done = byWeek.get(at);
    if (done) {
      const prev = target;
      target = new Map(muscles.map((m) => [m, Math.min(full(m), Math.max(prev.get(m) ?? 0, rampGrow(done.sets[m] ?? 0, step)))]));
    }
    week++;
  }
  if (muscles.every((m) => (target.get(m) ?? 0) >= full(m) - EPS)) return undefined;
  return {
    week,
    targets: mapBudget((m) => target.get(m) ?? 0),
    ratio: mapBudget((m) => (target.has(m) ? Math.min(1, (target.get(m) ?? 0) / full(m)) : 1)),
  };
}

// Voor het overzicht van de wizard: welk deel van het volle volume week 1 is, en na hoeveel weken je er bent als je
// elke week doet wat er staat.
// `trainingSets` (I-430): de volle sets per training van het blok; met `perTraining.start` rekent het aantal weken ook
// met de grens per training, de strengste van de twee.
export function rampPreview(entry: RampEntry, step: number, trainingSets: readonly number[] = []): { share: number; weeks: number } {
  const muscles = musclesOf(entry);
  const full = muscles.reduce((n, m) => n + (entry.full[m] ?? 0), 0);
  let level = new Map(muscles.map((m) => [m, Math.min(entry.full[m] ?? 0, entry.start[m] ?? 0)]));
  const share = full > 0 ? [...level.values()].reduce((a, b) => a + b, 0) / full : 1;
  let weeks = 0;
  while (weeks < MAX_WEEKS && muscles.some((m) => (level.get(m) ?? 0) < (entry.full[m] ?? 0) - EPS)) {
    level = new Map(muscles.map((m) => [m, Math.min(entry.full[m] ?? 0, rampGrow(level.get(m) ?? 0, step))]));
    weeks++;
  }
  const start = entry.perTraining?.start;
  const biggest = Math.max(0, ...trainingSets);
  if (start !== undefined && biggest > 0) {
    let n = 0;
    for (let sets = start; n < MAX_WEEKS && sets < biggest - EPS; n++) sets = trainingGrow(sets, step);
    weeks = Math.max(weeks, n);
  }
  return { share, weeks };
}

// Het tijdstip van het laatste Akkoord op het blok: `acceptedAt`, en voor blokken van daarvoor het tijdstip van de
// opbouw van het Akkoord. Undefined: geen bekend Akkoord, dan gelden alle rijen.
function lastAccept(plan: ForgePlanEntry | undefined): string | undefined {
  const times = [plan?.acceptedAt, plan?.ramp?.at].filter((t): t is string => !!t).map((t) => Date.parse(t));
  return times.length > 0 ? new Date(Math.max(...times)).toISOString() : undefined;
}

// De rijen die bij het lopende Akkoord horen (Warden, I-430 stap 2): een rij van voor het laatste Akkoord op dit blok
// (een nieuw Akkoord met Meteen vol of met een nieuwe opbouw) stuurt niets meer. Historie: hij blijft staan.
export function currentRampRows(plan: ForgePlanEntry | undefined): RampRow[] {
  const since = lastAccept(plan);
  const from = since !== undefined ? Date.parse(since) : -Infinity;
  return (plan?.rampRows ?? []).filter((r) => Date.parse(r.at) > from);
}

// De laatste rij van deze soort binnen het lopende Akkoord die niet is teruggedraaid (I-430 stap 2), of undefined.
export function activeRampRow(plan: ForgePlanEntry | undefined, kind: RampRowKind): RampRow | undefined {
  return currentRampRows(plan).filter((r) => r.kind === kind && !r.undoneAt).at(-1);
}

// De opbouw van een blok: die van het Akkoord, anders die van een aangenomen Opbouw starten die niet gestopt is.
export function rampEntryOf(plan: ForgePlanEntry | undefined): RampEntry | undefined {
  return plan?.ramp ?? activeRampRow(plan, 'start')?.ramp;
}

// De opbouw die op `date` geldt voor het blok `strategyId`, of undefined. Niet met de instelling uit, niet in een week
// waarin je "Deze week volle volume" tikte, en niet in een lichte week of een week van rustig terug: die gaan voor.
export function rampOn(args: { model: StrengthSettings | undefined; strategyId: string | undefined; logs: readonly SessionLog[]; date: string; weeks?: readonly WeekVolume[]; templateId?: string }): RampWeek | undefined {
  if (!args.strategyId) return undefined;
  const plan: ForgePlanEntry | undefined = args.model?.forgePlan?.[args.strategyId];
  const entry = rampEntryOf(plan);
  if (!plan || !entry) return undefined;
  const s = resolveStrengthSettings(args.model);
  if (!s.rampOn) return undefined;
  const monday = mondayOfWeek(args.date);
  if ((plan.rampFull ?? []).includes(monday)) return undefined;
  if (lightWeekOn(args.model, args.date)) return undefined;
  const weeks = args.weeks ?? muscleVolumeByWeek([...args.logs]);
  // Vastgezet (I-430 stap 2): het doel per spier van de week van vastzetten, en elke training hooguit `sets`.
  const vast = activeRampRow(plan, 'vast');
  if (vast?.sets !== undefined && monday >= vast.weekStart) {
    const frozen = rampWeek({ entry, weeks, date: vast.weekStart, step: s.rampStep });
    if (!frozen) return undefined;
    return { ...frozen, week: Math.floor(daysBetween(entry.from, monday) / 7) + 1, cap: vast.sets };
  }
  const week = rampWeek({ entry, weeks, date: args.date, step: s.rampStep });
  if (!week || !entry.perTraining) return week;
  const cap = rampTrainingCap({ entry, week: week.week, ...(args.templateId ? { templateId: args.templateId } : {}), logs: args.logs, date: args.date, step: s.rampStep });
  return cap === undefined ? week : { ...week, cap };
}

// Het deel van de werksets van een oefening deze week: het deel van de hoofdspier die het meest nodig heeft (gewicht 1);
// zonder hoofdspier in het blok dat van een geraakte spier van het blok; anders alles.
export function rampSlotFactor(slot: ExercisePrescription, ratio: Budget): number {
  const sets = prescribedSets(slot);
  if (!(sets > 0)) return 1;
  const value = slotValue(slot);
  const touched = MUSCLE_GROUPS.filter((m) => value[m] > EPS && ratio[m] < 1 - EPS);
  const all = MUSCLE_GROUPS.filter((m) => value[m] > EPS);
  if (touched.length === 0) return 1;
  const drivers = all.filter((m) => value[m] / sets >= 1 - EPS);
  const pick = drivers.length > 0 ? drivers : all;
  return Math.max(...pick.map((m) => ratio[m]));
}

// Het voorschrift van een oefening tijdens de opbouw: de eerste sets, minstens 1 (lightWeek.ts#lightSlot).
// `max` (I-430): hoogstens zoveel sets, uit `rampSets`; nooit onder 1.
export function rampSlot(slot: ExercisePrescription, ratio: Budget, max?: number): ExercisePrescription {
  const factor = rampSlotFactor(slot, ratio);
  const lighter = factor >= 1 - EPS ? slot : lightSlot(slot, factor);
  let out = lighter;
  while (max !== undefined && prescribedSets(out) > Math.max(1, max)) out = withoutLastSet(out);
  return out;
}

// I-430: de grens per training op de voorschriften van die training, nadat elke oefening zijn deel van de opbouw
// kreeg. Past de training niet, dan gaat er telkens één set af in de volgorde van Wat eerst weggaat voor de
// gewone weg (extra, bijwerk, kern; de oefening met de meeste sets eerst, bij gelijk de laatste), nooit onder 1 per
// oefening en nooit een oefening weg. Het antwoord is per voorschrift-id het aantal sets, of undefined als er niets
// weggaat. Eén functie voor Forge, Week per spier en het overzicht van de wizard.
export function rampSets(slots: readonly ExercisePrescription[], ratio: Budget, cap: number | undefined): Record<string, number> | undefined {
  if (cap === undefined) return undefined;
  const list = slots.map((s) => rampSlot(s, ratio));
  if (setsOf(list) <= cap) return undefined;
  const trim = (priorities: readonly string[], floor: number): boolean => {
    let best = -1;
    list.forEach((s, i) => {
      if (!priorities.includes(s.priority) || prescribedSets(s) <= floor) return;
      if (best < 0 || prescribedSets(s) >= prescribedSets(list[best])) best = i;
    });
    if (best < 0) return false;
    list[best] = withoutLastSet(list[best]);
    return true;
  };
  const steps: [readonly string[], number][] = [[['optional'], 1], [['accessory'], 2], [['core'], 2], [['optional', 'accessory', 'core'], 1]];
  for (const [priorities, floor] of steps) while (setsOf(list) > cap && trim(priorities, floor));
  return Object.fromEntries(list.map((s) => [s.id, prescribedSets(s)]));
}

// De voorschriften van een training tijdens de opbouw: het deel per spier, daarna de grens per training.
export function rampSlots(slots: readonly ExercisePrescription[], ratio: Budget, cap?: number): ExercisePrescription[] {
  const sets = rampSets(slots, ratio, cap);
  return slots.map((s) => rampSlot(s, ratio, sets?.[s.id]));
}

// "Deze week volle volume": de maandag erbij, één keer. Historie: alleen erbij, nooit weg.
export function withRampFull(model: StrengthSettings | undefined, blockId: string, day: string): StrengthSettings {
  const entry = { ...(model?.forgePlan?.[blockId] ?? {}) };
  const monday = mondayOfWeek(day);
  if (!blockId || (entry.rampFull ?? []).includes(monday)) return { ...(model ?? {}) };
  entry.rampFull = [...(entry.rampFull ?? []), monday];
  return { ...(model ?? {}), forgePlan: { ...(model?.forgePlan ?? {}), [blockId]: entry } };
}

// De regel boven de training tijdens de opbouw.
// I-430: met getallen, uit dezelfde sets als Forge plant: "Opbouw, week 3. 13 sets, het volle blok is 23."
const setsWord = (n: number): string => (n === 1 ? '1 set' : `${n} sets`);
export const rampWorkoutLine = (week: number, sets?: number, fullSets?: number): string =>
  sets !== undefined && fullSets !== undefined ? `Opbouw, week ${week}. ${setsWord(sets)}, het volle blok is ${fullSets}.` : `Opbouw, week ${week}. Minder sets dan je volle blok; elke week komt er iets bij.`;
export const RAMP_FULL_BUTTON = 'Deze week volle volume';
export const rampFullLabel = (fullSets?: number): string => (fullSets !== undefined ? `${RAMP_FULL_BUTTON}: ${setsWord(fullSets)}` : RAMP_FULL_BUTTON);
export const RAMP_MUSCLE_LINE = 'Opbouw. De doelen groeien elke week naar je volle blok.';

// De regel in het overzicht van de wizard (I-385). `share`: week 1 als deel van het volle volume; `weeks`: na zoveel
// weken het volle volume als je elke week doet wat er staat; `blockWeeks`: de lengte van het blok.
export function rampOverviewLine(args: { choice: 'opbouw' | 'vol'; share: number; weeks: number; step: number; blockWeeks: number }): string {
  if (args.choice === 'vol') return 'Week 1 is meteen het volle volume van dit blok.';
  // Geen kracht die telt alleen bij echt 0; een klein begin is nooit "0 procent".
  const pct = Math.max(5, Math.round(args.share * 20) * 5);
  const start = args.share <= 0
    ? 'De laatste vier weken telden geen sets voor de spieren van dit blok. Week 1 begint met 1 set per oefening.'
    : `Week 1 begint bij wat je de laatste weken echt deed, ongeveer ${pct} procent van dit blok.`;
  const step = `Daarna per week hooguit ${Math.round(args.step * 100)} procent of 1 set erbij, op wat je echt deed.`;
  const end = args.weeks > args.blockWeeks
    ? `Het volle volume haal je na ongeveer ${args.weeks} weken, na dit blok. Een volgend blok begint waar je dan staat.`
    : `Na ongeveer ${args.weeks} ${args.weeks === 1 ? 'week' : 'weken'} zit je op het volle volume.`;
  return `${start} ${step} ${end}`;
}

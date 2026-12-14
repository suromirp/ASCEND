// ASCEND: een krachtweek uit regels (docs/ontwerp/Forge slim ontwerp 2026-12-02.md, paragraaf 6 en 7). Je kiest
// dagen (2 tot 5), tijd (30, 45, 60, 75) en een focus (of geen); dit rekent een week uit: per dag de soort, de
// patronen en de oefeningen, en per spier gedaan tegen doel ("7/10"). Geen handgemaakte catalogus.
//
// Alleen een pure functie: nog nergens aangesloten, slaat niets op en verandert geen planning (paragraaf 7:
// bladeren slaat niets op; pas Akkoord op een voorstel maakt een strategie). Deterministisch: geen klok, geen toeval,
// bij gelijke stand de lexicografisch kleinste keuze.
//
// De regels, in volgorde (paragraaf 7):
// 1. De indeling per aantal dagen en R (paragraaf 6), R = het aantal beenzware loop- of tochtdagen.
// 2. Plaatsen in de week. Hard (K2): een zware beendag nooit op de dag voor een beenzware loop of tocht (ook zondag
//    voor maandag) en nooit op dezelfde dag. Zacht: een zware beendag binnen 48 uur na een loop of 72 uur na een
//    tocht, krachtdagen achter elkaar, kracht op een loopdag. Lukt hard niet, dan wordt een zware beendag licht.
// 3. Vullen tot het doel per spier (B1, F2, K1), set voor set: de spier met de laagste vulgraad eerst. Alleen
//    patronen van de dagsoort, de tijd per dag (B5: samengesteld 3 minuten per set, isolatie 2, warming-up 8), nooit
//    meer dan 10 sets per spier per sessie (B2) en hoogstens 5 sets per oefening. Twee dagen per week voor een spier
//    met een doel boven 12, bij kracht of in focus.

import { EXERCISES } from '../data/exercises';
import { MUSCLE_GROUPS, type Exercise, type MovementPattern, type MuscleGroup } from '../models/exercise';
import type { ExercisePrescription } from '../models/training';
import { aimPrescription, AIM_MAX_SETS, fixedReps, type RepsKind } from './aimPrescription';
import { FOCUS_GROUPS, type FocusGroupId } from './focusAdvice';
import { DAY_KINDS, layoutKinds, type BlockLayout, type DayKind } from './blockLayout';
import { focusCapacity, focusDayKinds, focusPlanInput, type FocusPlan, type FocusPlanInput } from './focusPlan';
import { setsText, spokenMuscle, verb } from './forgeReasons';
import { BUDGET_ADVICE, TARGET_MUSCLES, type Budget } from './muscleBudget';
import { muscleWeekTargets } from './muscleWeekTargets';
import { weightOf } from './muscleVolume';
import { SETS_PER_SESSION_ADVICE, type FocusLevelGroup, type FocusLevels, type FocusPlaces, type StrengthAim } from './strengthSettings';

// De dagsoorten en de opzet staan in blockLayout.ts (focusPlan.ts en forgeSlim.ts lezen ze ook); hier doorgegeven.
export { dayKindsFor, layoutKinds, layoutsFor, type BlockLayout, type DayKind } from './blockLayout';
// Een loop of tocht in de week. Alleen 'rustig' is niet beenzwaar.
export type RunKind = 'lang' | 'interval' | 'heuvel' | 'afdalen' | 'tocht' | 'rustig';
export interface RunDay {
  // 0 is maandag, 6 is zondag.
  weekday: number;
  kind: RunKind;
}

export interface WeekRulesInput {
  days: number;
  minutes: number;
  aim: StrengthAim;
  focus?: FocusGroupId;
  runs?: readonly RunDay[];
  // Vaste krachtdagen (0 is maandag); anders kiest de regel ze.
  weekdays?: readonly number[];
  // Weekdagen (0 is maandag) waar de planner geen krachttraining bij zet: er staat al een training en die dag heeft
  // geen dagbudget (scheduler.ts#dayHasRoomFor). De regel kiest eerst de andere dagen en maakt liever een zware
  // beendag licht dan dat hij een week belooft die de planner niet kan plaatsen (I-362).
  busyDays?: readonly number[];
  // Welke oefeningen kunnen (materiaal); standaard alles uit de voorkeurslijst.
  allowed?: (exercise: Exercise) => boolean;
  // Krachtblok-wizard fase 2 (3.8 en 5.3). Alles optioneel: zonder blijft de week die van fase 1 (E2.1).
  // Nadruk met niveaus per groep: het doel per spier komt dan uit focusPlan.ts, en `focus` telt niet mee.
  levels?: FocusLevels;
  // De rest van de invoer van focusPlan: de fase van je doel en de instellingen (zonder: het advies).
  phaseId?: string;
  places?: FocusPlaces;
  setsPerSession?: number;
  spareLegs?: boolean;
  fewerPlacesWhenRunning?: boolean;
  own?: Partial<Record<MuscleGroup, number>>;
  // I-430 stap 3: het niveau van de start van het blok, voor focusPlan (focusPlan.ts#groupLevelsFor).
  groupLevels?: FocusPlanInput['groupLevels'];
  // Een vaste opzet (de keuze onder Je trainingen); zonder, of als hij niet bij het aantal past: Automatisch.
  layout?: BlockLayout;
  // "Herhalingen volgen je doel" (aimPrescription.ts); zonder: de drie teksten van nu.
  repsFollowAim?: boolean;
}

export interface RulesDay {
  weekday: number;
  kind: DayKind;
  label: string;
  patterns: MovementPattern[];
  slots: ExercisePrescription[];
  minutes: number;
}

export interface MuscleRuleLine {
  muscle: MuscleGroup;
  done: number;
  target: number;
  minimum: number;
  // "7/10"
  text: string;
}

// Wat een tekort heet (I-418 stap 3): een spier onder ongeveer 80 procent van zijn doel, of onder de ondergrens van het
// budget (4 sets, nooit meer dan zijn eigen doel: de romp op zijn doel 2 is geen tekort). 6,5 van 7 is geen tekort.
export const SHORT_SHARE = 0.8;
export function isRealShortfall(done: number, target: number): boolean {
  if (target <= 0) return false;
  const bar = Math.min(target, Math.max(SHORT_SHARE * target, Math.min(BUDGET_ADVICE.minimum, target)));
  return done < bar - EPS;
}

export interface WeekFromRules {
  days: RulesDay[];
  r: number;
  targets: Budget;
  week: Budget;
  lines: MuscleRuleLine[];
  // Doelspieren die hun doel niet halen, hoe klein ook (nooit stil: elke spier onder zijn ondergrens staat hier).
  short: MuscleGroup[];
  // Daarvan de spieren met een echt tekort (isRealShortfall): alleen die geven een melding en amber.
  low: MuscleGroup[];
  notes: string[];
  evidence: string;
  // Alleen met niveaus: de uitkomst van focusPlan (plekken, weigeringen, wat zakte).
  plan?: FocusPlan;
}

export const WEEK_RULES_EVIDENCE = 'Bij gelijk volume werken alle indelingen even goed.';
export const WEEKDAY_NAMES = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'] as const;

const UPPER: readonly MovementPattern[] = ['push_horizontal', 'push_vertical', 'pull_horizontal', 'pull_vertical', 'isolation_shoulder', 'isolation_arm', 'isolation_upper'];
const HEAVY_LEGS: readonly MovementPattern[] = ['squat', 'hinge', 'lunge_step'];
const LIGHT_LEGS: readonly MovementPattern[] = ['isolation_leg', 'hip'];
// Kuit en scheen passen op elke dag (V4: een kort blok kuit bij een boventraining).
const LOWER_LEG: readonly MovementPattern[] = ['calf', 'shin'];
// De romp (Krachtblok-wizard 5.1) past ook op elke dag, als laatste: na de grote oefeningen. Alleen Sterk voor de berg
// geeft de romp een doel; bij de andere doelen wordt er niets geplaatst en blijft de week gelijk.
const ROMP: readonly MovementPattern[] = ['core'];

// De patronen per dagsoort, uit DAY_KINDS (blockLayout.ts): eerst de zware benen, dan het bovenlichaam, dan de lichte
// benen, kuit en scheen en als laatste de romp.
const patternsOf = (k: DayKind): readonly MovementPattern[] => {
  const d = DAY_KINDS[k];
  return [...(d.legs === 'zwaar' ? HEAVY_LEGS : []), ...(d.upper ? UPPER : []), ...(d.legs !== 'geen' ? LIGHT_LEGS : []), ...LOWER_LEG, ...ROMP];
};
const PATTERNS = Object.fromEntries(Object.keys(DAY_KINDS).map((k) => [k, patternsOf(k as DayKind)])) as Record<DayKind, readonly MovementPattern[]>;
const isHeavyLegDay = (k: DayKind): boolean => DAY_KINDS[k].legs === 'zwaar';

// De voorkeur per spier (docs/onderzoek/Forge hoofdoefeningen en andere sport 2026-12-03.md): toestel en kabel eerst,
// samengesteld voor isolatie. Alleen oefeningen die de spier als hoofdspier raken tellen voor die spier.
// De romp (5.1): pallof press (tegen draaien in, wat een rugzak vraagt), kabelcrunch, hangend been heffen, en als
// laatste de plank voor een sportschool zonder kabel. Pallof press en plank tellen half (exerciseTraits.ts, RO-1),
// dus de romp vraagt daar twee keer zoveel sets voor dezelfde 2.
const PREFERENCE: Partial<Record<MuscleGroup, readonly string[]>> = {
  quadriceps: ['leg-press', 'hack-squat', 'bulgarian-split-squat', 'leg-extension'],
  hamstrings: ['romanian-deadlift', 'seated-leg-curl'],
  glutes: ['hip-thrust', 'leg-press', 'bulgarian-split-squat'],
  calves: ['standing-calf-raise'],
  tibialis: ['tibialis-raise'],
  chest: ['machine-chest-press', 'dumbbell-bench-press'],
  lats: ['lat-pulldown', 'seated-cable-row'],
  upper_back: ['chest-supported-row', 'machine-row'],
  side_delts: ['lateral-raise'],
  rear_delts: ['rear-delt-fly', 'face-pull'],
  biceps: ['dumbbell-preacher-curl'],
  triceps: ['overhead-triceps-extension', 'triceps-pushdown'],
  core: ['pallof-press', 'cable-crunch', 'hanging-leg-raise', 'plank'],
};
export const RULE_EXERCISE_IDS: readonly string[] = [...new Set(Object.values(PREFERENCE).flat())];
const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

const COMPOUND: ReadonlySet<MovementPattern> = new Set(['squat', 'hinge', 'lunge_step', 'push_horizontal', 'push_vertical', 'pull_horizontal', 'pull_vertical']);
// B5: minuten per werkset en de warming-up.
const MIN_PER_SET = { compound: 3, isolation: 2, warmup: 8 } as const;
const minutesPerSet = (e: Exercise): number => (COMPOUND.has(e.pattern) ? MIN_PER_SET.compound : MIN_PER_SET.isolation);
const NEW_SETS = 2;
const SESSION_CAP = BUDGET_ADVICE.sessionCap;
const EPS = 1e-9;
// Een oefening drijft een spier als die spier hoofdspier is en de set voor hem telt. Voor de oefeningen van voor de
// romp is dat precies weightOf 1; pallof press en plank tellen half (RO-1) en drijven de romp toch.
// De plank staat in de oefenlijst niet als houding (geen measure 'hold'), maar wordt op tijd gedaan.
const TIMED: ReadonlySet<string> = new Set(['plank']);
const drives = (e: Exercise, m: MuscleGroup): boolean => e.primary.includes(m) && weightOf(e, m) > EPS;
// Spieren met twee dagen per week (paragraaf 7, regel 2): doel boven 12, bij kracht of in focus.
const TWICE_ABOVE = 12;

const leggy = (k: RunKind) => k !== 'rustig';
const emptyBudget = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;

// R: verschillende weekdagen met een beenzware loop of tocht.
export const legHeavyRunDays = (runs: readonly RunDay[]): number => new Set(runs.filter((x) => leggy(x.kind)).map((x) => x.weekday)).size;

function combinations(n: number, k: number, from = 0): number[][] {
  if (k === 0) return [[]];
  const out: number[][] = [];
  for (let i = from; i <= n - k; i++) for (const rest of combinations(n, k - 1, i + 1)) out.push([i, ...rest]);
  return out;
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  const out: T[][] = [];
  const seen = new Set<T>();
  items.forEach((x, i) => {
    if (seen.has(x)) return;
    seen.add(x);
    for (const rest of permutations([...items.slice(0, i), ...items.slice(i + 1)])) out.push([x, ...rest]);
  });
  return out;
}

// 2. Hard: geen zware beendag op of de dag voor een beenzware loop of tocht (cyclisch: zondag is de dag voor maandag).
export function breaksHardRule(weekday: number, kind: DayKind, runs: readonly RunDay[]): boolean {
  if (!isHeavyLegDay(kind)) return false;
  return runs.some((x) => leggy(x.kind) && (x.weekday === weekday || x.weekday === (weekday + 1) % 7));
}

// Ook hard: twee zware beendagen niet op dagen achter elkaar (cyclisch). De planner houdt 48 uur tussen zware dagen
// voor dezelfde spieren (scheduler.ts#respectsHeavySpacing) en zette zo'n derde Full body nergens (I-362).
function heavyDaysTouch(weekdays: readonly number[], kinds: readonly DayKind[]): boolean {
  const heavy = new Set(weekdays.filter((_, i) => isHeavyLegDay(kinds[i])));
  return [...heavy].some((d) => heavy.has((d + 1) % 7));
}

function penalty(weekdays: readonly number[], kinds: readonly DayKind[], runs: readonly RunDay[]): number {
  let p = 0;
  const set = new Set(weekdays);
  weekdays.forEach((d, i) => {
    const k = kinds[i];
    for (const x of runs) {
      if (x.weekday === d) p += 1;
      if (!leggy(x.kind)) continue;
      const after = (d - x.weekday + 7) % 7;
      const recovery = x.kind === 'tocht' || x.kind === 'afdalen' ? 2 : 1;
      if (isHeavyLegDay(k) && after >= 1 && after <= recovery) p += 2;
      if (DAY_KINDS[k].legs === 'licht' && (d + 1) % 7 === x.weekday) p += 1;
    }
    const next = (d + 1) % 7;
    if (set.has(next)) {
      p += 1;
      const j = weekdays.indexOf(next);
      if (isHeavyLegDay(k) && isHeavyLegDay(kinds[j])) p += 2;
    }
  });
  return p;
}

const lexLess = (a: readonly (string | number)[], b: readonly (string | number)[]): boolean => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] < b[i];
  return a.length < b.length;
};

// 2. Plaatsen: alle combinaties van weekdagen (of de vaste) en alle volgordes van de dagsoorten; de laagste straf
// wint, gelijk de vroegste weekdagen en dan de volgorde van paragraaf 6. Undefined als geen plaatsing de harde regel haalt.
export function placeDays(kinds: readonly DayKind[], runs: readonly RunDay[], fixed?: readonly number[], busy: readonly number[] = []): { weekdays: number[]; kinds: DayKind[] } | undefined {
  const pools = fixed && fixed.length === kinds.length
    ? [[...new Set(fixed)].sort((a, b) => a - b)]
    : combinations(7, kinds.length).filter((days) => !days.some((d) => busy.includes(d)));
  const orders = permutations(kinds);
  // Gelijke volgorde: de volgorde van paragraaf 6 (dag A eerst), niet het alfabet.
  const rankOf = (order: readonly DayKind[]) => order.map((k) => kinds.indexOf(k));
  let best: { weekdays: number[]; kinds: DayKind[]; p: number } | undefined;
  for (const weekdays of pools) {
    if (weekdays.length !== kinds.length) continue;
    for (const order of orders) {
      if (weekdays.some((d, i) => breaksHardRule(d, order[i], runs)) || heavyDaysTouch(weekdays, order)) continue;
      const p = penalty(weekdays, order, runs);
      if (!best || p < best.p || (p === best.p && (lexLess(weekdays, best.weekdays) || (weekdays.join() === best.weekdays.join() && lexLess(rankOf(order), rankOf(best.kinds)))))) best = { weekdays, kinds: order, p };
    }
  }
  return best ? { weekdays: best.weekdays, kinds: best.kinds } : undefined;
}

interface DayFill {
  kind: DayKind;
  slots: { exercise: Exercise; sets: number }[];
}
// De ruimte van één training: de minuten (een plafond) en het aantal sets dat Sets per training geeft (I-418, één
// telwijze). Een set is een set: de instelling telt de sets zoals je ze doet, ook als een oefening twee spieren raakt.
interface Room {
  minutes: number;
  sets: number;
}
const daySets = (d: DayFill): number => d.slots.reduce((n, s) => n + s.sets, 0);
const dayMinutes = (d: DayFill): number => (d.slots.length === 0 ? 0 : MIN_PER_SET.warmup + d.slots.reduce((n, s) => n + s.sets * minutesPerSet(s.exercise), 0));
const dayValue = (d: DayFill): Budget => {
  const v = emptyBudget();
  for (const s of d.slots) for (const m of MUSCLE_GROUPS) v[m] += s.sets * weightOf(s.exercise, m);
  return v;
};
const fitsCap = (d: DayFill, e: Exercise, sets: number): boolean => {
  const v = dayValue(d);
  return MUSCLE_GROUPS.every((m) => v[m] + sets * weightOf(e, m) <= SESSION_CAP + EPS);
};
const fitsTime = (d: DayFill, e: Exercise, sets: number, room: Room): boolean =>
  (d.slots.length === 0 ? MIN_PER_SET.warmup : dayMinutes(d)) + sets * minutesPerSet(e) <= room.minutes + EPS && daySets(d) + sets <= room.sets;

// 3. Vullen. Set voor set de doelspier met de laagste vulgraad (gelijk: MUSCLE_GROUPS). Per spier de dagen in deze
// volgorde: heeft hij nog niet genoeg dagen, eerst een dag waar hij nog niet als hoofdspier zit, anders eerst een dag
// waar hij al zit; dan de dag met de meeste tijd over; dan de vroegste. Op die dag eerst een set erbij op een
// oefening die hem als hoofdspier raakt, anders een nieuwe oefening van 2 sets uit de voorkeur. Lukt het nergens,
// dan blijft de spier tekort.
function fillWeek(kinds: readonly DayKind[], targets: Budget, room: Room, twice: ReadonlySet<MuscleGroup>, allowed: (e: Exercise) => boolean, maxSets: number): DayFill[] {
  const days: DayFill[] = kinds.map((kind) => ({ kind, slots: [] }));
  const week = emptyBudget();
  const blocked = new Set<MuscleGroup>();
  const muscles = MUSCLE_GROUPS.filter((m) => targets[m] > 0);
  const pool = (m: MuscleGroup): Exercise[] =>
    (PREFERENCE[m] ?? []).map((id) => BY_ID.get(id)).filter((e): e is Exercise => !!e && drives(e, m) && allowed(e));
  const add = (d: DayFill, e: Exercise, sets: number) => {
    const slot = d.slots.find((s) => s.exercise.id === e.id);
    if (slot) slot.sets += sets;
    else d.slots.push({ exercise: e, sets });
    for (const x of MUSCLE_GROUPS) week[x] += sets * weightOf(e, x);
  };
  for (let guard = 0; guard < 500; guard++) {
    const m = muscles
      .filter((x) => !blocked.has(x) && week[x] < targets[x] - EPS)
      .sort((a, b) => week[a] / targets[a] - week[b] / targets[b] || MUSCLE_GROUPS.indexOf(a) - MUSCLE_GROUPS.indexOf(b))[0];
    if (m === undefined) break;
    const candidates = pool(m);
    const hasM = (d: DayFill) => d.slots.some((s) => drives(s.exercise, m));
    const need = twice.has(m) ? 2 : 1;
    const spread = days.filter(hasM).length < need;
    const order = days
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => candidates.some((e) => PATTERNS[d.kind].includes(e.pattern)))
      .sort((a, b) => Number(hasM(a.d) === spread) - Number(hasM(b.d) === spread) || dayMinutes(a.d) - dayMinutes(b.d) || a.i - b.i);
    let done = false;
    for (const { d } of order) {
      const own = d.slots.find((s) => drives(s.exercise, m) && s.sets < maxSets && fitsCap(d, s.exercise, 1) && fitsTime(d, s.exercise, 1, room));
      if (own) {
        add(d, own.exercise, 1);
        done = true;
        break;
      }
      const fresh = candidates.find((e) => PATTERNS[d.kind].includes(e.pattern) && !d.slots.some((s) => s.exercise.id === e.id) && fitsCap(d, e, NEW_SETS) && fitsTime(d, e, NEW_SETS, room));
      if (fresh) {
        add(d, fresh, NEW_SETS);
        done = true;
        break;
      }
    }
    if (!done) blocked.add(m);
  }
  return days;
}

const weekOf = (days: readonly DayFill[]): Budget => days.reduce((acc, d) => {
  const v = dayValue(d);
  for (const m of MUSCLE_GROUPS) acc[m] += v[m];
  return acc;
}, emptyBudget());

// De soort oefening voor de herhalingen (aimPrescription.ts). Een houding (of de plank) loopt op tijd.
export function repsKindOf(e: Exercise): RepsKind {
  if (e.measure === 'hold' || TIMED.has(e.id)) return 'houding';
  if (e.pattern === 'calf') return 'kuit';
  if (e.pattern === 'shin') return 'scheen';
  if (COMPOUND.has(e.pattern)) return 'groot';
  return e.pattern === 'core' ? 'romp' : 'klein';
}

// Volgorde in de sessie (F4): focusoefeningen vooraan, dan samengesteld, dan isolatie, gelijk op de voorkeur. De
// eerste samengestelde oefening is de kern; de rest bijwerk. De herhalingen: met "Herhalingen volgen je doel" uit je
// doel (5.2, bij Maximale kracht de kern 3 tot 6), anders de drie teksten van nu.
function sessionOrder(d: DayFill, focus: ReadonlySet<MuscleGroup>): DayFill['slots'] {
  const isFocus = (e: Exercise) => [...focus].some((m) => weightOf(e, m) >= 1 - EPS);
  const rank = (e: Exercise) => RULE_EXERCISE_IDS.indexOf(e.id);
  return [...d.slots].sort((a, b) => Number(isFocus(b.exercise)) - Number(isFocus(a.exercise)) || Number(COMPOUND.has(b.exercise.pattern)) - Number(COMPOUND.has(a.exercise.pattern)) || rank(a.exercise) - rank(b.exercise));
}

// Maximale kracht (5.2, docs/beslissingen/2026-12-05-krachtblok-fase-2-aanvulling.md): de kern van elke dag krijgt
// eerst minstens 3 sets, ook als een spier daarmee 1 of 2 sets boven zijn doel komt (hoogstens CORE_OVER_ROOM erbij
// per spier over de week). Past het niet in de tijd, dan levert het bijwerk achteraan een set in (nooit onder 2 sets)
// of valt de laatste kleine oefening weg; laat de grens per training het niet toe, dan blijft de kern zoals hij was.
// Nooit boven het hoogste aantal per oefening. Alleen met niveaus (de wizard): de week van fase 1 blijft dezelfde (E2.1).
export const CORE_MIN_SETS_KRACHT = 3;
const CORE_OVER_ROOM = 2;
function coreFirst(days: DayFill[], focus: ReadonlySet<MuscleGroup>, room: Room, maxSets: number): void {
  const added = emptyBudget();
  const want = Math.min(CORE_MIN_SETS_KRACHT, maxSets);
  for (const d of days) {
    const order = sessionOrder(d, focus);
    const core = order.find((s) => COMPOUND.has(s.exercise.pattern));
    if (!core) continue;
    const e = core.exercise;
    while (core.sets < want) {
      if (!fitsCap(d, e, 1) || MUSCLE_GROUPS.some((m) => added[m] + weightOf(e, m) > CORE_OVER_ROOM + EPS)) break;
      if (!fitsTime(d, e, 1, room) && !freeTime(d, order, core, room)) break;
      core.sets += 1;
      for (const m of MUSCLE_GROUPS) added[m] += weightOf(e, m);
    }
  }
}

// Tijd voor één set van de kern: het bijwerk achteraan met meer dan 2 sets levert er een in; is dat er niet, dan
// valt de laatste kleine oefening weg. Lukt het niet, dan blijft de dag zoals hij was.
function freeTime(d: DayFill, order: DayFill['slots'], core: DayFill['slots'][number], room: Room): boolean {
  const before = [...d.slots];
  const sets = d.slots.map((s) => s.sets);
  const rest = [...order].reverse().filter((s) => s !== core);
  while (!fitsTime(d, core.exercise, 1, room)) {
    const giver = rest.find((s) => d.slots.includes(s) && s.sets > NEW_SETS);
    if (giver) {
      giver.sets -= 1;
      continue;
    }
    const small = rest.find((s) => d.slots.includes(s) && !COMPOUND.has(s.exercise.pattern));
    if (!small) {
      d.slots.splice(0, d.slots.length, ...before);
      d.slots.forEach((s, i) => {
        s.sets = sets[i];
      });
      return false;
    }
    d.slots.splice(d.slots.indexOf(small), 1);
  }
  return true;
}

function toSlots(d: DayFill, focus: ReadonlySet<MuscleGroup>, weekday: number, aim: StrengthAim, followAim: boolean): ExercisePrescription[] {
  const sorted = sessionOrder(d, focus);
  let coreGiven = false;
  return sorted.map((s) => {
    const core = !coreGiven && COMPOUND.has(s.exercise.pattern);
    if (core) coreGiven = true;
    // Een houding loopt op tijd: "45s" (5.2, E2.9).
    const kind = repsKindOf(s.exercise);
    const reps = followAim ? aimPrescription(aim, kind, { first: core }).reps : fixedReps(kind);
    return { id: `regels:${weekday}:${s.exercise.id}`, exerciseName: s.exercise.name, sets: s.sets, reps, priority: core ? 'core' : 'accessory' };
  });
}

// Met niveaus kiest focusPlan.ts#focusDayKinds de dagsoorten (fase 2b); zonder blijft het de opzet (E2.1).
function kindsFor(input: WeekRulesInput, r: number): DayKind[] {
  return input.levels ? focusDayKinds({ ...planInput(input, r), ...(input.layout ? { layout: input.layout } : {}) }, r) : layoutKinds(input.layout, input.days, r, input.aim);
}

// De dagsoorten die de week kiest voor ze op weekdagen komen (en voor een zware beendag licht wordt): de opzet die
// Akkoord opslaat (krachtblokDraft.ts#resolveLayout), zodat Automatisch niet opnieuw rekent.
export function resolvedKinds(input: WeekRulesInput): DayKind[] {
  const runs = [...(input.runs ?? [])].filter((x) => Number.isInteger(x.weekday) && x.weekday >= 0 && x.weekday <= 6);
  return kindsFor(input, legHeavyRunDays(runs));
}

// De notities over welke dagen het blok krijgt; de wizard toont ze onder de dagen (stap Trainingen).
export const LIGHTER_DAY_NOTE = 'Geen plek voor nog een zware beendag in deze week: die dag wordt licht.';
const BUSY_DAY_NOTE_START = 'Te weinig vrije dagen naast je andere trainingen: ';
export const isDayPlacementNote = (n: string): boolean => n === LIGHTER_DAY_NOTE || n.startsWith(BUSY_DAY_NOTE_START);

// De hele week uit regels.
export function weekFromRules(input: WeekRulesInput): WeekFromRules {
  const runs = [...(input.runs ?? [])].filter((x) => Number.isInteger(x.weekday) && x.weekday >= 0 && x.weekday <= 6);
  const r = legHeavyRunDays(runs);
  const minutes = Math.max(MIN_PER_SET.warmup, input.minutes);
  // Zonder niveaus blijft de week die van fase 1 (E2.1): alleen de tijd is een plafond.
  const room: Room = { minutes, sets: input.levels ? focusCapacity(1, minutes, input.setsPerSession ?? SETS_PER_SESSION_ADVICE) : Infinity };
  const allowed = input.allowed ?? (() => true);
  const notes: string[] = [];
  if (input.days > 5) notes.push('Meer dan 5 krachtdagen: deze week rekent met 5.');

  const asked = kindsFor(input, r);
  // Eerst alleen de vrije dagen (busyDays), dan elke dag; per keer van achteren af één zware beendag licht, tot het past.
  const busy = (input.busyDays ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  const freeCount = 7 - new Set(busy).size;
  const tries = busy.length > 0 && freeCount >= asked.length ? [busy, []] : [[]];
  let kinds = asked;
  let placed: ReturnType<typeof placeDays> = undefined;
  for (const skip of tries) {
    kinds = asked;
    placed = placeDays(kinds, runs, input.weekdays, skip);
    while (!placed) {
      const i = kinds.map((k, j) => (DAY_KINDS[k].lighter ? j : -1)).filter((j) => j >= 0).at(-1);
      if (i === undefined) break;
      kinds = kinds.map((k, j) => (j === i ? DAY_KINDS[k].lighter! : k));
      placed = placeDays(kinds, runs, input.weekdays, skip);
    }
    if (placed) break;
  }
  if (placed && kinds.some((k, i) => k !== asked[i])) notes.push(LIGHTER_DAY_NOTE);
  const final = placed ?? { weekdays: (input.weekdays ?? [0, 2, 4, 1, 3]).slice(0, kinds.length), kinds };
  // Nooit stil een dag die de planner weigert (Warden op I-362): een bezette dag heeft geen tijd voor twee trainingen.
  const onBusy = final.weekdays.filter((d) => busy.includes(d)).length;
  if (onBusy > 0) notes.push(`${BUSY_DAY_NOTE_START}${onBusy === 1 ? 'één krachtdag valt' : `${['twee', 'drie', 'vier', 'vijf'][onBusy - 2] ?? onBusy} krachtdagen vallen`} op een dag die al bezet is en ${onBusy === 1 ? 'komt' : 'komen'} niet in je planning.`);

  // Het doel: je doel van krachttraining met K1, dan focus (F2, F3) tegen wat er werkelijk past, begrensd op de
  // maxima, en K1 nog eens zodat focus de benen in een zware loopweek niet ophoogt. Met niveaus (fase 2) komt het doel
  // per spier uit focusPlan, dezelfde functie als Week per spier en Forge slim, en zijn de groepen op Meer de focus.
  const oldFocus: MuscleGroup[] = input.levels ? [] : input.focus ? [...FOCUS_GROUPS[input.focus]] : [];
  const twiceFor = (t: Budget, focus: readonly MuscleGroup[]) => new Set(TARGET_MUSCLES.filter((m) => t[m] > TWICE_ABOVE || input.aim === 'kracht' || focus.includes(m)));
  const maxSets = AIM_MAX_SETS[input.aim];
  const fits = (t: Budget) => {
    const w = weekOf(fillWeek(final.kinds, t, room, twiceFor(t, oldFocus), allowed, maxSets));
    return MUSCLE_GROUPS.every((m) => t[m] <= 0 || w[m] >= t[m] - EPS);
  };
  // Eén bron voor het weekdoel (muscleWeekTargets.ts), dezelfde als Forge en Week per spier.
  const { targets, plan } = muscleWeekTargets({
    aim: input.aim,
    legHeavyDays: r,
    ...(input.levels ? { plan: { ...planInput(input, r), dayKinds: final.kinds } } : {}),
    focus: oldFocus,
    fits,
  });
  const focusMuscles = plan ? moreMuscles(plan) : oldFocus;
  if (r >= 3) notes.push('Drie of meer zware loopdagen: je benen staan deze week op onderhoud.');

  const filled = fillWeek(final.kinds, targets, room, twiceFor(targets, focusMuscles), allowed, maxSets);
  const focusSet = new Set(focusMuscles);
  if (input.aim === 'kracht' && input.levels) coreFirst(filled, focusSet, room, maxSets);
  const week = weekOf(filled);
  const days: RulesDay[] = filled
    .map((d, i) => ({ d, weekday: final.weekdays[i] }))
    .sort((a, b) => a.weekday - b.weekday)
    .map(({ d, weekday }) => ({ weekday, kind: d.kind, label: DAY_KINDS[d.kind].label, patterns: [...PATTERNS[d.kind]], slots: toSlots(d, focusSet, weekday, input.aim, input.repsFollowAim === true), minutes: dayMinutes(d) }));
  const lines: MuscleRuleLine[] = TARGET_MUSCLES.concat(MUSCLE_GROUPS.filter((m) => !TARGET_MUSCLES.includes(m) && targets[m] > 0)).map((m) => {
    const done = Math.round(week[m] * 100) / 100;
    return { muscle: m, done, target: targets[m], minimum: targets[m] > 0 ? Math.min(BUDGET_ADVICE.minimum, targets[m]) : 0, text: `${setsText(done)}/${setsText(targets[m])}` };
  });
  const short = MUSCLE_GROUPS.filter((m) => targets[m] > 0 && week[m] < targets[m] - EPS);
  const low = short.filter((m) => isRealShortfall(week[m], targets[m]));
  for (const m of low.slice(0, 3)) notes.push(`Je ${spokenMuscle(m)} ${verb(m, 'komt', 'komen')} op ${setsText(week[m])} van ${setsText(targets[m])}: meer past niet in deze week.`);
  return { days, r, targets, week, lines, short, low, notes, evidence: WEEK_RULES_EVIDENCE, ...(plan ? { plan } : {}) };
}

// De spieren van een groep uit de nadruk; de romp is de spier core.
export const groupMuscles = (g: FocusLevelGroup): readonly MuscleGroup[] => (g === 'romp' ? ['core'] : FOCUS_GROUPS[g]);

// De invoer van focusPlan (focusPlan.ts#focusPlanInput, de ene bouwer); de dagsoorten komen er per aanroep bij.
function planInput(input: WeekRulesInput, r: number): FocusPlanInput {
  return focusPlanInput({
    aim: input.aim,
    days: input.days,
    minutes: input.minutes,
    levels: input.levels ?? {},
    legHeavyDays: r,
    phaseId: input.phaseId,
    places: input.places,
    setsPerSession: input.setsPerSession,
    spareLegs: input.spareLegs,
    fewerPlacesWhenRunning: input.fewerPlacesWhenRunning,
    own: input.own,
    groupLevels: input.groupLevels,
  });
}

// De spieren van de groepen die echt op Meer staan (een geweigerde keuze staat op Normaal).
function moreMuscles(plan: FocusPlan): MuscleGroup[] {
  const out = new Set<MuscleGroup>();
  for (const [g, level] of Object.entries(plan.levels) as [FocusLevelGroup, string][]) if (level === 'meer') for (const m of groupMuscles(g)) out.add(m);
  return MUSCLE_GROUPS.filter((m) => out.has(m));
}

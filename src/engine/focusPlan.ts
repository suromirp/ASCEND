// ASCEND: nadruk als niveaus per groep (Krachtblok-wizard, docs/ontwerp/Krachtblok wizard ontwerp en bouwplan
// 2026-12-05.md, 3.2 tot 3.7; besluit docs/beslissingen/2026-12-05-krachtblok-wizard.md). Elke groep staat op
// Onderhouden, Normaal of Meer; er zijn nul tot drie plekken voor Meer. Dit rekent uit hoeveel directe sets per week
// elke groep krijgt, wat er zakt als het niet past, wat geweigerd wordt en waarom, en het doel per spier dat Forge slim
// en Week per spier lezen. Zonder niveau per groep rekent dit met niveau Gevorderd (en Ervaren is hier gelijk);
// Beginner geeft de grote groepen Normaal 8 en Meer 12 (fase 4, E4.15 en E4.20).
//
// Alleen voor een blok met `focus.levels`. Een blok met alleen de oude `focus.muscles` rekent zoals voorheen
// (muscleBudget.ts#focusTargets) en verandert niet.
//
// Puur en deterministisch: geen klok, geen opslag; bij gelijke stand wint FOCUS_LEVEL_GROUPS. Het plant niets en
// schrijft niets: een keuze voor de planning gaat altijd via een voorstel met Akkoord.

import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import type { StrengthLevel } from '../data/goalGrowth';
import { UPPER_HEAVY_FOUR, layoutKinds, regionDays, type BlockLayout, type DayKind } from './blockLayout';
import { FOCUS_LABEL, focusAllowed } from './focusAdvice';
import { slimMaxima, slimTargets } from './aimBudget';
import { BUDGET_ADVICE, legsForRunLoad, type Budget } from './muscleBudget';
import {
  FOCUS_LEVEL_GROUPS,
  MAX_FOCUS_MORE,
  SETS_PER_SESSION_ADVICE,
  type BudgetChange,
  type FocusLevel,
  type FocusLevelGroup,
  type FocusLevels,
  type FocusPlaces,
  type StrengthAim,
} from './strengthSettings';

export type PlanGroup = FocusLevelGroup;

// Directe sets per week per niveau. Een waarde die ontbreekt bestaat niet bij dat doel (kuit en romp hebben geen
// Onderhouden; borst en bil bij de berg geen Meer).
interface LevelSets {
  onderhouden?: number;
  normaal: number;
  meer?: number;
}

// Hypertrofie (3.4): rug, borst en benen 4, 10, 15; schouders 9 op Meer; armen en bil 2, 4, 6; kuit 4 en 6.
// Schouders Onderhouden is 4 en niet 3: R5 eist dat de spier met de halve sets erbij op minstens 4 komt, en de
// schouders opzij krijgen van geen grote oefening iets erbij (uitleg waar het ontwerp open is: de waarde gaat omhoog).
const SMALL: Record<'schouders' | 'armen' | 'bil' | 'kuit', LevelSets> = {
  schouders: { onderhouden: 4, normaal: 6, meer: 9 },
  armen: { onderhouden: 2, normaal: 4, meer: 6 },
  bil: { onderhouden: 2, normaal: 4, meer: 6 },
  kuit: { normaal: 4, meer: 6 },
};
const big = (normaal: number, meer?: number): LevelSets => ({ onderhouden: BUDGET_ADVICE.onderhoud, normaal, ...(meer !== undefined ? { meer } : {}) });

// Per doel. Maximale kracht: Normaal 8, Meer 10 (het plafond). Algemene fitheid: Normaal 6, Meer 9. Bij beide houden
// de kleine groepen de waarden van Hypertrofie (uitleg waar het ontwerp open is). Sterk voor de berg: de waarden uit
// 5.1 met Meer voor rug 15, schouders 9, benen 10, kuit 8, armen 6, romp 4; borst en bil zonder Meer.
const LEVEL_SETS: Record<StrengthAim, Partial<Record<PlanGroup, LevelSets>>> = {
  hypertrofie: { rug: big(10, 15), borst: big(10, 15), benen: big(10, 15), ...SMALL },
  kracht: { rug: big(8, 10), borst: big(8, 10), benen: big(8, 10), ...SMALL },
  fitheid: { rug: big(6, 9), borst: big(6, 9), benen: big(6, 9), ...SMALL },
  lopen_bergen: {
    rug: big(6, 15),
    borst: big(6),
    schouders: { onderhouden: 4, normaal: 6, meer: 9 },
    armen: { onderhouden: 2, normaal: 4, meer: 6 },
    benen: big(8, 10),
    bil: { onderhouden: 2, normaal: 4 },
    kuit: { normaal: 6, meer: 8 },
    romp: { normaal: 2, meer: 4 },
  },
};

// De bodem als Normaal zakt (3.4, stap 1): grote groepen 6, schouders 4, armen, bil en kuit 3; de romp 2.
// R5 (minstens 4 met de halve sets erbij) geldt niet voor de kuit: die krijgt van geen grote oefening iets erbij en
// blijft op zijn bodem van 3. Hoger maken breekt voorbeeld 1 uit 3.7 (47 van 48 wordt 48 van 48). Besluit
// 2026-12-05-krachtblok-fase-1-invulling.md; terug te draaien door FLOOR.kuit op 4 te zetten.
const FLOOR: Record<PlanGroup, number> = { rug: 6, borst: 6, benen: 6, schouders: 4, armen: 3, bil: 3, kuit: 3, romp: 2 };
// Stap 2: Meer zakt tot 12 bij de grote groepen, de kleine naar verhouding (12 van 15).
const MORE_FLOOR_RATIO = 12 / 15;
// Een uur is de maat voor Sets per training; 45 en 75 minuten naar verhouding.
const MINUTES_PER_MEASURE = 60;
// R4 en 3.5: vanaf zoveel beenzware loopdagen geen Meer voor benen en bil (Benen sparen bij veel lopen); vanaf
// drie zakt de beenregel ze naar hoogstens 6 (muscleBudget.ts#legsForRunLoad), en kan er een plek af.
const SPARE_LEGS_DAYS = 2;
const RUN_LOAD_DAYS = 3;
const LEGS_UNDER_LOAD = 6;
// De reden in budgetChanges die "terug naar het niveau" betekent: die rij heft een eigen doel op.
export const BACK_TO_LEVEL = 'terug naar het niveau';

export type FocusRefusal = 'te_veel' | 'geen_plek' | 'past_niet' | 'fase' | 'lopen' | 'geen_onderhouden' | 'geen_meer' | 'een_dag';

export interface FocusPlanInput {
  aim: StrengthAim;
  days: number;
  minutes: number;
  levels: FocusLevels;
  // Beenzware loop- of bergdagen in de week (legLoad.ts).
  legHeavyDays?: number;
  // De fase van je doel (focusAllowed: geen Meer voor benen en bil in Bergcapaciteit, Expeditieklaar en de afbouw).
  phaseId?: string;
  // De instellingen; zonder geldt het advies.
  places?: FocusPlaces;
  setsPerSession?: number;
  spareLegs?: boolean;
  fewerPlacesWhenRunning?: boolean;
  // Eigen doelen per spier uit Week per spier (ownTargets); die gaan voor het niveau (E1.14).
  own?: Partial<Record<MuscleGroup, number>>;
  // De dagsoorten van de opzet (blockLayout.ts#layoutKinds). Met: het bovenlichaam past alleen op de dagen die het
  // bovenlichaam trainen en benen en bil alleen op de dagen met benen (fase 2b). Zonder: alleen de ruimte van de week.
  dayKinds?: readonly DayKind[];
  // Je niveau met gewichten per groep (fase 4). Zonder, of zonder waarde voor een groep: Gevorderd.
  groupLevels?: Partial<Record<PlanGroup, StrengthLevel>>;
}

// De invoer van focusPlan uit losse velden, op één plek (I-393): weekFromRules, de wizard en aimTargets bouwen hem
// hier. Een veld zonder waarde blijft weg, zodat het advies geldt.
export interface FocusPlanFields {
  aim: StrengthAim;
  days: number;
  minutes: number;
  levels: FocusLevels;
  legHeavyDays: number;
  phaseId?: string | undefined;
  places?: FocusPlaces | undefined;
  setsPerSession?: number | undefined;
  spareLegs?: boolean | undefined;
  fewerPlacesWhenRunning?: boolean | undefined;
  own?: Partial<Record<MuscleGroup, number>> | undefined;
  // I-430 stap 3: het niveau van de start van het blok (groupLevelsFor). Zonder: Gevorderd, zoals voorheen.
  groupLevels?: Partial<Record<PlanGroup, StrengthLevel>> | undefined;
}

export function focusPlanInput(f: FocusPlanFields): FocusPlanInput {
  return {
    aim: f.aim,
    days: f.days,
    minutes: f.minutes,
    levels: f.levels,
    legHeavyDays: f.legHeavyDays,
    ...(f.phaseId ? { phaseId: f.phaseId } : {}),
    ...(f.places !== undefined ? { places: f.places } : {}),
    ...(f.setsPerSession !== undefined ? { setsPerSession: f.setsPerSession } : {}),
    ...(f.spareLegs !== undefined ? { spareLegs: f.spareLegs } : {}),
    ...(f.fewerPlacesWhenRunning !== undefined ? { fewerPlacesWhenRunning: f.fewerPlacesWhenRunning } : {}),
    ...(f.own ? { own: f.own } : {}),
    ...(f.groupLevels ? { groupLevels: f.groupLevels } : {}),
  };
}

export interface FocusPlan {
  // Directe sets per week per groep, alleen de groepen van dit doel.
  groups: Partial<Record<PlanGroup, number>>;
  // Het niveau dat echt geldt: een geweigerde keuze staat op Normaal.
  levels: Partial<Record<PlanGroup, FocusLevel>>;
  places: number;
  used: number;
  capacity: number;
  // Met dagsoorten: de ruimte voor het bovenlichaam (rug, borst, schouders, armen) en voor benen en bil.
  regions?: { upper: number; lower: number };
  total: number;
  refused: { group: PlanGroup; reason: FocusRefusal; text: string }[];
  // Groepen onder de waarde van hun niveau, in de vaste volgorde.
  lowered: PlanGroup[];
  // Stap 4: zonder Meer paste het niet, en alles zakte richting Onderhouden.
  holding: boolean;
  holdingText?: string;
  fits: boolean;
  // Het doel per spier, met de halve sets van grote oefeningen erbij voor de armen.
  targets: Budget;
}

// Je niveau met gewichten (fase 4, ontwerp 4.6): Beginner geeft de grote groepen (rug, borst, benen) hoogstens
// Normaal 8 en Meer 12, bij elk doel. Gevorderd en Ervaren rekenen met de waarden hierboven. De kleine groepen en de
// romp volgen geen niveau.
export const BEGINNER_SETS = { normaal: 8, meer: 12 } as const;
const BIG_GROUPS: ReadonlySet<PlanGroup> = new Set(['rug', 'borst', 'benen']);
function setsOf(input: Pick<FocusPlanInput, 'aim' | 'groupLevels'>, g: PlanGroup): LevelSets {
  const sets = LEVEL_SETS[input.aim][g]!;
  if (input.groupLevels?.[g] !== 'beginner' || !BIG_GROUPS.has(g)) return sets;
  return { ...sets, normaal: Math.min(sets.normaal, BEGINNER_SETS.normaal), ...(sets.meer !== undefined ? { meer: Math.min(sets.meer, BEGINNER_SETS.meer) } : {}) };
}

// Het niveau per groep uit één niveau of een niveau per onderdeel (4.8): rug, borst, schouders en armen volgen
// Bovenlichaam, benen, bil en kuit volgen Benen en bil; de romp volgt geen onderdeel.
export function groupLevelsFor(levels: { boven: StrengthLevel; benen: StrengthLevel }): Partial<Record<PlanGroup, StrengthLevel>> {
  return { rug: levels.boven, borst: levels.boven, schouders: levels.boven, armen: levels.boven, benen: levels.benen, bil: levels.benen, kuit: levels.benen };
}

// Normaal voor een grote groep bij dit doel en niveau, voor de zin in het voorstel ("Normaal wordt 10 sets per week
// in plaats van 8").
export function normalBigSets(aim: StrengthAim, level: StrengthLevel, group: 'rug' | 'borst' | 'benen' = 'rug'): number {
  return setsOf({ aim, groupLevels: { [group]: level } }, group).normaal;
}

const groupsOf = (aim: StrengthAim): PlanGroup[] => FOCUS_LEVEL_GROUPS.filter((g) => LEVEL_SETS[aim][g] !== undefined);
const labelOf = (g: PlanGroup): string => (g === 'romp' ? 'Romp' : FOCUS_LABEL[g]);
const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

// Fase 2b (docs/beslissingen/2026-12-05-krachtblok-fase-2b-capaciteit.md): de streken met hun eigen ruimte. Kuit en
// romp passen op elke dag en tellen alleen in de ruimte van de week.
const UPPER_GROUPS: ReadonlySet<PlanGroup> = new Set(['rug', 'borst', 'schouders', 'armen']);
const LOWER_GROUPS: ReadonlySet<PlanGroup> = new Set(['benen', 'bil']);
type Region = 'upper' | 'lower';
const REGION_WORDS: Record<Region, string> = { upper: 'je bovenlichaam', lower: 'je benen' };

// De ruimte per streek: het aantal dagen dat de streek traint keer de sets die in een training passen.
export function regionCapacity(kinds: readonly DayKind[], minutes: number, setsPerSession = SETS_PER_SESSION_ADVICE): { upper: number; lower: number } {
  const per = focusCapacity(1, minutes, setsPerSession);
  const d = regionDays(kinds);
  return { upper: d.upper * per, lower: d.lower * per };
}

export function focusCapacity(days: number, minutes: number, setsPerSession = SETS_PER_SESSION_ADVICE): number {
  const n = Math.max(0, Math.round(days));
  return n * Math.round((setsPerSession * Math.max(0, minutes)) / MINUTES_PER_MEASURE);
}

// De streek van een groep, alleen voor de groepen die een eigen ruimte hebben (kuit en romp passen op elke dag).
const regionOf = (g: PlanGroup): Region | undefined => (UPPER_GROUPS.has(g) ? 'upper' : LOWER_GROUPS.has(g) ? 'lower' : undefined);

// Het plafond per spier per training (muscleBudget.ts#BUDGET_ADVICE.sessionCap) keer de dagen van de streek: meer
// sets per week dan dit kan de week voor die groep niet plannen (I-426). Zonder dagsoorten of zonder dag geen grens.
export function groupDayRoom(g: PlanGroup, dayKinds: readonly DayKind[] | undefined): number {
  const region = regionOf(g);
  if (!region || !dayKinds) return Infinity;
  const n = regionDays(dayKinds)[region];
  return n > 0 ? n * BUDGET_ADVICE.sessionCap : Infinity;
}

// Mag deze groep op Meer, los van de plekken? Undefined als het mag, anders de reden.
function moreBlocked(aim: StrengthAim, g: PlanGroup, input: Pick<FocusPlanInput, 'phaseId' | 'legHeavyDays' | 'spareLegs' | 'dayKinds' | 'groupLevels'>): FocusRefusal | undefined {
  if (LEVEL_SETS[aim][g]?.meer === undefined) return 'geen_meer';
  if ((g === 'benen' || g === 'bil') && !focusAllowed(g, input.phaseId)) return 'fase';
  if ((g === 'benen' || g === 'bil') && (input.spareLegs ?? true) && (input.legHeavyDays ?? 0) >= SPARE_LEGS_DAYS) return 'lopen';
  // Een Meer dat op de dagen die er zijn niet meer sets geeft dan Normaal levert niets op en kost toch een plek.
  const sets = setsOf({ aim, groupLevels: input.groupLevels }, g);
  const room = groupDayRoom(g, input.dayKinds);
  // Onder veel lopen (drie of meer zware dagen) zakken benen en bil toch naar hoogstens 6: Meer geeft dan niets.
  const loadCap = (g === 'benen' || g === 'bil') && (input.legHeavyDays ?? 0) >= RUN_LOAD_DAYS ? LEGS_UNDER_LOAD : Infinity;
  const gain = (v: number) => Math.min(v, room, loadCap);
  if (gain(sets.meer!) <= gain(sets.normaal)) return loadCap <= room ? 'lopen' : 'een_dag';
  return undefined;
}

// Hoeveel plekken (3.3): nooit meer dan het aantal trainingen min één, nooit meer dan drie, en nooit meer dan er past
// met de rest op zijn bodem (wat je zelf op Onderhouden zet op zijn Onderhouden). Een plek telt voor elke groep even
// zwaar; de toets neemt de duurste groepen. Een vast aantal uit de instellingen gaat voor de rekensom.
export function focusPlaces(input: FocusPlanInput): number {
  if (input.places !== undefined && input.places !== 'auto') return input.places;
  const aim = input.aim;
  const capacity = focusCapacity(input.days, input.minutes, input.setsPerSession);
  const legLoad = (input.legHeavyDays ?? 0) >= RUN_LOAD_DAYS;
  let base = 0;
  const extra: number[] = [];
  for (const g of groupsOf(aim)) {
    const sets = setsOf(input, g);
    const own = input.levels[g] === 'onderhouden' && sets.onderhouden !== undefined;
    const floor = own ? sets.onderhouden! : Math.min(FLOOR[g], sets.normaal);
    base += floor;
    if (!own && moreBlocked(aim, g, input) === undefined) {
      const more = legLoad && (g === 'benen' || g === 'bil') ? Math.min(sets.meer!, LEGS_UNDER_LOAD) : sets.meer!;
      extra.push(more - floor);
    }
  }
  extra.sort((a, b) => b - a);
  let fit = 0;
  let total = base;
  for (const e of extra) {
    if (total + e > capacity) break;
    total += e;
    fit++;
  }
  let places = Math.max(0, Math.min(Math.round(input.days) - 1, MAX_FOCUS_MORE, fit));
  if (input.fewerPlacesWhenRunning && legLoad) places = Math.max(0, places - 1);
  return places;
}

// De plekken die een keuze kost: benen en bil samen op Meer kosten één plek (R1).
function placesUsed(more: readonly PlanGroup[]): number {
  return more.filter((g) => !(g === 'bil' && more.includes('benen'))).length;
}

// De weigering als Meer op de dagen van de streek geen set meer geeft dan Normaal (I-426, stap 1).
export const oneDayText = (group: PlanGroup): string => {
  const lowerBody = LOWER_GROUPS.has(group);
  return `${labelOf(group)} op Meer past niet op één ${lowerBody ? 'beendag' : 'bovendag'}. Meer vraagt een tweede ${lowerBody ? 'beenmoment' : 'bovenmoment'}.`;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function focusPlan(input: FocusPlanInput): FocusPlan {
  const aim = input.aim;
  const groups = groupsOf(aim);
  const capacity = focusCapacity(input.days, input.minutes, input.setsPerSession);
  const regions = input.dayKinds ? regionCapacity(input.dayKinds, input.minutes, input.setsPerSession) : undefined;
  const places = focusPlaces(input);
  const legLoad = (input.legHeavyDays ?? 0) >= RUN_LOAD_DAYS;
  const days = Math.max(0, Math.round(input.days));
  const where = `${days} ${days === 1 ? 'training' : 'trainingen'} van ${Math.round(input.minutes)} minuten`;
  const refused: FocusPlan['refused'] = [];
  const refuse = (group: PlanGroup, reason: FocusRefusal, region?: Region) => {
    const regionDaysOf = region && input.dayKinds ? regionDays(input.dayKinds)[region] : 0;
    const text = {
      te_veel: 'Hoogstens drie groepen op Meer.',
      geen_plek: `Geen plek meer: ${plural(places, 'plek', 'plekken')} bij ${where}.`,
      past_niet: region
        ? `Geen plek meer: ${lower(labelOf(group))} op Meer past niet in ${plural(regionDaysOf, 'training', 'trainingen')} voor ${REGION_WORDS[region]}.`
        : `Geen plek meer: ${lower(labelOf(group))} op Meer past niet in ${where}.`,
      fase: `${labelOf(group)} op Meer past niet in deze fase van je doel.`,
      lopen: `${labelOf(group)} op Meer niet bij twee of meer zware loopdagen in de week.`,
      geen_onderhouden: `${labelOf(group)} heeft geen Onderhouden.`,
      geen_meer: `${labelOf(group)} heeft bij dit doel geen Meer.`,
      een_dag: oneDayText(group),
    }[reason];
    refused.push({ group, reason, text });
  };

  // 1. Het niveau dat geldt. Een keuze die niet kan valt terug op Normaal, met de reden.
  const levels: Partial<Record<PlanGroup, FocusLevel>> = {};
  const more: PlanGroup[] = [];
  for (const g of groups) {
    const want = input.levels[g] ?? 'normaal';
    const sets = setsOf(input, g);
    if (want === 'onderhouden' && sets.onderhouden === undefined) {
      refuse(g, 'geen_onderhouden');
      levels[g] = 'normaal';
      continue;
    }
    if (want === 'meer') {
      const blocked = moreBlocked(aim, g, input);
      if (blocked) {
        refuse(g, blocked);
        levels[g] = 'normaal';
        continue;
      }
      if (placesUsed([...more, g]) > MAX_FOCUS_MORE) {
        refuse(g, 'te_veel');
        levels[g] = 'normaal';
        continue;
      }
      if (placesUsed([...more, g]) > places) {
        refuse(g, 'geen_plek');
        levels[g] = 'normaal';
        continue;
      }
      more.push(g);
    }
    levels[g] = want;
  }

  const startValue = (g: PlanGroup): number => {
    const sets = setsOf(input, g);
    const v = sets[levels[g] ?? 'normaal'] ?? sets.normaal;
    const loaded = legLoad && (g === 'benen' || g === 'bil') ? Math.min(v, LEGS_UNDER_LOAD) : v;
    // Nooit meer beloven dan de dagen van de streek kunnen dragen (I-426): de week plant dat toch niet.
    return Math.min(loaded, groupDayRoom(g, input.dayKinds));
  };

  // 2. Zakken als het niet past, in hele rondes (elke ronde één set per groep, in de vaste volgorde).
  let values: Partial<Record<PlanGroup, number>> = {};
  let holding = false;
  let fits = false;
  for (;;) {
    values = Object.fromEntries(groups.map((g) => [g, startValue(g)]));
    const sumOf = (who: (g: PlanGroup) => boolean) => groups.reduce((n, g) => n + (who(g) ? values[g] ?? 0 : 0), 0);
    // Welke ruimte te vol is: de week, het bovenlichaam of benen en bil (fase 2b). Een groep in een te volle ruimte
    // staat onder druk en zakt; de andere groepen blijven staan.
    const overWeek = () => sumOf(() => true) > capacity;
    const overRegion = (r: Region) => regions !== undefined && sumOf((g) => (r === 'upper' ? UPPER_GROUPS : LOWER_GROUPS).has(g)) > regions[r];
    const over = () => overWeek() || overRegion('upper') || overRegion('lower');
    const pressed = (): ((g: PlanGroup) => boolean) => {
      const week = overWeek();
      const upper = overRegion('upper');
      const lowerBody = overRegion('lower');
      return (g) => week || (upper && UPPER_GROUPS.has(g)) || (lowerBody && LOWER_GROUPS.has(g));
    };
    const round = (who: (g: PlanGroup) => boolean, floor: (g: PlanGroup) => number): boolean => {
      const press = pressed();
      let moved = false;
      for (const g of groups) {
        if (!who(g) || !press(g) || values[g]! <= floor(g)) continue;
        values[g] = values[g]! - 1;
        moved = true;
      }
      return moved;
    };
    const normal = (g: PlanGroup) => levels[g] === 'normaal';
    const isMore = (g: PlanGroup) => levels[g] === 'meer';
    const normalFloor = (g: PlanGroup) => Math.min(FLOOR[g], startValue(g));
    const moreFloor = (g: PlanGroup) => Math.max(setsOf(input, g).normaal, Math.round(setsOf(input, g).meer! * MORE_FLOOR_RATIO));
    const keepFloor = (g: PlanGroup) => Math.min(setsOf(input, g).onderhouden ?? FLOOR[g], startValue(g));
    while (over() && round(normal, normalFloor));
    while (over() && more.length > 0 && round(isMore, moreFloor));
    const press = pressed();
    const last = [...more].reverse().find((g) => press(g));
    if (over() && last !== undefined) {
      // 3. Ook met Meer op 12 past het niet: de laatste op Meer in de te volle ruimte valt af, met de reden.
      more.splice(more.indexOf(last), 1);
      const region: Region | undefined = overWeek() ? undefined : UPPER_GROUPS.has(last) ? 'upper' : 'lower';
      refuse(last, 'past_niet', region);
      levels[last] = 'normaal';
      continue;
    }
    if (over()) {
      // 4. Zonder Meer past het nog niet: verder naar Onderhouden.
      holding = true;
      while (over() && round(normal, keepFloor));
    }
    fits = !over();
    break;
  }

  const total = groups.reduce((n, g) => n + (values[g] ?? 0), 0);
  const lowered = groups.filter((g) => values[g]! < startValue(g));
  return {
    groups: values,
    levels,
    places,
    used: placesUsed(more),
    capacity,
    ...(regions ? { regions } : {}),
    total,
    refused,
    lowered,
    holding,
    ...(holding ? { holdingText: 'In deze week houd je vast wat je hebt. Groeien vraagt meer tijd.' } : {}),
    fits,
    targets: targetsFromGroups(aim, values, input),
  };
}

// De dagsoorten waarmee focusPlan rekent (fase 2b): die van de opzet (blockLayout.ts#layoutKinds). Bij Automatisch en
// 4 trainingen met niveaus: past het bovenlichaam niet op twee bovendagen (een groep zakt of een Meer valt af) en met
// boven, onder, boven, zonder benen wel helemaal, dan kiest dit die opzet. Zonder niveaus nooit (E2.1).
export { UPPER_HEAVY_FOUR };
export function focusDayKinds(input: Omit<FocusPlanInput, 'dayKinds'> & { layout?: BlockLayout }, r = input.legHeavyDays ?? 0): DayKind[] {
  const kinds = layoutKinds(input.layout, input.days, r, input.aim);
  const auto = input.layout === undefined || input.layout === 'auto';
  if (!auto || Math.round(input.days) !== 4 || Object.keys(input.levels).length === 0) return kinds;
  // `layout` gaat mee in de invoer; focusPlan kijkt er niet naar.
  const rest: FocusPlanInput = input;
  const upperShort = (p: FocusPlan) => p.lowered.some((g) => UPPER_GROUPS.has(g)) || p.refused.some((x) => x.reason === 'past_niet' && UPPER_GROUPS.has(x.group));
  if (!upperShort(focusPlan({ ...rest, dayKinds: kinds }))) return kinds;
  const alt = focusPlan({ ...rest, dayKinds: UPPER_HEAVY_FOUR });
  return alt.fits && alt.lowered.length === 0 && !alt.refused.some((x) => x.reason === 'past_niet' || x.reason === 'een_dag') ? [...UPPER_HEAVY_FOUR] : kinds;
}

// Van directe sets per groep naar een doel per spier:
// - elke spier van een groep krijgt de sets van die groep; een gedeelde spier (schouders achter in rug en schouders,
//   bil in benen en bil) het hoogste (R2);
// - biceps en triceps krijgen de helft van de sets van rug en borst erbij (roeien en drukken tellen voor hen half,
//   muscleVolume.ts#weightOf); uitleg waar het ontwerp open is: zo komt een arm op Normaal met 4 directe sets op 9,
//   wat de week vult met 4 directe sets en de rest uit roeien en drukken;
// - de scheen houdt zijn doel uit je doel; alles begrensd op de maxima van je doel (aimBudget.ts#slimMaxima), ook een
//   gedeelde spier: bij de berg blijven de schouders achter op 9 als de rug op Meer staat;
// - daarna de beenregel (drie of meer beenzware loopdagen) en je eigen doelen.
function targetsFromGroups(aim: StrengthAim, v: Partial<Record<PlanGroup, number>>, input: FocusPlanInput): Budget {
  const out = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
  const g = (k: PlanGroup) => v[k] ?? 0;
  const direct: Partial<Record<MuscleGroup, number>> = {
    lats: g('rug'),
    upper_back: g('rug'),
    rear_delts: Math.max(g('rug'), g('schouders')),
    chest: g('borst'),
    side_delts: g('schouders'),
    biceps: g('armen'),
    triceps: g('armen'),
    quadriceps: g('benen'),
    hamstrings: g('benen'),
    glutes: Math.max(g('benen'), g('bil')),
    calves: g('kuit'),
    core: g('romp'),
  };
  const half: Partial<Record<MuscleGroup, number>> = { biceps: g('rug') / 2, triceps: g('borst') / 2 };
  const max = slimMaxima(aim);
  for (const m of MUSCLE_GROUPS) {
    const value = (direct[m] ?? 0) + (half[m] ?? 0);
    out[m] = max[m] > 0 ? Math.min(value, max[m]) : value;
  }
  out.tibialis = slimTargets(aim).tibialis;
  const legs = legsForRunLoad(out, input.legHeavyDays ?? 0);
  for (const [m, to] of Object.entries(input.own ?? {}) as [MuscleGroup, number][]) legs[m] = to;
  return legs;
}

// Eigen doelen uit budgetChanges (append-only, alleen gelezen): per spier de laatste rij vanaf het begin van het blok.
// Een rij met de reden BACK_TO_LEVEL heft het eigen doel op.
export function ownTargets(rows: readonly BudgetChange[] | undefined, from: string): Partial<Record<MuscleGroup, number>> {
  const out: Partial<Record<MuscleGroup, number>> = {};
  for (const row of rows ?? []) {
    if (row.date < from) continue;
    if (row.reason === BACK_TO_LEVEL) delete out[row.muscle];
    else out[row.muscle] = row.to;
  }
  return out;
}

// Het oordeel in woorden (3.2), overal gelijk: op de pagina, het blad en in Week per spier.
export type FocusVerdictId = 'te_weinig' | 'vasthouden' | 'vooruit' | 'groeien' | 'ruim';
export function focusVerdict(sets: number): { id: FocusVerdictId; text: string; warn: boolean } {
  if (sets < 4) return { id: 'te_weinig', text: 'te weinig', warn: true };
  if (sets < 6) return { id: 'vasthouden', text: 'vasthouden', warn: false };
  if (sets < 10) return { id: 'vooruit', text: 'genoeg om vooruit te gaan', warn: false };
  if (sets < 13) return { id: 'groeien', text: 'genoeg om te groeien', warn: false };
  return { id: 'ruim', text: 'ruim', warn: false };
}

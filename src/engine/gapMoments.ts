// ASCEND: het gat tot je doeltijd, op vaste momenten en nooit als vraag (docs/beslissingen/2026-12-14-doeltijd-vaste-
// momenten.md, ontwerp docs/visie/Ontwerp Slaap en doeltijd 2026-12-14.md, deel B, I-435).
//
// "Het doel blijft het doel": niets hier schrijft iets op het doel of vraagt iets. TARGET-TIME blijft zoals het is
// (één Liever niet geldt voor dat getal) en dit is geen tweede vraag: alleen een droge zin, met dezelfde rekening als
// de kaart op Ascend (`raceOutlook`, `outlookSaid`, `formatRaceTime`). Geen tweede rekening, en nooit de woorden
// ambitieus, onrealistisch of haalbaar over je doel.
//
// Gebouwd zijn moment 1 (onder het veld van de doeltijd), moment 2 (na een test die je verwachte tijd echt verschuift)
// en moment 4 (het wedstrijdtempo op je verwachte tijd, vanaf het wedstrijdblok). Moment 3 (één rij op Vandaag, halverwege)
// wacht op het antwoord van de eigenaar (vraag 17) en is niet gebouwd.
//
// Puur: geen React, geen IndexedDB.

import type { TrainingGoal } from '../models/goals';
import { type GrowthChoice } from '../data/goalGrowth';
import { daysBetween, formatDateNL, mondayOfWeek, addDays } from '../utils/dates';
import { goalDetailsOf, isRaceGoal } from './goalLabels';
import { formatPace, outlookSaid, raceOutlook, type RaceOutlook, type RacePaces } from './racePaces';
import { formatRaceTime, RIEGEL_MAX_KM, TEST_NOISE } from './racePrediction';
import { RACE_BLOCK_WEEKS } from './raceBlock';

// "Het gat tot je doeltijd noemen": afwezig of onbekend = op vaste momenten (advies).
export type GapMode = 'moments' | 'setting' | 'never';
export const resolveGapMoments = (v: unknown): GapMode => (v === 'setting' || v === 'never' ? v : 'moments');

// Een verschuiving van de verwachte tijd die groter is dan de ruis tussen twee tests (3,5%) zegt iets nieuws. Dit is
// niet PREDICTION_SPREAD (2,5%): die bepaalt wat de kaart "past" noemt en blijft zoals hij is.
export const GAP_NEWS_SHIFT = TEST_NOISE;

export interface GapGoal {
  goalId: string;
  km: number;
  targetMinutes: number;
  raceDate: string;
}

const growthWord = (growth: GrowthChoice) => (growth === 'careful' ? 'voorzichtige' : 'gemiddelde');
const dayOf = (iso: string) => formatDateNL(iso).replace(/ \d{4}$/, '');

// Het doel waar de zinnen over gaan: de eerstvolgende actieve hardloopwedstrijd met een afstand, een doeltijd en een
// datum die nog komt. Dezelfde voorwaarden als de kaart op Ascend (engine/raceReadiness.ts#speedAt).
export function gapGoalOf(goals: readonly TrainingGoal[], today: string): GapGoal | undefined {
  const found = goals
    .filter((g) => g.status === 'active' && !!g.targetDate && g.targetDate > today && isRaceGoal(g))
    .map((g) => ({ g, d: goalDetailsOf(g) }))
    .filter(({ d }) => !!d.targetMinutes && !!d.distanceKm && d.distanceKm <= RIEGEL_MAX_KM && (d.variant === '5k' || d.variant === '10k' || d.variant === 'half'))
    .sort((a, b) => (a.g.targetDate ?? '').localeCompare(b.g.targetDate ?? ''))[0];
  if (!found) return undefined;
  return { goalId: found.g.id, km: found.d.distanceKm as number, targetMinutes: found.d.targetMinutes as number, raceDate: found.g.targetDate as string };
}

interface Outlooked { expected: number; outlook: RaceOutlook }

// Eén rekening: verwachte tijd nu en op de wedstrijddag, bij gemiddelde of voorzichtige groei. Niets bij een twijfeltest
// (die wacht op een antwoord), zonder weken tot de dag, of zonder verwachte tijd.
function outlookOf(paces: RacePaces | undefined, target: number, raceDate: string, today: string, growth: GrowthChoice): Outlooked | undefined {
  if (!paces?.race || paces.doubtful) return undefined;
  const weeks = daysBetween(today, raceDate) / 7;
  if (weeks <= 0) return undefined;
  return { expected: paces.race.minutes, outlook: raceOutlook(paces.race.minutes, target, weeks, growth) };
}

export interface GapInput {
  paces: RacePaces | undefined;
  km: number;
  targetMinutes: number | undefined;
  raceDate: string | undefined;
  today: string;
  growth: GrowthChoice;
  // Na een korte nacht (engine/sleepPattern.ts#shortSleepNow) zwijgen moment 2 en 4.
  afterShortNight?: boolean;
}

// Moment 1: onder het veld van de doeltijd, als je hem zet of wijzigt. Alleen met een tellende test, en alleen als je
// doeltijd buiten de band ligt: ligt hij erin, dan is er niets te melden.
export function setTimeSentence(i: GapInput): string | undefined {
  if (!i.targetMinutes || !i.raceDate) return undefined;
  const o = outlookOf(i.paces, i.targetMinutes, i.raceDate, i.today, i.growth);
  if (!o || o.outlook.holds) return undefined;
  return `Je verwachte tijd nu is ${formatRaceTime(o.expected)}. Rond ${dayOf(i.raceDate)} haal je bij ${growthWord(i.growth)} groei ${outlookSaid(o.outlook, i.km)}. Je doeltijd blijft zoals jij hem kiest.`;
}

export interface NewTestInput extends GapInput {
  // Dezelfde berekening zonder de nieuwe test: de test ervoor.
  previous: RacePaces | undefined;
}

// Moment 2: in het blad "Dit betekent je test", alleen als de test echt iets nieuws zegt: je verwachte tijd schuift meer
// dan de testruis (GAP_NEWS_SHIFT) naar sneller terwijl je doeltijd nog buiten de band ligt, of je doeltijd komt van buiten
// naar binnen de band. Een test gelijk aan de vorige, een langzamere test en een doel dat al binnen de band lag leveren niets op.
export function newTestSentence(i: NewTestInput): string | undefined {
  if (i.afterShortNight || !i.targetMinutes || !i.raceDate) return undefined;
  const now = outlookOf(i.paces, i.targetMinutes, i.raceDate, i.today, i.growth);
  const before = outlookOf(i.previous, i.targetMinutes, i.raceDate, i.today, i.growth);
  if (!now || !before) return undefined;
  const diff = before.expected - now.expected;
  if (diff <= 0) return undefined;
  const faster = diff / before.expected > GAP_NEWS_SHIFT;
  const entersBand = !before.outlook.holds && now.outlook.holds;
  if (!((faster && !now.outlook.holds) || entersBand)) return undefined;
  return `Deze test zet je verwachte tijd op ${formatRaceTime(now.expected)}, ${formatRaceTime(diff)} sneller dan de vorige. Bij ${growthWord(i.growth)} groei haal je rond ${dayOf(i.raceDate)} ${outlookSaid(now.outlook, i.km)}.`;
}

// Moment 4: vanaf het wedstrijdblok (acht weken voor de wedstrijdweek) staat het wedstrijdtempo op je verwachte tijd, niet
// op een doeltijd die ver ervoor ligt. Alleen tekst: de planning, de workouts en het tempo van je trainingen veranderen niet.
// `paces` zijn de tempo's voor de afstand van het doel (pacesFromLogs met die km); `date` is de dag van de training.
export function racePaceSentence(i: { goal: GapGoal | undefined; paces: RacePaces | undefined; date: string; afterShortNight?: boolean }): string | undefined {
  const g = i.goal;
  if (i.afterShortNight || !g || !i.paces?.race || i.paces.doubtful) return undefined;
  const blockStart = addDays(mondayOfWeek(g.raceDate), -7 * RACE_BLOCK_WEEKS);
  if (i.date < blockStart || i.date > g.raceDate) return undefined;
  const km = String(Math.round(g.km * 10) / 10).replace('.', ',');
  const expected = i.paces.race.minutes;
  return `Wedstrijdtempo op je verwachte tijd: ${formatRaceTime(expected)} op ${km} km, ongeveer ${formatPace((expected * 60) / g.km)} per km.`;
}

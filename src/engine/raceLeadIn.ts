// ASCEND: de aanloop naar het wedstrijdblok (I-450 stap 3, docs/visie/Ontwerp Weg naar een wedstrijd met doeltijd
// 2026-12-14.md, deel C). Stuurt een hardloopwedstrijd met doeltijd je plan en kent de planning alleen het wedstrijdblok
// van acht weken (engine/raceBlock.ts), dan is er in de weken ervoor geen tempowerk: rustige loop, lange duurloop, en
// op een goede dag heuvels. Dit stelt een aanloop voor, nooit stil: per golf van vier weken tot het blok twee weken
// drempel (de tempoloop met korte drempelblokken), een week heuvels en een lichte week (duurloop met versnellingen).
// Eén stevige training per week, de rustige en de lange loop blijven, de testlopen en het blok zelf veranderen niet.
// Het doel en de doeltijd blijven wat ze zijn; de tempo's komen uit je testloop (engine/racePaces.ts), nooit uit de
// doeltijd.
//
// Het register `raceLeadIn` (AppSettings.raceLeadIn) is wat jij met Akkoord bewaarde. Zonder dat register zet
// applyRaceBlocks een tempoloop buiten het blok terug naar een rustige loop; met het register leest hij de aanloop.
// Een register voor een doel of een datum die niet meer klopt telt niet (bij het lezen, niet in de opslag). Net als
// engine/calmStart.ts een register in de module: de planningsronde, het voorbeeld van een voorstel en de opening zien
// hetzelfde (state/planningSync.ts zet het, withDurationScope geeft het mee aan een voorbeeld).
//
// Puur: geen React, geen IndexedDB.

import type { Advice } from './adviceShared';
import type { RaceBlock } from './raceBlock';
import type { PlannedSession, SessionTemplate } from '../models/training';
import { addDays, formatWeekdayDayMonthNL, mondayOfWeek } from '../utils/dates';
import { templateSport } from './sports';

// Een golf van vier weken: twee drempel, een heuvels, een licht.
export const LEAD_IN_WAVE_WEEKS = 4;
// Pas bij drie loopjes per week of meer (het ontwerp, deel B): met twee loopjes levert de bodem of een derde rustige
// loop meer op dan stevig werk.
export const RACE_LEAD_IN_MIN_RUNS = 3;
// Minstens twee weken tussen vandaag en het blok, anders valt er niets te doen.
const MIN_DAYS_BEFORE_BLOCK = 14;
export const RACE_LEAD_IN_RULE = 'RACE-LEAD-IN';
export const RACE_LEAD_IN_TITLE = 'Aanloop naar je wedstrijd';
export const raceLeadInOfferId = (goalId: string, raceDate: string): string => `aanloop:${goalId}:${raceDate}`;

export type RaceLeadInMode = 'drempel' | 'plan';
// Het advies bij een wedstrijd met doeltijd als doel dat stuurt: drempel en heuvels.
export function resolveRaceLeadInMode(raw: unknown): RaceLeadInMode {
  return raw === 'plan' ? 'plan' : 'drempel';
}

export interface RaceLeadIn {
  goalId: string;
  // De datum van de wedstrijd waarvoor je Akkoord gaf: verschuift die, dan vervalt het register.
  raceDate: string;
  // De maandag waarop de aanloop begint.
  from: string;
  choice: 'drempel';
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isMonday = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso && d.getUTCDay() === 1;
};

export function parseRaceLeadIn(raw: unknown): RaceLeadIn | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.goalId !== 'string' || r.goalId === '' || r.choice !== 'drempel') return undefined;
  if (typeof r.raceDate !== 'string' || !DATE.test(r.raceDate) || typeof r.from !== 'string' || !DATE.test(r.from) || !isMonday(r.from)) return undefined;
  return { goalId: r.goalId, raceDate: r.raceDate, from: r.from, choice: 'drempel' };
}

// Het register zoals het bewaard is (state/planningSync.ts), of zoals een voorstel het zou zetten.
let current: RaceLeadIn | undefined;
export function setRaceLeadIn(raw: unknown): void {
  current = parseRaceLeadIn(raw);
}
export function currentRaceLeadIn(): RaceLeadIn | undefined {
  return current;
}

export type LeadInKind = 'drempel' | 'heuvels' | 'licht';
const KIND_BY_POSITION: readonly LeadInKind[] = ['drempel', 'drempel', 'heuvels', 'licht'];

// Wat voor week dit is in de aanloop van dit blok: alleen voor de weken vanaf `from` tot het blok, en alleen als het
// register bij dit doel en deze wedstrijddatum hoort.
export function leadInKindOn(date: string, blocks: readonly RaceBlock[], leadIn: RaceLeadIn | undefined = current): LeadInKind | undefined {
  if (!leadIn) return undefined;
  const block = blocks.find((b) => b.goalId === leadIn.goalId && b.raceDate === leadIn.raceDate && b.priority !== 'verkenning');
  const week = mondayOfWeek(date);
  if (!block || week < leadIn.from || week >= block.blockStart) return undefined;
  const weeks = Math.round((Date.parse(`${week}T12:00:00Z`) - Date.parse(`${leadIn.from}T12:00:00Z`)) / (7 * 86_400_000));
  return KIND_BY_POSITION[weeks % LEAD_IN_WAVE_WEEKS];
}

// Een training die een loopje is: niet kracht, niet herstel, wel hardlopen.
export function isRunTemplate(t: SessionTemplate | undefined): boolean {
  return !!t && t.type !== 'strength' && t.type !== 'recovery' && templateSport(t) === 'running';
}

export function raceLeadInLines(block: Pick<RaceBlock, 'blockStart'>): string[] {
  return [
    `Tot je wedstrijdblok op ${formatWeekdayDayMonthNL(block.blockStart)}: twee weken drempel, een week heuvels, een lichte week.`,
    'Je rustige en je lange loop blijven. Eén stevige training per week.',
    'Je doel en je doeltijd blijven zoals ze zijn. De tempo\'s komen uit je testloop.',
  ];
}

export const RACE_LEAD_IN_EXPLANATION =
  'In de weken voor je wedstrijdblok wisselt je stevige training tussen drempel en heuvels. Eerst een voorstel, pas na Akkoord verandert er iets. Wat je al deed en wat je zelf vastzette blijft staan.';

// Het voorstel op Vandaag. `blocks` zijn de wedstrijdblokken van de planning (raceBlocks), `anchor` de dag van het doel
// dat het plan stuurt: is dat een tocht, dan is de aanloop van de tocht en komt dit niet. `responded`: de ids met een
// antwoord (Akkoord of Liever niet); dan komt het niet terug.
export function raceLeadInAdvice(input: {
  blocks: readonly RaceBlock[];
  anchor?: string;
  today: string;
  mode: RaceLeadInMode;
  register: RaceLeadIn | undefined;
  planned: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  responded?: (id: string) => boolean;
}): Advice[] {
  if (input.mode === 'plan' || input.anchor) return [];
  const block = input.blocks
    .filter((b) => b.priority !== 'verkenning' && b.targetMinutes !== undefined && b.blockStart >= addDays(input.today, MIN_DAYS_BEFORE_BLOCK))
    .sort((a, b) => a.raceDate.localeCompare(b.raceDate))[0];
  if (!block) return [];
  if (input.register && input.register.goalId === block.goalId && input.register.raceDate === block.raceDate) return [];
  const id = raceLeadInOfferId(block.goalId, block.raceDate);
  if (input.responded?.(id)) return [];
  // Drie loopjes of meer in een week van de aanloop, en een plek voor de stevige training.
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const monday = mondayOfWeek(input.today);
  const runsIn = (week: string) => input.planned.filter((s) => s.status !== 'skipped' && mondayOfWeek(s.scheduledDate) === week && isRunTemplate(byId.get(s.templateId))).length;
  const next = addDays(monday, 7);
  const week = next < block.blockStart && runsIn(next) > 0 ? next : monday;
  if (runsIn(week) < RACE_LEAD_IN_MIN_RUNS) return [];
  const lines = raceLeadInLines(block);
  return [{
    id,
    trigger: 'plan_update',
    ruleId: RACE_LEAD_IN_RULE,
    title: RACE_LEAD_IN_TITLE,
    brief: lines[0],
    effect: `${lines[0]} ${lines[1]} ${lines[2]} Met Liever niet blijft je plan zoals het is en krijg je er geen vraag meer over.`,
    why: 'Wie naar een wedstrijd traint, heeft meer aan stevig werk in de weken ervoor dan aan alleen rustige kilometers. Eén stevige training per week, nooit twee, en de lichte week houdt de benen fris. Omdat dit je planning verandert, gebeurt het alleen na jouw Akkoord.',
    priority: 2,
    raceLeadIn: { goalId: block.goalId, raceDate: block.raceDate, from: monday, choice: 'drempel' },
  }];
}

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

import type { RaceBlock } from './raceBlock';
import type { SessionTemplate } from '../models/training';
import { mondayOfWeek } from '../utils/dates';
import { templateSport } from './sports';

// Een golf van vier weken: twee drempel, een heuvels, een licht.
export const LEAD_IN_WAVE_WEEKS = 4;
// Pas bij drie loopjes per week of meer (het ontwerp, deel B): met twee loopjes levert de bodem of een derde rustige
// loop meer op dan stevig werk.
export const RACE_LEAD_IN_MIN_RUNS = 3;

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
export function leadInKindOn(date: string, blocks: readonly Pick<RaceBlock, 'goalId' | 'raceDate' | 'blockStart' | 'priority'>[], leadIn: RaceLeadIn | undefined = current): LeadInKind | undefined {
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

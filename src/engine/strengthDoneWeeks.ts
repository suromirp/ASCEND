// ASCEND: gedaan tegenover gepland per week voor de krachttrainingen van een blok, op één plek (I-430 stap 2; I-426 en
// I-428 lezen dit later ook, besluit 2026-12-14-afspraken-ontwerpen-ronde-1.md punt 2).
//
// Wat het plan zelf weghaalde telt niet als uitval: een training die ASCEND uit de planning haalde (een bodemweek, een
// nieuw blok, ontdubbelen), de oude rij van een verplaatste training, ziek, vakantie, de afbouw voor een race en een
// samengevoegde gast. Dat beslist de ene functie `weekLogs.ts#leftOutOfCount`, die de aanroeper meegeeft. Een week
// waarin het plan zelf minder vroeg (een lichte week voor kracht, een rustweek van het loopprogramma: `quietWeek`) telt
// helemaal niet mee, en een week zonder krachtlog ook niet: vakantie en ziek geven dus nooit een voorstel.
// Wat jij oversloeg of liet liggen telt wel: gepland en niet gedaan.
//
// Puur: geen React, geen opslag, geen klok.

import type { PlannedSession, SessionLog } from '../models/training';
import { addDays, mondayOfWeek } from '../utils/dates';
import { workSetsOfLog } from './muscleBudget';

export interface StrengthWeekSession {
  id: string;
  templateId: string;
  scheduledDate: string;
  // Er is een log dat naar deze geplande training wijst.
  logged: boolean;
  // De werksets die Forge die dag voor deze training plande.
  plannedSets: number;
}

export interface StrengthDoneWeek {
  // De maandag.
  weekStart: string;
  // De geplande krachttrainingen van het blok die meetellen (niet door het plan weggehaald).
  sessions: StrengthWeekSession[];
  plannedSets: number;
  // De werksets van alle krachtlogs van die week, zoals je ze deed.
  doneSets: number;
  // Per krachtlog met werksets: hoeveel.
  trainingSets: number[];
}

export function strengthDoneWeeks(args: {
  planned: readonly PlannedSession[];
  logs: readonly SessionLog[];
  // De trainingen van het blok.
  templateIds: ReadonlySet<string>;
  // weekLogs.ts#leftOutOfCount: wat het plan zelf weghaalde.
  leftOut: (id: string) => boolean;
  plannedSetsOf: (session: PlannedSession) => number;
  quietWeek?: (monday: string) => boolean;
  // Vanaf de week van `from`, tot voor de week van `before`.
  from: string;
  before: string;
}): StrengthDoneWeek[] {
  const end = mondayOfWeek(args.before);
  const loggedIds = new Set(args.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const out: StrengthDoneWeek[] = [];
  for (let monday = mondayOfWeek(args.from); monday < end; monday = addDays(monday, 7)) {
    const sunday = addDays(monday, 6);
    const logs = args.logs.filter((l) => l.type === 'strength' && l.completedDate >= monday && l.completedDate <= sunday);
    if (logs.length === 0 || args.quietWeek?.(monday)) continue;
    const sessions = args.planned
      .filter((s) => args.templateIds.has(s.templateId) && s.scheduledDate >= monday && s.scheduledDate <= sunday && !args.leftOut(s.id))
      .map((s) => ({ id: s.id, templateId: s.templateId, scheduledDate: s.scheduledDate, logged: loggedIds.has(s.id), plannedSets: args.plannedSetsOf(s) }));
    const plannedSets = sessions.reduce((n, s) => n + s.plannedSets, 0);
    if (plannedSets <= 0) continue;
    const trainingSets = logs.map(workSetsOfLog).filter((n) => n > 0);
    out.push({ weekStart: monday, sessions, plannedSets, doneSets: trainingSets.reduce((a, b) => a + b, 0), trainingSets });
  }
  return out;
}

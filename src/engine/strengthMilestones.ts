// ASCEND: welke krachtmijlpalen je haalde, uit je echte sets (Krachtblok-wizard fase 4, ontwerp 4.4, E4.5 tot
// en met E4.9, R25 tot en met R36). Puur: geen React, geen opslag, geen klok (de dag komt van de aanroeper).
//
// Gehaald is uit echte sets, nooit uit een schatting: twee trainingen, minstens zeven dagen uit elkaar, elk met een
// werkset (`isWorkSet` op `effectiveStrengthData`) op of boven het gewicht voor minstens 5 herhalingen. De oefening
// komt uit `exerciseKey` (id, naam of alias), zodat dezelfde oefening onder twee namen één reeks is (R27).
//
// Drie soorten:
// - een tilmijlpaal: een trede uit data/strengthMilestones.ts in de kolom van je figuur. Alleen stang en halters,
//   alleen de oefeningen van die rij. Zonder bekend figuur (bron terugval) geen enkele, ook geen optrekken (E4.5);
//   zonder lichaamsgewicht alleen optrekken (R25).
// - volhouden: 50, 150 en 300 krachttrainingen en je eerste Krachtblok afgemaakt. Toestellen tellen mee.
// - eigen vooruitgang: je gewicht voor 5 herhalingen een kwart boven je start op die oefening, ook op een toestel.
//
// Wat hier gevonden wordt, komt als rij in een lijst die alleen groeit (newMilestoneRows): wat er al staat wordt
// nooit herschreven of weggehaald, ook niet als je gewicht, je figuur, de lijst of een log later verandert (E4.9).
// Een krachttraining is een log met minstens één werkset, wat de bron ook is (eigen invoer, MacroFactor).

import { BODY_KG_MAX, BODY_KG_MIN, ENDURANCE_COUNTS, LIFT_MILESTONES, MILESTONE_DAYS_APART, MILESTONE_REPS, PROGRESS_FACTOR, PROGRESS_START_SESSIONS, partOfExerciseId, type LiftMilestone, type StrengthPart } from '../data/strengthMilestones';
import type { SessionLog, SetLog } from '../models/training';
import type { WeightEntry } from '../models/metrics';
import { isFigure, type StrengthMilestoneRow } from '../models/strengthMilestone';
import type { Figure, ResolvedFigure } from './figureSettings';
import { effectiveStrengthData } from './exerciseCorrection';
import { exerciseKey } from './strengthHistory';
import { cleanExerciseName } from './exerciseMatch';
import { isWorkSet } from './workSets';
import { daysBetween } from '../utils/dates';
import { formatNumberNL } from '../utils/number';

const EPS = 1e-9;

// --- de krachttrainingen ----------------------------------------------------------------------------------------

type Log = Pick<SessionLog, 'id' | 'completedDate' | 'completedAt' | 'strengthData' | 'exerciseCorrections'>;

// Een set die telt voor gewicht voor 5: een werkset met echte herhalingen, zonder band en zonder houden.
const repSet = (s: SetLog): boolean => typeof s.reps === 'number' && Number.isFinite(s.reps) && s.seconds === undefined && s.band === undefined;

// Een set die een training laat meetellen: een werkset met minstens één echte herhaling, zonder band en zonder houden
// (Warden fase 4). Een lege werkset of alleen een hold maakt van een log geen krachttraining.
const countedSet = (s: SetLog | undefined): boolean => !!s && isWorkSet(s) && repSet(s) && s.reps > 0;
const hasCountedSet = (log: Log): boolean => (effectiveStrengthData(log) ?? []).some((e) => Array.isArray(e?.sets) && e.sets.some(countedSet));

const byTime = (a: Log, b: Log): number => a.completedDate.localeCompare(b.completedDate) || (a.completedAt ?? '').localeCompare(b.completedAt ?? '') || a.id.localeCompare(b.id);

// De krachttrainingen tot en met vandaag, oudste eerst, elk log één keer. Met een onderdeel alleen de trainingen
// met een werkset op een oefening van dat onderdeel (E4.19).
export function strengthTrainings<T extends Log>(logs: readonly T[], today: string, part?: StrengthPart): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const log of logs) {
    if (!log || typeof log.completedDate !== 'string' || log.completedDate > today || seen.has(log.id)) continue;
    if (part ? !entriesOf(log).some((e) => e.part === part && e.sets.some(countedSet)) : !hasCountedSet(log)) continue;
    seen.add(log.id);
    out.push(log);
  }
  return out.sort(byTime);
}

interface Entry {
  key: string;
  name: string;
  part?: StrengthPart;
  resistance?: string;
  sets: SetLog[];
}

function entriesOf(log: Log): Entry[] {
  const out: Entry[] = [];
  for (const e of effectiveStrengthData(log) ?? []) {
    if (!e || !Array.isArray(e.sets)) continue;
    const { key, exercise } = exerciseKey(e.exerciseId ?? '', e.exerciseName ?? '');
    out.push({ key, name: cleanExerciseName(e.exerciseName ?? '') || exercise?.name || key, part: exercise ? partOfExerciseId(exercise.id) : undefined, resistance: exercise?.resistance, sets: e.sets.filter((s) => s && isWorkSet(s)) });
  }
  return out;
}


// --- lichaamsgewicht --------------------------------------------------------------------------------------------

// Je lichaamsgewicht op een dag: de laatste weging op of voor die dag, anders de eerste erna. Undefined zonder
// enige weging. Niet begrensd; liftNeedKg rekent met hoogstens 113.
export function bodyKgOn(date: string, weights: readonly WeightEntry[]): number | undefined {
  return weightLookup(weights)(date);
}

// Dezelfde regel als bodyKgOn, maar één keer sorteren en dan binair zoeken (Warden fase 4: de oude lus liep voor elke
// training, oefening en trede alle wegingen langs). Bij dezelfde dag geldt de laatste in de lijst; de sortering is
// stabiel, dus dat blijft zo.
export function weightLookup(weights: readonly WeightEntry[]): (date: string) => number | undefined {
  const sorted = weights
    .filter((w) => !!w && typeof w.kg === 'number' && w.kg > 0 && typeof w.date === 'string')
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return (date) => {
    if (sorted.length === 0) return undefined;
    // De eerste index met een dag na `date`.
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].date <= date) lo = mid + 1;
      else hi = mid;
    }
    return (lo > 0 ? sorted[lo - 1] : sorted[0]).kg;
  };
}

// Het gewicht waarmee een trede rekent: hoogstens 113 kg (E4.7).
export const cappedBodyKg = (kg: number): number => Math.min(kg, BODY_KG_MAX);

// De zin bij een lichaamsgewicht onder 50 of boven 113 kg, of bij geen gewicht (R25).
export function bodyWeightNote(bodyKg: number | undefined): string | undefined {
  if (bodyKg === undefined) return 'Vul je gewicht in, dan tellen ook je tilmijlpalen.';
  if (bodyKg < BODY_KG_MIN || bodyKg > BODY_KG_MAX) return 'Je gewicht valt buiten waar deze treden voor gemaakt zijn.';
  return undefined;
}

// De zin als het figuur niet bekend is (bron terugval, E4.5).
export const FIGURE_NOTE = 'Kies man of vrouw, dan tellen je tilmijlpalen.';

// Het figuur waarmee de treden tellen: alleen bij een eigen keuze of een koppeling, nooit bij de terugval.
export const milestoneFigure = (resolved: ResolvedFigure): Figure | undefined => (resolved.source === 'fallback' ? undefined : resolved.figure);

// --- tilmijlpalen -----------------------------------------------------------------------------------------------

export const liftMilestoneId = (lift: LiftMilestone['id'], step: number): string => `lift:${lift}:${step}`;
const rowId = (milestoneId: string, figure?: Figure): string => (figure ? `${milestoneId}|${figure}` : milestoneId);

// Het gewicht dat een trede vraagt bij dit lichaamsgewicht (zonder afronding).
export const liftNeedKg = (lift: LiftMilestone, figure: Figure, step: number, bodyKg: number): number => lift.steps[figure][step - 1] * cappedBodyKg(bodyKg);

interface Hit { log: Log; weightKg?: number; reps: number; bodyKg?: number }

// De beste set van een training voor een trede, of undefined.
function liftHit(log: Log, entries: readonly Entry[], lift: LiftMilestone, figure: Figure, step: number, body: number | undefined): Hit | undefined {
  const sets = entries.filter((e) => lift.exerciseIds.includes(e.key)).flatMap((e) => e.sets.filter(repSet));
  if (lift.measure === 'reps') {
    const need = lift.steps[figure][step - 1];
    const best = sets.filter((s) => s.reps >= need).sort((a, b) => b.reps - a.reps)[0];
    return best ? { log, reps: best.reps, ...(best.weightKg ? { weightKg: best.weightKg } : {}) } : undefined;
  }
  if (body === undefined) return undefined;
  const need = liftNeedKg(lift, figure, step, body);
  const best = sets
    .filter((s) => s.reps >= MILESTONE_REPS && typeof s.weightKg === 'number' && s.weightKg + EPS >= need)
    .sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0) || b.reps - a.reps)[0];
  return best ? { log, weightKg: best.weightKg, reps: best.reps, bodyKg: cappedBodyKg(body) } : undefined;
}

// De tweede training die telt: de eerste die minstens zeven dagen na de eerste geldige training valt.
function secondHit(hits: Hit[]): Hit | undefined {
  const first = hits[0];
  return first ? hits.find((h) => daysBetween(first.log.completedDate, h.log.completedDate) >= MILESTONE_DAYS_APART) : undefined;
}

// --- eigen vooruitgang ------------------------------------------------------------------------------------------

export const progressMilestoneId = (key: string): string => `vooruitgang:${key}`;

// Het gewicht dat telt voor eigen vooruitgang: een kwart boven de start, naar boven op 0,5 kg.
export const progressGoalKg = (startKg: number): number => Math.ceil(startKg * PROGRESS_FACTOR * 2 - EPS) / 2;

export interface ExerciseProgress {
  key: string;
  name: string;
  part?: StrengthPart;
  // De middelste van de eerste drie trainingen; undefined zolang er nog geen drie zijn.
  startKg?: number;
  goalKg?: number;
  // Je zwaarste set voor 5 in de laatste training op deze oefening.
  lastKg: number;
  lastDate: string;
  lastLogId: string;
  // De trainingen op deze oefening met een gewicht voor 5, oudste eerst.
  sessions: { log: Log; kg: number; reps: number }[];
}

// Alle oefeningen met gewicht (ook toestellen, niet eigen gewicht of hulp) en per training je zwaarste werkset
// voor minstens 5 herhalingen.
export function exerciseProgress(logs: readonly Log[], today: string): ExerciseProgress[] {
  return progressOf(strengthTrainings(logs, today), entriesOf);
}

// Hetzelfde voor trainingen die al gekozen zijn, met de oefeningen per log uit een cache van de aanroeper.
function progressOf(trainings: readonly Log[], entries: (log: Log) => Entry[]): ExerciseProgress[] {
  const map = new Map<string, ExerciseProgress>();
  for (const log of trainings) {
    const best = new Map<string, { kg: number; reps: number; entry: Entry }>();
    for (const e of entries(log)) {
      if (e.resistance === 'bodyweight' || e.resistance === 'assisted_bodyweight') continue;
      for (const s of e.sets) {
        if (!repSet(s) || s.reps < MILESTONE_REPS || typeof s.weightKg !== 'number' || !(s.weightKg > 0)) continue;
        const was = best.get(e.key);
        if (!was || s.weightKg > was.kg || (s.weightKg === was.kg && s.reps > was.reps)) best.set(e.key, { kg: s.weightKg, reps: s.reps, entry: e });
      }
    }
    for (const [key, b] of best) {
      const p = map.get(key) ?? { key, name: b.entry.name, part: b.entry.part, lastKg: b.kg, lastDate: log.completedDate, lastLogId: log.id, sessions: [] };
      p.sessions.push({ log, kg: b.kg, reps: b.reps });
      // De naam zoals het laatste log hem noemt (4.4: gebonden aan de oefening zoals het log hem noemt).
      p.name = b.entry.name;
      p.lastKg = b.kg;
      p.lastDate = log.completedDate;
      p.lastLogId = log.id;
      map.set(key, p);
    }
  }
  for (const p of map.values()) {
    if (p.sessions.length < PROGRESS_START_SESSIONS) continue;
    const first = p.sessions.slice(0, PROGRESS_START_SESSIONS).map((s) => s.kg).sort((a, b) => a - b);
    p.startKg = first[Math.floor(PROGRESS_START_SESSIONS / 2)];
    p.goalKg = progressGoalKg(p.startKg);
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

// --- alles wat gehaald is ---------------------------------------------------------------------------------------

export interface MilestoneInput {
  logs: readonly SessionLog[];
  // De wegingen die de app gebruikt (engine/bodyWeight.ts#weightsInUse).
  weights: readonly WeightEntry[];
  // Uit milestoneFigure(resolveFigure(...)): undefined bij de terugval.
  figure: Figure | undefined;
  // De krachtblokken (StrengthProgramStrategy), voor Eerste Krachtblok afgemaakt.
  blocks?: readonly { startDate: string; plannedEndDate?: string }[];
  today: string;
}

// Alles wat de logs nu halen, als rij. Deterministisch: dezelfde invoer geeft dezelfde rijen met dezelfde id.
export function reachedMilestones(input: MilestoneInput): StrengthMilestoneRow[] {
  const { logs, weights, figure, today } = input;
  const trainings = strengthTrainings(logs, today);
  const rows: StrengthMilestoneRow[] = [];
  // Per training één keer de oefeningen en het lichaamsgewicht, niet voor elke trede opnieuw.
  const entryCache = new Map<Log, Entry[]>();
  const entries = (log: Log): Entry[] => {
    let e = entryCache.get(log);
    if (!e) { e = entriesOf(log); entryCache.set(log, e); }
    return e;
  };

  if (figure) {
    const bodyOn = weightLookup(weights);
    const bodies = trainings.map((log) => bodyOn(log.completedDate));
    for (const lift of LIFT_MILESTONES) {
      for (const step of [1, 2, 3]) {
        const hits = trainings.map((log, i) => liftHit(log, entries(log), lift, figure, step, bodies[i])).filter((h): h is Hit => !!h);
        const second = secondHit(hits);
        if (!second) continue;
        const milestoneId = liftMilestoneId(lift.id, step);
        rows.push({
          id: rowId(milestoneId, figure), milestoneId, clearedDate: second.log.completedDate, sourceSessionLogId: second.log.id,
          ...(second.weightKg !== undefined ? { weightKg: second.weightKg } : {}), reps: second.reps,
          ...(second.bodyKg !== undefined ? { bodyKg: second.bodyKg } : {}), figure,
        });
      }
    }
  }

  for (const count of ENDURANCE_COUNTS) {
    const log = trainings[count - 1];
    if (log) rows.push({ id: `volhouden:${count}`, milestoneId: `volhouden:${count}`, clearedDate: log.completedDate, sourceSessionLogId: log.id });
  }

  const block = firstFinishedBlock(input.blocks ?? [], trainings, today);
  if (block) rows.push({ id: 'volhouden:blok', milestoneId: 'volhouden:blok', clearedDate: block.completedDate, sourceSessionLogId: block.id });

  for (const p of progressOf(trainings, entries)) {
    if (p.startKg === undefined || p.goalKg === undefined) continue;
    const goal = p.goalKg;
    const hits: Hit[] = p.sessions.slice(PROGRESS_START_SESSIONS).filter((s) => s.kg + EPS >= goal).map((s) => ({ log: s.log, weightKg: s.kg, reps: s.reps }));
    const second = secondHit(hits);
    if (!second) continue;
    const milestoneId = progressMilestoneId(p.key);
    rows.push({ id: milestoneId, milestoneId, clearedDate: second.log.completedDate, sourceSessionLogId: second.log.id, weightKg: second.weightKg, reps: second.reps, exerciseKey: p.key, exerciseName: p.name, startKg: p.startKg });
  }

  return rows.sort((a, b) => a.clearedDate.localeCompare(b.clearedDate) || a.id.localeCompare(b.id));
}

// Het eerste blok dat voorbij is (einddatum op of voor vandaag) en waarin je minstens één krachttraining deed. De
// rij wijst naar de laatste training in dat blok.
function firstFinishedBlock(blocks: readonly { startDate: string; plannedEndDate?: string }[], trainings: Log[], today: string): Log | undefined {
  const done = blocks
    .filter((b) => b && typeof b.startDate === 'string' && typeof b.plannedEndDate === 'string' && b.plannedEndDate <= today)
    .sort((a, b) => (a.plannedEndDate ?? '').localeCompare(b.plannedEndDate ?? ''));
  for (const b of done) {
    const inBlock = trainings.filter((t) => t.completedDate >= b.startDate && t.completedDate <= (b.plannedEndDate ?? ''));
    if (inBlock.length > 0) return inBlock[inBlock.length - 1];
  }
  return undefined;
}

// De rijen die erbij komen: wat nu gehaald is en nog niet in de lijst staat. Wat er staat blijft staan (E4.9).
export function newMilestoneRows(stored: readonly StrengthMilestoneRow[], input: MilestoneInput): StrengthMilestoneRow[] {
  const have = new Set(stored.map((r) => r.id));
  return reachedMilestones(input).filter((r) => !have.has(r.id));
}

// De rijen die bij deze training horen: alleen die krijgen een regel op de afronding (R36). Rijen die na een import
// of bij de eerste keer openen uit oude logs komen, hebben een ander log en geven geen melding.
export const milestonesOfLog = (rows: readonly StrengthMilestoneRow[], logId: string): StrengthMilestoneRow[] => rows.filter((r) => r.sourceSessionLogId === logId);

// --- onderdelen -------------------------------------------------------------------------------------------------

const LIFT_BY_ID = new Map(LIFT_MILESTONES.map((l) => [l.id, l]));

export interface ParsedMilestone {
  kind: 'lift' | 'volhouden' | 'blok' | 'vooruitgang';
  lift?: LiftMilestone;
  step?: number;
  count?: number;
  key?: string;
}

export function parseMilestoneId(id: string): ParsedMilestone | undefined {
  const [kind, a, b] = id.split(':');
  if (kind === 'lift') {
    const lift = LIFT_BY_ID.get(a as LiftMilestone['id']);
    const step = Number(b);
    return lift && [1, 2, 3].includes(step) ? { kind: 'lift', lift, step } : undefined;
  }
  if (kind === 'volhouden') return a === 'blok' ? { kind: 'blok' } : Number.isInteger(Number(a)) && Number(a) > 0 ? { kind: 'volhouden', count: Number(a) } : undefined;
  if (kind === 'vooruitgang' && id.length > 'vooruitgang:'.length) return { kind: 'vooruitgang', key: id.slice('vooruitgang:'.length) };
  return undefined;
}

// Het onderdeel van een rij: de tilmijlpaal van zijn oefening, eigen vooruitgang van de oefening. Volhouden hoort
// bij geen onderdeel.
export function partOfRow(row: Pick<StrengthMilestoneRow, 'milestoneId'>): StrengthPart | undefined {
  const p = parseMilestoneId(row.milestoneId);
  if (p?.kind === 'lift') return p.lift?.part;
  if (p?.kind === 'vooruitgang' && p.key) return partOfExerciseId(p.key);
  return undefined;
}

// --- teksten (nooit een geschat maximum, nooit een rangwoord, E4.12) ---------------------------------------------

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

// "3 december", met het jaar als het niet het jaar van vandaag is. Puur: vandaag komt van de aanroeper.
export function milestoneDate(iso: string, today: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${iso.slice(0, 4) === today.slice(0, 4) ? '' : ` ${y}`}`;
}

const kg = (n: number): string => `${formatNumberNL(n, 2)} kg`;
const ratio = (n: number): string => formatNumberNL(n, 2);
const ORDINAL = ['eerste', 'tweede', 'derde'];
// "Keer je gewicht" klopt alleen als de trede met je echte gewicht rekende: boven 113 kg rekent hij met 113 (E4.7),
// en dan noemt de zin de trede (Warden fase 4). De rij bewaart het begrensde gewicht, dus 113 telt als begrensd.
const ratioHolds = (row: StrengthMilestoneRow): boolean => row.bodyKg !== undefined && row.bodyKg < BODY_KG_MAX;

// De rij in de lijst gehaald: "Squat: 100 kg voor 5, dat is 1,25 keer je gewicht. 3 december."
export function clearedLine(row: StrengthMilestoneRow, today: string): string {
  const date = milestoneDate(row.clearedDate, today);
  const p = parseMilestoneId(row.milestoneId);
  if (p?.kind === 'lift' && p.lift && p.step && isFigure(row.figure)) {
    const step = p.lift.steps[row.figure][p.step - 1];
    if (p.lift.measure === 'reps') return `${p.lift.label}: ${row.reps ?? step} keer${row.weightKg ? ` met ${kg(row.weightKg)} extra` : ''}. ${date}.`;
    const what = ratioHolds(row) ? `dat is ${ratio(step)} keer je gewicht` : `de ${ORDINAL[p.step - 1]} trede`;
    return `${p.lift.label}: ${kg(row.weightKg ?? 0)} voor ${row.reps ?? MILESTONE_REPS}, ${what}. ${date}.`;
  }
  if (p?.kind === 'volhouden') return `${p.count} krachttrainingen. ${date}.`;
  if (p?.kind === 'blok') return `Je eerste Krachtblok afgemaakt. ${date}.`;
  if (p?.kind === 'vooruitgang') return `${row.exerciseName ?? 'Oefening'}: ${kg(row.weightKg ?? 0)} voor ${row.reps ?? MILESTONE_REPS}. Je begon op ${kg(row.startKg ?? 0)}. ${date}.`;
  return `Mijlpaal. ${date}.`;
}

// De ene regel op de afronding van de training die hem haalde: "Mijlpaal: 1,25 keer je gewicht op de squat."
export function doneLine(row: StrengthMilestoneRow): string {
  const p = parseMilestoneId(row.milestoneId);
  if (p?.kind === 'lift' && p.lift && p.step && isFigure(row.figure)) {
    const step = p.lift.steps[row.figure][p.step - 1];
    if (p.lift.measure === 'reps') return `Mijlpaal: ${step} keer ${p.lift.inSentence}.`;
    return ratioHolds(row) ? `Mijlpaal: ${ratio(step)} keer je gewicht op ${p.lift.inSentence}.` : `Mijlpaal: de ${ORDINAL[p.step - 1]} trede op ${p.lift.inSentence}.`;
  }
  if (p?.kind === 'volhouden') return `Mijlpaal: ${p.count} krachttrainingen.`;
  if (p?.kind === 'blok') return 'Mijlpaal: je eerste Krachtblok afgemaakt.';
  if (p?.kind === 'vooruitgang') return `Mijlpaal: een kwart meer op ${row.exerciseName ?? 'deze oefening'} dan bij je start.`;
  return 'Mijlpaal gehaald.';
}

// De eerstvolgende stap op eigen vooruitgang: "Nog 5 kg voor 5 herhalingen op Leg Press."
// (de naam zoals je laatste log hem noemt)
// Undefined als de start nog niet bekend is of het gewicht al gehaald is.
export function nextProgressLine(p: ExerciseProgress): string | undefined {
  if (p.goalKg === undefined || p.lastKg + EPS >= p.goalKg) return undefined;
  return `Nog ${kg(p.goalKg - p.lastKg)} voor ${MILESTONE_REPS} herhalingen op ${p.name}.`;
}

// De eerstvolgende trede op een tilmijlpaal: "Nog 7,5 kg voor 5 herhalingen". Rekent met je gewicht van nu (R26),
// naar boven op 0,5 kg. Undefined zonder figuur, zonder gewicht (behalve optrekken) of als alle treden gehaald zijn.
export function nextLiftLine(lift: LiftMilestone, figure: Figure | undefined, bodyKg: number | undefined, rows: readonly StrengthMilestoneRow[], bestKg: number | undefined): string | undefined {
  if (!figure) return undefined;
  const step = [1, 2, 3].find((s) => !rows.some((r) => r.id === rowId(liftMilestoneId(lift.id, s), figure)));
  if (!step) return undefined;
  if (lift.measure === 'reps') return `${lift.label}: ${lift.steps[figure][step - 1]} keer met je eigen gewicht.`;
  if (bodyKg === undefined) return undefined;
  const need = Math.ceil(liftNeedKg(lift, figure, step, bodyKg) * 2 - EPS) / 2;
  const missing = need - (bestKg ?? 0);
  if (bestKg === undefined || missing <= EPS) return `${lift.label}: ${kg(need)} voor ${MILESTONE_REPS} herhalingen.`;
  return `${lift.label}: nog ${kg(missing)} voor ${MILESTONE_REPS} herhalingen.`;
}

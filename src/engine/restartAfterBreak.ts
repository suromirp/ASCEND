// ASCEND: Rustig terug beginnen na een pauze (Krachtblok-wizard fase 6, ontwerp hoofdstuk 8). Na zoveel dagen zonder
// krachtlog (advies 28) stelt de app voor de eerste weken terug minder sets te doen: week één de helft, week twee
// driekwart, daarna je gewone blok. Alleen sets: het gewicht na een pauze komt uit Na een pauze lichter beginnen
// (strengthModel.ts, 5% minder kracht na meer dan vier weken), zodat er geen tweede rekenregel voor het gewicht bijkomt
// en niets stapelt (besluit 2026-12-07-krachtblok-fase-6-sets-en-geen-gewicht.md).
//
// Dezelfde markering als de lichte week (`forgePlan[blok].lightWeeks`, met `from: 'pauze'`): de planner beweegt niet,
// alleen Forge en Week per spier lezen hem (lightWeek.ts#lightPlanOn). Akkoord schrijft rijen, Liever niet de dag van
// je laatste krachtlog in `restartAsked`, Stoppen zet `undoneAt` op de resterende weken. Logs, je niveau en je
// mijlpalen blijven zoals ze zijn.
//
// Puur: geen React, geen opslag (storage/blockEndWrite.ts schrijft).

import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { addDays, daysBetween, mondayOfWeek } from '../utils/dates';
import { isoMoment, normalizeStrengthSettings, resolveStrengthSettings, RESTART_DAYS_ADVICE, type ForgePlanEntry, type StrengthSettings } from './strengthSettings';
import { lightRow, lightSets, shareWord, withLightWeek } from './lightWeek';
import { activeStrengthStrategy } from './strengthProgram';
import { dayMonth } from './strengthBlock';

// Week één de helft van de sets, week twee driekwart (8.2). Zonder gewicht vallen de tussenstappen van een lange pauze
// samen: de derde week met alle sets was alleen nog het gewicht en is gewoon je blok.
export const RESTART_WEEKS: readonly number[] = [0.5, 0.75];
// Boven deze leeftijd telt de pauze na zoveel dagen (8.1). De app kent nu geen leeftijd; zonder leeftijd geldt de keuze.
export const RESTART_OLDER_AGE = 65;
export const RESTART_OLDER_DAYS = 14;
// Langer dan 8 weken is een lange pauze, langer dan een jaar krijgt een regel erbij (R50).
const LONG_DAYS = 56;
const VERY_LONG_DAYS = 365;
// Na meer dan zoveel dagen zonder kracht begint het voorstel van Forge 5% lichter (strengthModel.ts#LIGHTER_AFTER_DAYS).
const FORGE_LIGHTER_AFTER_DAYS = 28;
// Hoe ver vooruit een geplande krachttraining het voorstel laat komen (R49: bij de eerstvolgende training).
const AHEAD_DAYS = 6;

export const RESTART_EYEBROW = 'Kracht';
export const RESTART_TITLE = 'Rustig terug beginnen';
export const RESTART_ROW_TITLE = 'Rustig terug beginnen';
export const RESTART_TOGGLE = 'Begin rustig terug';
export const RESTART_STOP = 'Stoppen met rustig terug';
export const RESTART_KEEP_LINE = 'Je niveau en je mijlpalen blijven zoals ze zijn.';
export const RESTART_LONG_LINE = 'Na zo\'n lange pauze is dit een voorzichtig begin. Kies gerust lichter, de app rekent mee met wat je doet.';
export const RESTART_DECLINE_LINE = 'Liever niet: je traint meteen met al je sets.';
// Zonder getal: de drempel is instelbaar (Warden fase 6, punt 5).
export const RESTART_WHY_LINE = 'Na een pauze zakt je kracht een beetje. Het komt snel terug.';

export interface RestartPlan {
  days: number;
  // Per week het deel van de sets.
  weeks: number[];
  // Langer dan 8 weken.
  long: boolean;
  // Langer dan een jaar (R50).
  veryLong: boolean;
}

// De drempel in dagen: de keuze (advies 28), boven 65 jaar hoogstens 14.
export function restartThreshold(chosen: number = RESTART_DAYS_ADVICE, age?: number): number {
  return typeof age === 'number' && age > RESTART_OLDER_AGE ? Math.min(chosen, RESTART_OLDER_DAYS) : chosen;
}

// De regel (8.2): korter dan de drempel niets, anders de weken.
export function restartPlan(daysSince: number, threshold: number): RestartPlan | undefined {
  if (!Number.isFinite(daysSince) || daysSince < threshold) return undefined;
  return { days: daysSince, weeks: [...RESTART_WEEKS], long: daysSince > LONG_DAYS, veryLong: daysSince > VERY_LONG_DAYS };
}

// De dag van je laatste krachtlog tot en met vandaag; lopen telt niet (R44).
export function lastStrengthDate(logs: readonly Pick<SessionLog, 'type' | 'completedDate'>[], today: string): string | undefined {
  let last: string | undefined;
  for (const l of logs) {
    if (l.type !== 'strength' || !l.completedDate || l.completedDate > today) continue;
    if (!last || l.completedDate > last) last = l.completedDate;
  }
  return last;
}

// De eerstvolgende geplande krachttraining vanaf vandaag, binnen een week, die nog niet gedaan is.
export function nextStrengthSession(args: {
  planned: readonly PlannedSession[];
  templates: readonly { id: string; type?: SessionTemplate['type'] }[];
  logs: readonly Pick<SessionLog, 'plannedSessionId'>[];
  today: string;
}): PlannedSession | undefined {
  const strength = new Set(args.templates.filter((t) => t.type === 'strength').map((t) => t.id));
  const logged = new Set(args.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const until = addDays(args.today, AHEAD_DAYS);
  return [...args.planned]
    .filter((s) => strength.has(s.templateId) && (s.status === 'planned' || s.status === 'moved') && !logged.has(s.id) && s.scheduledDate >= args.today && s.scheduledDate <= until)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
}

export interface RestartDue {
  // Het blok waar de rijen in komen.
  blockId: string;
  // Je laatste krachtlog: wat deze pauze is (Liever niet onthoudt hem).
  lastDate: string;
  days: number;
  threshold: number;
  weeks: number[];
  veryLong: boolean;
  // De maandag van de eerste week: de week van de eerstvolgende krachttraining.
  weekStart: string;
  // De eerstvolgende krachttraining, voor het voorbeeld (E6.7).
  next: Pick<PlannedSession, 'id' | 'templateId' | 'scheduledDate'>;
  // Begint Forge na deze pauze toch al 5% lichter (Na een pauze lichter beginnen).
  forgeLighter: boolean;
}

const entriesOf = (model: unknown): [string, ForgePlanEntry][] => Object.entries(normalizeStrengthSettings(model)?.forgePlan ?? {});

// Is deze pauze al beantwoord: Liever niet op dezelfde laatste krachtlog, of een rij uit een pauze die na die log
// geschreven is (ook als je daarna stopte).
function answered(model: unknown, lastDate: string): boolean {
  for (const [, entry] of entriesOf(model)) {
    if (entry.restartAsked && entry.restartAsked >= lastDate) return true;
    if ((entry.lightWeeks ?? []).some((r) => r.from === 'pauze' && r.at.slice(0, 10) > lastDate)) return true;
  }
  return false;
}

// Moet Rustig terug beginnen nu gevraagd worden? Alleen met de instelling aan, een blok, een pauze van minstens de
// drempel sinds je laatste krachtlog, een geplande krachttraining in de komende week en een pauze die nog niet
// beantwoord is.
export function restartDue(args: {
  model: unknown;
  logs: readonly SessionLog[];
  planned: readonly PlannedSession[];
  templates: readonly { id: string; type?: SessionTemplate['type'] }[];
  strategies: readonly StrengthProgramStrategy[];
  today: string;
  age?: number;
}): RestartDue | undefined {
  const { model, logs, planned, templates, strategies, today, age } = args;
  const s = resolveStrengthSettings(normalizeStrengthSettings(model));
  if (!s.restartAfterBreak) return undefined;
  const strategy = activeStrengthStrategy([...strategies]);
  if (!strategy) return undefined;
  const lastDate = lastStrengthDate(logs, today);
  if (!lastDate) return undefined;
  const days = daysBetween(lastDate, today);
  const threshold = restartThreshold(s.restartDays, age);
  const plan = restartPlan(days, threshold);
  if (!plan || answered(model, lastDate)) return undefined;
  const next = nextStrengthSession({ planned, templates, logs, today });
  if (!next) return undefined;
  return {
    blockId: strategy.id,
    lastDate,
    days,
    threshold,
    weeks: plan.weeks,
    veryLong: plan.veryLong,
    weekStart: mondayOfWeek(next.scheduledDate),
    next: { id: next.id, templateId: next.templateId, scheduledDate: next.scheduledDate },
    forgeLighter: s.lighterAfterBreak && days > FORGE_LIGHTER_AFTER_DAYS,
  };
}

// --- de woorden ----------------------------------------------------------------------------------------------------

// "6 weken", "10 dagen", "meer dan een jaar".
function agoWords(days: number): string {
  if (days > VERY_LONG_DAYS) return 'meer dan een jaar';
  if (days < 14) return `${days} dagen`;
  return `${Math.floor(days / 7)} weken`;
}

// "Deze week: de helft van je sets. Volgende week: driekwart. Daarna je gewone blok."
export function restartPlanLine(weeks: readonly number[], weekStart: string, today: string): string {
  const thisWeek = weekStart === mondayOfWeek(today);
  const parts = weeks.map((f, i) => {
    const lead = i === 0 ? (thisWeek ? 'Deze week' : `De week van ${dayMonth(weekStart, today)}`) : i === 1 ? (thisWeek ? 'Volgende week' : 'De week erna') : `Week ${i + 1}`;
    return i === 0 ? `${lead}: ${shareWord(f)} van je sets.` : `${lead}: ${shareWord(f)}.`;
  });
  return `${parts.join(' ')} Daarna je gewone blok.`;
}

// Het voorbeeld uit de eerstvolgende training (E6.7): de eerste oefening waar de sets echt minder worden.
export function restartExample(slots: readonly Pick<ExercisePrescription, 'exerciseName' | 'sets' | 'setTargets'>[], factor: number): string | undefined {
  for (const slot of slots) {
    const sets = slot.setTargets && slot.setTargets.length > 0 ? slot.setTargets.length : slot.sets;
    const fewer = lightSets(sets, factor);
    if (Number.isFinite(sets) && fewer < sets) return `${slot.exerciseName}: ${fewer} ${fewer === 1 ? 'set' : 'sets'} in plaats van ${sets}.`;
  }
  return undefined;
}

export interface RestartView {
  eyebrow: string;
  title: string;
  // "Je laatste krachttraining was 6 weken geleden."
  fact: string;
  planLine: string;
  example?: string;
  weightLine: string;
  // Waarom, de lange pauze, je niveau.
  lines: string[];
}

// De zinnen van het blad (8.3). `slots`: de oefeningen van de eerstvolgende training zoals Forge ze geeft.
export function restartView(due: RestartDue, args: { today: string; slots: readonly Pick<ExercisePrescription, 'exerciseName' | 'sets' | 'setTargets'>[] }): RestartView {
  const example = restartExample(args.slots, due.weeks[0] ?? 1);
  return {
    eyebrow: RESTART_EYEBROW,
    title: RESTART_TITLE,
    fact: `Je laatste krachttraining was ${agoWords(due.days)} geleden.`,
    planLine: restartPlanLine(due.weeks, due.weekStart, args.today),
    ...(example ? { example } : {}),
    weightLine: due.forgeLighter ? 'Je gewicht begint 5% lichter, zoals altijd na een pauze van meer dan vier weken.' : 'Je gewicht blijft zoals Forge het uitrekent.',
    lines: [
      RESTART_WHY_LINE,
      ...(due.veryLong ? [RESTART_LONG_LINE] : []),
      RESTART_KEEP_LINE,
    ],
  };
}

// --- schrijven (puur: de nieuwe instellingen; opslaan doet storage/blockEndWrite.ts) -------------------------------

// Een rij uit een pauze die nog geldt (niet gestopt), in welk blok ook.
const activeRestartRows = (model: unknown) =>
  entriesOf(model).flatMap(([, e]) => (e.lightWeeks ?? []).filter((r) => r.from === 'pauze' && !r.undoneAt));

// Staat er een herstartweek in deze week of later? Dan biedt het blokeinde geen lichte week aan (Warden fase 6, punt 7).
export function restartWeekActive(model: unknown, today: string): boolean {
  const monday = mondayOfWeek(today);
  return activeRestartRows(model).some((r) => mondayOfWeek(r.weekStart) >= monday);
}

// Akkoord (E6.3): per week een rij met `from: 'pauze'` in `blockId`, achteraan. Geen gewicht.
// `blockId` gaat voor: aan het blokeinde komen de rijen in het nieuwe blok. Staat er voor een week al een actieve rij
// uit een pauze (twee tikken, of twee tabbladen), dan komt er geen tweede bij.
export function restartAccepted(model: StrengthSettings | undefined, due: Pick<RestartDue, 'weekStart' | 'weeks'> & { blockId?: string }, now: string, blockId?: string): StrengthSettings {
  const id = blockId ?? due.blockId;
  let next: StrengthSettings = { ...(model ?? {}) };
  if (!id) return next;
  const taken = new Set(activeRestartRows(model).map((r) => mondayOfWeek(r.weekStart)));
  due.weeks.forEach((f, i) => {
    const monday = addDays(mondayOfWeek(due.weekStart), 7 * i);
    if (taken.has(monday)) return;
    const row = lightRow({ weekStart: monday, setsFactor: f, from: 'pauze', at: now });
    if (row) next = withLightWeek(next, id, row);
  });
  return next;
}

// Liever niet (E6.4): de dag van je laatste krachtlog, zodat het voor deze pauze niet terugkomt.
export function restartDeclined(model: StrengthSettings | undefined, due: Pick<RestartDue, 'blockId' | 'lastDate'>): StrengthSettings {
  if (!due.blockId || !/^\d{4}-\d{2}-\d{2}$/.test(due.lastDate)) return { ...(model ?? {}) };
  const plan = model?.forgePlan ?? {};
  return { ...(model ?? {}), forgePlan: { ...plan, [due.blockId]: { ...(plan[due.blockId] ?? {}), restartAsked: due.lastDate } } };
}

// Stoppen met rustig terug (R47): `undoneAt` op elke rij uit een pauze van deze week en later. Een week die voorbij is
// en een lichte week van het blokeinde blijven staan. `trainingDate`: de dag van de training waar je op Stoppen tikte;
// gerekend wordt vanaf de latere van die dag en vandaag, zodat een voorbije week nooit `undoneAt` krijgt.
export function restartStopped(model: StrengthSettings | undefined, today: string, at: string, trainingDate?: string): StrengthSettings {
  const when = isoMoment(at);
  const plan = model?.forgePlan;
  if (!when || !plan) return { ...(model ?? {}) };
  const from = trainingDate && trainingDate > today ? trainingDate : today;
  const monday = mondayOfWeek(from);
  const hit = (r: { from: string; undoneAt?: string; weekStart: string }) => r.from === 'pauze' && !r.undoneAt && mondayOfWeek(r.weekStart) >= monday;
  const out: Record<string, ForgePlanEntry> = {};
  for (const [id, entry] of Object.entries(plan)) {
    out[id] = entry.lightWeeks?.some(hit) ? { ...entry, lightWeeks: entry.lightWeeks.map((r) => (hit(r) ? { ...r, undoneAt: when } : r)) } : entry;
  }
  return { ...(model ?? {}), forgePlan: out };
}

// ASCEND: een rustdag uit je eigen gedrag (I-434, docs/beslissingen/2026-12-14-rustdag-uit-eigen-gedrag.md,
// docs/visie/Ontwerp Planning wens bodem en rustdag 2026-12-14.md, punt 3).
//
// Kijkt acht weken terug naar de weekdagen waarop je echt trainde. Traint je op je rustdag toch, en is een
// andere dag van maandag tot vrijdag bijna altijd vrij en beschermt die het zware weekend (de maandag erna, of
// de vrijdag ervoor), dan is dat een advies. Het advies is geen eigen pad: het opent het bestaande rustdagvoorstel
// (engine/restDayProposal.ts) met Akkoord en Liever niet, en komt er alleen als dat voorstel schoon is.
//
// De drempels zijn een eigen aanname (geen sportwetenschap, zoals engine/weekdayPattern.ts) en staan hieronder in
// één plek; ze veranderen zonder migratie.
//
// Maandag of vrijdag: de maandag is de rustdag na het weekend (docs/onderzoek/Lange duurloop en een zware beendag.md).
// Bij gelijke stand wint de maandag; de vrijdag alleen als de maandag zelf vaak getraind is. Dat is iets anders dan
// engine/restDayThisWeek.ts, dat voor één week een vrije dag kiest die niet vlak voor een zware dag ligt: daar gaat
// het om de dag van nu, hier om de vaste rustdag die het weekend beschermt.
//
// Puur: geen React, geen IndexedDB.

import type { PlanChangeProposal } from '../models/planChange';
import type { IllnessEpisode } from '../models/illness';
import type { LeavePeriod } from '../models/leave';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { addDays, isoWeekday, mondayOfWeek, weekdayLongNL } from '../utils/dates';
import { makeId } from '../utils/id';
import type { Advice } from './adviceShared';
import { dayRules } from './dayRules';
import { logDay } from './logDay';
import { raceDatesOf } from './raceWindow';
import type { Finding } from './weekValidator';
import { PATTERN_WEEKS } from './weekdayPattern';

// Hoeveel weken terug, hoeveel er minstens tellen, en hoe vaak je op je rustdag moest trainen of de kandidaatdag vrij was.
export const RHYTHM_WEEKS = PATTERN_WEEKS;
export const RHYTHM_MIN_WEEKS = 6;
export const RHYTHM_MIN_TRAINED_NOW = 3;
export const RHYTHM_FREE_SHARE = 0.75;

export interface RhythmInput {
  today: string;
  // Je vaste rustdag, 1 (maandag) tot 5 (vrijdag).
  restDay: number;
  logs: readonly Pick<SessionLog, 'completedDate' | 'plannedSessionId' | 'source' | 'type'>[];
  planned: readonly Pick<PlannedSession, 'id' | 'scheduledDate'>[];
  // Vakantie, tocht, ziekte, de afbouw van een race, een dag zonder sportschool: een week met zo'n dag telt niet.
  excludedDays?: ReadonlySet<string>;
  // Het weekendblok staat aan, of er komt een zware zaterdag of zondag aan.
  weekendHeavy: boolean;
  // Een rustiger instap loopt: dan zegt je ritme niets.
  quiet?: boolean;
}

export interface Rhythm {
  // De kandidaat-rustdag, 1 tot 5, en de rustdag van nu.
  restDay: number;
  from: number;
  weeks: number;
  trainedNow: number;
  freeCandidate: number;
  line: string;
}

const dayName = (wd: number) => weekdayLongNL(addDays('2026-01-05', wd - 1));
const upper = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

// Per week van de laatste acht (maandag tot zondag, voor de week van vandaag) op welke weekdagen je trainde.
// Een week telt als er geen uitgesloten dag in valt en je erin trainde: een week zonder training zegt niets over een weekdag.
function trainedWeeks(input: RhythmInput): Set<number>[] {
  const plannedById = new Map(input.planned.map((s) => [s.id, s]));
  const first = addDays(mondayOfWeek(input.today), -RHYTHM_WEEKS * 7);
  const weeks: Set<number>[] = [];
  for (let w = 0; w < RHYTHM_WEEKS; w++) {
    const monday = addDays(first, w * 7);
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    if (input.excludedDays && days.some((d) => input.excludedDays!.has(d))) continue;
    const trained = new Set<number>();
    for (const l of input.logs) {
      if (l.type === 'recovery') continue;
      const day = logDay(l, plannedById);
      if (day >= monday && day <= days[6]) trained.add(isoWeekday(day));
    }
    if (trained.size > 0) weeks.push(trained);
  }
  return weeks;
}

export function restDayRhythm(input: RhythmInput): Rhythm | undefined {
  if (input.quiet || !input.weekendHeavy || input.restDay < 1 || input.restDay > 5) return undefined;
  const weeks = trainedWeeks(input);
  const n = weeks.length;
  if (n < RHYTHM_MIN_WEEKS) return undefined;
  const trained = (wd: number) => weeks.filter((w) => w.has(wd)).length;
  const trainedNow = trained(input.restDay);
  if (trainedNow < RHYTHM_MIN_TRAINED_NOW) return undefined;
  const needFree = Math.ceil(n * RHYTHM_FREE_SHARE);
  // Maandag eerst, dan vrijdag: de dag na het weekend, dan de dag ervoor.
  const candidate = [1, 5].find((wd) => wd !== input.restDay && n - trained(wd) >= needFree);
  if (!candidate) return undefined;
  const free = n - trained(candidate);
  return {
    restDay: candidate,
    from: input.restDay,
    weeks: n,
    trainedNow,
    freeCandidate: free,
    line: `Je traint op ${dayName(input.restDay)} in ${trainedNow} van de ${n} weken. ${upper(dayName(candidate))} was vrij in ${free} van de ${n}.`,
  };
}

// Wat het voorstel van de rustdag (engine/restDayProposal.ts#planRestDayChange) hier laat zien.
export interface RhythmPlan {
  proposal: PlanChangeProposal;
  // Wat de weekcontrole na de planningsronde nog vindt.
  remaining: readonly Finding[];
}

export interface RhythmOfferInput extends RhythmInput {
  sessions: readonly PlannedSession[];
  // Is dit een rustrij (Herstel)? Die verhuist mee en telt niet als training op de nieuwe rustdag.
  isRestTemplate: (templateId: string) => boolean;
  // De dagen van je vakantie en tocht tellen niet mee; de planner rekent ze zelf mee in `plan`.
  plan: (restDay: number) => RhythmPlan;
}

export interface RhythmOffer extends Rhythm {
  plan: RhythmPlan;
}

// Alleen een nieuwe vinding telt: een regel die na de verhuizing vaker voorkomt dan nu.
function newFindings(after: readonly Finding[], before: readonly Finding[]): boolean {
  const count = (list: readonly Finding[], rule: string) => list.filter((f) => f.rule === rule).length;
  return after.some((f) => count(after, f.rule) > count(before, f.rule));
}

// Het advies, met zijn voorstel, of niets: geen advies als de training die op de nieuwe rustdag staat nergens past
// (het voorstel laat er een vervallen, of er staat na het voorstel nog een training op die weekdag in de komende
// twee weken, bijvoorbeeld een slot van jou, een test of een tocht), of als de weekcontrole er iets nieuws van vindt.
export function restDayRhythmOffer(input: RhythmOfferInput): RhythmOffer | undefined {
  const rhythm = restDayRhythm(input);
  if (!rhythm) return undefined;
  const plan = input.plan(rhythm.restDay);
  const changes = plan.proposal.changes.filter((c) => c.action !== 'keep');
  if (changes.length === 0 || changes.some((c) => c.action === 'remove')) return undefined;
  // De stand na het voorstel: waar elke open training komt te staan.
  const dateOf = new Map<string, { date: string; templateId: string }>();
  const horizonEnd = addDays(input.today, 14);
  for (const s of input.sessions) if (s.status !== 'skipped' && s.scheduledDate >= input.today) dateOf.set(s.id, { date: s.scheduledDate, templateId: s.templateId });
  let drafts = 0;
  for (const c of changes) {
    if (c.plannedSessionId && c.toDate) {
      const was = dateOf.get(c.plannedSessionId);
      dateOf.set(c.plannedSessionId, { date: c.toDate, templateId: was?.templateId ?? c.newSessionDraft?.templateId ?? '' });
    } else if (c.newSessionDraft && c.toDate) dateOf.set(`draft-${drafts++}`, { date: c.toDate, templateId: c.newSessionDraft.templateId });
  }
  for (const { date, templateId } of dateOf.values()) {
    if (date < horizonEnd && isoWeekday(date) === rhythm.restDay && !input.isRestTemplate(templateId)) return undefined;
  }
  const base = input.plan(input.restDay);
  if (newFindings(plan.remaining, base.remaining)) return undefined;
  return { ...rhythm, plan };
}

// Het id van het advies: per aanleiding (de kandidaatdag) en per blok van acht weken, zodat een Liever niet
// ongeveer acht weken wegblijft zonder iets op te slaan buiten het antwoord zelf.
export function rhythmAdviceId(restDay: number, today: string): string {
  const days = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  return `rustdag-ritme:${restDay}:${Math.floor(days / (RHYTHM_WEEKS * 7))}`;
}

export const REST_RHYTHM_RULE = 'REST-RHYTHM';
export const REST_RHYTHM_TITLE = 'Een rustdag die bij je past?';

export interface RhythmAdviceInput {
  // Instelling Rustdag voorstellen uit je ritme. Absent = aan.
  on?: boolean;
  today: string;
  restDay: number;
  logs: readonly SessionLog[];
  sessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  leave?: LeavePeriod[];
  illnessEpisodes?: IllnessEpisode[];
  // Het weekendblok staat aan (AppSettings.weekendBlock !== false).
  weekendBlock: boolean;
  // Een rustiger instap loopt vandaag (AppSettings.reentryWeeks).
  quiet?: boolean;
  // Het antwoord op het advies met dit id (adviceResponses): Liever niet blijft acht weken weg.
  responded: (id: string) => boolean;
  plan: (restDay: number) => RhythmPlan;
}

// Weken met een vakantie, tocht, ziekte of de afbouw van een race tellen niet mee.
function excludedDaysOf(input: RhythmAdviceInput, templateById: Map<string, SessionTemplate>): Set<string> {
  const rules = dayRules({ today: input.today, leave: input.leave, illness: input.illnessEpisodes, races: raceDatesOf([...input.sessions], templateById) });
  const days = new Set<string>();
  for (let d = addDays(input.today, -(RHYTHM_WEEKS + 1) * 7); d < input.today; d = addDays(d, 1)) {
    if (rules.leaveDay(d) || rules.ill(d) || rules.taperDone(d)) days.add(d);
  }
  return days;
}

// Het advies zelf: je rustdag verandert met Akkoord, via het voorstel van de rustdag. Nooit stil, ook niet met Alles automatisch.
export function restDayRhythmAdvice(input: RhythmAdviceInput): Advice[] {
  if (input.on === false) return [];
  const templateById = new Map(input.templates.map((t) => [t.id, t]));
  const offer = restDayRhythmOffer({
    today: input.today,
    restDay: input.restDay,
    logs: input.logs,
    planned: input.sessions,
    excludedDays: excludedDaysOf(input, templateById),
    weekendHeavy: input.weekendBlock,
    quiet: input.quiet,
    sessions: input.sessions,
    isRestTemplate: (id) => templateById.get(id)?.type === 'recovery',
    plan: input.plan,
  });
  if (!offer) return [];
  const id = rhythmAdviceId(offer.restDay, input.today);
  if (input.responded(id)) return [];
  const to = dayName(offer.restDay);
  const from = dayName(offer.from);
  const proposal: PlanChangeProposal = { ...offer.plan.proposal, id: makeId('planchange'), issue: REST_RHYTHM_TITLE };
  return [{
    id,
    trigger: 'plan_update',
    ruleId: REST_RHYTHM_RULE,
    title: REST_RHYTHM_TITLE,
    lead: offer.line,
    brief: offer.line,
    effect: `${proposal.consequences} Met Liever niet blijft je rustdag ${from} en komt dit de komende acht weken niet terug.`,
    why: `ASCEND keek acht weken terug naar de dagen waarop je trainde. Op ${from} trainde je vaak, op ${to} bijna nooit, en ${to} beschermt je zware weekend. Je rustdag verandert nooit ongemerkt: je ziet eerst wat er verschuift, en wat je zelf vastzette blijft staan. Met Ongedaan maken staat alles weer zoals het was. Uit te zetten bij Instellingen, Planning, Rustdag voorstellen uit je ritme.`,
    priority: 1,
    proposal,
    restDayRhythm: { restDay: offer.restDay },
  }];
}

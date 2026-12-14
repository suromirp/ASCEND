// ASCEND: een lopend Krachtblok laten aansluiten op wat je doet, als voorstel met Akkoord (I-430 stap 2, besluit
// docs/beslissingen/2026-12-14-opbouw-voorstellen.md, ontwerp `docs/visie/Ontwerp Forge volume en eerlijkheid
// 2026-12-14.md` 2.3 punt 5). Twee voorstellen, nooit tegelijk:
// - Opbouw starten, in een blok zonder opbouw: drie weken met krachtlogs onder 70 procent van de geplande sets.
// - Vastzetten, in een blok met een lopende opbouw: drie weken met krachtlogs onder 70 procent van het opbouwdoel.
// Uitval telt via strengthDoneWeeks.ts (wat het plan zelf weghaalde telt niet). Hoogstens één voorstel per vier weken
// per blok; Liever niet wordt per blok onthouden (`rampAsked`). Terug met één tik: Opbouw stoppen of Opbouw hervatten,
// als `undoneAt` op de rij. Geen eigen schakelaar: valt onder Rustig opbouwen bij een nieuw blok (`rampOn`).
// Het doel blijft het doel: de trainingen blijven op het volle volume opgeslagen, de opbouw is een markering.
//
// Puur: geen React, geen opslag, geen klok (de aanroeper geeft `today` en `now`).

import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { addDays, daysBetween, mondayOfWeek } from '../utils/dates';
import { forgeSlotsFor } from './forgeSlots';
import { weekValue, type Budget } from './muscleBudget';
import { muscleVolumeByWeek, type WeekVolume } from './muscleVolume';
import { lightPlanOn } from './lightWeek';
import { setsOf } from './prescribedSets';
import { activeRampRow, rampEntryFor, rampEntryOf, rampOn, rampSlots } from './strengthRamp';
import { strengthDoneWeeks, type StrengthDoneWeek } from './strengthDoneWeeks';
import { resolveStrengthSettings, type ForgePlanEntry, type RampEntry, type RampRow, type RampRowKind, type StrengthSettings } from './strengthSettings';

// Onder dit deel van het plan, zoveel weken met krachtlogs achter elkaar (de 70 procent is een gok uit *Sets per
// training en per week*).
export const RAMP_ASK_SHARE = 0.7;
export const RAMP_ASK_WEEKS = 3;
// Hoogstens één voorstel per zoveel dagen per blok, ook na Liever niet.
export const RAMP_ASK_GAP_DAYS = 28;
// De drie weken liggen binnen zoveel dagen voor vandaag; oudere weken zeggen niets meer over nu.
export const RAMP_ASK_WINDOW_DAYS = 56;

export interface RampProposal {
  kind: RampRowKind;
  blockId: string;
  // De maandag van deze week: hier begint de opbouw of het vastzetten.
  weekStart: string;
  // Ongeveer zoveel werksets per training deed je (de mediaan van de drie weken).
  doneSets: number;
  // Zoveel vroeg je blok per training (de mediaan van de geplande trainingen in die weken).
  askSets: number;
  // Bij `start`: de opbouw die Akkoord schrijft.
  ramp?: RampEntry;
}

const median = (xs: readonly number[]): number => {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

// De werksets die Forge op die dag voor een geplande training van het blok plande: de oefeningen van die dag
// (forgeSlots.ts) en, tijdens de opbouw, dezelfde rekenregel als Forge en Week per spier (strengthRamp.ts#rampSlots).
export function plannedSetsFor(args: { model: StrengthSettings | undefined; strategyId: string; logs: readonly SessionLog[]; templates: readonly Pick<SessionTemplate, 'id' | 'exercises'>[]; weeks?: readonly WeekVolume[] }): (s: Pick<PlannedSession, 'templateId' | 'scheduledDate'>) => number {
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  return (s) => {
    const t = byId.get(s.templateId);
    if (!t) return 0;
    const slots = forgeSlotsFor(t, args.model, s.scheduledDate);
    const ramp = rampOn({ model: args.model, strategyId: args.strategyId, logs: args.logs, date: s.scheduledDate, templateId: t.id, ...(args.weeks ? { weeks: args.weeks } : {}) });
    return setsOf(ramp ? rampSlots(slots, ramp.ratio, ramp.cap) : slots);
  };
}

// Mag er voor dit blok nu een voorstel komen: niet binnen vier weken na Liever niet of na een vorige rij.
function askedRecently(plan: ForgePlanEntry | undefined, today: string): boolean {
  const days = [plan?.rampAsked, ...(plan?.rampRows ?? []).flatMap((r) => [r.at.slice(0, 10), r.undoneAt?.slice(0, 10)])].filter((d): d is string => !!d);
  return days.some((d) => daysBetween(d, today) < RAMP_ASK_GAP_DAYS);
}

// Het voorstel voor het blok, of undefined. `weeks`: strengthDoneWeeks van het blok tot deze week; `volume` en `full`
// voor de opbouw van Opbouw starten (muscleVolume.ts, muscleBudget.ts#weekValue van de trainingen van het blok).
export function rampProposal(args: {
  model: StrengthSettings | undefined;
  blockId: string;
  blockStart: string;
  weeks: readonly StrengthDoneWeek[];
  logs: readonly SessionLog[];
  volume: readonly WeekVolume[];
  full: Budget;
  today: string;
  now: string;
}): RampProposal | undefined {
  const s = resolveStrengthSettings(args.model);
  if (!s.rampOn) return undefined;
  const plan = args.model?.forgePlan?.[args.blockId];
  if (askedRecently(plan, args.today)) return undefined;
  if (activeRampRow(plan, 'vast')) return undefined;
  const entry = rampEntryOf(plan);
  let kind: RampRowKind;
  let from = args.blockStart;
  if (entry) {
    // Vastzetten alleen tijdens een lopende opbouw.
    if (!rampOn({ model: args.model, strategyId: args.blockId, logs: args.logs, date: args.today, weeks: args.volume })) return undefined;
    kind = 'vast';
    from = entry.from > from ? entry.from : from;
  } else kind = 'start';
  const monday = mondayOfWeek(args.today);
  const last = args.weeks
    .filter((w) => w.weekStart >= mondayOfWeek(from) && w.weekStart < monday && w.weekStart >= addDays(monday, -RAMP_ASK_WINDOW_DAYS))
    .slice(-RAMP_ASK_WEEKS);
  if (last.length < RAMP_ASK_WEEKS) return undefined;
  if (!last.every((w) => w.doneSets < RAMP_ASK_SHARE * w.plannedSets)) return undefined;
  const doneSets = Math.round(median(last.flatMap((w) => w.trainingSets)));
  const askSets = Math.round(median(last.flatMap((w) => w.sessions.map((x) => x.plannedSets)).filter((n) => n > 0)));
  if (!(doneSets >= 1) || !(askSets > doneSets)) return undefined;
  if (kind === 'vast') return { kind, blockId: args.blockId, weekStart: monday, doneSets, askSets };
  const ramp = rampEntryFor({ weeks: args.volume, today: args.today, full: args.full, at: args.now, trainingStart: doneSets });
  return ramp ? { kind, blockId: args.blockId, weekStart: monday, doneSets, askSets, ramp } : undefined;
}

const setsWord = (n: number): string => (n === 1 ? '1 set' : `${n} sets`);

export const RAMP_START_TITLE = 'Opbouw starten';
export const RAMP_VAST_TITLE = 'Opbouw vastzetten';
export const RAMP_STOP_BUTTON = 'Opbouw stoppen';
export const RAMP_RESUME_BUTTON = 'Opbouw hervatten';
export const RAMP_DECLINE_LINE = `Liever niet: Forge vraagt dit de komende ${RAMP_ASK_GAP_DAYS / 7} weken niet.`;

export interface RampProposalText { title: string; row: string; lines: string[] }

export function rampProposalText(p: RampProposal): RampProposalText {
  if (p.kind === 'start') {
    return {
      title: RAMP_START_TITLE,
      row: `Je deed ongeveer ${setsWord(p.doneSets)} per training. Je blok vraagt ${p.askSets}.`,
      lines: [
        `Je deed de laatste drie weken ongeveer ${setsWord(p.doneSets)} per training. Je blok vraagt ${p.askSets}.`,
        `Opbouwen vanaf ${p.doneSets}? Elke week komt er iets bij. Je doel blijft je doel.`,
      ],
    };
  }
  return {
    title: RAMP_VAST_TITLE,
    row: `Je doet al drie weken ongeveer ${setsWord(p.doneSets)} per training.`,
    lines: [
      `Je doet al drie weken ongeveer ${setsWord(p.doneSets)} per training.`,
      `Vastzetten op ${p.doneSets}? Het blok groeit dan niet verder tot je ${RAMP_RESUME_BUTTON} tikt.`,
    ],
  };
}

// De stand na een aangenomen voorstel, met de ene tik terug. Undefined als er niets loopt.
export interface RampStatus { kind: RampRowKind; line: string; button: string }
export function rampStatus(model: StrengthSettings | undefined, blockId: string | undefined, logs: readonly SessionLog[], today: string, volume?: readonly WeekVolume[]): RampStatus | undefined {
  if (!blockId || !resolveStrengthSettings(model).rampOn) return undefined;
  const plan = model?.forgePlan?.[blockId];
  const vast = activeRampRow(plan, 'vast');
  if (vast?.sets !== undefined && rampEntryOf(plan)) {
    return { kind: 'vast', line: `Opbouw vastgezet op ${setsWord(vast.sets)} per training. Het blok groeit niet verder.`, button: RAMP_RESUME_BUTTON };
  }
  const start = activeRampRow(plan, 'start');
  if (start && !plan?.ramp && rampOn({ model, strategyId: blockId, logs, date: today, ...(volume ? { weeks: volume } : {}) })) {
    return { kind: 'start', line: 'Opbouw gestart op je voorstel. Elke week komt er iets bij.', button: RAMP_STOP_BUTTON };
  }
  return undefined;
}

// Akkoord: één rij erbij. Historie: alleen erbij, op wat vers in de opslag staat.
export function rampProposalAccepted(model: StrengthSettings | undefined, p: RampProposal, now: string): StrengthSettings {
  const entry: ForgePlanEntry = { ...(model?.forgePlan?.[p.blockId] ?? {}) };
  // Staat er intussen al een rij van deze soort (een tweede tik, een ander tabblad), dan niets erbij.
  if (activeRampRow(entry, p.kind) || (p.kind === 'start' && rampEntryOf(entry))) return { ...(model ?? {}) };
  const row: RampRow = p.kind === 'start' && p.ramp
    ? { kind: 'start', weekStart: p.weekStart, at: now, ramp: { ...p.ramp, at: now } }
    : { kind: 'vast', weekStart: p.weekStart, at: now, sets: p.doneSets };
  entry.rampRows = [...(entry.rampRows ?? []), row];
  return { ...(model ?? {}), forgePlan: { ...(model?.forgePlan ?? {}), [p.blockId]: entry } };
}

// Liever niet: de dag, zodat het voorstel vier weken wegblijft.
export function rampProposalDeclined(model: StrengthSettings | undefined, blockId: string, today: string): StrengthSettings {
  const entry: ForgePlanEntry = { ...(model?.forgePlan?.[blockId] ?? {}), rampAsked: today };
  return { ...(model ?? {}), forgePlan: { ...(model?.forgePlan ?? {}), [blockId]: entry } };
}

// Opbouw stoppen of Opbouw hervatten: `undoneAt` op de lopende rij van die soort; de rij blijft staan.
export function rampRowUndone(model: StrengthSettings | undefined, blockId: string, kind: RampRowKind, now: string): StrengthSettings {
  const entry: ForgePlanEntry = { ...(model?.forgePlan?.[blockId] ?? {}) };
  const active = activeRampRow(entry, kind);
  if (!active) return { ...(model ?? {}) };
  entry.rampRows = (entry.rampRows ?? []).map((r) => (r === active ? { ...r, undoneAt: now } : r));
  return { ...(model ?? {}), forgePlan: { ...(model?.forgePlan ?? {}), [blockId]: entry } };
}

// Alles bij elkaar voor het scherm: de weken van het blok (strengthDoneWeeks.ts, met `leftOut` uit
// weekLogs.ts#leftOutOfCount), de stille weken (een lichte week voor kracht of een rustweek van het loopprogramma) en het
// volle volume van de trainingen van het blok.
export function rampProposalFor(args: {
  model: StrengthSettings | undefined;
  strategy: Pick<StrengthProgramStrategy, 'id' | 'startDate' | 'sessionTemplateIds' | 'sessionsPerWeek'> | undefined;
  planned: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly Pick<SessionTemplate, 'id' | 'exercises'>[];
  leftOut: (id: string) => boolean;
  restWeek?: (monday: string) => boolean;
  today: string;
  now: string;
}): RampProposal | undefined {
  const st = args.strategy;
  if (!st || !resolveStrengthSettings(args.model).rampOn) return undefined;
  const volume = muscleVolumeByWeek([...args.logs]);
  const ids = st.sessionTemplateIds.slice(0, Math.max(0, Math.round(st.sessionsPerWeek)));
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  const weeks = strengthDoneWeeks({
    planned: args.planned,
    logs: args.logs,
    templateIds: new Set(ids),
    leftOut: args.leftOut,
    plannedSetsOf: plannedSetsFor({ model: args.model, strategyId: st.id, logs: args.logs, templates: args.templates, weeks: volume }),
    quietWeek: (monday) => !!lightPlanOn(args.model, monday) || !!args.restWeek?.(monday),
    from: addDays(mondayOfWeek(args.today), -RAMP_ASK_WINDOW_DAYS) > st.startDate ? addDays(mondayOfWeek(args.today), -RAMP_ASK_WINDOW_DAYS) : st.startDate,
    before: args.today,
  });
  const full = weekValue(ids.map((id) => byId.get(id)).filter((t): t is Pick<SessionTemplate, 'id' | 'exercises'> => !!t).map((t) => forgeSlotsFor(t, args.model, args.today)));
  return rampProposal({ model: args.model, blockId: st.id, blockStart: st.startDate, weeks, logs: args.logs, volume, full, today: args.today, now: args.now });
}

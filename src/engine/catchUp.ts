// ASCEND: een gemiste training inhalen (docs/beslissingen/2026-10-29-gemiste-training-inhalen.md).
// De rij van toen blijft historie en wordt niet verplaatst: hij wordt, zoals bij Overslaan dat je zelf
// kiest, overgeslagen (met jouw slot), en er komt een nieuwe rij met hetzelfde sjabloon en dezelfde
// lengte op de gekozen dag. Wie mag, welke rij erbij komt en wat de rijen zeggen. Puur: geen React,
// geen IndexedDB.

import { mergedGuestIds, toppedUpIds } from './sessionMerge';
import type { PlanLock, PlannedSession, SessionTemplate } from '../models/training';
import type { ScheduleChange } from './scheduler';
import { hasRole } from './templateRoles';
import { isBeforeStart, isPausedFor, type PauseContext } from './sessionStatus';
import { raceDatesOf } from './raceWindow';
import type { LeavePeriod } from '../models/leave';
import type { IllnessEpisode } from '../models/illness';
import { addDays, mondayOfWeek, weekdayShortNL } from '../utils/dates';

type CatchUpRefusal = 'logged' | 'future' | 'old' | 'skipped' | 'rest' | 'race' | 'test' | 'leave' | 'done' | 'fixed' | 'paused' | 'before' | 'merged' | 'topup';
export type CatchUpEligibility = { ok: true } | { ok: false; reason: CatchUpRefusal };

// Een gemiste training: de dag is voorbij, er is geen log, hij is niet overgeslagen en nog niet ingehaald.
// Tot en met de week voor de huidige week. Een herstelwandeling, wedstrijd, test en wat een vakantie of
// tocht neerzette niet (die gaan via hun eigen weg), en een vaste afspraak van een sport ook niet. Wat verviel (ziek,
// vakantie, tocht, zonder sportschool, de afbouw van een race die er al was) haal je niet in: `pause`, de ene regel
// (engine/dayRules.ts via engine/sessionStatus.ts#isPausedFor, I-67 gat 10).
export function catchUpEligibility(session: PlannedSession, template: SessionTemplate, args: { logged: boolean; today: string; caughtUp: boolean; pause?: PauseContext }): CatchUpEligibility {
  if (args.logged) return { ok: false, reason: 'logged' };
  if (session.scheduledDate >= args.today) return { ok: false, reason: 'future' };
  if (session.status === 'skipped') return { ok: false, reason: 'skipped' };
  if (args.caughtUp) return { ok: false, reason: 'done' };
  if (session.scheduledDate < addDays(mondayOfWeek(args.today), -7)) return { ok: false, reason: 'old' };
  if (template.type === 'recovery') return { ok: false, reason: 'rest' };
  if (hasRole(template, 'race')) return { ok: false, reason: 'race' };
  if (hasRole(template, 'test')) return { ok: false, reason: 'test' };
  if (session.leave) return { ok: false, reason: 'leave' };
  // Een vaste afspraak van een sport (engine/fixedSports.ts) haalt ASCEND nooit in: die is van jou.
  if (session.fixed) return { ok: false, reason: 'fixed' };
  if (isBeforeStart(session, args.pause?.programStart)) return { ok: false, reason: 'before' };
  if (args.pause && isPausedFor(session, args.pause, args.today)) return { ok: false, reason: 'paused' };
  // Opgegaan in een andere training van de week (I-382, engine/sessionMerge.ts#mergedGuestIds via `pause.merged`): niet
  // inhalen, dan telde hij dubbel. Vervalt de samenvoeging, dan staat hij niet meer in de set en mag het weer.
  if (args.pause?.merged?.has(session.id)) return { ok: false, reason: 'merged' };
  // Bijgevuld in een latere training van de week (I-387, `pause.toppedUp`): niet ook nog inhalen, dan telde hij dubbel.
  if (args.pause?.toppedUp?.has(session.id)) return { ok: false, reason: 'topup' };
  return { ok: true };
}

// De pauze voor een inhaal die via een voorstel langskomt (state/moveActions.ts): dezelfde velden als Week en het blad
// (pages/Week.tsx), zodat wat verviel door ziek, een periode of de afbouw van een race ook daar niet ingehaald wordt
// (I-74, toets I-137). De races komen uit de rijen zelf.
export function catchUpPause(args: {
  leave: LeavePeriod[] | undefined;
  illness: IllnessEpisode[] | undefined;
  sessions: readonly PlannedSession[];
  templates: ReadonlyMap<string, SessionTemplate>;
  programStart: string | undefined;
  // Met de gelogde rijen en vandaag ook de samengevoegde gasten (I-382), zodat een voorstel ze niet inhaalt.
  merge?: { loggedIds: ReadonlySet<string | undefined>; today: string };
}): PauseContext {
  const merged = args.merge ? mergedGuestIds(args.sessions, args.merge.loggedIds, args.merge.today) : undefined;
  const toppedUp = args.merge ? toppedUpIds(args.sessions, args.merge.loggedIds, args.merge.today) : undefined;
  return { leave: args.leave, templates: args.templates, illness: args.illness, races: raceDatesOf(args.sessions, args.templates), programStart: args.programStart, ...(merged ? { merged } : {}), ...(toppedUp ? { toppedUp } : {}) };
}

// Hoort deze verandering van een voorstel bij een inhaal: een gemiste rij die naar vandaag of later gaat.
export function qualifiesForCatchUp(session: PlannedSession, template: SessionTemplate, change: ScheduleChange, args: { logged: boolean; today: string; caughtUp: boolean; pause?: PauseContext }): boolean {
  if (change.restore || change.toDate < args.today || change.toDate === change.fromDate) return false;
  return catchUpEligibility(session, template, args).ok;
}

// De twee rijen die een inhaal schrijft. `session` zelf wordt niet aangepast.
export function catchUpRows(session: PlannedSession, toDate: string, lock: PlanLock, newId: string): { skipped: PlannedSession; added: PlannedSession } {
  const skipped: PlannedSession = { ...session, status: 'skipped', lock };
  const added: PlannedSession = {
    id: newId,
    templateId: session.templateId,
    scheduledDate: toDate,
    weekStartDate: mondayOfWeek(toDate),
    status: 'planned',
    order: session.order,
    ...(session.plannedMinutes !== undefined ? { plannedMinutes: session.plannedMinutes } : {}),
    ...(session.poles !== undefined ? { poles: session.poles } : {}),
    lock,
    catchUp: { fromId: session.id, fromDate: session.scheduledDate },
  };
  return { skipped, added };
}

// Een inhaal die gelezen mag worden: twee teksten, de dag een datum. Een met de hand bewerkt
// bestand kan iets anders bevatten; dat wordt genegeerd (en bij importeren weggelaten).
export function validCatchUp(v: unknown): v is { fromId: string; fromDate: string } {
  if (typeof v !== 'object' || v === null) return false;
  const c = v as Record<string, unknown>;
  return typeof c.fromId === 'string' && c.fromId.length > 0 && typeof c.fromDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.fromDate);
}

// De rijen die al zijn ingehaald: id van de oude rij, de nieuwe rij. Een nieuwe rij die zelf is
// overgeslagen telt niet meer.
export function caughtUpMap(sessions: readonly PlannedSession[]): Map<string, PlannedSession> {
  const map = new Map<string, PlannedSession>();
  for (const s of sessions) if (validCatchUp(s.catchUp) && s.status !== 'skipped') map.set(s.catchUp.fromId, s);
  return map;
}

// Een inhaalrij die zelf is overgeslagen of vervallen (Benen A voor donderdag, daarna "vervalt"): de oude rij is dan
// weer de gemiste training en de nieuwe rij hoort er niet als tweede dode rij naast te staan. `hidden` zijn de nieuwe
// rijen die de week niet meer toont, `olds` de oude rijen die dat in hun regel zeggen. Alleen weergave: beide rijen
// blijven bewaard (historie append-only). Ontbreekt de oude rij, dan blijft de nieuwe staan.
export function droppedCatchUps(sessions: readonly PlannedSession[]): { hidden: Set<string>; olds: Set<string> } {
  const ids = new Set(sessions.map((s) => s.id));
  const hidden = new Set<string>();
  const olds = new Set<string>();
  for (const s of sessions) {
    if (s.status === 'skipped' && validCatchUp(s.catchUp) && ids.has(s.catchUp.fromId)) { hidden.add(s.id); olds.add(s.catchUp.fromId); }
  }
  return { hidden, olds };
}

const dayShort = (iso: string) => `${weekdayShortNL(iso).toLowerCase()} ${Number(iso.slice(8, 10))}`;

// Op de nieuwe rij: "verplaatst van wo 28".
export function catchUpNoteFor(session: PlannedSession): string | undefined {
  return validCatchUp(session.catchUp) ? `verplaatst van ${dayShort(session.catchUp.fromDate)}` : undefined;
}

// Op de oude rij, gegeven de nieuwe: "verplaatst naar do 29". Week toont de oude rij niet meer.
export function caughtUpNoteFor(added: PlannedSession): string {
  return `verplaatst naar ${dayShort(added.scheduledDate)}`;
}

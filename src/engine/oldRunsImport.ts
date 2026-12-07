// ASCEND: je oudere lopen eenmalig ophalen (I-327, docs/beslissingen/2026-12-07-oudere-lopen-ophalen.md).
//
// De gewone ronde kijkt 7 dagen terug, en de oudere activiteiten voor "Garmin is leidend" worden nooit een log.
// Wie voor die tijd met zijn horloge liep, had die lopen dus nergens. Dit rekent uit welke oude lopen er nog
// bij kunnen: alleen hardlopen, ouder dan de 7 dagen van de kaart Van je horloge (die regelt de recente zelf,
// met de geplande training erbij), en alleen wat nog niet in je logboek staat.
//
// Puur en zonder leveranciersnaam: de activiteiten komen als ExternalActivity uit de adapter
// (integrations/types.ts#DataSourceAdapter). Er wordt hier niets bewaard.
//
// Wat al in je logboek staat, op drie manieren:
// - hetzelfde bron-id (`externalId`, of het id waaruit een log ooit zijn cijfers kreeg: `sourceSync`);
// - hetzelfde moment uit een andere bron (engine/sourcePrecedence.ts#isSameMoment, Health Connect);
// - een loop op dezelfde dag met ongeveer dezelfde afstand, of zonder afstand ongeveer even lang, ook met de
//   hand ingevuld; een log met een bron-id en een begin dat meer dan een uur ernaast ligt is een andere loop.
//   Daarnaast de gewone koppeling met handlogs (engine/activityImport.ts#pairWithManualLogs).
// Bij twijfel komt er niets bij: een gemiste oude loop kun je zelf invullen, een dubbele telt overal twee keer.
//
// Een nieuw log hangt aan geen geplande training (koppelen achteraf kan met Akkoord, engine/missedTraining.ts) en
// raakt geen bestaand log.

import type { SessionLog, SessionTemplate } from '../models/training';
import { activityDate, activityToDraft, durationIsClose, pairWithManualLogs, proposeImport, type ExternalActivity, type ImportFit, type SessionLogDraft } from './activityImport';
import { isSameMoment, momentOfActivity, momentOfLog } from './sourcePrecedence';
import { logSport } from './sports';
import { monthsBefore } from './proposalTidy';
import { addDays, formatDateNL } from '../utils/dates';

// --- de instelling Hoe ver terug -------------------------------------------------------------

// Een jaar is het advies: je drempel uit je tests telt 12 maanden (engine/thresholdEstimate.ts), en ouder zegt
// weinig meer over je benen van nu (docs/onderzoek/Drempel volgen door de tijd.md).
export const OLD_RUNS_MONTHS_OPTIONS = [3, 6, 12, 24] as const;
export type OldRunsMonths = (typeof OLD_RUNS_MONTHS_OPTIONS)[number];
export const DEFAULT_OLD_RUNS_MONTHS: OldRunsMonths = 12;

export function resolveOldRunsMonths(value: unknown): OldRunsMonths {
  return (OLD_RUNS_MONTHS_OPTIONS as readonly unknown[]).includes(value) ? (value as OldRunsMonths) : DEFAULT_OLD_RUNS_MONTHS;
}

// De 7 dagen van de gewone ronde (storage/externalActivities.ts): wat daarin valt, biedt de kaart Van je horloge aan.
export const RECENT_DAYS = 7;

// Van de dag `months` maanden terug tot en met de dag voor de gewone ronde begint.
export function oldRunsRange(today: string, months: number): { from: string; to: string } {
  return { from: monthsBefore(today, months), to: addDays(today, -(RECENT_DAYS + 1)) };
}

// --- dezelfde loop ----------------------------------------------------------------------------

// Ongeveer dezelfde afstand: 200 meter of 3 procent, wat groter is.
export const SAME_DISTANCE_KM = 0.2;
export const SAME_DISTANCE_RATIO = 0.03;
// Een log met een bron-id weet wanneer hij begon; meer dan een uur ernaast is een andere loop op dezelfde dag.
export const OTHER_RUN_MINUTES = 60;

const logKm = (log: SessionLog): number | undefined => {
  const km = (log.cardioData ?? log.outdoorData)?.distanceKm;
  return typeof km === 'number' && Number.isFinite(km) && km > 0 ? km : undefined;
};

function sameDistance(aKm: number, bKm: number): boolean {
  return Math.abs(aKm - bKm) <= Math.max(SAME_DISTANCE_KM, Math.max(aKm, bKm) * SAME_DISTANCE_RATIO);
}

// Staat deze loop al in dit log?
export function isSameRun(activity: ExternalActivity, log: SessionLog): boolean {
  if (log.externalId === activity.externalId || log.sourceSync?.externalId === activity.externalId) return true;
  const logMoment = momentOfLog(log);
  if (logMoment && isSameMoment(momentOfActivity(activity), logMoment)) return true;
  if (log.completedDate !== activityDate(activity) || logSport(log) !== 'running') return false;
  // Het begin van een log met een bron-id is betrouwbaar; dat van een handlog niet (completedAt is daar vaak het
  // moment van invullen).
  if (logMoment) {
    const start = new Date(activity.start).getTime();
    if (Number.isFinite(start) && Math.abs(start - logMoment.startMs) > OTHER_RUN_MINUTES * 60_000) return false;
  }
  const km = activity.distanceM !== undefined && activity.distanceM > 0 ? activity.distanceM / 1000 : undefined;
  const otherKm = logKm(log);
  if (km !== undefined && otherKm !== undefined) return sameDistance(km, otherKm);
  return durationIsClose(activity.durationSec / 60, log.durationMinutes);
}

// --- het plan ---------------------------------------------------------------------------------

export interface OldRunToAdd {
  activity: ExternalActivity;
  template: SessionTemplate;
}

export interface OldRunsPlan {
  from: string;
  to: string;
  // De lopen die er nog bij kunnen, oudste eerst.
  add: OldRunToAdd[];
  // Lopen in de periode die al in je logboek stonden (of waar je eerder Niet opslaan op zei).
  already: number;
}

// Alleen hardlopen: een loop die het horloge als loop gaf, zonder eigen sport. Een loop in wandeltempo die de
// keuze Soort van een loop toetsen een wandeling maakt, telt niet mee (proposeImport).
const isRun = (a: ExternalActivity) => a.kind === 'run' && !a.countedSport && !a.otherType && a.durationSec > 0;

export function planOldRuns(input: {
  activities: readonly ExternalActivity[];
  logs: readonly SessionLog[];
  templates: SessionTemplate[];
  // Activiteiten waar je Niet opslaan op zei: die komen ook nu niet.
  dismissed?: readonly string[];
  fit?: ImportFit;
  from: string;
  to: string;
}): OldRunsPlan {
  const logs = [...input.logs];
  const dismissed = new Set(input.dismissed ?? []);
  const seen = new Set<string>();
  const runs = input.activities
    .filter((a) => isRun(a) && activityDate(a) >= input.from && activityDate(a) <= input.to)
    .filter((a) => (seen.has(a.externalId) ? false : (seen.add(a.externalId), true)))
    .sort((a, b) => a.start.localeCompare(b.start) || a.externalId.localeCompare(b.externalId));
  const paired = new Set(pairWithManualLogs(runs, logs).map((p) => p.activity.externalId));
  const add: OldRunToAdd[] = [];
  let already = 0;
  for (const activity of runs) {
    // Dezelfde loop twee keer bij de bron (twee keer geüpload) komt er één keer bij.
    const twice = add.some((x) => isSameMoment(momentOfActivity(x.activity), momentOfActivity(activity)));
    if (twice || dismissed.has(activity.externalId) || paired.has(activity.externalId) || logs.some((l) => isSameRun(activity, l))) {
      already++;
      continue;
    }
    // Geen geplande training: de template zoals bij een losse activiteit (een harde losse loop een tempoloop).
    const proposal = proposeImport(activity, [], input.templates, logs, paired, undefined, input.fit);
    if (!proposal?.template || proposal.activity.kind !== 'run') continue;
    add.push({ activity: proposal.activity, template: proposal.template });
  }
  return { from: input.from, to: input.to, add, already };
}

// Het log van een oude loop, zonder geplande training.
export function oldRunDraft(item: OldRunToAdd): SessionLogDraft {
  return activityToDraft(item.activity, item.template);
}

// --- de zinnen ----------------------------------------------------------------------------------

const runs = (n: number) => `${n} ${n === 1 ? 'loop' : 'lopen'}`;

// Na Zoeken: wat er is, voor je Akkoord.
export function oldRunsPreviewLine(plan: OldRunsPlan): string {
  const period = `tussen ${formatDateNL(plan.from)} en ${formatDateNL(plan.to)}`;
  if (plan.add.length === 0) {
    return plan.already > 0
      ? `Geen nieuwe lopen ${period}. De ${runs(plan.already)} die er waren, staan al in je logboek.`
      : `Geen lopen gevonden ${period}.`;
  }
  const first = plan.add[0].activity;
  const last = plan.add[plan.add.length - 1].activity;
  const span = plan.add.length === 1 ? `op ${formatDateNL(activityDate(first))}` : `van ${formatDateNL(activityDate(first))} tot ${formatDateNL(activityDate(last))}`;
  const known = plan.already > 0 ? ` ${plan.already} ${plan.already === 1 ? 'stond' : 'stonden'} er al in en ${plan.already === 1 ? 'blijft' : 'blijven'} zoals ${plan.already === 1 ? 'hij is' : 'ze zijn'}.` : '';
  return `${runs(plan.add.length)} die nog niet in je logboek ${plan.add.length === 1 ? 'staat' : 'staan'}, ${span}.${known}`;
}

// Na Toevoegen.
export function oldRunsAddedLine(added: number, skipped: number): string {
  if (added === 0) return 'Er is niets toegevoegd. Alles stond al in je logboek.';
  const extra = skipped > 0 ? ` ${skipped} ${skipped === 1 ? 'stond' : 'stonden'} er inmiddels al in.` : '';
  return `${runs(added)} toegevoegd aan je logboek.${extra}`;
}

export interface OldRunDetailTally {
  done: number;
  total: number;
  // Met reeks binnen, en daarvan met de borstband gezien.
  withSeries: number;
  withStrap: number;
  failed: number;
  // Details van lopen staat uit (engine/watchUse.ts#detailsWanted): er werd niets opgehaald.
  off?: boolean;
}

// Tijdens en na het ophalen van de details: hoeveel, en hoeveel met de borstband. Alleen een loop met de band
// gezien kan meetellen voor je drempel (engine/thresholdEstimate.ts#strapDuring).
export function oldRunDetailLine(t: OldRunDetailTally, finished: boolean): string {
  if (t.off) return 'Details van lopen staat uit. De lopen staan erin met hun cijfers, maar zonder details ziet de app je borstband niet.';
  if (!finished) return `Details ophalen: ${t.done} van ${t.total}.`;
  if (t.withSeries === 0) {
    return t.failed > 0
      ? 'De details lukten niet. Open een loop later, dan probeert de app het opnieuw.'
      : 'intervals.icu had van deze lopen geen reeks per moment.';
  }
  const strap = t.withStrap === 0 ? 'Bij geen ervan zag de app je borstband.' : `Bij ${t.withStrap} zag de app je borstband; alleen die kunnen meetellen voor je drempel.`;
  const failed = t.failed > 0 ? ` Bij ${t.failed} lukte het niet; open de loop later, dan probeert de app het opnieuw.` : '';
  return `Details van ${runs(t.withSeries)} binnen. ${strap}${failed}`;
}

// Wat de vorige keer gebeurde, onder in het blad.
export function oldRunsLastLine(note: { at: string; added: number } | undefined): string | undefined {
  if (!note) return undefined;
  return `Op ${formatDateNL(note.at.slice(0, 10))} ${note.added === 1 ? 'kwam er 1 loop' : `kwamen er ${note.added} lopen`} bij.`;
}

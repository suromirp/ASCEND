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
//   hand ingevuld; een log uit dezelfde bron met een begin dat meer dan een uur ernaast ligt is een andere loop.
//   Daarnaast de gewone koppeling met handlogs (engine/activityImport.ts#pairWithManualLogs).
// Bij twijfel komt er niets bij: een gemiste oude loop kun je zelf invullen, een dubbele telt overal twee keer.
//
// Een nieuw log hangt aan geen geplande training en raakt geen bestaand log. Koppelen achteraf
// (engine/missedTraining.ts) kijkt maar 7 dagen terug: een oude loop blijft los.

import type { SessionLog, SessionTemplate } from '../models/training';
import { activityDate, activityToDraft, durationIsClose, pairWithManualLogs, proposeImport, type ExternalActivity, type ImportFit, type SessionLogDraft } from './activityImport';
import { isSameMoment, momentOfActivity, momentOfLog, sourcePrefix } from './sourcePrecedence';
import { logSport } from './sports';
import { monthsBefore } from './proposalTidy';
import { addDays, formatDateNL } from '../utils/dates';

// --- de instelling Hoe ver terug -------------------------------------------------------------

// Een jaar is het advies: genoeg lopen voor je trends, en ouder zegt weinig meer over je benen van nu
// (docs/onderzoek/Drempel volgen door de tijd.md).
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
// Een log uit dezelfde bron weet wanneer hij begon; meer dan een uur ernaast is een andere loop op dezelfde dag.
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
  // Het uur telt alleen bij een log uit dezelfde bron. `start` is de lokale tijd van het horloge zonder tijdzone
  // (start_date_local); een log uit een andere bron (Health Connect) heeft een echt tijdstip, en met een andere
  // tijdzone op het toestel ligt dat uren ernaast. Dat vergelijk je op dag en afstand. Een handlog heeft geen
  // betrouwbaar begin (completedAt is daar vaak het moment van invullen).
  if (logMoment && log.externalId && sourcePrefix(log.externalId) === sourcePrefix(activity.externalId)) {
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
  // Lopen met een log uit deze bron maar nog zonder details (eerder gestopt of mislukt): die kun je alsnog ophalen.
  missingDetails: ExternalActivity[];
  // Waarom lopen niet meetellen, zodat het voorbeeld kan zeggen waar de rest bleef (I-332).
  reasons: OldRunsReasons;
}

// Per reden hoeveel activiteiten van de bron niet meetellen. Wat de bron gaf = `gave` (als de bron het telde),
// en dat is: wat bij de adapter wegviel (noStart, unusable, sourceDuplicate) + notRun + outOfPeriod + duplicate
// + wat de loop werd (add, already) + hike + noTemplate.
export interface OldRunsReasons {
  // Door de bron gegeven, als de adapter het telt.
  gave?: number;
  // Zonder starttijd bij de bron (een stub), zonder id of duur, of verwijderd; en dezelfde twee keer.
  noStart: number;
  unusable: number;
  sourceDuplicate: number;
  // Geen hardlopen (een andere soort) en buiten de periode.
  notRun: number;
  outOfPeriod: number;
  // Een loop in wandeltempo, die door de toets een wandeling werd.
  hike: number;
  // Geen template voor deze loop.
  noTemplate: number;
  // Al in je logboek, Niet opslaan, of dubbel bij de bron: samen `already`.
  logged: number;
  dismissed: number;
  twice: number;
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
  // Of de app details van deze loop zou vragen: storage/activityDetail.ts#wantsDetail, dezelfde regel als bij het
  // ophalen zelf.
  wantsDetail: (activity: ExternalActivity) => boolean;
  // Wat de bron zelf weggooide en hoeveel hij gaf (adapter.fetchExternalActivitiesCounted), voor de zin met redenen.
  sourceDropped?: { gave: number; noStart: number; unusable: number; duplicate: number };
}): OldRunsPlan {
  const logs = [...input.logs];
  const dismissed = new Set(input.dismissed ?? []);
  const seen = new Set<string>();
  const reasons: OldRunsReasons = {
    gave: input.sourceDropped?.gave,
    noStart: input.sourceDropped?.noStart ?? 0,
    unusable: input.sourceDropped?.unusable ?? 0,
    sourceDuplicate: input.sourceDropped?.duplicate ?? 0,
    notRun: 0, outOfPeriod: 0, hike: 0, noTemplate: 0, logged: 0, dismissed: 0, twice: 0,
  };
  const runs = input.activities
    .filter((a) => {
      if (!isRun(a)) {
        reasons.notRun++;
        return false;
      }
      if (activityDate(a) < input.from || activityDate(a) > input.to) {
        reasons.outOfPeriod++;
        return false;
      }
      return true;
    })
    .filter((a) => {
      if (!seen.has(a.externalId)) return (seen.add(a.externalId), true);
      reasons.sourceDuplicate++;
      return false;
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.externalId.localeCompare(b.externalId));
  const paired = new Set(pairWithManualLogs(runs, logs).map((p) => p.activity.externalId));
  const add: OldRunToAdd[] = [];
  let already = 0;
  for (const activity of runs) {
    // Dezelfde loop twee keer bij de bron (twee keer geüpload) komt er één keer bij.
    const twice = add.some((x) => isSameMoment(momentOfActivity(x.activity), momentOfActivity(activity)));
    const isDismissed = dismissed.has(activity.externalId);
    if (twice || isDismissed || paired.has(activity.externalId) || logs.some((l) => isSameRun(activity, l))) {
      already++;
      if (twice) reasons.twice++;
      else if (isDismissed) reasons.dismissed++;
      else reasons.logged++;
      continue;
    }
    // Geen geplande training: de template zoals bij een losse activiteit (een harde losse loop een tempoloop).
    const proposal = proposeImport(activity, [], input.templates, logs, paired, undefined, input.fit);
    if (!proposal?.template) {
      reasons.noTemplate++;
      continue;
    }
    if (proposal.activity.kind !== 'run') {
      reasons.hike++;
      continue;
    }
    add.push({ activity: proposal.activity, template: proposal.template });
  }
  return { from: input.from, to: input.to, add, already, reasons, missingDetails: missingDetails(runs, logs, input.wantsDetail) };
}

// De lopen waarvan een log met hetzelfde bron-id bestaat, zonder details en zonder eerdere poging die niets gaf
// (`runDetailTried`). Een ingekort log niet: dat heeft het profiel van wat bleef (storage/activityDetail.ts). Alleen
// met een reeks die de app vraagt (`wantsDetail`): een loop met alleen onbruikbare reeksen komt nooit terug.
export function missingDetails(activities: readonly ExternalActivity[], logs: readonly SessionLog[], wantsDetail: (activity: ExternalActivity) => boolean): ExternalActivity[] {
  const byId = new Map(logs.filter((l) => l.externalId).map((l) => [l.externalId!, l]));
  return activities.filter((a) => {
    const log = byId.get(a.externalId);
    return !!log && !log.detail && !log.runDetailTried && !log.trim && a.kind === 'run' && wantsDetail(a);
  });
}

// --- ongedaan maken -----------------------------------------------------------------------------

// Wat jij aan een log kunt veranderen. Een toegevoegd log met dezelfde afdruk als bij het toevoegen is niet
// bewerkt; de details die de app er later bij zet (detail, runDetail, zone2Pieces, hrTime) tellen niet mee.
export function oldRunEditPrint(log: SessionLog): string {
  return JSON.stringify([
    log.templateId, log.type, log.sport, log.completedDate, log.completedAt, log.variant, log.durationMinutes, log.rpe ?? null,
    log.notes ?? null, log.subjectiveFeel ?? null, log.painAreas ?? null, log.painReports ?? null, log.cardioData ?? null,
    log.outdoorData ?? null, log.manualMeasured ?? null, log.trim ?? null, log.exerciseCorrections ?? null,
  ]);
}

// Mag dit log weg bij Ongedaan maken? Alleen als het nog los staat en niet bewerkt is.
export function mayUndoOldRun(log: SessionLog, print: string | undefined): boolean {
  return !log.plannedSessionId && !log.linkedLater && print !== undefined && oldRunEditPrint(log) === print;
}

// Het log van een oude loop, zonder geplande training.
export function oldRunDraft(item: OldRunToAdd): SessionLogDraft {
  return activityToDraft(item.activity, item.template);
}

// --- de zinnen ----------------------------------------------------------------------------------

const runs = (n: number) => `${n} ${n === 1 ? 'loop' : 'lopen'}`;

// Waarom de rest niet meetelt: alleen redenen met een getal. Wat al in je logboek staat, of waar je Niet opslaan
// op zei, staat al in de zin over wat er was (`already`) en komt hier niet nog eens.
export function oldRunsReasonsLine(reasons: OldRunsReasons): string {
  const parts: [number, string][] = [
    [reasons.notRun, 'geen hardloop'],
    [reasons.outOfPeriod, 'buiten de periode'],
    [reasons.hike, 'in wandeltempo'],
    [reasons.noTemplate, 'zonder passende training'],
    [reasons.noStart, 'zonder starttijd bij de bron'],
    [reasons.unusable, 'zonder id of duur, of verwijderd'],
    [reasons.sourceDuplicate, 'dubbel bij de bron'],
  ];
  const shown = parts.filter(([n]) => n > 0).map(([n, why]) => `${n} ${why}`);
  if (shown.length === 0) return reasons.gave !== undefined && reasons.gave > 0 ? ` intervals.icu gaf ${reasons.gave} ${reasons.gave === 1 ? 'activiteit' : 'activiteiten'}.` : '';
  const gave = reasons.gave !== undefined ? `intervals.icu gaf ${reasons.gave} ${reasons.gave === 1 ? 'activiteit' : 'activiteiten'}. ` : '';
  return ` ${gave}Niet meegeteld: ${shown.join(', ')}.`;
}

// Na Zoeken: wat er is, voor je Akkoord. Bij een jaar of langer ook dat de reeksen ruimte kosten.
export function oldRunsPreviewLine(plan: OldRunsPlan, months?: number): string {
  const period = `tussen ${formatDateNL(plan.from)} en ${formatDateNL(plan.to)}`;
  const why = oldRunsReasonsLine(plan.reasons);
  const missing = plan.missingDetails.length > 0 ? ` Van ${runs(plan.missingDetails.length)} ontbreken nog de details.` : '';
  if (plan.add.length === 0) {
    return plan.already > 0
      ? `Geen nieuwe lopen ${period}. De ${runs(plan.already)} die er waren, staan al in je logboek.${missing}${why}`
      : `Geen lopen gevonden ${period}.${why}`;
  }
  const first = plan.add[0].activity;
  const last = plan.add[plan.add.length - 1].activity;
  const span = plan.add.length === 1 ? `op ${formatDateNL(activityDate(first))}` : `van ${formatDateNL(activityDate(first))} tot ${formatDateNL(activityDate(last))}`;
  const known = plan.already > 0 ? ` ${plan.already} ${plan.already === 1 ? 'stond' : 'stonden'} er al in en ${plan.already === 1 ? 'blijft' : 'blijven'} zoals ${plan.already === 1 ? 'hij is' : 'ze zijn'}.` : '';
  const back = ' Een loop die je eerder uit je logboek haalde, komt ook terug.';
  const space = months !== undefined && months >= 12 ? ' De reeksen van zoveel lopen kosten ruimte op je toestel; je ziet het bij Ruimte van reeksen.' : '';
  return `${runs(plan.add.length)} die nog niet in je logboek ${plan.add.length === 1 ? 'staat' : 'staan'}, ${span}.${known}${missing}${why}${back}${space}`;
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
  // Met reeks binnen, en daarvan met de borstband gezien. Pas aan het eind geteld.
  withSeries: number;
  withStrap: number;
  failed: number;
  // Details van lopen staat uit (engine/watchUse.ts#detailsWanted): er werd niets opgehaald.
  off?: boolean;
  // Gestopt voor het eind: de bron vroeg te wachten, of het blad ging dicht.
  stopped?: 'rate' | 'closed';
}

// Tijdens en na het ophalen van de details: hoeveel, en bij hoeveel de app de borstband zag.
export function oldRunDetailLine(t: OldRunDetailTally, finished: boolean): string {
  if (t.off) return 'Details van lopen staat uit. De lopen staan erin met hun cijfers, maar zonder details ziet de app je borstband niet.';
  if (!finished) return `Details ophalen: ${t.done} van ${t.total}.`;
  const left = t.total - t.done;
  const rest = left > 0
    ? ` ${runs(left)} ${left === 1 ? 'kwam' : 'kwamen'} niet aan de beurt${t.stopped === 'rate' ? ', want intervals.icu vroeg even te wachten' : ''}. Zoek over een paar minuten opnieuw, dan haalt de app ze alsnog op.`
    : '';
  const failed = t.failed > 0 ? ` Bij ${t.failed} lukte het niet; zoek later opnieuw, dan probeert de app het nog eens.` : '';
  if (t.withSeries === 0) {
    const none = t.done === 0 ? 'Er zijn nog geen details opgehaald.' : t.failed > 0 && t.failed === t.done ? 'De details lukten niet.' : 'intervals.icu had van deze lopen geen reeks per moment.';
    return `${none}${t.failed > 0 && t.failed === t.done ? '' : failed}${rest}`;
  }
  const strap = t.withStrap === 0 ? 'Bij geen ervan zag de app je borstband.' : `Bij ${t.withStrap} zag de app je borstband.`;
  return `Details van ${runs(t.withSeries)} binnen. ${strap}${failed}${rest}`;
}

// Wat de vorige keer gebeurde, onder in het blad.
export function oldRunsLastLine(note: { at: string; added: number } | undefined): string | undefined {
  if (!note) return undefined;
  return `Op ${formatDateNL(note.at.slice(0, 10))} ${note.added === 1 ? 'kwam er 1 loop' : `kwamen er ${note.added} lopen`} bij.`;
}

// Na Ongedaan maken.
export function oldRunsUndoLine(removed: number, kept: number): string {
  const gone = removed === 0 ? 'Er is niets weggehaald.' : `${runs(removed)} weer uit je logboek gehaald.`;
  const stay = kept > 0 ? ` ${kept} ${kept === 1 ? 'blijft' : 'blijven'} staan, want ${kept === 1 ? 'hij is' : 'ze zijn'} intussen gekoppeld of veranderd.` : '';
  return `${gone}${stay}`;
}

// ASCEND: je niveau met gewichten (Krachtblok-wizard fase 4, ontwerp 4.2 tot en met 4.8; E4.3, E4.4, E4.10, E4.11,
// E4.13, E4.18, E4.19, E4.21; R30, R31, R33, R36, R37). Puur: geen React, geen opslag, geen klok.
//
// Het niveau is geen vlag maar een lijst die alleen groeit (`StrengthSettings.levelHistory`). Het niveau van nu is
// de laatste regel zonder `part`; zonder regel neemt de app het aan uit je logs (Gevorderd, of Ervaren na meer dan
// twee jaar en minstens 100 trainingen in een jaar; nooit Beginner). Omhoog gaat alleen via een voorstel met
// Akkoord of je eigen keuze; omlaag nooit vanzelf. Een nieuw niveau geldt vanaf het volgende blok (E4.13).
//
// Elke functie neemt een optioneel onderdeel (boven of benen, 4.8). Zonder onderdeel telt alles; met een onderdeel
// alleen de trainingen, tilmijlpalen en eigen vooruitgang van oefeningen in dat onderdeel. In de stand Eén niveau
// (ook zonder `levelMode` of met een onbekende waarde, E4.21) wordt nooit een onderdeel gebruikt of geschreven.
//
// Los van engine/strengthReadiness.ts#strengthLevelFor (de groei op een oefening voor het doel Sterker worden): die
// blijft zoals hij is en leest dit niet (E4.17).

import type { StrengthLevel } from '../data/goalGrowth';
import { PART_LABEL, STRENGTH_PARTS, type LiftMilestone, type StrengthPart } from '../data/strengthMilestones';
import type { StrengthMilestoneRow } from '../models/strengthMilestone';
import type { SessionLog } from '../models/training';
import type { Figure } from './figureSettings';
import { doneLine, exerciseProgress, parseMilestoneId, partOfRow, strengthTrainings } from './strengthMilestones';
import { isoMoment, withLevelAsked, withLevelEntry, type LevelEntry, type LevelMode, type StrengthAim, type StrengthSettings } from './strengthSettings';
import { addDays, daysBetween } from '../utils/dates';
import { formatNumberNL } from '../utils/number';

export const LEVEL_RANK: Record<StrengthLevel, number> = { beginner: 0, gevorderd: 1, ervaren: 2 };
const LEVEL_WORD: Record<StrengthLevel, string> = { beginner: 'beginner', gevorderd: 'gevorderd', ervaren: 'ervaren' };

// De naam in een rij of op een blad, met een hoofdletter: Beginner, Gevorderd, Ervaren.
export const levelLabel = (level: StrengthLevel): string => LEVEL_WORD[level].charAt(0).toUpperCase() + LEVEL_WORD[level].slice(1);

// Naar Gevorderd: zoveel krachttrainingen, verspreid over minstens zoveel dagen (12 weken).
export const ADVANCED_TRAININGS = 36;
export const ADVANCED_SPAN_DAYS = 84;
// Naar Ervaren en de aanname: meer dan zoveel dagen krachtlogs (dezelfde grens als strengthReadiness.ts) en minstens
// zoveel trainingen in de laatste 365 dagen; of de volhoudmijlpaal van 300.
export const EXPERIENCED_DAYS = 730;
export const EXPERIENCED_YEAR_TRAININGS = 100;
export const EXPERIENCED_TOTAL = 300;
const YEAR_DAYS = 365;
// Hoogstens één voorstel per acht weken, over beide onderdelen (R30).
export const PROPOSAL_PAUSE_DAYS = 56;

// De stand: één niveau tenzij er precies 'onderdeel' staat.
export const resolveLevelMode = (v: unknown): LevelMode => (v === 'onderdeel' ? 'onderdeel' : 'een');

// --- het niveau van nu ------------------------------------------------------------------------------------------

// De laatste regel zonder `part` (of met dit `part`), eventueel alleen tot en met een dag. De volgorde van de lijst
// telt, niet de datum: wie op dezelfde dag twee keer kiest, krijgt de laatste.
export function levelEntry(history: readonly LevelEntry[] | undefined, part?: StrengthPart, upTo?: string): LevelEntry | undefined {
  const list = history ?? [];
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if ((e.part ?? undefined) !== part) continue;
    if (upTo !== undefined && e.from > upTo) continue;
    return e;
  }
  return undefined;
}

export interface AssumedLevel {
  level: 'gevorderd' | 'ervaren';
  // Dagen van je eerste krachttraining tot vandaag, en het aantal krachttrainingen in de laatste 365 dagen.
  historyDays: number;
  yearCount: number;
}

// Wat de app aanneemt zonder regel (E4.4). Nooit Beginner uit logs alleen.
export function assumedLevel(logs: readonly SessionLog[], today: string, part?: StrengthPart): AssumedLevel {
  const trainings = strengthTrainings(logs, today, part);
  const historyDays = trainings.length > 0 ? daysBetween(trainings[0].completedDate, today) : 0;
  const yearFrom = addDays(today, -YEAR_DAYS);
  const yearCount = trainings.filter((t) => t.completedDate > yearFrom).length;
  const level = historyDays > EXPERIENCED_DAYS && yearCount >= EXPERIENCED_YEAR_TRAININGS ? 'ervaren' : 'gevorderd';
  return { level, historyDays, yearCount };
}

export interface LevelNow {
  level: StrengthLevel;
  // De regel waar het op rust; zonder regel de aanname.
  entry?: LevelEntry;
  assumed?: AssumedLevel;
}

// Het niveau van nu, of op een dag (`upTo`). Met een onderdeel: de laatste regel van dat onderdeel, anders die
// zonder onderdeel, anders de aanname over dat onderdeel.
export function levelNow(settings: Pick<StrengthSettings, 'levelHistory'> | undefined, logs: readonly SessionLog[], today: string, part?: StrengthPart, upTo?: string): LevelNow {
  const history = settings?.levelHistory;
  const entry = (part ? levelEntry(history, part, upTo) : undefined) ?? levelEntry(history, undefined, upTo);
  if (entry) return { level: entry.level, entry };
  const assumed = assumedLevel(logs, upTo ?? today, part);
  return { level: assumed.level, assumed };
}

// Het niveau waarmee een blok rekent: wat gold op de eerste dag van het blok (E4.13). Een regel van later geldt pas
// vanaf het volgende blok.
export function levelForBlock(settings: Pick<StrengthSettings, 'levelHistory'> | undefined, logs: readonly SessionLog[], blockStart: string, part?: StrengthPart): StrengthLevel {
  return levelNow(settings, logs, blockStart, part, blockStart).level;
}

// Het niveau per onderdeel, voor focusPlan.ts#groupLevelsFor. In de stand Eén niveau beide hetzelfde.
export function levelsByPart(settings: Pick<StrengthSettings, 'levelHistory' | 'levelMode'> | undefined, logs: readonly SessionLog[], today: string, upTo?: string): Record<StrengthPart, StrengthLevel> {
  if (resolveLevelMode(settings?.levelMode) === 'een') {
    const one = levelNow(settings, logs, today, undefined, upTo).level;
    return { boven: one, benen: one };
  }
  return { boven: levelNow(settings, logs, today, 'boven', upTo).level, benen: levelNow(settings, logs, today, 'benen', upTo).level };
}

// --- wanneer omhoog (E4.10) -------------------------------------------------------------------------------------

export interface LevelInput {
  logs: readonly SessionLog[];
  // De gehaalde mijlpalen (storage/strengthMilestones.ts).
  rows: readonly StrengthMilestoneRow[];
  // Het figuur dat nu geldt (strengthMilestones.ts#milestoneFigure); tilmijlpalen tellen alleen in die kolom.
  figure: Figure | undefined;
  today: string;
  part?: StrengthPart;
}

export interface LevelReach {
  // Het hoogste niveau waar je logs en mijlpalen recht op geven; Beginner als geen van beide wegen gehaald is.
  level: StrengthLevel;
  // De mijlpalen waar het op rust, oudste eerst.
  rows: StrengthMilestoneRow[];
}

const byDate = (a: StrengthMilestoneRow, b: StrengthMilestoneRow) => a.clearedDate.localeCompare(b.clearedDate) || a.id.localeCompare(b.id);

// Per oefening van een tilmijlpaal de eerste rij vanaf een trede, in de kolom van nu.
function liftsFrom(rows: readonly StrengthMilestoneRow[], figure: Figure | undefined, minStep: number): StrengthMilestoneRow[] {
  if (!figure) return [];
  const first = new Map<string, StrengthMilestoneRow>();
  for (const r of [...rows].sort(byDate)) {
    const p = parseMilestoneId(r.milestoneId);
    if (p?.kind !== 'lift' || !p.lift || (p.step ?? 0) < minStep || r.figure !== figure) continue;
    if (!first.has(p.lift.id)) first.set(p.lift.id, r);
  }
  return [...first.values()];
}

export function reachedLevel(input: LevelInput): LevelReach {
  const { logs, figure, today, part } = input;
  const rows = input.rows.filter((r) => (part ? partOfRow(r) === part : true));
  const trainings = strengthTrainings(logs, today, part);
  const count = trainings.length;
  const historyDays = count > 0 ? daysBetween(trainings[0].completedDate, today) : 0;
  const yearFrom = addDays(today, -YEAR_DAYS);
  const yearCount = trainings.filter((t) => t.completedDate > yearFrom).length;

  if (historyDays > EXPERIENCED_DAYS && yearCount >= EXPERIENCED_YEAR_TRAININGS) {
    const lifts = liftsFrom(rows, figure, 2);
    if (lifts.length >= 2) return { level: 'ervaren', rows: lifts.slice(0, 2) };
    // De volhoudmijlpaal van 300 (hoort bij geen onderdeel, dus uit alle rijen) of 300 trainingen geteld, in beide
    // standen; met een onderdeel telt dan de trainingen op dat onderdeel.
    const total = input.rows.find((r) => r.milestoneId === `volhouden:${EXPERIENCED_TOTAL}`);
    if (total) return { level: 'ervaren', rows: [total] };
    if (count >= EXPERIENCED_TOTAL) return { level: 'ervaren', rows: [] };
  }

  if (count >= ADVANCED_TRAININGS && daysBetween(trainings[0].completedDate, trainings[count - 1].completedDate) >= ADVANCED_SPAN_DAYS) {
    const lifts = liftsFrom(rows, figure, 1);
    if (lifts.length >= 2) return { level: 'gevorderd', rows: lifts.slice(0, 2) };
    const progress = rows.filter((r) => parseMilestoneId(r.milestoneId)?.kind === 'vooruitgang').sort(byDate);
    if (progress.length >= 2) return { level: 'gevorderd', rows: progress.slice(0, 2) };
  }
  return { level: 'beginner', rows: [] };
}

// Telt deze rij mee voor dit niveau? Tilmijlpalen in de kolom van nu vanaf de juiste trede (1 voor Gevorderd, 2 voor
// Ervaren), eigen vooruitgang alleen voor Gevorderd, volhouden alleen de 300 voor Ervaren. Een andere mijlpaal (50
// trainingen, het eerste blok) is fijn maar geen reden voor een hoger niveau (Warden fase 4, R31).
export function rowCountsFor(row: StrengthMilestoneRow, level: StrengthLevel, figure: Figure | undefined, part?: StrengthPart): boolean {
  const p = parseMilestoneId(row.milestoneId);
  const inPart = !part || partOfRow(row) === part;
  if (p?.kind === 'lift') return inPart && !!figure && row.figure === figure && (p.step ?? 0) >= (level === 'ervaren' ? 2 : 1) && level !== 'beginner';
  if (p?.kind === 'vooruitgang') return inPart && level === 'gevorderd';
  if (p?.kind === 'volhouden') return level === 'ervaren' && p.count === EXPERIENCED_TOTAL;
  return false;
}

// --- het voorstel (E4.11, R30, R31, R33, R36, R37) ---------------------------------------------------------------

export interface LevelStep {
  part?: StrengthPart;
  from: StrengthLevel;
  to: StrengthLevel;
  rows: StrengthMilestoneRow[];
}

export interface LevelProposal {
  // Eén stap in de stand Eén niveau; in de stand Per onderdeel één of twee, in één blad (R29, R33).
  steps: LevelStep[];
  // De mijlpaal die het laatst gehaald werd en waarop het voorstel nu komt.
  newest: StrengthMilestoneRow;
}

export interface ProposalInput {
  settings: Pick<StrengthSettings, 'levelHistory' | 'levelAsked' | 'levelMode'> | undefined;
  logs: readonly SessionLog[];
  rows: readonly StrengthMilestoneRow[];
  figure: Figure | undefined;
  today: string;
}

const maxDate = (dates: readonly (string | undefined)[]): string | undefined => dates.filter((d): d is string => !!d).sort().at(-1);

// Het voorstel voor een hoger niveau, of undefined. Komt alleen als:
// - de voorwaarde gehaald is en het niveau van nu lager staat (E4.11);
// - er geen voorstel was of Liever niet gezegd werd in de laatste acht weken, over beide onderdelen (R30);
// - er een mijlpaal die meetelt voor het bereikte niveau (rowCountsFor) gehaald is na je laatste keuze, je laatste
//   Liever niet en de regel van de start (R31, R37): een voorstel komt nooit terug op mijlpalen die er al waren. Op
//   de dag zelf telt een mijlpaal ook, behalve als hij al in een eerder voorstel stond (levelAsked of de reden van
//   een regel). Een log dat later binnenkomt met een datum van voor je keuze telt wel mee voor het niveau, maar is
//   zelf geen aanleiding: het voorstel komt bij de eerstvolgende nieuwe mijlpaal.
// Na een import of de eerste keer openen staan er misschien veel oude mijlpalen: dan is dit hoogstens één voorstel
// (R36). Plant niets en schrijft niets.
export function levelProposal(input: ProposalInput): LevelProposal | undefined {
  const { settings, logs, rows, figure, today } = input;
  const history = settings?.levelHistory ?? [];
  const asked = Object.values(settings?.levelAsked ?? {});
  const pause = maxDate([...asked, ...history.filter((e) => e.source === 'voorstel').map((e) => e.from)]);
  if (pause && daysBetween(pause, today) < PROPOSAL_PAUSE_DAYS) return undefined;
  const lastAsked = maxDate(asked);
  // Mijlpalen die al in een voorstel stonden: nooit opnieuw de aanleiding.
  const used = new Set([...Object.keys(settings?.levelAsked ?? {}), ...history.map((e) => e.reason).filter((r): r is string => !!r)]);

  const parts: (StrengthPart | undefined)[] = resolveLevelMode(settings?.levelMode) === 'onderdeel' ? [...STRENGTH_PARTS] : [undefined];
  const steps: LevelStep[] = [];
  let newest: StrengthMilestoneRow | undefined;
  for (const part of parts) {
    const now = levelNow(settings, logs, today, part);
    const reach = reachedLevel({ logs, rows, figure, today, part });
    if (LEVEL_RANK[reach.level] <= LEVEL_RANK[now.level]) continue;
    // De laatste keer dat je zelf iets zei over dit niveau: een regel (van de start, een voorstel of je eigen keuze)
    // of Liever niet. Daarna moet er een mijlpaal bij gekomen zijn.
    const mine = history.filter((e) => e.part === undefined || e.part === part);
    const lastEntry = maxDate(mine.map((e) => e.from));
    const cutoff = maxDate([lastEntry, lastAsked]);
    // Op de dag van je laatste regel beslist het tijdstip als beide er een hebben (Warden fase 4, punt E): een
    // mijlpaal die eerder die dag in de lijst kwam, was er al toen je koos. Zonder tijdstip telt de dag zelf, zoals eerst.
    const entryAt = lastEntry === cutoff ? maxDate(mine.filter((e) => e.from === lastEntry).map((e) => isoMoment(e.at))) : undefined;
    const afterCutoff = (r: StrengthMilestoneRow): boolean => {
      if (!cutoff || r.clearedDate > cutoff) return true;
      if (r.clearedDate < cutoff) return false;
      const rowAt = isoMoment(r.recordedAt);
      return !entryAt || !rowAt || Date.parse(rowAt) > Date.parse(entryAt);
    };
    const fresh = rows
      .filter((r) => rowCountsFor(r, reach.level, figure, part) && !used.has(r.id) && afterCutoff(r))
      .sort(byDate);
    if (fresh.length === 0) continue;
    const latest = fresh[fresh.length - 1];
    if (!newest || byDate(latest, newest) > 0) newest = latest;
    steps.push({ ...(part ? { part } : {}), from: now.level, to: reach.level, rows: reach.rows });
  }
  if (steps.length === 0 || !newest) return undefined;
  return { steps, newest };
}

// Akkoord: per stap één regel met `source: 'voorstel'`, vanaf vandaag. In de stand Eén niveau zonder `part`.
export function acceptLevelProposal(settings: StrengthSettings | undefined, proposal: LevelProposal, today: string): StrengthSettings {
  let next: StrengthSettings = { ...settings };
  for (const step of proposal.steps) next = withLevelEntry(next, { level: step.to, from: today, source: 'voorstel', reason: proposal.newest.id, ...(step.part ? { part: step.part } : {}) });
  return next;
}

// Liever niet: niets aan het niveau; de dag komt in levelAsked bij elke mijlpaal van het voorstel.
export function declineLevelProposal(settings: StrengthSettings | undefined, proposal: LevelProposal, today: string): StrengthSettings {
  const ids = new Set([proposal.newest.id, ...proposal.steps.flatMap((s) => s.rows.map((r) => r.id))]);
  return withLevelAsked(settings, [...ids], today);
}

// Je eigen keuze (blad Je niveau, source 'zelf') of het antwoord bij de start (source 'profiel'). Schrijft alleen
// als het iets verandert aan de laatste regel; een keuze gelijk aan wat de app aannam schrijft wel (het is dan geen
// aanname meer).
export function chooseLevel(settings: StrengthSettings | undefined, level: StrengthLevel, today: string, source: 'zelf' | 'profiel', part?: StrengthPart, reason?: string): StrengthSettings {
  const last = levelEntry(settings?.levelHistory, part);
  if (last && last.level === level) return { ...settings };
  return withLevelEntry(settings, { level, from: today, source, ...(reason ? { reason } : {}), ...(part ? { part } : {}) });
}

// --- samenvoegen bij volledig herstellen (historie, nooit terug) --------------------------------------------------

// Twee lijsten van het niveau samen: elke regel één keer, op volgorde van `from`; bij dezelfde dag eerst wat alleen
// de back-up had en daarna die van het toestel, zodat het toestel de laatste regel houdt. Geen regel valt weg.
export function mergeLevelHistory(backup: readonly LevelEntry[] | undefined, device: readonly LevelEntry[] | undefined): LevelEntry[] {
  const keyOf = (e: LevelEntry) => JSON.stringify([e.level, e.from, e.source, e.reason ?? null, e.part ?? null]);
  const mine = new Set((device ?? []).map(keyOf));
  const seen = new Set<string>();
  const only = (backup ?? []).filter((e) => !mine.has(keyOf(e)) && !seen.has(keyOf(e)) && seen.add(keyOf(e)));
  const tagged = [...only.map((e, i) => ({ e, i })), ...(device ?? []).map((e, i) => ({ e, i: only.length + i }))];
  return tagged.sort((a, b) => a.e.from.localeCompare(b.e.from) || a.i - b.i).map((t) => t.e);
}

// levelAsked samen: per mijlpaal de dag van het toestel, anders die van de back-up.
export function mergeLevelAsked(backup: Record<string, string> | undefined, device: Record<string, string> | undefined): Record<string, string> {
  return { ...(backup ?? {}), ...(device ?? {}) };
}

// --- de tekst van het voorstel (4.4) ----------------------------------------------------------------------------

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const monthOf = (iso: string, today: string): string => `${MONTHS[Number(iso.slice(5, 7)) - 1]}${iso.slice(0, 4) === today.slice(0, 4) ? '' : ` ${iso.slice(0, 4)}`}`;
const kg = (n: number): string => `${formatNumberNL(n, 2)} kg`;

const NOW_SENTENCE: Record<LiftMilestone['id'], string> = {
  squat: 'Je squat nu',
  deadlift: 'Je deadlift nu',
  bankdrukken: 'Je bankdrukt nu',
  drukken: 'Je drukt nu boven je hoofd',
  roeien: 'Je roeit nu',
  optrekken: 'Je trekt je nu',
};

export interface ProposalText {
  eyebrow: string;
  title: string;
  // Het droge feit in gewicht en herhalingen die je deed, met hoe het eerder was als dat bekend is.
  fact?: string;
  milestone: string;
  // De dag van de mijlpaal, JJJJ-MM-DD.
  milestoneDate: string;
  question: string;
  changes: string[];
  when: string;
}

// Hoe het eerder was: je eerste training met een gewicht voor 5 op dezelfde oefening(en).
function earlier(keys: readonly string[], logs: readonly SessionLog[], today: string, before: string): { kg: number; date: string } | undefined {
  const firsts = exerciseProgress(logs, today)
    .filter((p) => keys.includes(p.key))
    .map((p) => p.sessions[0])
    .filter((s) => s && s.log.completedDate < before)
    .sort((a, b) => a.log.completedDate.localeCompare(b.log.completedDate));
  return firsts[0] ? { kg: firsts[0].kg, date: firsts[0].log.completedDate } : undefined;
}

function factOf(row: StrengthMilestoneRow, logs: readonly SessionLog[], today: string): string | undefined {
  const p = parseMilestoneId(row.milestoneId);
  if (p?.kind === 'lift' && p.lift) {
    if (p.lift.measure === 'reps') return `${NOW_SENTENCE.optrekken} ${row.reps ?? 0} keer op.`;
    if (row.weightKg === undefined) return undefined;
    const now = `${NOW_SENTENCE[p.lift.id]} ${kg(row.weightKg)} voor ${row.reps ?? 5}.`;
    const was = earlier(p.lift.exerciseIds, logs, today, row.clearedDate);
    return was && was.kg < row.weightKg ? `${now} In ${monthOf(was.date, today)} was dat ${kg(was.kg)}.` : now;
  }
  if (p?.kind === 'vooruitgang' && row.weightKg !== undefined) {
    const now = `Op ${row.exerciseName ?? 'deze oefening'} doe je nu ${kg(row.weightKg)} voor ${row.reps ?? 5}.`;
    const was = earlier([p.key ?? ''], logs, today, row.clearedDate);
    return was && row.startKg !== undefined ? `${now} In ${monthOf(was.date, today)} was dat ${kg(row.startKg)}.` : now;
  }
  if (p?.kind === 'volhouden') return `Je deed ${p.count} krachttrainingen.`;
  return undefined;
}

const TITLE: Record<StrengthPart, string> = { benen: 'Je benen zijn sterker geworden', boven: 'Je bovenlichaam is sterker geworden' };

// De regels van het blad "Je bent sterker geworden". Alleen het feit en het niveau, geen setgetal: zolang geen aanroeper
// het niveau aan focusPlan geeft, verandert je planning er niet door, en dan belooft het blad dat ook niet
// (coordinatorbesluit 7 december, besluit 2026-12-06-krachtblok-fase-4-invulling.md). `_aim` blijft voor het moment
// dat het niveau aan de planning hangt; dan komen de sets per week terug (normalBigSets).
export function proposalText(proposal: LevelProposal, logs: readonly SessionLog[], _aim: StrengthAim, today: string): ProposalText {
  const { steps, newest } = proposal;
  const onePart = steps.length === 1 ? steps[0].part : undefined;
  const changes = steps.map((step) => `${step.part ? PART_LABEL[step.part] : 'Je niveau'} wordt ${levelLabel(step.to)}.`);
  const fact = factOf(newest, logs, today);
  return {
    eyebrow: 'Kracht',
    title: onePart ? TITLE[onePart] : 'Je bent sterker geworden',
    ...(fact ? { fact } : {}),
    milestone: doneLine(newest).replace(/^Mijlpaal: /, 'Gehaald: ').replace(/^Mijlpaal gehaald\.$/, 'Gehaald.'),
    milestoneDate: newest.clearedDate,
    question: 'Wil je je niveau daarop aanpassen?',
    changes,
    when: 'Vanaf je volgende blok.',
  };
}

// Waar het niveau van nu op rust, voor het blad Je niveau (4.5): "Gevorderd. Sinds 3 december." of "Gevorderd.
// Dat neemt de app aan uit 84 krachttrainingen in het afgelopen jaar."
export function levelReasonLine(now: LevelNow, dateLabel: (iso: string) => string): string {
  const word = levelLabel(now.level);
  if (now.entry) {
    const p = now.entry.reason ? parseMilestoneId(now.entry.reason.split('|')[0]) : undefined;
    const on = p?.kind === 'lift' && p.lift ? `, na je mijlpaal op ${p.lift.inSentence}` : '';
    return `${word}. Sinds ${dateLabel(now.entry.from)}${on}.`;
  }
  const n = now.assumed?.yearCount ?? 0;
  return `${word}. Dat neemt de app aan uit ${n} ${n === 1 ? 'krachttraining' : 'krachttrainingen'} in het afgelopen jaar.`;
}

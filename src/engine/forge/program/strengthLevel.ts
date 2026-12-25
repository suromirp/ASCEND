// Your level is not a flag but a list that only grows (`levelHistory`). The level now is the last entry without
// `part`; without an entry it is assumed from your logs, and as Beginner while they say too little. It goes up only through a proposal with
// Akkoord or your own choice, and never down by itself. A new level holds from the next block. With one level a part
// (upper body or legs) is never used or written. The growth per exercise for a goal is separate (strengthLevelFor in
// strengthReadiness.ts).

import type { StrengthLevel } from '../../../data/goalGrowth';
import { TIMES_PER_STAGE } from '../../../data/strengthStart';
import { PART_LABEL, STRENGTH_PARTS, type LiftMilestone, type StrengthPart } from '../../../data/strengthMilestones';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import type { SessionLog } from '../../../models/training';
import type { Figure } from '../../settings/figureSettings';
import { doneLine, exerciseProgress, parseMilestoneId, partOfRow, strengthTrainings } from './strengthMilestones';
import { isoMoment } from './strengthSettings/storedValues';
import { withLevelAsked, withLevelEntry } from './strengthSettings/strengthSettingsChange';
import type { LevelEntry, LevelMode } from './strengthSettings/levelHistory';
import type { StrengthAim } from './strengthSettings/strengthChoices';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { strengthBlockText } from '../../../text/strengthBlock';
import { addDays, daysBetween } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';

const LEVEL_RANK: Record<StrengthLevel, number> = { beginner: 0, gevorderd: 1, ervaren: 2 };
const LEVEL_WORD: Record<StrengthLevel, string> = { beginner: 'beginner', gevorderd: 'gevorderd', ervaren: 'ervaren' };

/** With a capital, for a row or a sheet. */
export const levelLabel = (level: StrengthLevel): string => LEVEL_WORD[level].charAt(0).toUpperCase() + LEVEL_WORD[level].slice(1);

// To Gevorderd: this many strength trainings, spread over at least this many days (12 weeks).
const ADVANCED_TRAININGS = 36;
const ADVANCED_SPAN_DAYS = 84;
// To Ervaren, and for the assumption: strength logs over more than this many days (the same limit as
// strengthReadiness.ts) and at least this many trainings in the last 365 days, or the milestone of 300 trainings.
const EXPERIENCED_DAYS = 730;
const EXPERIENCED_YEAR_TRAININGS = 100;
const EXPERIENCED_TOTAL = 300;
const YEAR_DAYS = 365;
// At most one proposal per eight weeks, over both parts together.
const PROPOSAL_PAUSE_DAYS = 56;

/** One level, unless it says exactly 'onderdeel'. */
export const resolveLevelMode = (v: unknown): LevelMode => (v === 'onderdeel' ? 'onderdeel' : 'een');

/**
 * The last entry without `part` (or with this one), if wanted only up to a day. The order of the list counts and not
 * the date: whoever chooses twice on one day gets the last choice.
 */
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
  level: StrengthLevel;
  /** Days from your first strength training to today; `yearCount` is the strength trainings in the last 365 days. */
  historyDays: number;
  yearCount: number;
}

// Trainings and days enough for Gevorderd.
const enoughForAdvanced = (trainings: readonly SessionLog[]): boolean =>
  trainings.length >= ADVANCED_TRAININGS && daysBetween(trainings[0].completedDate, trainings[trainings.length - 1].completedDate) >= ADVANCED_SPAN_DAYS;

/**
 * What the app assumes without an entry. With too few trainings for Gevorderd the level is unknown, and then a block
 * starts careful, as for a Beginner.
 */
export function assumedLevel(logs: readonly SessionLog[], today: string, part?: StrengthPart): AssumedLevel {
  const trainings = strengthTrainings(logs, today, part);
  const historyDays = trainings.length > 0 ? daysBetween(trainings[0].completedDate, today) : 0;
  const yearFrom = addDays(today, -YEAR_DAYS);
  const yearCount = trainings.filter((t) => t.completedDate > yearFrom).length;
  const level = historyDays > EXPERIENCED_DAYS && yearCount >= EXPERIENCED_YEAR_TRAININGS ? 'ervaren' : enoughForAdvanced(trainings) ? 'gevorderd' : 'beginner';
  return { level, historyDays, yearCount };
}

export interface LevelNow {
  level: StrengthLevel;
  /** The entry it rests on; without one, the assumption. */
  entry?: LevelEntry;
  assumed?: AssumedLevel;
}

/** With a part: the last entry of that part, else the one without a part, else the assumption about that part. */
export function levelNow(settings: Pick<StrengthSettings, 'levelHistory'> | undefined, logs: readonly SessionLog[], today: string, part?: StrengthPart, upTo?: string): LevelNow {
  const history = settings?.levelHistory;
  const entry = (part ? levelEntry(history, part, upTo) : undefined) ?? levelEntry(history, undefined, upTo);
  if (entry) return { level: entry.level, entry };
  const assumed = assumedLevel(logs, upTo ?? today, part);
  return { level: assumed.level, assumed };
}

/** The level a block counts with is the one on its first day; a later entry holds only from the next block. */
export function levelForBlock(settings: Pick<StrengthSettings, 'levelHistory'> | undefined, logs: readonly SessionLog[], blockStart: string, part?: StrengthPart): StrengthLevel {
  return levelNow(settings, logs, blockStart, part, blockStart).level;
}

/** With one level both parts are the same. */
export function levelsByPart(settings: Pick<StrengthSettings, 'levelHistory' | 'levelMode'> | undefined, logs: readonly SessionLog[], today: string, upTo?: string): Record<StrengthPart, StrengthLevel> {
  if (resolveLevelMode(settings?.levelMode) === 'een') {
    const one = levelNow(settings, logs, today, undefined, upTo).level;
    return { boven: one, benen: one };
  }
  return { boven: levelNow(settings, logs, today, 'boven', upTo).level, benen: levelNow(settings, logs, today, 'benen', upTo).level };
}

// The two steps of the light start before the barbell (data/strengthStart.ts), counted over all strength trainings.
const STARTER_TRAININGS = 2 * TIMES_PER_STAGE;

/** Whether a block made now is the first one of somebody who starts with strength, or of whom nothing is known yet. */
export function startsWithStrength(settings: Pick<StrengthSettings, 'levelHistory' | 'levelMode'> | undefined, logs: readonly SessionLog[], today: string): boolean {
  const by = levelsByPart(settings, logs, today);
  return by.boven === 'beginner' && by.benen === 'beginner' && strengthTrainings(logs, today).length < STARTER_TRAININGS;
}

export interface LevelInput {
  logs: readonly SessionLog[];
  /** The milestones you reached (storage/forge/strengthMilestones.ts). */
  rows: readonly StrengthMilestoneRow[];
  /** The figure that holds now (milestoneFigure); lift milestones count only in that column. */
  figure: Figure | undefined;
  today: string;
  part?: StrengthPart;
}

export interface LevelReach {
  /** The highest level your logs and milestones entitle you to; Beginner when neither way is reached. */
  level: StrengthLevel;
  /** The milestones it rests on, oldest first. */
  rows: StrengthMilestoneRow[];
}

const byDate = (a: StrengthMilestoneRow, b: StrengthMilestoneRow) => a.clearedDate.localeCompare(b.clearedDate) || a.id.localeCompare(b.id);

// Per exercise of a lift milestone the first row from a step on, in the column of now.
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
    // The milestone of 300 trainings belongs to no part, so it is searched in all rows. The count itself is of the
    // trainings on the part, when there is one.
    const total = input.rows.find((r) => r.milestoneId === `volhouden:${EXPERIENCED_TOTAL}`);
    if (total) return { level: 'ervaren', rows: [total] };
    if (count >= EXPERIENCED_TOTAL) return { level: 'ervaren', rows: [] };
  }

  if (enoughForAdvanced(trainings)) {
    const lifts = liftsFrom(rows, figure, 1);
    if (lifts.length >= 2) return { level: 'gevorderd', rows: lifts.slice(0, 2) };
    const progress = rows.filter((r) => parseMilestoneId(r.milestoneId)?.kind === 'vooruitgang').sort(byDate);
    if (progress.length >= 2) return { level: 'gevorderd', rows: progress.slice(0, 2) };
  }
  return { level: 'beginner', rows: [] };
}

// Whether this row counts for this level: lift milestones in the column of now from step 1 (Gevorderd) or 2
// (Ervaren), own progress only for Gevorderd, and of the endurance ones only the 300 for Ervaren. Any other
// milestone, such as 50 trainings, is no reason for a higher level.
function rowCountsFor(row: StrengthMilestoneRow, level: StrengthLevel, figure: Figure | undefined, part?: StrengthPart): boolean {
  const p = parseMilestoneId(row.milestoneId);
  const inPart = !part || partOfRow(row) === part;
  if (p?.kind === 'lift') return inPart && !!figure && row.figure === figure && (p.step ?? 0) >= (level === 'ervaren' ? 2 : 1) && level !== 'beginner';
  if (p?.kind === 'vooruitgang') return inPart && level === 'gevorderd';
  if (p?.kind === 'volhouden') return level === 'ervaren' && p.count === EXPERIENCED_TOTAL;
  return false;
}

interface LevelStep {
  part?: StrengthPart;
  from: StrengthLevel;
  to: StrengthLevel;
  rows: StrengthMilestoneRow[];
}

export interface LevelProposal {
  /** One step with one level; one or two with a level per part, in one sheet. */
  steps: LevelStep[];
  /** The milestone reached last, the reason the proposal comes now. */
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

/**
 * The proposal for a higher level, or undefined. It plans and writes nothing, and comes only when:
 * - the condition is met and the level now is lower;
 * - there was no proposal and no Liever niet in the last eight weeks, over both parts;
 * - a milestone that counts for the level (rowCountsFor) was reached after your last choice and your last Liever
 *   niet. On the day itself a milestone counts too, unless it was in an earlier proposal.
 * A log that arrives later with a date before your choice does count for the level but is no reason by itself: the
 * proposal then comes with the next new milestone.
 */
export function levelProposal(input: ProposalInput): LevelProposal | undefined {
  const { settings, logs, rows, figure, today } = input;
  const history = settings?.levelHistory ?? [];
  const asked = Object.values(settings?.levelAsked ?? {});
  const pause = maxDate([...asked, ...history.filter((e) => e.source === 'voorstel').map((e) => e.from)]);
  if (pause && daysBetween(pause, today) < PROPOSAL_PAUSE_DAYS) return undefined;
  const lastAsked = maxDate(asked);
  // Milestones that were already in a proposal are never the reason again.
  const used = new Set([...Object.keys(settings?.levelAsked ?? {}), ...history.map((e) => e.reason).filter((r): r is string => !!r)]);

  const parts: (StrengthPart | undefined)[] = resolveLevelMode(settings?.levelMode) === 'onderdeel' ? [...STRENGTH_PARTS] : [undefined];
  const steps: LevelStep[] = [];
  let newest: StrengthMilestoneRow | undefined;
  for (const part of parts) {
    const now = levelNow(settings, logs, today, part);
    const reach = reachedLevel({ logs, rows, figure, today, part });
    if (LEVEL_RANK[reach.level] <= LEVEL_RANK[now.level]) continue;
    // The last time you said something about this level: an entry, or Liever niet. A milestone has to be added after
    // that.
    const mine = history.filter((e) => e.part === undefined || e.part === part);
    const lastEntry = maxDate(mine.map((e) => e.from));
    const cutoff = maxDate([lastEntry, lastAsked]);
    // On the day of your last entry the time decides, when both have one: a milestone that was on the list earlier
    // that day was already there when you chose. Without a time the day itself counts.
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

/** Akkoord: per step one entry with `source: 'voorstel'`, from today. With one level it has no `part`. */
export function acceptLevelProposal(settings: StrengthSettings | undefined, proposal: LevelProposal, today: string): StrengthSettings {
  let next: StrengthSettings = { ...settings };
  for (const step of proposal.steps) next = withLevelEntry(next, { level: step.to, from: today, source: 'voorstel', reason: proposal.newest.id, ...(step.part ? { part: step.part } : {}) });
  return next;
}

/** Liever niet changes nothing about the level; the day goes into levelAsked with every milestone of the proposal. */
export function declineLevelProposal(settings: StrengthSettings | undefined, proposal: LevelProposal, today: string): StrengthSettings {
  const ids = new Set([proposal.newest.id, ...proposal.steps.flatMap((s) => s.rows.map((r) => r.id))]);
  return withLevelAsked(settings, [...ids], today);
}

/**
 * Your own choice (source 'zelf') or the answer at the start (source 'profiel'). Writes only when it changes the last
 * entry; a choice equal to what the app assumed or a milestone gave is written too, because then it is your own answer.
 */
export function chooseLevel(settings: StrengthSettings | undefined, level: StrengthLevel, today: string, source: 'zelf' | 'profiel', part?: StrengthPart, reason?: string): StrengthSettings {
  const last = levelEntry(settings?.levelHistory, part);
  if (last && last.level === level && last.source !== 'voorstel') return { ...settings };
  return withLevelEntry(settings, { level, from: today, source, ...(reason ? { reason } : {}), ...(part ? { part } : {}) });
}

/**
 * For a full restore: no entry is lost. A line both lists have counts once, by its moment `at`; without a moment on one
 * side the rest decides, line against line, so the same choice made twice on a day stays twice. What only the backup has
 * comes right after the line it followed there. On one day the moments decide, and a line without one keeps its place.
 */
export function mergeLevelHistory(backup: readonly LevelEntry[] | undefined, device: readonly LevelEntry[] | undefined): LevelEntry[] {
  const theirs = backup ?? [];
  const mine = [...(device ?? [])];
  const keyOf = (e: LevelEntry) => JSON.stringify([e.level, e.from, e.source, e.reason ?? null, e.part ?? null]);
  const free = new Set(mine.keys());
  const pair = new Map<number, number>();
  // The exact moments first, so a line without one never takes the place of a line that has its own match.
  for (const exact of [true, false]) {
    theirs.forEach((e, i) => {
      if (pair.has(i)) return;
      const k = [...free].find((n) => keyOf(mine[n]) === keyOf(e) && (exact ? mine[n].at === e.at : !mine[n].at || !e.at));
      if (k === undefined) return;
      free.delete(k);
      pair.set(i, k);
      if (e.at) mine[k] = { ...mine[k], at: e.at };
    });
  }
  const after = new Map<number, LevelEntry[]>();
  let anchor = -1;
  theirs.forEach((e, i) => {
    anchor = pair.get(i) ?? anchor;
    if (!pair.has(i)) after.set(anchor, [...(after.get(anchor) ?? []), e]);
  });
  const all = [...(after.get(-1) ?? []), ...mine.flatMap((e, k) => [e, ...(after.get(k) ?? [])])].sort((a, b) => a.from.localeCompare(b.from));
  // Per day and part, because only lines of the same part replace each other.
  const slots = new Map<string, number[]>();
  all.forEach((e, i) => { const day = `${e.from}|${e.part ?? ''}`; slots.set(day, [...(slots.get(day) ?? []), i]); });
  for (const at of slots.values()) {
    const timed = at.filter((i) => isoMoment(all[i].at));
    const lines = timed.map((i) => all[i]).sort((a, b) => Date.parse(a.at ?? '') - Date.parse(b.at ?? ''));
    timed.forEach((i, n) => { all[i] = lines[n]; });
  }
  return all;
}

/** Per milestone the day of the device, else that of the backup. */
export function mergeLevelAsked(backup: Record<string, string> | undefined, device: Record<string, string> | undefined): Record<string, string> {
  return { ...(backup ?? {}), ...(device ?? {}) };
}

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
  /** The plain fact in weight and reps you did, with how it was before when that is known. */
  fact?: string;
  milestone: string;
  /** The day of the milestone, YYYY-MM-DD. */
  milestoneDate: string;
  question: string;
  changes: string[];
  when: string;
}

// How it was before: your first training with a weight for 5 on the same exercise or exercises.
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

/**
 * Only the fact and the level, no number of sets, because the sheet does not promise a change of your planning.
 * `_aim` is not used.
 */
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

/**
 * What the level now rests on: "Gevorderd. Sinds 3 december." or "Gevorderd. Dat neemt de app aan uit 84
 * krachttrainingen in het afgelopen jaar."
 */
export function levelReasonLine(now: LevelNow, dateLabel: (iso: string) => string): string {
  const word = levelLabel(now.level);
  if (now.entry) {
    const p = now.entry.reason ? parseMilestoneId(now.entry.reason.split('|')[0]) : undefined;
    const on = p?.kind === 'lift' && p.lift ? `, na je mijlpaal op ${p.lift.inSentence}` : '';
    return `${word}. Sinds ${dateLabel(now.entry.from)}${on}.`;
  }
  if (now.level === 'beginner') return `${word}. ${strengthBlockText.starter.unknown}`;
  const n = now.assumed?.yearCount ?? 0;
  return `${word}. Dat neemt de app aan uit ${n} ${n === 1 ? 'krachttraining' : 'krachttrainingen'} in het afgelopen jaar.`;
}

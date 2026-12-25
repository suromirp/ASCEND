// The review of a strength block in words, page by page. The screens only draw what stands here.

import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import type { NextFocus, NextFocusOption } from '../../planning/blockNext';
import { BLOCK_END_DECLINE_WEEKS } from '../../planning/blockEnd';
import { blockReviewText as text } from '../../../text/blockReview';
import { formatDateNL } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { kgLabel } from '../../../utils/kg';
import type { FocusGroupId } from './focusAdvice';
import { focusGroupsOf, REVIEW_MIN_SESSIONS, reviewCounts, type BlockReview, type ReviewExercise, type ReviewGroup, type ReviewGroupId, type ReviewState } from './blockReview';
import { clearedLine, doneLine, milestoneDate } from './strengthMilestones';
import type { ForgePlanEntry } from './strengthSettings/forgePlan';

export type StoryPageId = 'done' | 'focus' | 'others' | 'reached' | 'next';

/** Only the pages that have something to say; the choice always comes last. */
export function storyPages(review: BlockReview): StoryPageId[] {
  return ['done', ...(review.focus ? ['focus' as const] : []), ...(review.others.length > 0 ? ['others' as const] : []), ...(review.milestones.length > 0 ? ['reached' as const] : []), 'next'];
}

function listInWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return text.and(words.slice(0, -1).join(', '), words[words.length - 1]);
}
export const groupsInWords = (groups: readonly ReviewGroupId[]): string => (groups.length === 0 ? text.ownMuscles : listInWords(groups.map((g, i) => (i === 0 ? text.groups[g] : text.groups[g].toLowerCase()))));

/** The chosen emphasis as it stands within a sentence; undefined without one. */
export function choiceInWords(choice: NextFocus, entry: ForgePlanEntry | undefined): string | undefined {
  if (choice === 'none') return undefined;
  return choice === 'same' ? groupsInWords(focusGroupsOf(entry?.focus)).toLowerCase() : text.groups[choice].toLowerCase();
}

/** Above the two buttons of the last page: what each of them does. `from` only for new trainings that start later. */
export function barLine(args: { made: boolean; from?: string; light?: 'light' | 'restart'; swaps: number; level: boolean; othersGo: boolean }): string {
  const t = text.bar;
  const { made, from, light, swaps, level, othersGo } = args;
  const what = [made ? (from ? t.madeFrom(formatDateNL(from)) : t.made) : t.same, ...(light ? [t[light]] : []), ...(swaps > 0 ? [text.next.swaps(swaps)] : []), ...(level ? [t.level] : []), ...(othersGo ? [t.others] : [])];
  return `${t.yes(what.join(', '))} ${t.no(BLOCK_END_DECLINE_WEEKS)}`;
}

/** The groups you cannot choose, per reason on one line. */
export function refusedLines(options: readonly NextFocusOption[]): string[] {
  const by = new Map<string, FocusGroupId[]>();
  for (const { choice, refused } of options) if (refused !== undefined && choice !== 'none' && choice !== 'same') by.set(refused, [...(by.get(refused) ?? []), choice]);
  return [...by].map(([reason, groups]) => text.next.refused(groupsInWords(groups), reason.charAt(0).toLowerCase() + reason.slice(1)));
}

/** The one large thing of a page: a number with its unit, a verdict in a word, or a state that is no result. */
export type StoryFigure = { number: string; unit?: string } | { word: string } | { state: string };
interface Half { label: string; value: string; unit?: string; caption?: string; warn?: boolean }

export interface DonePage {
  eyebrow: string;
  title: string;
  label: string;
  figure: StoryFigure;
  caption?: string;
  /** Absent when there is nothing to draw. */
  bars?: { label: string; done: number; planned: number; aria: string }[];
  halves?: [Half, Half];
  notes: string[];
}

// "22" with "van 24"; more than planned has the plan below it, because "26 van 24" reads as a mistake.
const against = (done: number, planned: number): { number: string; unit?: string; caption?: string } => ({
  number: formatNumberNL(done, 0), ...(planned <= 0 ? {} : done > planned ? { caption: text.done.planned(planned) } : { unit: text.done.of(planned) }),
});

export function donePage(review: BlockReview): DonePage {
  const { trainings, sets, weeks, silentWeeks, short, perWeek } = review;
  const t = text.done;
  const { caption: more, ...figure } = against(trainings.done, trainings.planned);
  const caption = more ?? (perWeek ? t.rhythm(perWeek, weeks.length) : undefined);
  const head = { eyebrow: text.eyebrowWeeks(weeks.length), title: text.title, label: t.trainings, figure, ...(caption ? { caption } : {}) };
  if (trainings.done === 0) return { ...head, notes: [t.none] };
  if (sets.done === 0) return { ...head, notes: [t.noSets] };
  const { number, ...ofSets } = against(sets.done, sets.planned);
  const trained = weeks.filter((w) => w.trainings > 0).length;
  return {
    ...head,
    bars: weeks.map((w, i) => ({ label: String(i + 1), done: w.done, planned: w.planned, aria: t.bar(i + 1, w.done, w.planned) })),
    halves: [
      { label: t.sets, value: number, ...ofSets },
      { label: t.weeks, value: String(trained), unit: t.of(weeks.length), ...(silentWeeks > 0 ? { caption: t.silent(silentWeeks), warn: true } : {}) },
    ],
    notes: [...(trainings.noSets > 0 ? [t.someNoSets(trainings.noSets)] : []), ...(short ? [t.short] : [])],
  };
}

const NO_RESULT: ReadonlySet<ReviewState> = new Set(['few', 'gym', 'load', 'new']);

/** "+7,5" with "kg", "+2" with "herhalingen", "\u221210" with "kg hulp"; in words when no set shows a difference. */
export function figureOf(state: ReviewState, e: ReviewExercise | undefined): StoryFigure {
  if (NO_RESULT.has(state)) return { state: text.state[state] };
  if (!e?.change) return { word: text.state[state] };
  const { by, unit } = e.change;
  const size = Math.abs(by);
  // Less help is stronger, so there the sign turns.
  const plus = e.kind === 'help' && unit === 'kg' ? by < 0 : by > 0;
  // U+2212, the real minus sign.
  const number = `${plus ? '+' : '\u2212'}${formatNumberNL(size, unit === 'reps' ? 0 : 2)}`;
  return { number, unit: unit === 'reps' ? text.change.reps(size === 1) : e.kind === 'help' ? text.change.help : 'kg' };
}

/** What the numbers rest on, always in real sets. */
export function setLine(e: ReviewExercise): string {
  const t = text.line;
  if (e.state === 'few') return e.sessions >= REVIEW_MIN_SESSIONS ? t.close : t.few(e.sessions, REVIEW_MIN_SESSIONS);
  if (e.state === 'gym') return e.gymSince ? t.gym(formatDateNL(e.gymSince)) : t.gyms;
  if (e.state === 'load') return e.noBodyKg ? t.noBodyKg : t.noLoad;
  if (e.state === 'new') return t.new(e.name, e.insteadOf ?? '');
  const [a, b] = [e.from, e.to];
  if (!a || !b) return '';
  // Level with two different sets, for example fewer kilos with more in reserve: numbers beside it would contradict it.
  if (e.state === 'same' && (a.kg !== b.kg || a.reps !== b.reps)) return t.level;
  if (e.kind === 'body') return a.reps === b.reps ? t.bodySame(b.reps) : t.body(a.reps, b.reps);
  const [from, to] = [kgLabel(a.kg, 2), kgLabel(b.kg, 2)];
  // With other reps both sets are named in full.
  if (a.reps !== b.reps) {
    if (e.kind === 'help') return t.helpOther(a.reps, from, b.reps, to);
    return a.kg === b.kg ? t.reps(to, a.reps, b.reps) : t.repsOther(a.reps, from, b.reps, to);
  }
  if (e.kind === 'help') return a.kg === b.kg ? t.helpSame(b.reps, to) : t.help(b.reps, from, to);
  return a.kg === b.kg ? t.weightSame(b.reps, to) : t.weight(b.reps, from, to);
}

/** `down` is the only result in amber: it asks something of you. */
export type StoryTone = 'up' | 'same' | 'down' | 'none';
export interface StoryRow { group: ReviewGroupId; label: string; figure: StoryFigure; tone: StoryTone; name?: string; line: string }

export function storyRow(g: ReviewGroup): StoryRow {
  const label = text.groups[g.group];
  const tone: StoryTone = g.state === 'up' || g.state === 'same' || g.state === 'down' ? g.state : 'none';
  if (!g.row) return { group: g.group, label, figure: figureOf(g.state, undefined), tone, line: text.line.mixed(g.up, g.down) };
  // A new exercise names itself in its line.
  return { group: g.group, label, figure: figureOf(g.state, g.row), tone, ...(g.state === 'new' ? {} : { name: g.row.name }), line: setLine(g.row) };
}

interface StoryChart { title: string; caption?: string; values: (number | null)[]; from: string; to: string; start: string; end: string; aria: string }

export interface FocusPage extends StoryRow {
  head: string;
  /** "Alle 3 oefeningen gingen omhoog."; only with more than one measured exercise. */
  tally?: string;
  allUp?: boolean;
  chart?: StoryChart;
  notes: string[];
}

// One value per week, from the week of the first set that is named to that of the last, so the line begins and ends at
// the numbers above it. A week without the exercise stays a hole.
function weekChart(review: BlockReview, row: ReviewExercise): StoryChart | undefined {
  const { points = [], fromAt, toAt } = row;
  if (points.length < REVIEW_MIN_SESSIONS || fromAt === undefined || toAt === undefined) return undefined;
  const weekOf = (date: string) => review.weeks.findLastIndex((w) => w.start <= date);
  const [first, last] = [weekOf(points[fromAt].date), weekOf(points[toAt].date)];
  if (first < 0 || last <= first) return undefined;
  const best = row.kind === 'help' && row.change?.unit !== 'reps' ? Math.min : Math.max;
  const values = Array.from({ length: last - first + 1 }, (_, i) => {
    if (i === 0) return points[fromAt].value;
    if (i === last - first) return points[toAt].value;
    const week = points.filter((p) => weekOf(p.date) === first + i);
    // Reps belong to the heaviest set, so a lighter set with more of them does not count.
    const kg = Math.max(...week.map((p) => p.kg));
    const own = (row.change?.unit === 'reps' && row.kind === 'weight' ? week.filter((p) => p.kg === kg) : week).map((p) => p.value);
    return own.length > 0 ? best(...own) : null;
  });
  const t = text.focus;
  const inReps = row.change?.unit === 'reps' || row.kind === 'body';
  const value = (n: number) => (inReps ? `${formatNumberNL(n, 0)} ${text.change.reps(n === 1)}` : kgLabel(n, 2));
  const [from, to] = [value(points[fromAt].value), value(points[toAt].value)];
  const holes = values.flatMap((v, i) => (v === null ? [String(first + i + 1)] : []));
  return {
    ...(row.leftOutBelow ? { caption: t.minReps(row.leftOutBelow) } : {}),
    title: row.kind === 'body' ? t.lineReps : inReps ? t.lineRepsAt : row.kind === 'help' ? t.lineHelp : t.line,
    values, from, to, start: t.week(first + 1), end: t.week(last + 1),
    aria: [t.chart(from, first + 1, to, last + 1), ...(holes.length > 0 ? [t.holes(listInWords(holes))] : [])].join(' '),
  };
}

export function focusPage(review: BlockReview, beginner: boolean): FocusPage | undefined {
  const g = review.focus;
  if (!g) return undefined;
  const chart = g.row && weekChart(review, g.row);
  const { up, measured } = g;
  const { few, apart, fresh } = g.unmeasured;
  const all = measured + few + apart + fresh;
  const went = up > 0 && up === all ? text.focus.all(up) : up > 0 ? text.focus.some(up, all) : text.focus.none(all);
  const tally = measured > 0 && all > 1 ? [went, ...withoutResult(few, apart, fresh)].join(' ') : undefined;
  return {
    ...storyRow(g),
    label: groupsInWords(g.groups),
    head: text.focus.head,
    ...(tally ? { tally, allUp: up === all } : {}),
    ...(chart ? { chart } : {}),
    notes: [...(beginner && g.state === 'up' ? [text.beginner] : []), ...(legNote(review, [g]) ?? [])],
  };
}

const withoutResult = (few: number, apart: number, fresh: number): string[] => {
  const t = text.others;
  return [...(few > 0 ? [t.few(few)] : []), ...(apart > 0 ? [t.apart(apart)] : []), ...(fresh > 0 ? [t.new(fresh)] : [])];
};

const LEGS = new Set<ReviewGroupId>(['benen', 'bil', 'kuit']);
// It explains and never changes the verdict, so it only stands beside legs that did not go up.
function legNote(review: BlockReview, groups: readonly ReviewGroup[]): string[] | undefined {
  return review.tiredWeeks > 0 && groups.some((g) => LEGS.has(g.group) && (g.state === 'same' || g.state === 'down')) ? [text.tired(review.tiredWeeks, review.weeks.length)] : undefined;
}

export interface OthersPage {
  head: string;
  title: string;
  /** Absent when no group could be compared. */
  counts?: { label: string; value: number }[];
  caption: string;
  rows: StoryRow[];
  notes: string[];
}

const ORDER: readonly StoryTone[] = ['up', 'same', 'down', 'none'];

export function othersPage(review: BlockReview, beginner: boolean): OthersPage {
  const t = text.others;
  const n = reviewCounts(review.others);
  const states = (...of: ReviewState[]) => review.others.filter((g) => of.includes(g.state)).length;
  const [few, apart, fresh] = [states('few'), states('gym', 'load'), states('new')];
  const gain = (g: ReviewGroup) => (g.row?.change?.unit === 'kg' ? Math.abs(g.row.change.by) : 0);
  const rows = [...review.others].sort((a, b) => gain(b) - gain(a)).map(storyRow).sort((a, b) => ORDER.indexOf(a.tone) - ORDER.indexOf(b.tone));
  return {
    head: t.head,
    title: review.focus ? t.title : t.titleAll,
    ...(n.up + n.same + n.down > 0 ? { counts: [{ label: t.up, value: n.up }, { label: t.same, value: n.same }, { label: t.down, value: n.down }] } : {}),
    caption: [t.of(rows.length), ...withoutResult(few, apart, fresh)].join(' '),
    rows,
    notes: [...(beginner && !review.focus && n.up > 0 ? [text.beginner] : []), ...(legNote(review, review.others) ?? [])],
  };
}

interface ReachedRow { words: string; date: string; detail?: string }
export interface ReachedPage { head: string; title: string; first: ReachedRow; rest: ReachedRow[] }

const PREFIX = /^Mijlpaal: /;
function reachedRow(row: StrengthMilestoneRow, today: string): ReachedRow {
  const words = doneLine(row).replace(PREFIX, '').replace(/\.$/, '');
  const date = milestoneDate(row.clearedDate, today);
  const detail = clearedLine(row, today).replace(` ${date}.`, '');
  // Some milestones say the same twice.
  return { words: words.charAt(0).toUpperCase() + words.slice(1), date, ...(detail.replace(/\.$/, '').toLowerCase() !== words.toLowerCase() ? { detail } : {}) };
}

export function reachedPage(rows: readonly StrengthMilestoneRow[], today: string): ReachedPage | undefined {
  const [best, ...rest] = rows.map((r) => reachedRow(r, today));
  if (!best) return undefined;
  // The line below it names the exercise already, and the large words stay within two lines.
  const name = rows[0].exerciseName;
  return { ...text.reached, first: name && best.detail ? { ...best, words: best.words.replace(` op ${name}`, '') } : best, rest };
}

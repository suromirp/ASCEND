// The days right around a race or a trek, for every plan with your Akkoord (calmGoalDays.ts): a quiet day before it, no
// heavy legs, long hike or descent close to it, two days of rest after it and a light recovery. The accepted preparation
// (racePrep.ts) and the ladder of a beginner go first and may ask more. Pure.

import type { Program } from '../../models/program';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { daysBetween } from '../../utils/dates';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { progressionTarget } from '../planning/programProgression';
import { cappedMinutes } from '../planning/sessionCap';
import { plannedMinutesOf, withFixedMinutesOf, withoutLearnedDurations } from '../planning/substitutions';
import { currentRaceLadder, LADDER_SATURDAY } from '../today/calmStart';
import { fixedLengthOf } from '../week/madeShort';
import type { AfterGoalWindow } from './afterGoalWindows';
import { isHike } from './ladderHikes';
import { free, RACE_TEMPLATE_ID } from './ladderRaceDays';
import type { RaceBlock } from './raceBlock';
import { EASY_TEMPLATE_ID } from './runKinds';

const LONG_RUN = 'tpl_long_run';
const DESCENT = 'tpl_hills_descent';
// How long the days themselves are is coaching judgement, not measured (2026-12-23-preparation-for-a-race.md).
const QUIET = 'tpl_herstel';
const WALK_MINUTES = 30;
// On the day before the goal and in the two days after it nothing takes longer than this.
const MOST_MINUTES_CLOSE = 30;
const REST_DAYS = 2;
// No heavy leg strength this close to it, and at most its short version in the week before it.
const NO_LEGS_DAYS = 4;
const SHORT_LEGS_DAYS = 7;
const NO_HARD_RUN_DAYS = 3;
// In the week before, a hike is short, with the climb that fits it, and a run with descents becomes an easy one, because
// new muscle damage takes days (2026-12-25-schedule-rules-against-research.md). For a goal you follow only, in the last days.
const NO_DESCENT_DAYS = 7;
const HIKE_MINUTES = 60;
// A hike longer ago than this no longer says what the next one can be.
const HIKE_GAP_DAYS = 35;

interface Rows {
  open: readonly PlannedSession[];
  blocks: readonly RaceBlock[];
  /** The day of the main goal, which has no block (calmBeforeMain.ts). */
  mainDay?: string;
  program?: Program | null;
  after: readonly AfterGoalWindow[];
  update: Map<string, PlannedSession>;
  /** The rows as they are stored, eased already. */
  stored?: ReadonlyMap<string, PlannedSession>;
  remove: readonly PlannedSession[];
  byId: Map<string, SessionTemplate>;
}

// 'hike' and 'last' are for the ladder of a beginner: only its hikes, before a race only those of the last days.
type Rule = 'all' | 'long' | 'hike' | 'last';
type Change = 'rest' | 'short' | 'easy' | 'hike';

function changeBefore(t: SessionTemplate, minutes: number | undefined, days: number, only: Rule): Change | undefined {
  if (only === 'hike' || only === 'last') return !isHike(t.id) ? undefined : days <= NO_HARD_RUN_DAYS ? 'rest' : only === 'hike' && days <= NO_DESCENT_DAYS ? 'hike' : undefined;
  if (only === 'long') {
    if (days > NO_HARD_RUN_DAYS) return undefined;
    if (isHike(t.id) || (days === 1 && t.id === LONG_RUN)) return 'rest';
    return t.id === DESCENT ? 'easy' : undefined;
  }
  const legs = t.type === 'strength' && isLegHeavyTemplate(t);
  if (days === 1) return minutes !== undefined && minutes <= MOST_MINUTES_CLOSE && !legs && !isHardRun(t) ? undefined : 'rest';
  if (legs) return days <= NO_LEGS_DAYS ? 'rest' : days <= SHORT_LEGS_DAYS ? 'short' : undefined;
  if (isHike(t.id)) return days <= NO_HARD_RUN_DAYS ? 'rest' : days <= NO_DESCENT_DAYS ? 'hike' : undefined;
  if (t.id === DESCENT && days <= NO_DESCENT_DAYS) return 'easy';
  return days <= NO_HARD_RUN_DAYS && isHardRun(t) ? 'easy' : undefined;
}

function changeAfter(t: SessionTemplate, minutes: number | undefined, day: number): Change | undefined {
  if (day <= REST_DAYS) return minutes !== undefined && minutes <= MOST_MINUTES_CLOSE && !isLegHeavyTemplate(t) && !isHardRun(t) ? undefined : 'rest';
  return isHardRun(t) ? 'easy' : 'short';
}

// The length the plan gives the row. What the register holds for this day may be the short version of the last run, and
// what the logs taught changes from one day to the next, so a training would go in and out of its short version.
const ownMinutes = (row: PlannedSession, t: SessionTemplate, program: Program | null | undefined): number =>
  row.plannedMinutes ?? withFixedMinutesOf([], () => withoutLearnedDurations(() => plannedMinutesOf(row, t, program)));

/** A row that becomes lighter remembers what it was, so it comes back when the goal moves or goes. */
export function easeGoalDays({ open, blocks, mainDay, program, after, update, stored, remove, byId }: Rows): void {
  // The ladder of a beginner has rules of its own for the last days before its races and treks and for the days after
  // them (ladderRaceDays.ts). Of its hikes none stands in the last days, and in the week before a
  // trek they are short. Before a race that week keeps them: the easy weeks after it would make the next one a jump.
  const ladder = currentRaceLadder();
  const ownTreks = new Set(ladder?.hikes?.trekDays ?? []);
  const own = new Set([...(ladder?.races ?? []).map((r) => r.date), ...ownTreks]);
  const goalDays: { date: string; only: Rule }[] = [...blocks.flatMap((b) => (b.calmDays ? [{ date: b.raceDate, only: b.calmDays }] : [])), ...(mainDay ? [{ date: mainDay, only: 'all' as const }] : [])];
  const ahead = goalDays.map((b) => (own.has(b.date) ? { ...b, only: ownTreks.has(b.date) && b.only === 'all' ? 'hike' as const : 'last' as const } : b));
  const behind = after.filter((w) => w.calmAfter !== undefined && !own.has(w.date));
  if ((ahead.length === 0 && behind.length === 0) || ![LADDER_SATURDAY, QUIET, EASY_TEMPLATE_ID].every((id) => byId.has(id))) return;
  const gone = new Set(remove.map((r) => r.id));
  // One walk a day is enough: the other training of that day is a day of rest.
  const walks = new Set<string>();
  const now = (s: PlannedSession) => update.get(s.id) ?? s;
  for (const s of open) if (!gone.has(s.id) && now(s).templateId === LADDER_SATURDAY) walks.add(now(s).scheduledDate);
  for (const s of open) {
    const row = now(s);
    const t = byId.get(row.templateId);
    if (gone.has(s.id) || !free(row) || !t || t.type === 'recovery' || row.templateId === RACE_TEMPLATE_ID) continue;
    const changes = [
      ...ahead.map((b) => ({ days: daysBetween(row.scheduledDate, b.date), only: b.only })).filter(({ days }) => days > 0).map(({ days, only }) => changeBefore(t, row.plannedMinutes, days, only)),
      ...behind.map((w) => ({ day: daysBetween(w.date, row.scheduledDate), rest: w.restDays ?? 0, until: w.calmAfter ?? 0 }))
        // The rest days after a closing are for the week check.
        .filter(({ day, rest, until }) => day > rest && day >= 1 && day <= Math.max(REST_DAYS, until)).map(({ day }) => changeAfter(t, row.plannedMinutes, day)),
    ];
    const change = changes.includes('rest') ? 'rest' : changes.includes('easy') ? 'easy' : changes.includes('hike') ? 'hike' : changes.includes('short') ? 'short' : undefined;
    if (!change) continue;
    const shortOf = (x: SessionTemplate) => x.durationVariants.short && cappedMinutes(x.durationVariants.short, x);
    const templateId = change === 'rest' ? (walks.has(row.scheduledDate) ? QUIET : LADDER_SATURDAY) : change === 'easy' ? EASY_TEMPLATE_ID : row.templateId;
    const next = byId.get(templateId) ?? t;
    const minutes = change === 'rest' ? WALK_MINUTES : change === 'hike' ? HIKE_MINUTES : shortOf(next);
    // Its short version, or shorter still because of the build-up or something else: easing never makes a training longer.
    if (minutes === undefined || (templateId === row.templateId && ownMinutes(row, t, program) <= minutes)) continue;
    // What the logs taught can be shorter than the short version. A row that is eased already keeps its length.
    const eased = stored?.get(s.id);
    const usual = templateId !== row.templateId ? minutes : eased?.raceEase && eased.templateId === templateId && eased.plannedMinutes ? eased.plannedMinutes : withFixedMinutesOf([], () => plannedMinutesOf(row, t, program));
    if (templateId === LADDER_SATURDAY) walks.add(row.scheduledDate);
    const { plannedMinutes: _minutes, madeShort: _short, ...rest } = row;
    void _minutes; void _short;
    const was = fixedLengthOf(row);
    update.set(s.id, { ...rest, templateId, plannedMinutes: Math.min(minutes, usual), raceEase: row.raceEase ?? { templateId: row.templateId, ...(was !== undefined ? { plannedMinutes: was } : {}) } });
  }
  if (!ladder?.hikes) growOnFromEased({ open, program, update, stored, byId }, gone);
}

// The weeks of the plan go on while the hikes are short for a race, so the next one would grow by several steps at once. It
// gets the first step the race took away; after it the plan goes on, so the peak still comes before the trek. An eased hike
// that you skip counts too, or skipping would make the next one longer. Read from the plan and never from what is still ahead, so the length
// stays the same once the race is behind you.
function growOnFromEased({ open, program, update, stored, byId }: Pick<Rows, 'open' | 'program' | 'update' | 'stored' | 'byId'>, gone: ReadonlySet<string>): void {
  const all = new Map([...(stored ?? new Map<string, PlannedSession>()), ...open.map((s): [string, PlannedSession] => [s.id, s]), ...update]);
  const kindOf = (s: PlannedSession) => s.raceEase?.templateId ?? s.templateId;
  const hikes = [...all.values()].filter((s) => !gone.has(s.id) && (s.status !== 'skipped' || !!s.raceEase) && isHike(kindOf(s))).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const isOpen = new Set(open.map((s) => s.id));
  const seen = new Map<string, { date: string; minutes: number; missed?: number }[]>();
  for (const s of hikes) {
    const kind = kindOf(s);
    const t = byId.get(kind);
    const step = t && progressionTarget(t, program, s.scheduledDate)?.minutes;
    if (!t || !step) continue;
    const recent = (seen.get(kind) ?? []).filter((h) => daysBetween(h.date, s.scheduledDate) <= HIKE_GAP_DAYS);
    const reached = Math.max(0, ...recent.filter((h) => h.missed === undefined).map((h) => h.minutes));
    const next = Math.min(...recent.flatMap((h) => (h.missed !== undefined && h.missed > reached ? [h.missed] : [])));
    let minutes = s.templateId === kind && s.status !== 'skipped' ? s.plannedMinutes ?? step : 0;
    if (reached > 0 && next < step && isOpen.has(s.id) && free(s) && !s.raceEase && s.plannedMinutes === undefined && ownMinutes(s, t, program) > next) {
      minutes = next;
      update.set(s.id, { ...s, plannedMinutes: next, raceEase: { templateId: s.templateId } });
    }
    seen.set(kind, [...recent, { date: s.scheduledDate, minutes, ...(s.raceEase && minutes <= reached && step > minutes ? { missed: step } : {}) }]);
  }
}

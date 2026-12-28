// The preparation for a running race that you accepted (the register of raceLeadIn.ts with choice 'opbouw'): what each
// run of the weeks before, in and after the race is. It lies over the plan of raceBlock.ts. A row that becomes
// something else remembers what it was (raceEase), so the plan underneath comes back when the race moves or goes.
// Never for a plan with the ladder of a beginner. Decision 2026-12-23-preparation-for-a-race.md. Pure.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { cappedMinutes } from '../planning/sessionCap';
import { fixedLengthOf } from '../week/madeShort';
import { isSteadyKind } from '../week/kindChoice';
import { idHasRole } from '../planning/templateRoles';
import { calmWeekOf, currentCalmStart, currentRaceLadder, LADDER_SATURDAY } from '../today/calmStart';
import { LONG_CAP_SHORT_RACE, SHORT_RACE_KM } from './calmGoalDays';
import { free, RACE_TEMPLATE_ID } from './ladderRaceDays';
import { currentRaceLeadIn, isRunTemplate, leadInWaveOn, RACE_LEAD_IN_MIN_RUNS, type RaceLeadIn } from './raceLeadIn';
import { RACE_BLOCK_WEEKS, TEST_WEEKS_BEFORE_RACE } from './runKinds';

const LONG = 'tpl_long_run';
const EASY = 'tpl_easy_run';
const TEMPO = 'tpl_tempo_run';
const TEST = 'tpl_test_run';
const INTERVALS = 'tpl_intervals';
const HILLS = 'tpl_hill_intervals';
const HILLS_DESCENT = 'tpl_hills_descent';
const STRIDES = 'tpl_strides_run';
const HARD = new Set([TEMPO, TEST, INTERVALS, HILLS, HILLS_DESCENT]);

// From this many runs a second hard run fits, when it stands well clear of the first.
const TWO_HARD_MIN_RUNS = 4;
const DAYS_BEFORE_TEST = 3;
// The last days before the race without a hard run.
export const PREP_LAST_DAYS = 6;
// Two hard runs in one week stand at least this many days apart.
const DAYS_BETWEEN_HARD = 3;
// What a day costs that is only taken when the week has no other, and one that is never taken.
const POOR = 20;
const NEVER = 100;
// Heavy leg strength stops this many days before the race: the volume goes down 41 to 60% over up to two weeks while
// the intensity stays (Bosquet et al. 2007).
export const PREP_DAYS_BEFORE = 7;
// After a race: no running, no heavy legs, and up to when nothing is hard or long.
const AFTER = { noRun: 2, noLegs: 6 };
export const PREP_DAYS_AFTER = 8;
const WALK_MINUTES = 30;
// In the week before the race the long run goes down for every distance. The number is coaching judgement, not measured.
const LONG_CAP_LAST_WEEK = 60;

/** The accepted preparation, unless a beginner's ladder runs the plan. */
function currentRacePrep(): RaceLeadIn | undefined {
  const entry = currentRaceLeadIn();
  return entry?.choice === 'opbouw' && !currentRaceLadder() ? entry : undefined;
}

/** The most minutes of the long run on this day, read by plannedMinutesOf. */
export function racePrepLongCap(templateId: string, date: string): number | undefined {
  const prep = currentRacePrep();
  if (!prep || templateId !== LONG || date < prep.from || date >= prep.raceDate) return undefined;
  if (mondayOfWeek(date) >= addDays(mondayOfWeek(prep.raceDate), -7)) return LONG_CAP_LAST_WEEK;
  return prep.km !== undefined && prep.km <= SHORT_RACE_KM ? LONG_CAP_SHORT_RACE : undefined;
}

/** Whether the accepted preparation decides about this kind of training on this day: its runs all the way, and every
 * training in the last days before the race and the easy days after it. Nothing else may add or remove one there. */
export function racePrepDecides(template: SessionTemplate | undefined, date: string): boolean {
  const prep = currentRacePrep();
  if (!prep || date < prep.from || date > addDays(prep.raceDate, PREP_DAYS_AFTER)) return false;
  return isRunTemplate(template) || date >= addDays(prep.raceDate, -PREP_DAYS_BEFORE);
}

type HardKind = typeof TEMPO | typeof INTERVALS | typeof HILLS;

/** What the hard run of this week is: threshold and long intervals in turn in the block, before it the wave of the
 * lead-in. Undefined is a week without one. */
function prepKindOn(monday: string, prep: RaceLeadIn): HardKind | undefined {
  const weeksToGo = Math.round(daysBetween(monday, mondayOfWeek(prep.raceDate)) / 7);
  if (monday < prep.from || weeksToGo < 1) return undefined;
  if (weeksToGo <= RACE_BLOCK_WEEKS) return weeksToGo % 2 === 0 ? TEMPO : INTERVALS;
  const wave = leadInWaveOn(monday, prep);
  return wave === 'drempel' ? TEMPO : wave === 'heuvels' ? HILLS : undefined;
}

// Blocks of the first threshold runs, and from which one on there is one more.
const FEWER_BLOCKS = 2;
const MORE_BLOCKS = 3;
const MORE_FROM = 2;

/** How many blocks a threshold run on this day has before your time shortens it: never fewer than the one before. The
 * numbers are coaching judgement, no study compares them. Undefined leaves them to the week of the wave. */
export function prepTempoBlocks(date: string): number | undefined {
  const prep = currentRacePrep();
  if (!prep?.steady || date < prep.steady || date < prep.from || date >= prep.raceDate) return undefined;
  const raceWeek = mondayOfWeek(prep.raceDate);
  const tests = new Set(TEST_WEEKS_BEFORE_RACE.map((n) => addDays(raceWeek, -7 * n)));
  let earlier = 0;
  // The week of the wave gave a run from before this rule two or three, so after one of those it is never the first again.
  for (let week = prep.from; week < mondayOfWeek(date); week = addDays(week, 7)) if (!tests.has(week) && prepKindOn(week, prep) === TEMPO) earlier += week < prep.steady ? MORE_FROM : 1;
  return earlier < MORE_FROM ? FEWER_BLOCKS : MORE_BLOCKS;
}

interface Sessions {
  open: readonly PlannedSession[];
  everything: readonly PlannedSession[];
  update: Map<string, PlannedSession>;
  remove: readonly PlannedSession[];
  byId: Map<string, SessionTemplate>;
}

export function applyRacePrep({ open, everything, update, remove, byId }: Sessions): void {
  const prep = currentRacePrep();
  if (!prep || ![EASY, TEMPO, INTERVALS, STRIDES].every((id) => byId.has(id))) return;
  const gone = new Set(remove.map((r) => r.id));
  const openIds = new Set(open.map((s) => s.id));
  const stored = new Map(everything.map((s) => [s.id, s]));
  const agreedBefore = prep.steady !== prep.from;
  const now = (s: PlannedSession) => update.get(s.id) ?? s;
  const mine = open.filter((s) => free(s) && !gone.has(s.id) && s.templateId !== RACE_TEMPLATE_ID && s.scheduledDate >= prep.from && calmWeekOf(currentCalmStart(), s.scheduledDate) === undefined);
  const mineIds = new Set(mine.map((s) => s.id));
  // Everything that stays as it is around a day, with what was already done.
  const around = (withSkipped = false) => everything.filter((s) => (s.status !== 'skipped' || (withSkipped && !s.amount && s.leave?.role !== 'dropped')) && !gone.has(s.id)).map((s) => (openIds.has(s.id) ? now(s) : s));
  const become = (s: PlannedSession, templateId: string, minutes?: number) => {
    const base = now(s);
    if (base.raceEase || (base.templateId === templateId && base.plannedMinutes === minutes)) return;
    const { plannedMinutes: _minutes, ...rest } = base;
    void _minutes;
    const was = fixedLengthOf(base);
    update.set(s.id, { ...rest, templateId, ...(minutes !== undefined ? { plannedMinutes: minutes } : {}), raceEase: { templateId: base.templateId, ...(was !== undefined ? { plannedMinutes: was } : {}) } });
  };
  // Never above your time per training.
  const shortOf = (templateId: string) => { const t = byId.get(templateId); return t?.durationVariants.short && cappedMinutes(t.durationVariants.short, t); };
  const isLegs = (s: PlannedSession) => { const t = byId.get(s.templateId); return t?.type === 'strength' && isLegHeavyTemplate(t); };
  const isLong = (s: PlannedSession) => idHasRole(s.templateId, 'long', byId);
  // The runs that may carry the hard work or give it away. An extra easy run with strides stays what it is.
  const isSlot = (s: PlannedSession) => HARD.has(s.templateId) || s.templateId === EASY || (s.templateId === STRIDES && !!s.blockQuiet);

  const isHardRow = (s: PlannedSession) => HARD.has(s.templateId) || (!!s.kindFrom && isSteadyKind(s.templateId));

  // Lower is better: the day after the long run or beside another hard run costs most. For a tempo run the leg day can
  // swap with an upper body day (raceBlock.ts), for the other kinds it cannot, and the week check would move the run.
  const cost = (s: PlannedSession, kind: string, skip: ReadonlySet<string>): number => {
    const toRace = daysBetween(s.scheduledDate, prep.raceDate);
    const legs = kind === TEMPO || kind === TEST ? 5 : POOR + 10;
    // The week check wants nothing heavy on the day after a test and would move the long run, and the test after it.
    const longAfter = kind === TEST ? POOR : 1;
    // With the runs spread over the week the day after the long run is the last choice. The test of a preparation from
    // before that rule keeps its day, that of a new one is still where the plan without a preparation had it.
    const steady = !!prep.steady && s.scheduledDate >= prep.steady;
    const longBefore = steady ? POOR + 2 : POOR;
    const stays = steady && agreedBefore && kind === TEST && stored.get(s.id)?.templateId === TEST ? -3 : 0;
    return around().reduce((sum, o) => {
      if (o.id === s.id || skip.has(o.id)) return sum;
      // A leg day that swapped for a tempo run goes back once that run is gone.
      const before = daysBetween((isLegs(o) && o.raceBlock?.from) || o.scheduledDate, s.scheduledDate);
      // Another race asks the same rest as this one.
      if (o.templateId === RACE_TEMPLATE_ID) return sum + (before >= -PREP_LAST_DAYS && before <= AFTER.noRun ? NEVER : 0);
      if (isHardRow(o)) return sum + (Math.abs(before) <= 1 ? NEVER : Math.abs(before) === 2 ? POOR : 0);
      if (isLong(o)) return sum + (before === 0 ? 2 * POOR : before === 1 ? longBefore : before === -1 ? longAfter : 0);
      // Of two days that are as good, the hard run takes the one that does not lead straight into the only strength day.
      return sum + (isLegs(o) && before >= 0 && before <= 1 ? legs : before === -1 && o.templateId === 'tpl_full_body' ? 0.5 : 0);
    }, (toRace <= PREP_LAST_DAYS ? NEVER : 0) + stays);
  };

  // Intervals take more than a tempo run, so a test that follows closely gets strides before it.
  const testSoonAfter = (s: PlannedSession) => around().some((o) => o.templateId === TEST && o.id !== s.id && daysBetween(s.scheduledDate, o.scheduledDate) > 0 && daysBetween(s.scheduledDate, o.scheduledDate) <= DAYS_BEFORE_TEST);

  const raceWeek = mondayOfWeek(prep.raceDate);
  const weeks = [...new Set(mine.filter((s) => s.scheduledDate < raceWeek).map((s) => mondayOfWeek(s.scheduledDate)))].sort();
  for (const monday of weeks) {
    // With what you skipped: a skipped hard run does not make another run hard. Not what the app itself left out.
    const week = around(true).filter((s) => mondayOfWeek(s.scheduledDate) === monday);
    const slots = mine.map(now).filter((s) => mondayOfWeek(s.scheduledDate) === monday && isSlot(s)).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
    const runs = week.filter((s) => isRunTemplate(byId.get(s.templateId))).length;
    const fixed = week.filter((s) => !mineIds.has(s.id) && isHardRow(s));
    // The test may have moved to another day than the plan gave it. That row keeps the memory, also once its day is past.
    const test = week.some((s) => s.templateId === TEST || s.raceEase?.templateId === TEST);
    const raced = week.some((s) => s.templateId === RACE_TEMPLATE_ID && s.status !== 'skipped');
    const inBlock = monday >= addDays(raceWeek, -7 * RACE_BLOCK_WEEKS);
    const planned: HardKind | typeof TEST | undefined = raced ? undefined : test ? TEST : runs >= (inBlock ? 2 : RACE_LEAD_IN_MIN_RUNS) ? prepKindOn(monday, prep) : undefined;
    const slotIds = new Set(slots.map((s) => s.id));
    const best = (kind: string, clearOf: readonly PlannedSession[] = []) => slots
      .filter((s) => clearOf.every((o) => Math.abs(daysBetween(o.scheduledDate, s.scheduledDate)) >= DAYS_BETWEEN_HARD))
      .map((s) => ({ s, cost: cost(s, kind, slotIds) }))
      .sort((a, b) => a.cost - b.cost)[0];
    const given = new Map<string, string>();
    if (planned && fixed.length === 0) {
      let kind: string = planned;
      let key = best(kind);
      // The hard run that already took the test, away from the long run, keeps it.
      const own = kind === TEST ? slots.find((s) => s.templateId === TEST && s.blockQuiet) : undefined;
      if (own && cost(own, TEST, slotIds) < POOR) key = { s: own, cost: 0 };
      // Beside heavy legs a tempo run, because only for that the leg day makes room.
      if (key && key.cost > POOR && kind === INTERVALS) { kind = TEMPO; key = best(kind); }
      if (key && key.cost < NEVER) given.set(key.s.id, kind === INTERVALS && testSoonAfter(key.s) ? STRIDES : kind);
    }
    const first = fixed[0] ?? slots.find((s) => given.has(s.id));
    const firstKind = fixed[0]?.templateId ?? (first && given.get(first.id));
    if (planned && first && firstKind && firstKind !== TEST && firstKind !== STRIDES && fixed.length < 2 && !test && inBlock && runs >= TWO_HARD_MIN_RUNS) {
      const other = firstKind === TEMPO ? INTERVALS : TEMPO;
      const second = best(other, [first]);
      if (second && second.cost < POOR && !(other === INTERVALS && testSoonAfter(second.s))) given.set(second.s.id, other);
    }
    for (const s of slots) {
      const kind = given.get(s.id);
      if (kind) become(s, kind);
      // The run that gives its hard work away: with strides when it was the Saturday, otherwise easy.
      else if (HARD.has(s.templateId)) become(s, s.templateId === TEMPO || (s.templateId === TEST && !s.blockQuiet) ? EASY : STRIDES);
    }
  }

  const lastDays = addDays(prep.raceDate, -PREP_LAST_DAYS);
  // The last days: one short run with strides keeps the pace in the legs, not in the last two days.
  const opener = mine.map(now)
    .filter((s) => s.scheduledDate >= lastDays && daysBetween(s.scheduledDate, prep.raceDate) >= 2 && isSlot(s))
    .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
  for (const s of mine) {
    const base = now(s);
    const after = daysBetween(prep.raceDate, base.scheduledDate);
    if (after < 0) {
      if (base.id === opener?.id) become(s, STRIDES, shortOf(STRIDES));
      else if (base.scheduledDate >= lastDays && HARD.has(base.templateId)) become(s, EASY, shortOf(EASY));
      else if (after >= -2 && isLong(base) && isRunTemplate(byId.get(base.templateId))) become(s, EASY, shortOf(EASY));
      else if (isLegs(base) && after >= -PREP_DAYS_BEFORE && byId.has(LADDER_SATURDAY)) become(s, LADDER_SATURDAY, WALK_MINUTES);
      continue;
    }
    if (after === 0 || after > PREP_DAYS_AFTER) continue;
    const run = isRunTemplate(byId.get(base.templateId));
    if (((run && after <= AFTER.noRun) || (isLegs(base) && after <= AFTER.noLegs)) && byId.has(LADDER_SATURDAY)) become(s, LADDER_SATURDAY, WALK_MINUTES);
    else if (HARD.has(base.templateId)) become(s, EASY, shortOf(EASY));
    else if (run || isLegs(base)) become(s, base.templateId, shortOf(base.templateId));
  }
}

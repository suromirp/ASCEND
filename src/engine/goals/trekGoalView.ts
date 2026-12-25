// What the screen of a trek shows: what a day of it asks, the road of the hikes to the day you leave, and what those hikes
// become. It reads the proposal, so what it shows is what the plan holds after Akkoord,
// and past its rolling end what it is expected to become.
// Decision: ascend-admin/docs/decisions/2026-12-24-one-screen-for-a-trek.md. Pure.

import { buildWeeksFor } from '../../data/goalKinds';
import { EXAMPLE_DAYS, MOST_DAY_HOURS, type TrekDayKind } from '../../data/trekDays';
import type { GoalDetails, TrainingGoal } from '../../models/goals';
import { trekGoalText } from '../../text/trekGoal';
import { addDays, daysBetween, formatDayMonthNL, formatWeekdayDateNL, formatWeekdayDayMonthNL, isoWeekday } from '../../utils/dates';
import { kgLabel } from '../../utils/kg';
import { formatNumberNL } from '../../utils/number';
import type { FirstHikeStep } from '../planning/firstHikeStep';
import type { HikeRoad, HikeWeek } from '../planning/hikeRoad';
import { kindForShelter, needsShelterCheck, SHELTER_ADVICE } from '../route/trekShelter';
import { HUT_PACK_KG, packWeightOf, TENT_PACK_KG } from './gr5Profile';
import { lightWeeks, type RunHero } from './runGoalView';
import { detailsFromGoal } from './goalDraft';
import { goalTiming, hasTrainingDay } from './goalRoute';
import { trekDemandOf, type TrekDemand } from './trekDay';

const SATURDAY = 6;

// Half a year further is no day you would expect; then the question about two goals says why.
const MOST_WEEKS_LATER = 26;

/**
 * The first Saturday that leaves the advised weeks and stands clear of your other goals: the day a new trek opens on. It
 * stays yours to change.
 */
export function firstTrekDay(details: GoalDetails, today: string, isClear: (day: string) => boolean = () => true): string {
  const day = addDays(today, 7 * buildWeeksFor(kindForShelter(details.shelter ?? SHELTER_ADVICE), details).recommended.value);
  const first = addDays(day, (SATURDAY - isoWeekday(day) + 7) % 7);
  for (let week = 0; week <= MOST_WEEKS_LATER; week++) if (isClear(addDays(first, 7 * week))) return addDays(first, 7 * week);
  return first;
}

/** The pack a new trek opens on, as long as you did not choose one. */
export const packFor = (shelter: GoalDetails['shelter']): number => (shelter === 'hut' ? HUT_PACK_KG : TENT_PACK_KG);

type Route = Pick<GoalDetails, 'distanceKm' | 'gainM' | 'lossM'>;

export function exampleRoute(kind: TrekDayKind, days: number): Route {
  const { km, metres } = EXAMPLE_DAYS[kind].value;
  return { distanceKm: km * days, gainM: metres * days, lossM: metres * days };
}

/** The example these answers are, or undefined for a route of your own and for one that is empty. */
export function exampleOf({ days, distanceKm, gainM, lossM }: GoalDetails): TrekDayKind | undefined {
  if (!days) return undefined;
  return (Object.keys(EXAMPLE_DAYS) as TrekDayKind[]).find((kind) => {
    const route = exampleRoute(kind, days);
    return route.distanceKm === distanceKm && route.gainM === gainM && route.lossM === lossM;
  });
}

/** Another number of days: an example grows with it, the totals of your own route stay. */
export function withDays(details: GoalDetails, days: number | undefined, example: TrekDayKind | undefined): GoalDetails {
  return { ...details, days, ...(example && days ? exampleRoute(example, days) : {}) };
}

/** An edit that leaves Slapen alone is no choice for huts, so the app still asks that once (trekShelter.ts#needsShelterCheck). */
export function keepShelterOpen(edited: TrainingGoal, was: TrainingGoal, touched: boolean): TrainingGoal {
  if (touched || !needsShelterCheck(was, false, []) || edited.details?.shelter !== 'hut') return edited;
  const { shelterChosen: _made, ...details } = edited.details;
  void _made;
  return { ...edited, details };
}

/** "6:10" */
const clock = (minutes: number): string => `${Math.floor(minutes / 60)}:${String(Math.round(minutes) % 60).padStart(2, '0')}`;
/** "5:35 uur", and "50 min" below an hour. */
export const walkingTime = (minutes: number): string => (minutes < 60 ? trekGoalText.minutes(Math.round(minutes)) : trekGoalText.hours(clock(minutes)));
const height = (metres: number): string => trekGoalText.metres(formatNumberNL(metres, 0));

export function trekGoalHero(goal: TrainingGoal, today: string): RunHero {
  const text = trekGoalText.hero;
  const date = goal.targetDate;
  const timing = goalTiming(goal, today);
  const demand = trekDemandOf(goal);
  const leave = !date ? text.pickDay : date < today ? text.left(formatWeekdayDateNL(date)) : text.leave(formatWeekdayDateNL(date));
  if (timing.state === 'past') return { label: text.trek, value: { state: text.past }, caption: leave };
  const ownDay = hasTrainingDay(goal.requirements);
  if (demand && !ownDay && demand.dayMinutes > MOST_DAY_HOURS * 60) return { label: text.day, value: { state: text.checkRoute }, caption: leave };
  if (demand) {
    // The day you leave stands at the flag on the mountain, so here only when there is none.
    const caption = [...(demand.dayUp > 0 ? [text.climb(height(demand.dayUp))] : []), ...(date ? [] : [leave])].join('. ');
    // A day you chose to train for yourself is no ordinary day of the trek.
    return { label: ownDay ? text.trainingDay : text.day, value: { number: clock(demand.dayMinutes), unit: text.walking }, ...(caption ? { caption } : {}) };
  }
  if (!date) return { label: text.trek, value: { state: text.noDay }, caption: leave };
  if (timing.state === 'underway') return { label: text.trek, value: { state: text.dayOf(timing.day, timing.days) }, caption: leave };
  const days = daysBetween(today, date);
  const weeks = Math.ceil(days / 7);
  return { label: text.toGo, value: days < 14 ? { number: days, unit: text.days(days) } : { number: weeks, unit: text.weeks(weeks) }, caption: `${leave} ${detailsFromGoal(goal).days ? text.onlyRoute : text.noRoute}` };
}

type Measured = HikeWeek & { minutes: number; date: string };
type HikingWeek = Measured & { hike: NonNullable<HikeWeek['hike']> };
const isMeasured = (w: HikeWeek): w is Measured => w.minutes !== null;
const isHiking = (w: HikeWeek): w is HikingWeek => isMeasured(w) && w.hike !== undefined;

/** What the weeks before the first hike are. It says running only when you run in every one of them. */
function leadLine(lead: readonly HikeWeek[], hikes: boolean): string {
  const text = trekGoalText.road;
  const n = lead.length;
  // A walk you did this week says nothing about the weeks to come.
  const weeks = lead.filter((w) => !w.walked);
  const run = weeks.findIndex((w) => !w.walkJog);
  const [all, some] = hikes ? [{ run: text.runs(n), walk: text.walks(n), grow: text.grows(n) }, text.hikesAfter(n)] : [{ run: text.runsAll, walk: text.walksAll, grow: text.growsAll }, text.noHikes];
  if (weeks.length === 0 || weeks.some((w) => w.minutes === null)) return some;
  if (run < 0) return all.walk;
  if (run === 0) return weeks.some((w) => w.walkJog) ? some : all.run;
  return weeks.slice(run).some((w) => w.walkJog) ? some : all.grow;
}

export function trekRoadChart(road: HikeRoad, demand: TrekDemand | undefined) {
  const text = trekGoalText.road;
  const { weeks, stops } = road;
  const first = weeks.find(isMeasured);
  if (!first) return undefined;
  const minutes = weeks.map((w) => w.minutes);
  const top = weeks.filter(isMeasured).reduce((a, b) => (b.minutes > a.minutes ? b : a));
  const firstHike = weeks.findIndex(isHiking);
  const runsOnly = firstHike < 0 ? weeks.length : firstHike;
  const lead = runsOnly >= 2 ? runsOnly : 0;
  const light = lightWeeks(minutes);
  const last = weeks.findLast((w, i): w is Measured => isMeasured(w) && !light.includes(i)) ?? first;
  const later = road.planned < weeks.length;
  const twoDays = weeks.flatMap((w, i) => (w.hike?.twoDays ? [i] : []));
  const goal = stops ? undefined : demand?.dayMinutes;
  return {
    label: text.label(walkingTime(first.minutes), walkingTime(top.minutes), formatWeekdayDayMonthNL(road.departure)),
    values: minutes,
    startLabel: walkingTime(first.minutes),
    endLabel: goal === undefined ? walkingTime(last.minutes) : text.trek(walkingTime(goal)),
    axis: { start: text.now, end: formatDayMonthNL(stops ? addDays(weeks[weeks.length - 1].monday, 6) : road.departure) },
    ...(goal === undefined ? {} : { goal }),
    lead,
    light,
    planned: road.planned,
    marks: twoDays.filter((i) => !light.includes(i)),
    peak: { index: weeks.indexOf(top), label: walkingTime(top.minutes) },
    caption: [
      ...(firstHike < 0 || lead > 0 ? [leadLine(weeks.slice(0, runsOnly), firstHike >= 0)] : []),
      ...(later && light.length > 0 ? [text.laterAndLight] : later ? [text.later] : light.length > 0 ? [text.light] : []),
      ...(twoDays.some((i) => !light.includes(i)) ? [text.twoDays] : []),
    ].join(' '),
  };
}

interface MountainTag { title: string; sub?: string; warn?: boolean }
export interface TrekMountainView {
  /** The day you leave, at the flag. */
  summit?: MountainTag;
  /** Whether there is a road to draw. */
  drawn: boolean;
  now?: MountainTag;
  /** The first hike, or the hike that is a big step. */
  first?: MountainTag;
  /** The longest hike before you leave; without hikes the longest training. */
  top?: MountainTag;
  /** You start with running, or with walking and jogging. */
  runs: boolean;
  label: string;
}

// From here on a day and a month alone would be read as this year's.
const NEXT_YEAR_DAYS = 330;

function summitTag(goal: TrainingGoal, today: string): MountainTag | undefined {
  const text = trekGoalText.mountain;
  const { days } = detailsFromGoal(goal);
  const example = !hasTrainingDay(goal.requirements) && exampleOf(detailsFromGoal(goal)) !== undefined;
  const date = goal.targetDate;
  if (!date) return example ? { title: text.exampleOnly } : undefined;
  const about = example ? text.example : days ? trekGoalText.dayCount(days, formatNumberNL(days, 0)) : undefined;
  const sub = [...(daysBetween(today, date) > NEXT_YEAR_DAYS ? [date.slice(0, 4)] : []), ...(about ? [about] : [])].join(', ');
  return { title: (date < today ? text.left : text.leave)(formatDayMonthNL(date)), ...(sub ? { sub } : {}) };
}

/** The same road as the chart, as the few points that stand on the mountain. Without a road only the day you leave. */
export function trekMountain(goal: TrainingGoal, road: HikeRoad | undefined, step: Pick<FirstHikeStep, 'date' | 'minutes'> | undefined, today: string): TrekMountainView {
  const text = trekGoalText.mountain;
  const summit = summitTag(goal, today);
  const weeks = road?.weeks ?? [];
  const [from] = weeks;
  const hike = weeks.findIndex(isHiking);
  const lead = weeks.slice(0, hike < 0 ? weeks.length : hike);
  const plain = lead.filter((w) => !w.walked);
  const allRuns = plain.length > 0 && plain.every((w) => w.minutes !== null && !w.walkJog);
  // A week without a training left says nothing about now.
  const stepWeek = step ? weeks.findIndex((w) => step.date >= w.monday && step.date <= addDays(w.monday, 6)) : -1;
  // Nor does it when the big step itself is this week: that hike has its own tag.
  const now = from && isMeasured(from) && stepWeek !== 0 ? { title: text.now(walkingTime(from.minutes)), sub: lead.length < 2 ? text.thisWeek : allRuns ? text.running(lead.length) : text.building(lead.length) } : undefined;

  const marked = stepWeek >= 0 ? stepWeek : hike > 0 ? hike : -1;
  const at = weeks[marked];
  const first = step && stepWeek >= 0
    ? { title: stepWeek === hike ? text.firstHike : text.hike, sub: text.bigStep(walkingTime(step.minutes)), warn: true }
    : at && isMeasured(at) ? { title: text.firstHike, sub: walkingTime(at.minutes) } : undefined;

  const candidates = hike < 0 ? weeks.filter(isMeasured) : weeks.filter(isHiking);
  const most = candidates.reduce<Measured | undefined>((a, b) => (a && a.minutes >= b.minutes ? a : b), undefined);
  // The tags climb in the order of the weeks.
  const top = most && most !== from && weeks.indexOf(most) > marked ? { title: walkingTime(most.minutes), sub: hike < 0 ? text.longest : text.longestHike } : undefined;
  const tags = [now, first, top, summit].filter((t) => t !== undefined);
  return {
    ...(summit ? { summit } : {}), ...(now ? { now } : {}), ...(first ? { first } : {}), ...(top ? { top } : {}),
    drawn: candidates.length > 0,
    runs: lead.some(isMeasured),
    label: tags.length > 0 ? tags.map((t) => [t.title, ...(t.sub ? [t.sub] : [])].join(', ')).join('. ') : text.none,
  };
}

export interface TrekFact { title: string; sub?: string; value: string; unit?: string }

/** What the hikes before you leave become, each beside what the trek itself asks. */
export function trekFacts(road: HikeRoad, goal: TrainingGoal, demand: TrekDemand | undefined): TrekFact[] {
  const text = trekGoalText.facts;
  const weeks = road.weeks.filter(isHiking);
  if (weeks.length === 0) return [];
  const longest = Math.max(...weeks.map((w) => w.hike.minutes));
  const climb = Math.max(...weeks.map((w) => w.hike.metres));
  const pack = Math.max(...weeks.map((w) => w.hike.kg));
  const twoDays = weeks.filter((w) => w.hike.twoDays).length;
  const own = packWeightOf(goal.requirements);
  const beside = (of: string | undefined) => (of === undefined ? {} : { sub: text.trek(of) });
  return [
    { title: text.longest, ...beside(demand && walkingTime(demand.dayMinutes)), ...(longest < 60 ? { value: String(longest), unit: text.min } : { value: clock(longest), unit: text.hour }) },
    ...(climb > 0 ? [{ title: text.climb, ...beside(demand && height(demand.dayUp)), value: formatNumberNL(climb, 0), unit: 'm' }] : []),
    ...(pack > 0 ? [{ title: text.pack, ...(own ? { sub: (pack > own ? text.heavier : text.trek)(kgLabel(own)) } : {}), value: formatNumberNL(pack, 1), unit: 'kg' }] : []),
    ...(twoDays > 0 ? [{ title: text.twoDays, value: String(twoDays), unit: text.times }] : []),
  ];
}

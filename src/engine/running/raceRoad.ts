// The road to a race that steers the plan: what is still to come before race day, for the row on Week, the card
// in the year view and the button on the goal sheet. Only reads the planned rows and the race block; it plans
// nothing and stores nothing. Pure.

import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import type { LeavePeriod } from '../../models/leave';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, formatWeekdayDayMonthNL, mondayOfWeek } from '../../utils/dates';
import { raceTimeText } from '../goals/raceTimeInput';
import { weeksUntil } from '../goals/goalRoute';
import { mergedGuestIds } from '../history/sessionMerge';
import { templateSport } from '../history/sports';
import { racePhaseNaming } from '../planning/phaseNames';
import { plannedMinutesOf } from '../planning/substitutions';
import { LEAVE_KIND_LABEL } from '../week/leave';
import { raceBlocks, TEST_TEMPLATE_ID, type RaceBlock } from './raceBlock';
import { RACE_LEAD_IN_MIN_RUNS, type RaceLeadIn, type RaceLeadInMode } from './raceLeadIn';
import { runsInUsualWeek } from './raceLeadInOffer';
import { LADDER_TAPER_DAYS } from '../../data/raceLadder';
import { raceLadderTempoFrom } from '../today/calmStart';
import { blockTempoFrom, raceLadderOf } from './ladderRaces';
import { ladderText } from '../../text/ladder';
import { racePrepText } from '../../text/racePrep';

export const ROAD_TITLE = 'Weg naar je wedstrijd';
export const ROAD_HERE = 'Je bent hier';
export const ROAD_PACE_SENTENCE = 'Je tempo\'s volgen je testtijd. Je doeltijd blijft staan. Elke nieuwe test past de tempo\'s aan.';
export const ROAD_NO_TEST = 'Zonder testloop nog geen tempo per kilometer.';

const TEMPO_TEMPLATE_ID = 'tpl_tempo_run';
// A tempo run done this recently still counts as the first one.
const RECENT_DAYS = 28;

interface RoadPart {
  key: 'leadIn' | 'test' | 'block' | 'taper' | 'race';
  // The day the part begins, for the order.
  from: string;
  text: string;
  detail?: string;
  here: boolean;
}

export interface RaceRoad {
  block: RaceBlock;
  // The one line under the row on Week.
  line: string;
  parts: RoadPart[];
  notes: string[];
  /** Minutes of running and strength this week. */
  weekLoad?: string;
  // Present when the setting holds the lead-in back.
  plainPlan: boolean;
}

export interface RoadInput {
  goals: readonly TrainingGoal[];
  milestones: readonly Pick<GoalMilestone, 'goalId'>[];
  settings: { goalWithoutDate?: unknown; calmStart?: unknown; calmLadder?: unknown; raceBuildUp?: unknown };
  planned: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  leave: readonly LeavePeriod[];
  today: string;
  mode: RaceLeadInMode;
  register: RaceLeadIn | undefined;
  // The lead-in stands on Vandaag now.
  proposalWaiting: boolean;
  hasUsableTest: boolean;
  program?: Program | null;
}

/** The race the road leads to: the first one ahead, only when a race steers the plan. */
export function roadRace(goals: readonly TrainingGoal[], milestones: RoadInput['milestones'], settings: RoadInput['settings'], today: string): RaceBlock | null {
  if (!racePhaseNaming(goals, milestones, settings, today)) return null;
  return raceBlocks([...goals], undefined, undefined, today, { raceBuildUp: settings.raceBuildUp })
    .filter((b) => b.priority !== 'verkenning')
    .sort((a, b) => a.raceDate.localeCompare(b.raceDate))[0] ?? null;
}

/** The first day of the calmer weeks before a race. A race of a beginner has a longer taper (ladderRaceDays.ts). */
export function calmFrom(block: RaceBlock, onLadder: boolean): string {
  const own = block.easeFrom ?? block.taperStart ?? block.raceWeek;
  const ladderTaper = addDays(block.raceDate, -LADDER_TAPER_DAYS.value);
  return onLadder && ladderTaper < own ? ladderTaper : own;
}

const day = formatWeekdayDayMonthNL;

export function raceRoad(input: RoadInput): RaceRoad | null {
  const block = roadRace(input.goals, input.milestones, input.settings, input.today);
  if (!block) return null;
  const { today } = input;
  const { raceDate, targetMinutes } = block;
  // The ladder of a beginner has no tempo, so the block only starts to count after it, and not at all when the race
  // comes first.
  const ladder = raceLadderOf(input.settings, input.goals, input.logs, input.today);
  const ladderEnd = ladder && raceLadderTempoFrom(ladder);
  const tempoFrom = blockTempoFrom(block, ladder);
  const blockStart = tempoFrom ?? block.blockStart;
  const ladderToRace = !tempoFrom;
  const taperStart = calmFrom(block, !!ladderEnd);
  const tapering = today >= taperStart || today >= block.raceWeek;
  const logged = new Set(input.logs.map((l) => l.plannedSessionId));
  const ahead = (templateId: string) => input.planned
    .filter((s) => s.templateId === templateId && s.status !== 'skipped' && !logged.has(s.id) && s.scheduledDate >= today && s.scheduledDate < raceDate)
    .map((s) => s.scheduledDate)
    .sort();
  const leadInFrom = input.register?.goalId === block.goalId && input.register.raceDate === raceDate ? input.register.from : blockStart;
  const recent = addDays(today, -RECENT_DAYS);
  const since = leadInFrom < recent ? leadInFrom : recent;
  const rowById = new Map(input.planned.map((s) => [s.id, s]));
  const doneOn = (templateId: string) => input.logs
    .flatMap((l) => {
      const row = l.plannedSessionId ? rowById.get(l.plannedSessionId) : undefined;
      return row?.templateId === templateId && row.scheduledDate >= since && row.scheduledDate < raceDate ? [row.scheduledDate] : [];
    });
  const tempos = ahead(TEMPO_TEMPLATE_ID);
  const tempoDone = doneOn(TEMPO_TEMPLATE_ID).length > 0;

  const raceLine = `Wedstrijd op ${day(raceDate)}.`;
  const line = tapering ? `Afbouw. ${raceLine}`
    : tempos.length > 0 ? `${tempoDone ? 'Volgende' : 'Eerste'} tempoloop ${day(tempos[0])}.`
    : today < blockStart && !ladderToRace ? `Tempo vanaf ${day(blockStart)}.`
    : raceLine;

  const parts: RoadPart[] = [];
  if (ladderToRace) {
    if (!tapering) parts.push({ key: 'leadIn', from: today, text: ladderText.roadUntil(day(taperStart)), detail: ladderText.roadDetail, here: true });
  } else if (today < blockStart) {
    const before = tempos.filter((d) => d < blockStart);
    const detail = before.length === 0 && ladderEnd && today < ladderEnd ? ladderText.roadDetail
      : before.length === 0 ? 'Nog geen tempo. Rustig, lang en heuvels.'
      : before.length === 1 ? `1 tempoloopje, op ${day(before[0])}.`
      : `${before.length} tempoloopjes, het eerste op ${day(before[0])}.`;
    parts.push({ key: 'leadIn', from: today, text: `Tot ${day(blockStart)}: aanloop.`, detail, here: true });
  }
  const tests = ahead(TEST_TEMPLATE_ID);
  if (tests.length > 0) parts.push({ key: 'test', from: tests[0], text: `Testloop 5 km: ${day(tests[0])}.`, here: false });
  if (!tapering && !ladderToRace) {
    const started = today >= blockStart;
    const weeks = weeksUntil(today, raceDate);
    parts.push(started
      ? { key: 'block', from: blockStart, text: `Je wedstrijdblok is al begonnen. Nog ${weeks} ${weeks === 1 ? 'week' : 'weken'} tot je wedstrijd.`, detail: 'Tempo en intervallen.', here: true }
      : { key: 'block', from: blockStart, text: `Vanaf ${day(blockStart)}: wedstrijdblok. Tempo en intervallen.`, here: false });
  }
  if (taperStart < raceDate) parts.push({ key: 'taper', from: taperStart, text: `Vanaf ${day(taperStart)}: afbouw. Kortere trainingen.`, here: tapering });
  parts.push({ key: 'race', from: raceDate, text: targetMinutes ? `${raceLine} Doeltijd ${raceTimeText(targetMinutes)}.` : raceLine, here: false });
  parts.sort((a, b) => a.from.localeCompare(b.from));

  return { block, line, parts, notes: roadNotes(input, block, { tests, done: doneOn(TEST_TEMPLATE_ID), since, logged, ladderToRace }), weekLoad: weekLoad(input), plainPlan: input.mode === 'plan' && !!targetMinutes && !tapering };
}

interface TestRows { tests: string[]; done: string[]; since: string; logged: Set<string | undefined>; ladderToRace: boolean }

function roadNotes(input: RoadInput, block: RaceBlock, { tests, done, since, logged, ladderToRace }: TestRows): string[] {
  const { today } = input;
  const notes: string[] = [];
  if (input.proposalWaiting) notes.push(racePrepText.road.waiting);
  if (block.targetMinutes && !ladderToRace && today < block.raceWeek && runsInUsualWeek(input.planned, input.templates, block.raceWeek, today) === RACE_LEAD_IN_MIN_RUNS - 1) notes.push(racePrepText.road.twoRuns);
  const merged = mergedGuestIds(input.planned, logged, today);
  const missed = input.planned
    .filter((s) => s.templateId === TEST_TEMPLATE_ID && !logged.has(s.id) && !merged.has(s.id) && s.scheduledDate >= since && s.scheduledDate < block.raceDate && (s.status === 'skipped' || s.scheduledDate < today))
    .map((s) => s.scheduledDate)
    .sort()
    .at(-1);
  if (missed && !done.some((d) => d > missed)) {
    const next = tests.find((d) => d !== missed);
    notes.push(`Testloop van ${day(missed)} niet gedaan. ${next ? `Volgende: ${day(next)}.` : 'Geen testloop meer voor je wedstrijd.'}`);
  }
  if (!input.hasUsableTest && !ladderToRace) notes.push(ROAD_NO_TEST);
  notes.push(...leaveNotes(input, block));
  return notes;
}

/** Running beside strength in the plan of this week. It only shows, without a verdict, and says nothing without both. */
function weekLoad(input: RoadInput): string | undefined {
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const week = mondayOfWeek(input.today);
  const merged = mergedGuestIds(input.planned, new Set(input.logs.map((l) => l.plannedSessionId)), input.today);
  const minutes = (counts: (t: SessionTemplate) => boolean) => input.planned.reduce((sum, s) => {
    const t = byId.get(s.templateId);
    return t && counts(t) && s.status !== 'skipped' && !merged.has(s.id) && mondayOfWeek(s.scheduledDate) === week ? sum + plannedMinutesOf(s, t, input.program) : sum;
  }, 0);
  const run = minutes((t) => templateSport(t) === 'running');
  const strength = minutes((t) => t.type === 'strength');
  return run > 0 && strength > 0 ? racePrepText.road.weekLoad(run, strength) : undefined;
}

function leaveNotes(input: RoadInput, block: RaceBlock): string[] {
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  return input.leave
    .filter((p) => p.kind !== 'free_days' && p.endDate >= input.today && p.startDate < block.raceDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((p) => {
      const trains = input.planned.some((s) => s.status !== 'skipped' && s.scheduledDate >= p.startDate && s.scheduledDate <= p.endDate && byId.get(s.templateId)?.type !== 'recovery');
      const name = p.kind === 'no_training' ? 'Vakantie' : LEAVE_KIND_LABEL[p.kind];
      // Within one month the month is said once.
      const from = p.startDate.slice(0, 7) === p.endDate.slice(0, 7) ? day(p.startDate).split(' ').slice(0, 2).join(' ') : day(p.startDate);
      const span = p.startDate === p.endDate ? day(p.startDate) : `${from} t/m ${day(p.endDate)}`;
      return `${name} ${span}: ${p.kind === 'no_training' && !trains ? 'geen trainingen' : 'aangepaste trainingen'}.`;
    });
}

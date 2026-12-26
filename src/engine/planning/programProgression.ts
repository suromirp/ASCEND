// How the target of a training grows over the weeks of the program: the steps of its own, the taper, the build of the
// runs and the long run, and the weight of the pack.

import type { TaperRace } from '../running/raceBuildUp';
import { PHASE_TAPER, WAVE_LENGTH, isLightWeekOf, type Program, type ResolvedProgramPosition } from '../../models/program';
import type { SessionTemplate, WeeklyProgressionStep } from '../../models/training';
import { addDays, daysBetween, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';
import { HIKE_DAY_ONE_LADDER, MOUNTAIN_HIKE_LADDER } from '../../data/hikeLadder';
import { RACE_LADDER } from '../../data/raceLadder';
import { EARLY_HIKE, SHORT_HIKE_MINUTES, WEEKS_BEFORE_HIKES } from '../../data/trekLadder';
import { easedLongMinutes } from '../running/easedLong';
import { ownRunCap, raisedByOwnRun } from '../running/ownRunStart';
import { currentRaceLadder, raceLadderHeld, type RaceLadder } from '../today/calmStart';
import { readTrekDay, trekHikes, withinTrekDay, type TrekHike, type TrekWeek } from './trekHikes';
import { beginnerDayOne, beginnerHikes, type BeginnerHike, type HikeWeek } from './beginnerHikes';
import { readWeekendStep, weekendHikes, type SmallerHike, type WeekendStep } from './weekendHikes';
import type { HikeWeekend } from './loggedHikes';
import { inDutch } from '../../text/language';
import { ladderText } from '../../text/ladder';
import { packLadder, type LadderWeek } from '../goals/packLadder';
import { TENT_PACK_KG } from '../goals/gr5Profile';
import { currentSessionCap } from './sessionCap';
import { PHASE_BASE, PHASE_BUILD, PHASE_EXPEDITION, PHASE_MOUNTAIN, PHASE_WAVE_START, isWavePhase, programEndDate, readProgramDirection, loadWeekInPhase, waveWeek } from './programLayout';

// Only for endurance sessions in a wave: strength and recovery keep their length.
function directionFactor(template: SessionTemplate, program: Program, position: ResolvedProgramPosition): number | undefined {
  if (!isWavePhase(position.phase.id) || template.type === 'strength' || template.type === 'recovery') return undefined;
  const factors = readProgramDirection(program.direction)?.factors;
  if (!factors) return undefined;
  const factor = factors[(waveWeek(position) - 1) % factors.length];
  // ASCEND's own rule: in the beginner's start never longer than usual, because getting used to it comes before
  // more.
  return position.phase.id === PHASE_WAVE_START ? Math.min(1, factor) : factor;
}

// Some directions ask for flat weeks: they read the normal build week (week 2) instead of the week of the wave, and
// "maintain" keeps its light week.
function flatWaveWeek(program: Program, position: ResolvedProgramPosition): number | undefined {
  if (!isWavePhase(position.phase.id)) return undefined;
  const direction = readProgramDirection(program.direction);
  if (!direction) return undefined;
  if (direction.id === 'easy') return 2;
  if (direction.id === 'maintain') return isLightWeekOf(position.phase, position.weekInPhase) ? WAVE_LENGTH : 2;
  return undefined;
}
function loadWeekInProgram(position: ResolvedProgramPosition): number {
  return position.weekInProgram - (position.loadShift ?? 0);
}

// Volume goes down and intensity stays (Bosquet 2007): about 70% of a normal build week in the first week and 50%
// in the last. A taper of one week sits in between.
function taperFactor(position: ResolvedProgramPosition): number | undefined {
  if (position.phase.id !== PHASE_TAPER) return undefined;
  if (position.phase.weekCount === 1) return 0.6;
  return position.weekInPhase === 1 ? 0.7 : 0.5;
}

// ASCEND_HEURISTIC(PROGRESSION-CYCLE-CARRYOVER): every repeat of the wave adds 8%, up to 1.3 times, so the next
// phase keeps building instead of falling back to the first numbers. Steps written for one phase are explicit
// targets and never scaled.
const CYCLE_GROWTH_PER_REPEAT = 0.08;
const CYCLE_GROWTH_CAP = 1.3;

function cycleMultiplier(weekInProgram: number): number {
  const cycleIndex = Math.floor((weekInProgram - 1) / WAVE_LENGTH);
  return Math.min(1 + CYCLE_GROWTH_PER_REPEAT * cycleIndex, CYCLE_GROWTH_CAP);
}

// In "Opbouw" the long and the easy run keep growing after the general growth has stopped: 10% per wave up to a
// peak. The heaviest week then sits at most 10% above the longest run of the previous 30 days; more than that
// raised the injury rate (Frandsen et al. 2025).
const RUN_BUILD_PER_WAVE = 0.1;
const LONG_RUN_ID = 'tpl_long_run';
const RUN_BUILD_PEAK_MINUTES: Record<string, number> = {
  tpl_long_run: 120,
  tpl_easy_run: 55,
};

function buildStartWeek(program: Program): { start: number; weeks: number } | undefined {
  let week = 1;
  for (const p of program.phases) {
    if (p.id === PHASE_BUILD) return { start: week, weeks: p.weekCount };
    week += p.weekCount;
  }
  return undefined;
}

// Quality sessions grow in their structure, not in minutes: a tempo run stays near 10% of the weekly volume
// (Daniels) and intervals near 16 to 20 minutes of hard work (Helgerud 2007).
const FIXED_LENGTH = new Set(['tpl_tempo_run', 'tpl_intervals']);

function runBuildMultiplier(template: SessionTemplate, program: Program, position: ResolvedProgramPosition, heaviestStepMinutes: number): number {
  if (FIXED_LENGTH.has(template.id)) return 1;
  const week = loadWeekInProgram(position);
  const basic = cycleMultiplier(week);
  const peak = RUN_BUILD_PEAK_MINUTES[template.id];
  const build = buildStartWeek(program);
  if (!peak || !build || build.weeks === 0 || week < build.start) return basic;
  const lastWave = Math.floor((build.weeks - 1) / WAVE_LENGTH);
  const wave = Math.min(Math.floor((week - build.start) / WAVE_LENGTH), lastWave);
  const from = build.start > 1 ? cycleMultiplier(build.start - 1) : 1;
  const built = from * Math.pow(1 + RUN_BUILD_PER_WAVE, wave + 1);
  return Math.max(basic, Math.min(built, peak / heaviestStepMinutes));
}

// The long run toward a race of a main goal: at most one step every `stepWeeks` build weeks, taken from the last
// build week and never a jump to the peak. The light week keeps its written ratio, and the build resumes from the
// last build week, not from the light one. Above the peak of the race and after it the usual build-up takes over.
// The cap on the longest run of 30 days still applies on top, so a skipped or shorter run lets the next one grow
// from what was really done.
function gradualLongRunMinutes(template: SessionTemplate, program: Program, generic: WeeklyProgressionStep[], week: number, restSkipped: boolean): { minutes: number; cap: number } | undefined {
  const build = readRunBuild(program.runBuild);
  const buildPhase = buildStartWeek(program);
  if (!build || build.taperOnly || !buildPhase || buildPhase.weeks === 0 || week < buildPhase.start) return undefined;
  const raceWeek = Math.floor(daysBetween(mondayOfWeek(program.startDate), mondayOfWeek(build.raceDate)) / 7) + 1;
  if (!Number.isFinite(raceWeek) || week >= raceWeek) return undefined;
  const ladder = [1, 2, 3, 4].map((n) => generic.find((g) => g.weekInPhase === n)?.targetMinutes);
  if (ladder.some((m) => !(typeof m === 'number' && m > 0))) return undefined;
  const [, , heavy, light] = ladder as number[];
  const lightRatio = light / heavy;
  const peak = build.peakMinutes > 0 ? build.peakMinutes : longRunPeak(program);
  // The first step grows from the longest build week in the four weeks before "Opbouw", the same measure as the 30
  // day cap, so the step into this phase is also at most 10%.
  let level = 0;
  for (let back = 2; back <= WAVE_LENGTH + 1 && buildPhase.start - back >= 0; back++) {
    const before = resolveProgramWeek(program, addDays(mondayOfWeek(program.startDate), 7 * (buildPhase.start - back)));
    const usualBefore = before ? genericTarget(template, program, before, generic) : undefined;
    if (!before || !usualBefore || usualBefore.taper) continue;
    if (waveWeek(before) === WAVE_LENGTH) continue;
    level = Math.max(level, Math.floor(usualBefore.minutes));
  }
  if (!(level > 0)) level = Math.floor(heavy);
  let builds = 0;
  for (let w = buildPhase.start; w <= week; w++) {
    const isLight = ((w - buildPhase.start) % WAVE_LENGTH) + 1 === WAVE_LENGTH && !(w === week && restSkipped) && !(w < week && resolveProgramWeek(program, addDays(mondayOfWeek(program.startDate), 7 * (w - 1)))?.restSkipped);
    let value: number;
    if (isLight) value = Math.max(15, Math.round(level * lightRatio));
    else {
      if (builds % build.stepWeeks === 0 && level < peak) level = Math.min(peak, Math.floor(level * (1 + (build.stepPercent ?? RUN_BUILD_PER_WAVE * 100) / 100)));
      builds++;
      value = level;
    }
    if (w === week) return { minutes: value, cap: peak };
  }
  return undefined;
}

const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const isTaperRace = (raw: unknown): raw is TaperRace => {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && !Number.isNaN(new Date(`${r.date}T00:00:00`).getTime())
    && typeof r.peakMinutes === 'number' && r.peakMinutes >= 0 && positive(r.easeDays) && positive(r.minutes) && positive(r.share) && r.share <= 1;
};

const isLongCap = (raw: unknown): raw is NonNullable<NonNullable<Program['runBuild']>['longCap']> => {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return positive(r.minutes) && typeof r.until === 'string' && (r.after === undefined || typeof r.after === 'string');
};

/** Read defensively for an old or damaged backup. Anything invalid falls back to the usual growth. */
export function readRunBuild(raw: unknown): NonNullable<Program['runBuild']> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const b = raw as Record<string, unknown>;
  const date = b.raceDate;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) return undefined;
  const step = b.stepWeeks;
  if (typeof step !== 'number' || !Number.isFinite(step) || step < 1) return undefined;
  const peak = typeof b.peakMinutes === 'number' && Number.isFinite(b.peakMinutes) && b.peakMinutes > 0 ? b.peakMinutes : 0;
  const percent = b.stepPercent;
  const limit = b.spikeLimit;
  return {
    raceDate: date, stepWeeks: Math.floor(step), peakMinutes: peak,
    ...(typeof percent === 'number' && Number.isFinite(percent) && percent > 10 && percent <= 20 ? { stepPercent: percent } : {}),
    ...(b.alternatePeak === false ? { alternatePeak: false } : {}),
    ...(b.taperOnly === true ? { taperOnly: true } : {}),
    ...(typeof limit === 'number' && Number.isFinite(limit) && limit > 1.1 && limit <= 1.2 ? { spikeLimit: limit } : {}),
    ...(isLongCap(b.longCap) ? { longCap: b.longCap } : {}),
    ...(Array.isArray(b.races) ? { races: b.races.filter(isTaperRace) } : {}),
  };
}

export interface ProgressionTarget {
  step: WeeklyProgressionStep;
  minutes: number;
  phaseSteps: WeeklyProgressionStep[];
  /** A hike of a beginner: nothing makes it longer than `minutes`. */
  limit?: true;
  /** In a weekend of two hiking days with the smaller steps, and in the taper after it. */
  weekend?: HikeWeekend;
}

// In a phase longer than its written ladder the last written wave repeats, instead of starting over at the first
// step.
function ownStepFor(own: WeeklyProgressionStep[], position: ResolvedProgramPosition): WeeklyProgressionStep {
  const wave = waveWeek(position);
  const sameWave = own.filter((s) => ((s.weekInPhase - 1) % WAVE_LENGTH) + 1 === wave).sort((a, b) => b.weekInPhase - a.weekInPhase);
  return own.find((s) => s.weekInPhase === loadWeekInPhase(position)) ?? sameWave[0] ?? own[own.length - 1];
}

/**
 * The target of a template on a date. Steps written for the phase win; otherwise the generic wave applies, scaled
 * per cycle. The backpack comes from the pack ladder and not from the steps.
 */
export function progressionTarget(template: SessionTemplate, program: Program | null | undefined, dateIso: string): ProgressionTarget | undefined {
  const target = stepTarget(template, program, dateIso);
  if (!program || !PACK_LADDER_TEMPLATES.has(template.id)) return target;
  // The pack ladder belongs to a trip, so there is none without a goal. The hikes a beginner had before that stay.
  const had = currentRaceLadder()?.hikes?.periods.some((p) => p.until && dateIso >= p.from && dateIso < p.until);
  if (isWavePhase(resolveProgramWeek(program, dateIso)?.phase.id) && !had) return target;
  const hike = beginnerHikeOn(template.id, program, dateIso);
  if (hike) {
    const position = resolveProgramWeek(program, dateIso);
    const plain: WeeklyProgressionStep = { weekInPhase: 1, targetMinutes: hike.minutes, elevationGainM: hike.metres, backpackKg: hike.kg, note: hike.note };
    const step = position ? repeatNote(plain, position) : plain;
    return { step, minutes: hike.minutes, phaseSteps: [step], limit: true };
  }
  const plain = target && (readTrekDay(program) ? trekHikeOn(template.id, program, dateIso, target) : smallerHikeOn(template.id, program, dateIso, target)) || target;
  if (!plain) return undefined;
  const kg = packKgOn(program, dateIso);
  return kg === undefined ? plain : { ...plain, step: { ...plain.step, backpackKg: kg } };
}

const HIKES = new Set(['tpl_mountain_hike', 'tpl_hike_day_one']);
const HIKE_NOTE = inDutch(() => ({ ...ladderText.hikeNotes }));
const weekendCache = new Map<string, Map<string, SmallerHike>>();
const trekCache = new Map<string, Map<string, TrekHike>>();
const hikesKey = (program: Program, ...more: unknown[]) => JSON.stringify([...more, program.startDate, program.phases.map((p) => [p.id, p.weekCount]), program.repeatedWeeks, program.skippedRestWeeks, program.heldWeekDays]);

function cachedIn<T>(cache: Map<string, T>, key: string, make: () => T): T {
  const cached = cache.get(key);
  if (cached) return cached;
  const made = make();
  if (cache.size >= LADDER_CACHE_SIZE) cache.clear();
  cache.set(key, made);
  return made;
}

// What the written plan asks of the hikes, week by week.
function writtenHikes(program: Program): TrekWeek[] {
  const weeks: TrekWeek[] = [];
  const end = programEndDate(program);
  for (let monday = mondayOfWeek(program.startDate); monday < end; monday = addDays(monday, 7)) {
    const position = resolveProgramWeek(program, monday);
    const [long, first] = [MOUNTAIN_HIKE_LADDER, HIKE_DAY_ONE_LADDER].map((ladder) => {
      const own = position ? ladder.filter((s) => s.phaseId === position.phase.id) : [];
      const step = position && own.length > 0 ? ownStepFor(own, position) : undefined;
      return step && { minutes: step.targetMinutes, metres: step.elevationGainM ?? 0 };
    });
    if (!position || !long) continue;
    const kind = position.phase.id === PHASE_EXPEDITION ? 'weekend' : position.phase.id === PHASE_TAPER ? 'taper' : 'single';
    weeks.push({ monday, kind, light: kind !== 'taper' && waveWeek(position) === WAVE_LENGTH, repeated: !!position.repeated, ...long, ...(first ? { saturday: first } : {}) });
  }
  return weeks;
}

// The long hike of every week from the first weekend of two days on.
const weekendHikesOf = (program: Program, mark: WeekendStep): Map<string, SmallerHike> => cachedIn(weekendCache, hikesKey(program, mark), () => weekendHikes(writtenHikes(program), mark, stepUp));

/** Every hike of a plan that follows the route of your trek, by Monday. */
function trekHikesOf(program: Program): Map<string, TrekHike> | undefined {
  const day = readTrekDay(program);
  const mark = readWeekendStep(program);
  return day && cachedIn(trekCache, hikesKey(program, day, mark), () => trekHikes(writtenHikes(program), day, mark, stepUp));
}

const weekendOf = (templateId: string, sunday: SmallerHike): HikeWeekend => ({ heavy: sunday.shareOf ?? sunday.minutes, light: sunday.shareOf !== undefined, saturday: templateId !== 'tpl_mountain_hike' });

function trekHikeOn(templateId: string, program: Program, dateIso: string, target: ProgressionTarget): ProgressionTarget | undefined {
  const position = resolveProgramWeek(program, dateIso);
  const day = readTrekDay(program);
  const sunday = HIKES.has(templateId) ? trekHikesOf(program)?.get(mondayOfWeek(dateIso)) : undefined;
  const hike = templateId === 'tpl_mountain_hike' ? sunday : sunday?.saturday;
  if (!position || !sunday || !hike) return undefined;
  // Heavier than any week before it, because after a light week the pack only comes back to what it was.
  const packs = packLadderOf(program).slice(0, loadWeekInProgram(position));
  const note = sunday.note ?? ((packs.at(-1) ?? 0) > Math.max(0, ...packs.slice(0, -1)) ? HIKE_NOTE.heavier : HIKE_NOTE.same);
  const step = repeatNote({ ...target.step, targetMinutes: hike.minutes, elevationGainM: hike.metres, note }, position);
  // With the smaller steps the weekends grow from your own hikes already, so no first step of the phase stands under them.
  if (readWeekendStep(program) && (position.phase.id === PHASE_EXPEDITION || position.phase.id === PHASE_TAPER)) return { step, minutes: hike.minutes, phaseSteps: [step], weekend: weekendOf(templateId, sunday) };
  const phaseSteps = target.phaseSteps.map((s) => {
    if (s.weekInPhase === step.weekInPhase) return step;
    const within = withinTrekDay({ minutes: s.targetMinutes, metres: s.elevationGainM ?? 0 }, day);
    return { ...s, targetMinutes: within.minutes, elevationGainM: within.metres };
  });
  return { step, minutes: hike.minutes, phaseSteps };
}

function smallerHikeOn(templateId: string, program: Program, dateIso: string, target: ProgressionTarget): ProgressionTarget | undefined {
  const mark = readWeekendStep(program);
  const sunday = mark && HIKES.has(templateId) ? weekendHikesOf(program, mark).get(mondayOfWeek(dateIso)) : undefined;
  if (!sunday) return undefined;
  const { step } = target;
  const asked = { minutes: target.minutes, metres: step.elevationGainM ?? 0 };
  const hike = templateId === 'tpl_mountain_hike' ? sunday : beginnerDayOne({ ...sunday, kg: 0, note: '' }, asked);
  if (hike.minutes >= asked.minutes) return { ...target, weekend: weekendOf(templateId, sunday) };
  const smaller = { ...step, targetMinutes: hike.minutes, elevationGainM: Math.min(hike.metres, asked.metres) };
  return { step: smaller, minutes: hike.minutes, phaseSteps: [smaller], weekend: weekendOf(templateId, sunday) };
}

// A step of 110%, rounded to 5 minutes and at least 5 more, because 110% of 20 rounds back to 20.
export const stepUp = (minutes: number, limit = 1.1) => Math.max(Math.round((minutes * limit) / 5) * 5, Math.round(minutes / 5) * 5 + 5);

const HIKE_PHASES: ReadonlySet<string> = new Set([PHASE_BASE, PHASE_BUILD, PHASE_MOUNTAIN, PHASE_EXPEDITION, PHASE_TAPER]);

/** Whether the long training of this day is a hike in the plan of a beginner. */
export function isHikeDay(program: Program, dateIso: string, ladder: RaceLadder | undefined = currentRaceLadder()): boolean {
  const hikes = ladder?.hikes;
  const from = hikes?.periods.at(-1)?.from;
  const phase = resolveProgramWeek(program, dateIso)?.phase.id;
  return !!hikes?.planned && !!from && dateIso >= from && !(hikes.last && dateIso >= hikes.last) && !!phase && HIKE_PHASES.has(phase);
}

/** The minutes of the hike that has the place of the long run on this day, for a beginner. */
export const hikeMinutesOn = (program: Program, dateIso: string): number | undefined =>
  (isHikeDay(program, dateIso) ? beginnerHikeOn('tpl_mountain_hike', program, dateIso)?.minutes : undefined);

/** The hikes of a beginner, by week from the start of the ladder. `cap` is the time per training, 0 for no limit. */
export function beginnerHikeWeeks(program: Program, ladder: RaceLadder, cap = currentSessionCap()): (BeginnerHike | undefined)[] {
  const longest = Math.max(...MOUNTAIN_HIKE_LADDER.map((s) => s.targetMinutes));
  const weeks: HikeWeek[] = [];
  const end = programEndDate(program);
  const starts = (ladder.hikes?.periods ?? []).map((p) => p.from);
  const base = addDays(ladder.start, 7 * WEEKS_BEFORE_HIKES.value);
  const day = readTrekDay(program);
  for (let monday = ladder.start; monday < end; monday = addDays(monday, 7)) {
    const position = resolveProgramWeek(program, monday);
    const own = position ? MOUNTAIN_HIKE_LADDER.filter((s) => s.phaseId === position.phase.id) : [];
    const step = position && own.length > 0 ? ownStepFor(own, position) : undefined;
    // Without a step of the ordinary plan it is an early hike, also when the trek has gone since.
    if (!position || monday < (starts[0] ?? base) || (!step && starts.length === 0)) {
      weeks.push({ kind: 'none', minutes: 0, metres: 0, kg: 0 });
      continue;
    }
    const kind = raceLadderHeld(ladder, monday) ? 'held' : position.phase.id === PHASE_TAPER ? 'taper' : position.repeated ? 'repeat' : waveWeek(position) === WAVE_LENGTH ? 'light' : 'build';
    const { minutes, metres } = withinTrekDay({ minutes: step?.targetMinutes ?? EARLY_HIKE.value.minutes, metres: step?.elevationGainM ?? EARLY_HIKE.value.metres }, day);
    weeks.push({
      kind, minutes: cap > 0 ? Math.min(cap, minutes) : minutes, metres,
      kg: packKgOn(program, monday) ?? 0, ...(starts.indexOf(monday) > 0 ? { again: true } : {}), left: Math.min(...[5, 6].map((d) => easedLongMinutes(addDays(monday, d), ladder.races, program.trekDays ?? [], SHORT_HIKE_MINUTES.value))), ...(kind === 'taper' && step ? { share: step.targetMinutes / longest } : {}),
    });
  }
  const first = weeks.findIndex((w) => w.kind !== 'none');
  const before = Math.max(...RACE_LADDER.slice(0, Math.max(1, first)).map((w) => w.long.value.minutes));
  return beginnerHikes(weeks, before, stepUp, ladder.steady);
}

const hikeCache = new Map<string, (BeginnerHike | undefined)[]>();

function beginnerHikeOn(templateId: string, program: Program, dateIso: string): BeginnerHike | undefined {
  const ladder = currentRaceLadder();
  if (!ladder?.hikes || dateIso < ladder.start || !HIKES.has(templateId)) return undefined;
  const key = JSON.stringify([ladder, currentSessionCap(), program.startDate, program.phases.map((p) => [p.id, p.weekCount]), program.packTargetKg, program.trekDay, program.trekDays, program.repeatedWeeks, program.skippedRestWeeks, program.heldWeekDays]);
  let hikes = hikeCache.get(key);
  if (!hikes) {
    hikes = beginnerHikeWeeks(program, ladder);
    if (hikeCache.size >= LADDER_CACHE_SIZE) hikeCache.clear();
    hikeCache.set(key, hikes);
  }
  const hike = hikes[Math.floor(daysBetween(ladder.start, dateIso) / 7)];
  if (!hike || templateId === 'tpl_mountain_hike') return hike;
  const position = resolveProgramWeek(program, dateIso);
  const own = position ? HIKE_DAY_ONE_LADDER.filter((s) => s.phaseId === position.phase.id) : [];
  // Without a step of the ordinary plan, as when the phases moved since, the Sunday itself is the limit.
  if (!position || own.length === 0) return beginnerDayOne(hike, hike);
  const ordinary = ownStepFor(own, position);
  return beginnerDayOne(hike, { minutes: ordinary.targetMinutes, metres: ordinary.elevationGainM ?? 0 });
}

const ownRunCapOn = (templateId: string, program: Program, position: ResolvedProgramPosition): number => ownRunCap(program, templateId, position, longRunPeak(program), {
  step: stepUp, positionOn: (monday) => resolveProgramWeek(program, monday) ?? undefined, isLight: (at) => waveWeek(at) === WAVE_LENGTH,
});

function stepTarget(template: SessionTemplate, program: Program | null | undefined, dateIso: string): ProgressionTarget | undefined {
  const target = plannedStep(template, program, dateIso);
  const position = target && program && template.id !== LONG_RUN_ID ? resolveProgramWeek(program, dateIso) : undefined;
  return target && program && position ? { ...target, minutes: Math.min(target.minutes, ownRunCapOn(template.id, program, position)) } : target;
}

function plannedStep(template: SessionTemplate, program: Program | null | undefined, dateIso: string): ProgressionTarget | undefined {
  const steps = template.weeklyProgression;
  if (!steps || !program) return undefined;
  const position = resolveProgramWeek(program, dateIso);
  if (!position) return undefined;

  const own = steps.filter((s) => s.phaseId === position.phase.id);
  if (own.length > 0) {
    const step = ownStepFor(own, position);
    return { step: repeatNote(step, position), minutes: step.targetMinutes, phaseSteps: own };
  }

  const generic = steps.filter((s) => !s.phaseId);
  if (generic.length === 0) return undefined;
  const raw = genericTarget(template, program, position, generic);
  if (!raw) return undefined;
  if (raw.taper) return { step: raw.step, minutes: template.id === LONG_RUN_ID ? raceTaperCap(program, dateIso, raw.minutes) : raw.minutes, phaseSteps: generic };
  let minutes = raw.minutes;
  // On its peak the long run alternates with a week at 80%, so the peak stands at most every other week.
  if (template.id === LONG_RUN_ID) minutes = raceTaperCap(program, dateIso, alternatePeak(template, program, dateIso, generic, minutes, raw.peak, raw.usual));
  return { step: repeatNote(raw.step, position), minutes, phaseSteps: generic };
}

/** The most minutes of the long run on this day, toward a race of up to 10 km (calmGoalDays.ts). */
export function shortRaceLongCap(templateId: string, dateIso: string, program: Program | null | undefined): number | undefined {
  const build = templateId === LONG_RUN_ID ? readRunBuild(program?.runBuild) : undefined;
  const cap = build?.longCap;
  return cap && dateIso < cap.until && !(cap.after && dateIso <= cap.after) ? cap.minutes : undefined;
}

// In minutes: the program's own peak, or more toward a race.
function longRunPeak(program: Program): number {
  return Math.max(RUN_BUILD_PEAK_MINUTES[LONG_RUN_ID], readRunBuild(program.runBuild)?.peakMinutes ?? 0);
}
// ASCEND's own rule, in the spirit of a taper with less volume and the same intensity (Bosquet 2007): in the 14
// days before a race the long run is at most the peak of that race, and in the last 7 days at most 70% of it.
const RACE_TAPER_RATIO = 0.7;
function raceTaperCap(program: Program, dateIso: string, minutes: number): number {
  const build = readRunBuild(program.runBuild);
  // With every race on the program the taper is measured by your own longest run (raceBuildUp.ts#taperLongCap).
  if (!build || build.races || !(build.peakMinutes > 0)) return minutes;
  const days = daysBetween(dateIso, build.raceDate);
  if (days < 0 || days > 14) return minutes;
  return Math.min(minutes, Math.round(build.peakMinutes * (days <= 7 ? RACE_TAPER_RATIO : 1)));
}

const PEAK_ALTERNATE_RATIO = 0.8;

function alternatePeak(template: SessionTemplate, program: Program, dateIso: string, generic: WeeklyProgressionStep[], minutes: number, peak: number | undefined, usual?: number): number {
  if (!peak || program.runBuild?.alternatePeak === false) return minutes;
  // An odd number of peak weeks right before this one makes this week the lighter one.
  let run = 0;
  while (run < 60) {
    const position = resolveProgramWeek(program, addDays(dateIso, -7 * (run + 1)));
    const before = position ? genericTarget(template, program, position, generic) : undefined;
    if (!before || before.taper || !before.peak) break;
    run++;
  }
  // With the peak of a race the lighter week never drops below the usual build-up.
  return run % 2 === 1 ? Math.max(Math.round(peak * PEAK_ALTERNATE_RATIO), usual ?? 0) : minutes;
}

// The step before the peak alternates; `alternatePeak` reads earlier weeks through this and would otherwise
// recurse.
function genericTarget(template: SessionTemplate, program: Program, position: ResolvedProgramPosition, generic: WeeklyProgressionStep[]): { step: WeeklyProgressionStep; minutes: number; taper: boolean; peak?: number; usual?: number } | undefined {
  if (template.weeklyProgression?.some((s) => s.phaseId === position.phase.id)) return undefined;
  // A direction without a goal takes the normal build week times the factor of the week.
  const factor = directionFactor(template, program, position);
  const flat = factor !== undefined ? 2 : flatWaveWeek(program, position);
  const wave = flat ?? waveWeek(position);
  const taper = taperFactor(position);
  const step = generic.find((s) => s.weekInPhase === (taper ? 2 : wave));
  if (!step) return undefined;
  const heaviest = Math.max(...generic.map((s) => s.targetMinutes));
  // Flat weeks do not grow per wave.
  const ordinary = step.targetMinutes * (factor ?? (flat ? 1 : runBuildMultiplier(template, program, position, heaviest)));
  const mostEver = template.id === LONG_RUN_ID ? longRunPeak(program) : RUN_BUILD_PEAK_MINUTES[template.id] ?? Infinity;
  const ownCap = template.id === LONG_RUN_ID ? ownRunCapOn(LONG_RUN_ID, program, position) : Infinity;
  const scaled = Math.min(ownCap, raisedByOwnRun(program, template.id, ordinary, mostEver));
  if (taper) {
    const minutes = Math.max(15, Math.round((scaled * taper) / 5) * 5);
    return { step: { ...step, note: position.weekInPhase === position.phase.weekCount ? 'Laatste week voor de start, kort en fris' : 'Minder volume, zelfde tempo' }, minutes, taper: true };
  }
  const gradual = template.id === LONG_RUN_ID ? gradualLongRunMinutes(template, program, generic, loadWeekInProgram(position), !!position.restSkipped) : undefined;
  const usual = Math.round(scaled);
  const minutes = gradual ? Math.max(usual, Math.min(ownCap, gradual.minutes)) : usual;
  const programPeak = longRunPeak(program);
  const peak = gradual && gradual.minutes >= usual && gradual.minutes >= gradual.cap ? gradual.cap : minutes >= programPeak && template.id === LONG_RUN_ID ? programPeak : undefined;
  return { step, minutes, taper: false, ...(peak ? { peak } : {}), ...(peak && peak !== programPeak ? { usual } : {}) };
}

function repeatNote(step: WeeklyProgressionStep, position: ResolvedProgramPosition): WeeklyProgressionStep {
  return position.repeated ? { ...step, note: step.note ? `${step.note} (herhaalweek)` : 'Herhaalweek' } : step;
}

// The pack is worked out for the whole program at once, so a heavier pack never lands in a week with more climbing.
const PACK_LADDER_TEMPLATES = new Set(['tpl_mountain_hike', 'tpl_hike_day_one', 'tpl_ruck_walk']);

function programPackTargetKg(program: Program): number {
  const kg = program.packTargetKg;
  return kg !== undefined && Number.isFinite(kg) && kg > 0 ? kg : TENT_PACK_KG;
}

function hikeElevation(ladder: WeeklyProgressionStep[], position: ResolvedProgramPosition): number | undefined {
  const own = ladder.filter((s) => s.phaseId === position.phase.id);
  return own.length > 0 ? ownStepFor(own, position).elevationGainM : undefined;
}

function ladderWeeks(program: Program): LadderWeek[] {
  const total = program.phases.reduce((sum, p) => sum + p.weekCount, 0);
  const first = mondayOfWeek(program.startDate);
  const weeks: LadderWeek[] = [];
  // In metres, per hike: a rise is judged against the previous build week.
  let mountain: number | undefined;
  let dayOne: number | undefined;
  const route = trekHikesOf(program);
  for (let i = 0; i < total; i++) {
    const position = resolveProgramWeek(program, addDays(first, i * 7));
    if (!position) break;
    const taper = position.phase.id === PHASE_TAPER;
    // Also when you train through it, because the climbing steps of the fourth week are the light ones.
    const rest = !taper && ((position.weekInPhase - 1) % WAVE_LENGTH) === WAVE_LENGTH - 1;
    const kind = taper ? 'taper' : rest ? 'rest' : 'build';
    const own = route?.get(addDays(first, i * 7));
    const m = own ? own.metres : hikeElevation(MOUNTAIN_HIKE_LADDER, position);
    const d = own ? own.saturday?.metres : hikeElevation(HIKE_DAY_ONE_LADDER, position);
    const hike = kind === 'build' && m !== undefined;
    const elevationRises = hike && ((mountain !== undefined && (m ?? 0) > mountain) || (dayOne !== undefined && d !== undefined && d > dayOne));
    if (kind === 'build') {
      if (m !== undefined) mountain = m;
      if (d !== undefined) dayOne = d;
    }
    weeks.push({ kind, hike, elevationRises });
  }
  return weeks;
}

const ladderCache = new Map<string, number[]>();
const LADDER_CACHE_SIZE = 8;

/** In kg, by week number minus one. */
export function packLadderOf(program: Program): number[] {
  const target = programPackTargetKg(program);
  const key = `${program.startDate}|${program.phases.map((p) => `${p.id}:${p.weekCount}`).join(',')}|${target}|${JSON.stringify([program.trekDay, program.trekDay && program.weekendStep])}`;
  const cached = ladderCache.get(key);
  if (cached) return cached;
  // Built without repeated weeks: `packKgOn` alone shifts a repeated week. With them the shift would count twice,
  // and the cache, whose key leaves them out, would return whichever variant came first. `heldWeekDays` can bring a
  // repeat back for part of a week, so it goes too.
  const ladder = packLadder(ladderWeeks({ ...program, repeatedWeeks: undefined, heldWeekDays: undefined }), target);
  if (ladderCache.size >= LADDER_CACHE_SIZE) ladderCache.delete(ladderCache.keys().next().value!);
  ladderCache.set(key, ladder);
  return ladder;
}

export function packKgOn(program: Program, dateIso: string): number | undefined {
  const position = resolveProgramWeek(program, dateIso);
  return position ? packLadderOf(program)[loadWeekInProgram(position) - 1] : undefined;
}

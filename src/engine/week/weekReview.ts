// The weekly review: on Sunday the week that is ending, on Monday the week that just ended. What you did, how it felt,
// what ASCEND adjusted, what next week asks and at most three pieces of advice. Missed trainings are one line instead
// of a message each. Rest days are never trainings, and weeks before the program are not reviewed.

import { isShortTraining } from '../today/shortTraining';
import { askedClimb } from '../running/ladderHikes';
import type { WeeklyHealthCheck } from '../../models/checkIn';
import { significantPain } from '../body/pain';
import { complaintPart, sameSpot } from '../body/painComplaint';
import { isSoreness } from '../body/injuryKind';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { InjuryNote } from '../../models/injury';
import type { Program } from '../../models/program';
import type { PlanChangeProposal } from '../../models/planChange';
import { addDays, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { INTENSITY } from '../../data/workoutStructure';
import { measureOf } from '../planning/passedLengths';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import { progressionTarget } from '../planning/programProgression';
import { logSport, SPORT_LABEL, type Sport } from '../history/sports';
import { weekNameAt, weekPositionLabel } from './weekLabel';
import { durationLabel } from '../today/sessionBrief';
import type { PlannedById } from '../history/logDay';
import { countDayOf, countsAsTraining as countsAsTrainingShared, leftOutOfCount, weekDoneMinutes, weekExecutionShift, weekLogsOf } from './weekLogs';
import { EASY_RPE_TOP } from '../today/coach';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import { weekKeySession, type KeyFocus } from '../planning/keySession';
import { kgLabel } from '../../utils/kg';
import type { HeartRateSettings } from '../body/heartRateZones';
import type { IntensityCounting } from '../settings/intensitySettings';
import { effortMinutes, type EffortMinutes } from './weekEffort';
import { caughtUpMap } from './catchUp';
import { raceDatesOf } from '../goals/raceWindow';
import { isDraftOpen, isPausedFor } from '../history/sessionStatus';
import { floorLapsed, lapsedByFloor } from './floorWeeks';

export interface WeekReview {
  weekStart: string;
  // For example "Opbouw, week 3 van 17".
  title: string;
  done: number;
  planned: number;
  minutes: number;
  // For example "Hardlopen: 18,4 km, 320 m D+".
  perSport: string[];
  // Template names.
  missed: string[];
  // `skipped` counts as planned and not done, but is not called missed. The old row of a catch-up, what ASCEND took
  // away and what was skipped in a pause are not in that count and so not in this list. `lapsed` is past and not done
  // in a pause (ill, away, no gym, the taper after a race) and does not count. Together with done and missed the sum
  // fits.
  skipped?: string[];
  // Skipped and not counted: in a pause, or taken away by ASCEND. Week calls it "overgeslagen" too, and the review adds
  // that it does not count.
  skippedOff?: string[];
  lapsed?: string[];
  missedTemplateIds: string[];
  // 1 when the week has a key training (`weekKeySession`), otherwise 0.
  keyPlanned: number;
  // 1 when that one is done.
  keyDone: number;
  // The name of that key training.
  keyName?: string;
  // Trainings that felt harder than planned.
  heavier: number;
  // For example "knie 2 keer", from what you ticked after a training.
  pain: string[];
  // All pain above is already a complaint on Lichaam, so the review says that instead of asking you to report it.
  // Absent or false: some pain is not known there yet, or the complaints were not passed in.
  painKnown?: boolean;
  lighter: number;
  avgRpe?: number;
  // Easy and hard minutes, instead of an average effort.
  effort: EffortMinutes;
  // The week is still running, so it is "je week tot nu" and what is left for today is not missed.
  running: boolean;
  // How many trainings are still open today, only while the week is running.
  todayLeft: number;
  // The key training that was missed and is still open.
  keyMissedName?: string;
  // The sentence from your weekly body check.
  checkAdvice?: string;
  // `label` is the name of the week from `weekNameAt`. `rest` means a rest week in the program that you do not train
  // through.
  next?: { title: string; note?: string; minutes: number; key?: string; label?: string; rest?: boolean };
  // The name of this week, as with `next`.
  label?: string;
  // Loose logs of this week, that belong to no planned training of this week or another.
  extraLogged?: number;
  // Done in another week than planned. A training counts in the week of doing: in done, in the total and in the
  // minutes. `doneElsewhere` were planned in this week and count there, `fromElsewhere` belong to another week and
  // count here. The day is the one of the minutes (`logDay`).
  doneElsewhere?: ElsewhereWeek;
  fromElsewhere?: ElsewhereWeek;
  // The count of the planned week, without moving to the day of doing: done is every training of this week with a log,
  // whenever it was. A judgement about the planned week (repeating the week, the check for an extra run, the course
  // over the last weeks) reads this and never `done` and `planned`.
  plannedWeek: { done: number; planned: number };
  // The week is running and has a program, so Week shows the row Week opnieuw plannen and the line Gemist refers to it.
  replan?: boolean;
  advice: string[];
  weeklyCheck?: WeeklyHealthCheck;
}

/** How many, and which week: the one before, the one after, or further away. */
export interface ElsewhereWeek { count: number; when: 'earlier' | 'later' | 'other' }

// One direction when all days agree, otherwise 'other'.
function elsewhereOf(days: readonly string[], weekStart: string): ElsewhereWeek | undefined {
  if (days.length === 0) return undefined;
  const whenOf = (d: string): ElsewhereWeek['when'] => {
    const monday = mondayOfWeek(d);
    if (monday === addDays(weekStart, -7)) return 'earlier';
    if (monday === addDays(weekStart, 7)) return 'later';
    return 'other';
  };
  const whens = new Set(days.map(whenOf));
  return { count: days.length, when: whens.size === 1 ? [...whens][0] : 'other' };
}

interface ReviewInputs {
  // For display: an imported log that runs past midnight counts on the day of its planned training (`logDay`), as in
  // Week.
  plannedById?: PlannedById;
  weekStart: string;
  plannedSessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  program: Program | null | undefined;
  planChangeLog: PlanChangeProposal[];
  asOf: string;
  illnessEpisodes?: IllnessEpisode[];
  // Holidays and treks you reported, and without a gym what needs the gym (`isAwayFor`). What stayed open there does
  // not count as missed.
  leavePeriods?: LeavePeriod[];
  // The planned session with an unfinished draft in Forge (`openDraftId`): still running, so neither missed nor done.
  openDraft?: string;
  weeklyChecks?: WeeklyHealthCheck[];
  heartRate?: HeartRateSettings;
  // The setting to count intensity. With "plan" the heart rate does not count.
  intensityCounting?: IntensityCounting;
  // What the key training is (`keyFocusOf`), the same as on Ascend and for catching up. Without it, the long run or the
  // mountain hike.
  keyFocus?: KeyFocus;
  // The complaints on Lichaam, so the review does not ask you to report pain that is already there.
  injuries?: InjuryNote[];
}

function weekTitle(program: Program | null | undefined, weekStart: string): string {
  const position = program ? resolveProgramWeek(program, weekStart) : null;
  return position ? weekPositionLabel(position) : 'Deze week';
}

// The top of the planned effort: "RPE 3-4" becomes 4.
function plannedRpeTop(template: SessionTemplate, date: string, program: Program | null | undefined): number | undefined {
  const plan = buildWorkoutPlan(template, date, program);
  const levels = plan?.timeline.filter((s) => s.kind !== 'strength' && !s.noTarget).map((s) => s.intensity) ?? [];
  if (levels.length === 0) return undefined;
  const m = INTENSITY[Math.max(...levels) as 1 | 2 | 3 | 4].rpe.match(/(\d+)(?:-(\d+))?/);
  return m ? Number(m[2] ?? m[1]) : undefined;
}

// The number of short trainings as a word, for "twee korter dan gepland".
const SHORT_COUNT_WORD = ['nul', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien'];

export function buildWeekReview(inputs: ReviewInputs): WeekReview | null {
  const { weekStart, plannedSessions, logs, templates, program, planChangeLog, asOf, illnessEpisodes, weeklyChecks, keyFocus } = inputs;
  const weeklyCheck = weeklyChecks?.find((c) => c.weekStart === weekStart);
  if (program && weekStart < mondayOfWeek(program.startDate)) return null;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const weekEnd = addDays(weekStart, 6);
  const isRest = (s: PlannedSession) => byId.get(s.templateId)?.type === 'recovery';
  const loggedIds = new Set(logs.map((l) => l.plannedSessionId));

  // A training you skipped, or let go after missing it, counts as planned and not done, or it would say "4 van 4" while
  // two were skipped. Not counted: what ASCEND took out while rearranging the plan, days you were ill, days before the
  // program started, and a training of the taper that was not done after the race.
  const leftOut = leftOutOfCount(plannedSessions, planChangeLog, illnessEpisodes, asOf, program?.startDate, { periods: inputs.leavePeriods, templates: byId, loggedIds, races: raceDatesOf(plannedSessions, byId), openDraft: inputs.openDraft });
  const countsAsTraining = (s: PlannedSession) => countsAsTrainingShared(s, byId.get(s.templateId), leftOut);
  // The old row of a missed training that you moved to later does not count, because the new row does.
  const movedOn = caughtUpMap(plannedSessions);
  const trainings = plannedSessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= weekEnd && countsAsTraining(s) && !(s.status === 'skipped' && movedOn.has(s.id)));
  // By the day it was done, with or without a plan: the same logs and minutes as above Week.
  const weekLogs = weekLogsOf(logs, byId, weekStart, inputs.plannedById);
  // A done training counts on the day of doing: `shift.out` leaves the count of this week and `shift.in` enters it.
  // Missed, the key training and the advice stay with the planned week, because they are about what was planned.
  const shift = weekExecutionShift(plannedSessions, logs, weekStart, (s) => countsAsTraining(s) && !(s.status === 'skipped' && movedOn.has(s.id)), inputs.plannedById);
  const inIds = new Set(shift.in.map((s) => s.id));
  const doneOwn = trainings.filter((s) => loggedIds.has(s.id)).length;
  const done = doneOwn - shift.out.length + shift.in.length;
  const plannedCount = trainings.length - shift.out.length + shift.in.length;
  // What you did outside a planned training counts in the minutes and not as done. The sheet names it, so "0 gedaan ·
  // 56 min" is no contradiction. A training of another week is not loose: it is in `fromElsewhere`.
  const trainingIds = new Set(trainings.map((s) => s.id));
  const dayOfCount = countDayOf(logs, inputs.plannedById);
  const extraLogged = weekLogs.filter((l) => !l.plannedSessionId || (!trainingIds.has(l.plannedSessionId) && !inIds.has(l.plannedSessionId))).length;
  // Missed means past, without a log and not skipped, the same everywhere. What a pause or a draft takes out of the
  // count is already not in `trainings`.
  const missedSessions = trainings.filter((s) => !loggedIds.has(s.id) && s.status !== 'skipped' && s.scheduledDate < asOf).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const minutes = weekDoneMinutes(logs, byId, weekStart, inputs.plannedById);
  const nameOf = (s: PlannedSession) => byId.get(s.templateId)?.name ?? 'een training';
  const byDay = (a: PlannedSession, b: PlannedSession) => a.scheduledDate.localeCompare(b.scheduledDate);
  // Skipped and counted: the rest of the total besides done, missed and what still comes.
  const skippedSessions = trainings.filter((s) => s.status === 'skipped' && !loggedIds.has(s.id)).sort(byDay);
  // Skipped and not counted: the other skipped rows that Week shows. Week hides the old row of a catch-up.
  const trainingIdSet = new Set(trainings.map((s) => s.id));
  const skippedOffSessions = plannedSessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= weekEnd && s.status === 'skipped'
    && !isRest(s) && !loggedIds.has(s.id) && s.leave?.role !== 'dropped' && !movedOn.has(s.id) && !trainingIdSet.has(s.id)
    && (!program || s.scheduledDate >= program.startDate)).sort(byDay);
  // What lapsed in a week with only what matters most is called Vervallen, as in Week.
  const inThisWeek = (s: PlannedSession) => mondayOfWeek(s.scheduledDate) === weekStart;
  const lapsedByChoice = new Set(lapsedByFloor(planChangeLog, plannedSessions).filter(inThisWeek).map((s) => s.id));
  const floorWeek = floorLapsed(planChangeLog, plannedSessions).some(inThisWeek);
  // The rows that Week calls "vervallen". What a period dropped is not in Week, a rest day is no training, and nothing
  // counts before the start of the program.
  const races = raceDatesOf(plannedSessions, byId);
  const pause = { leave: inputs.leavePeriods, templates: byId, illness: illnessEpisodes, races, openDraft: inputs.openDraft };
  const lapsedSessions = plannedSessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= weekEnd && s.scheduledDate < asOf
    && !isRest(s) && !loggedIds.has(s.id) && s.status !== 'skipped' && s.leave?.role !== 'dropped'
    && (!program || s.scheduledDate >= program.startDate)
    // The same order as Week: an open draft is still running, also in a pause.
    && !isDraftOpen(s, inputs.openDraft, asOf) && isPausedFor(s, pause, asOf)).sort(byDay);

  // Per sport the kilometres and climbing, from what was logged.
  const sportTotals = new Map<Sport, { km: number; dplus: number }>();
  for (const l of weekLogs) {
    const sport = logSport(l);
    if (!sport) continue;
    const data = l.outdoorData ?? l.cardioData;
    const t = sportTotals.get(sport) ?? { km: 0, dplus: 0 };
    t.km += data?.distanceKm ?? 0;
    t.dplus += data?.elevationGainM ?? 0;
    sportTotals.set(sport, t);
  }
  const perSport = [...sportTotals.entries()]
    .filter(([, t]) => t.km > 0 || t.dplus > 0)
    .map(([sport, t]) => `${SPORT_LABEL[sport]}: ${[t.km > 0 ? `${formatNumberNL(t.km, 1)} km` : '', t.dplus > 0 ? `${formatNumberNL(t.dplus, 0)} m D+` : ''].filter(Boolean).join(', ')}`);

  // How it felt against the plan.
  let heavier = 0;
  let lighter = 0;
  const rpes: number[] = [];
  for (const l of weekLogs) {
    if (l.rpe === undefined) continue;
    rpes.push(l.rpe);
    const t = byId.get(l.templateId);
    const top = t ? plannedRpeTop(t, l.completedDate, program) : undefined;
    if (top !== undefined && l.rpe >= top + 2) heavier++;
    else if (top !== undefined && top > EASY_RPE_TOP && l.rpe <= top - 3) lighter++;
    else if (l.subjectiveFeel === 'worse') heavier++;
  }
  const painCount = new Map<string, number>();
  for (const l of weekLogs) for (const { area: a } of significantPain(l)) painCount.set(a, (painCount.get(a) ?? 0) + 1);
  const pain = [...painCount.entries()].sort((a, b) => b[1] - a[1]).map(([a, n]) => `${a.toLowerCase()}${n > 1 ? ` ${n} keer` : ''}`);
  const painKnown = inputs.injuries
    ? painCount.size > 0 && [...painCount.keys()].every((a) => inputs.injuries!.some((n) => !isSoreness(n) && n.date <= weekEnd && (!n.resolvedDate || n.resolvedDate > weekEnd) && sameSpot(n, complaintPart(a), undefined)))
    : undefined;
  const avgRpe = rpes.length > 0 ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10 : undefined;

  const nextStart = addDays(weekStart, 7);
  const nextSessions = plannedSessions.filter((s) => s.scheduledDate >= nextStart && s.scheduledDate <= addDays(nextStart, 6) && !isRest(s) && s.status !== 'skipped');
  let next: WeekReview['next'];
  if (nextSessions.length > 0) {
    const nextMinutes = nextSessions.reduce((n, s) => {
      const t = byId.get(s.templateId);
      return t ? n + resolveEffectiveFullDuration(t, s.scheduledDate, program) : n;
    }, 0);
    const key = weekKeySession(nextSessions, byId, keyFocus, program);
    const keyT = key ? byId.get(key.templateId) : undefined;
    const keyStep = keyT && key ? progressionTarget(keyT, program, key.scheduledDate)?.step : undefined;
    const keyMinutes = keyT && key ? resolveEffectiveFullDuration(keyT, key.scheduledDate, program) : 0;
    const keyClimb = keyT && askedClimb(keyT.id, keyStep?.elevationGainM, keyMinutes);
    const note = nextSessions.map((s) => byId.get(s.templateId)).map((t) => (t && progressionTarget(t, program, nextStart)?.step.note?.split(/, | \(/)[0])).find(Boolean);
    next = {
      title: weekTitle(program, nextStart),
      label: weekNameAt(program, nextStart),
      rest: weekNameAt(program, nextStart) === 'Rustweek',
      note,
      minutes: nextMinutes,
      key: keyT && key
        ? `${keyT.name}: ${durationLabel(keyMinutes)}${keyClimb ? `, ${formatNumberNL(keyClimb, 0)} m omhoog` : ''}${keyStep?.backpackKg ? `, ${kgLabel(keyStep.backpackKg)} rugzak` : ''}`
        : undefined,
    };
  }

  const running = asOf <= weekEnd && asOf >= weekStart;
  const todayLeft = running ? trainings.filter((s) => s.scheduledDate === asOf && s.status !== 'skipped' && !loggedIds.has(s.id)).length : 0;
  // One key session per week, done or not. The counts below, the coach line and repeating the week all read this one.
  const weekKey = weekKeySession(trainings, byId, keyFocus, program);
  const keyMissedSession = weekKey && weekKey.status !== 'skipped' && missedSessions.some((m) => m.id === weekKey.id) ? weekKey : undefined;
  const effort = effortMinutes(weekLogs, byId, inputs.heartRate, inputs.intensityCounting);

  // At most three lines, the most important first.
  const advice: string[] = [];
  const missedNames = missedSessions.map((s) => byId.get(s.templateId)?.name ?? 'een training');
  if (missedSessions.length === 0 && trainings.length > 0 && doneOwn === trainings.length) {
    // A short training counts as done, but the week is then not "alles wat gepland stond".
    const trainingIds = new Set(trainings.map((s) => s.id));
    const short = weekLogs.filter((l) => {
      const t = byId.get(l.templateId);
      return !!l.plannedSessionId && trainingIds.has(l.plannedSessionId) && !!t && isShortTraining(l, t, program, measureOf(trainings.find((s) => s.id === l.plannedSessionId)));
    }).length;
    advice.push(short === 0
      ? 'Alles gedaan wat gepland stond. Zo bouw je op.'
      : `Elke training gedaan, ${SHORT_COUNT_WORD[short] ?? short} korter dan gepland. Dat telt ook.`);
  } else if (missedSessions.length > 0) {
    // Only a key session that is still open can be caught up. A skipped one was already let go.
    const keyMissed = keyMissedSession;
    advice.push(
      // No names here, because they already stand under Gemist in the review.
      `${missedNames.length === 1 ? 'Eén training' : `${missedNames.length} trainingen`} gemist. ` +
      (keyMissed
        ? `De ${byId.get(keyMissed.templateId)?.name.toLowerCase()} is de belangrijkste van de week. Die komt na Akkoord op een vrije dag, als dat past. De rest laat je los.`
        : 'Laat los wat je miste. Dubbel doen helpt niet. Volgende week volgt het plan.'),
    );
  }
  // The same training missing two weeks in a row is a pattern and not bad luck.
  const prevStart = addDays(weekStart, -7);
  const prevMissed = new Set(plannedSessions
    .filter((s) => s.scheduledDate >= prevStart && s.scheduledDate < weekStart && countsAsTraining(s) && !loggedIds.has(s.id) && (!program || s.scheduledDate >= mondayOfWeek(program.startDate)))
    .map((s) => s.templateId));
  const repeated = [...new Set(missedSessions.map((s) => s.templateId))].find((id) => prevMissed.has(id));
  if (repeated) {
    advice.push(`${byId.get(repeated)?.name} viel twee weken op rij weg. Past een andere dag beter? Verplaats hem in Week, dan houdt je planning er rekening mee.`);
  }
  if ([...painCount.values()].some((n) => n >= 2) && advice.length < 3) {
    advice.push(painKnown
      ? 'Dezelfde plek deed deze week meer dan eens pijn. Het staat bij Lichaam, daar houdt je planning er rekening mee. Bouw volgende week niet verder op.'
      : 'Dezelfde plek deed deze week meer dan eens pijn. Meld het bij Lichaam, dan houdt je planning er rekening mee, en bouw volgende week niet verder op.');
  }
  // What the answer to the weekly body check means for next week.
  if (weeklyCheck && weeklyCheck.trouble !== 'geen') {
    const where = weeklyCheck.area ? ` aan je ${weeklyCheck.area.toLowerCase()}` : '';
    if (weeklyCheck.trouble === 'niet_kunnen' || weeklyCheck.severity === 'ernstig') {
      advice.unshift(`Je kon door klachten${where} niet trainen. Bouw volgende week niet verder op, meld het bij Lichaam en laat het bekijken als het niet binnen 2 tot 3 weken beter wordt.`);
    } else if (weeklyCheck.trouble === 'minder') {
      advice.unshift(`Klachten${where} hielden je deze week af en toe af. Volgende week blijft de omvang op die plek gelijk, zonder extra opbouw.`);
    } else if (weeklyCheck.severity === 'matig') {
      // You could train, but the pain does hinder you.
      advice.unshift(`Je meldde matige pijn${where}. Volgende week blijft de omvang op die plek gelijk, zonder extra opbouw.`);
    } else {
      advice.push(`Een lichte klacht${where}, zonder dat je minder kon trainen. Let erop; zakt hij niet, meld het dan weer volgende week.`);
    }
  }
  const checkAdvice = weeklyCheck && weeklyCheck.trouble !== 'geen' ? advice.find((a) => /klacht|pijn/i.test(a)) : undefined;
  if (heavier >= 2) {
    advice.push('Twee of meer trainingen voelden zwaarder dan gepland. Voelt het volgende week weer zo? Kies de korte versie of houd de minuten gelijk. Slaap en eten kunnen helpen.');
  } else if (lighter >= 2 && advice.length < 3) {
    advice.push('Een paar trainingen voelden lichter dan gepland. Dat kan een teken zijn dat je sterker wordt. De opbouw gaat rustig verder.');
  }
  // The rest week comes from the program and not from a word in a note.
  if (next?.rest && advice.length < 3) {
    advice.push('Volgende week is een rustweek. Korter en rustiger is precies goed: dan komt de opbouw binnen.');
  }

  return {
    weekStart,
    title: weekTitle(program, weekStart),
    label: weekNameAt(program, weekStart),
    extraLogged,
    doneElsewhere: elsewhereOf(shift.out.map(dayOfCount), weekStart),
    fromElsewhere: elsewhereOf(shift.in.map((s) => s.scheduledDate), weekStart),
    done,
    planned: plannedCount,
    plannedWeek: { done: doneOwn, planned: trainings.length },
    minutes,
    perSport,
    missed: missedNames,
    skipped: skippedSessions.map(nameOf),
    skippedOff: skippedOffSessions.filter((s) => !lapsedByChoice.has(s.id)).map(nameOf),
    lapsed: [...lapsedSessions, ...skippedOffSessions.filter((s) => lapsedByChoice.has(s.id))].sort(byDay).map(nameOf),
    // In a week with only what matters most that road would undo the user's own choice.
    replan: running && !!program && !floorWeek,
    missedTemplateIds: missedSessions.map((s) => s.templateId),
    keyPlanned: weekKey ? 1 : 0,
    keyDone: weekKey && loggedIds.has(weekKey.id) ? 1 : 0,
    keyName: weekKey ? byId.get(weekKey.templateId)?.name : undefined,
    heavier,
    pain,
    ...(painKnown === undefined ? {} : { painKnown }),
    lighter,
    avgRpe,
    effort,
    running,
    todayLeft,
    keyMissedName: keyMissedSession ? byId.get(keyMissedSession.templateId)?.name : undefined,
    checkAdvice,
    next,
    advice: advice.slice(0, 3),
    weeklyCheck,
  };
}

/**
 * Which week the review on Vandaag is about: on Sunday this week, on Monday the week that just ended, and otherwise
 * none.
 */
export function reviewWeekFor(today: string, isoWeekday: number): string | undefined {
  if (isoWeekday === 7) return mondayOfWeek(today);
  if (isoWeekday === 1) return addDays(mondayOfWeek(today), -7);
  return undefined;
}

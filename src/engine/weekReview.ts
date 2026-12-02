// ASCEND — the weekly review ("weekterugblik").
//
// On Sunday the week that is ending, on Monday the week that just ended:
// what you did, how it felt, what ASCEND adjusted, what next week asks,
// and at most three pieces of coach advice. Missed trainings are bundled
// into one line here instead of one message each.
//
// Rest days are never trainings (no counting, never missed). Weeks before
// week 1 are not reviewed. Pure: no React, no IndexedDB.

import { isShortTraining } from './shortTraining';
import type { WeeklyHealthCheck } from '../models/checkIn';
import { significantPain } from './pain';
import { complaintPart, sameSpot } from './painComplaint';
import { isSoreness } from './injuryKind';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { InjuryNote } from '../models/injury';
import type { Program } from '../models/program';
import type { PlanChangeProposal } from '../models/planChange';
import { addDays, mondayOfWeek, resolveProgramWeek } from '../utils/dates';
import { formatNumberNL } from '../utils/number';
import { buildWorkoutPlan } from './workoutPlan';
import { INTENSITY } from '../data/workoutStructure';
import { resolveEffectiveFullDuration } from './substitutions';
import { progressionTarget } from './programLayout';
import { logSport, SPORT_LABEL, type Sport } from './sports';
import { weekNameAt, weekPositionLabel } from './weekLabel';
import { durationLabel } from './sessionBrief';
import type { PlannedById } from './logDay';
import { countDayOf, countsAsTraining as countsAsTrainingShared, leftOutOfCount, weekDoneMinutes, weekExecutionShift, weekLogsOf } from './weekLogs';
import { EASY_RPE_TOP } from './coach';
import type { IllnessEpisode } from '../models/illness';
import type { LeavePeriod } from '../models/leave';
import { weekKeySession, type KeyFocus } from './keySession';
import { kgLabel } from '../utils/kg';
import type { HeartRateSettings } from './heartRateZones';
import type { IntensityCounting } from './intensitySettings';
import { effortMinutes, type EffortMinutes } from './weekEffort';
import { caughtUpMap } from './catchUp';
import { raceDatesOf } from './raceWindow';
import { isDraftOpen, isPausedFor } from './sessionStatus';

export interface WeekReview {
  weekStart: string;
  title: string; // "Week 3 van 17, basisfase"
  done: number;
  planned: number;
  minutes: number;
  perSport: string[]; // "Hardlopen: 18,4 km, 320 m D+"
  missed: string[]; // template names
  // Overgeslagen: telt mee als gepland en niet gedaan, maar heet niet gemist: de overgeslagen rijen in Week die
  // meetellen. De oude rij van een inhaal, wat ASCEND zelf weghaalde en wat in een pauze overgeslagen is tellen niet in
  // "van n" en staan hier dus ook niet. Vervallen: voorbij en niet gedaan in een pauze (ziek, weg, zonder sportschool wat de
  // sportschool nodig heeft, de afbouw na een race), telt niet mee. Samen met gedaan en gemist sluit zo de som
  // (Pathfinder, 15 november, I-40).
  skipped?: string[];
  // Overgeslagen en niet meegeteld: in een pauze, of door ASCEND weggehaald. Week zegt ook daar "overgeslagen"; de
  // terugblik zegt erbij dat hij niet meetelt.
  skippedOff?: string[];
  lapsed?: string[];
  missedTemplateIds: string[];
  keyPlanned: number; // 1 als de week een sleuteltraining heeft (engine/keySession.ts#weekKeySession), anders 0
  keyDone: number; // 1 als die gedaan is
  keyName?: string; // de naam van die sleuteltraining
  heavier: number; // trainings that felt harder than planned
  pain: string[]; // "knie 2 keer", from what you ticked after a training
  // Alle pijn hierboven staat al als klacht op Lichaam (I-251): dan zegt de terugblik dat, en vraagt hij niet om melden.
  // Ontbreekt of false: er is pijn die Lichaam nog niet kent, of de klachten waren niet bekend.
  painKnown?: boolean;
  lighter: number;
  avgRpe?: number;
  // Minuten rustig en hard (engine/weekEffort.ts), in plaats van een gemiddelde zwaarte.
  effort: EffortMinutes;
  // De week loopt nog (asOf valt erin): dan is het "je week tot nu" en is wat vandaag nog staat niet gemist.
  running: boolean;
  // Hoeveel trainingen er vandaag nog open staan, alleen als de week nog loopt.
  todayLeft: number;
  keyMissedName?: string; // de sleuteltraining die gemist is en nog open staat
  checkAdvice?: string; // de zin uit je wekelijkse lijfvraag
  // `label`: de naam van de week ("Opbouw, week 4 van 18", "Rustweek", de golf), uit engine/weekLabel.ts#weekNameAt;
  // `rest`: volgens het programma een rustweek die je niet doortraint.
  next?: { title: string; note?: string; minutes: number; key?: string; label?: string; rest?: boolean };
  label?: string; // de naam van deze week, zoals bij next
  extraLogged?: number; // losse logs van deze week: niet bij een geplande training van deze week, en ook niet van een andere week
  // Gedaan in een andere week dan gepland (I-58, docs/beslissingen/2026-11-23-telt-op-dag-van-uitvoeren.md): een
  // training telt in gedaan, "van n" en de minuten in de week van uitvoeren. `doneElsewhere`: trainingen die in deze week
  // gepland stonden en in een andere week gedaan zijn (ze tellen daar); `fromElsewhere`: trainingen van een andere week
  // die deze week gedaan zijn (ze tellen hier). De dag is dezelfde als die van de minuten (engine/logDay.ts).
  doneElsewhere?: ElsewhereWeek;
  fromElsewhere?: ElsewhereWeek;
  // De telling van de geplande week, zonder de verschuiving naar de dag van uitvoeren: gedaan is elke training van
  // deze week met een log, waar en wanneer ook. Een oordeel over de geplande week (Herhaal de week, de toets voor een
  // extra loop, de koers over de laatste weken) leest deze, nooit `done` en `planned`
  // (docs/beslissingen/2026-11-23-telt-op-dag-van-uitvoeren.md).
  plannedWeek: { done: number; planned: number };
  // De week loopt en heeft een programma: dan staat in Week de rij Week opnieuw plannen (pages/Week.tsx, replanOn:
  // programma, minstens één training, de week nog niet voorbij), en verwijst de regel Gemist ernaar
  // (docs/beslissingen/2026-11-15-gemist-en-opnieuw-plannen.md). Gemist bestaat alleen met trainingen, dus de eis van
  // minstens één training valt hier vanzelf weg; een toekomstige week loopt niet en heeft niets gemist.
  replan?: boolean;
  advice: string[];
  weeklyCheck?: WeeklyHealthCheck;
}

// Hoeveel, en welke week: de week ervoor, de week erna, of verder weg.
export interface ElsewhereWeek { count: number; when: 'earlier' | 'later' | 'other' }

// De richting van een dag ten opzichte van een week; samen één richting, anders 'other'.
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
  // Voor de weergave: een MacroFactor-log over middernacht telt op de dag van zijn geplande training (engine/logDay.ts), zoals in Week.
  plannedById?: PlannedById;
  weekStart: string;
  plannedSessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  program: Program | null | undefined;
  planChangeLog: PlanChangeProposal[];
  asOf: string;
  illnessEpisodes?: IllnessEpisode[];
  // Vakanties en tochten die je zelf meldde, en zonder sportschool wat de sportschool nodig heeft (engine/leave.ts#isAwayFor):
  // wat daar open bleef, telt niet als gemist.
  leavePeriods?: LeavePeriod[];
  // De geplande sessie waar nog een concept van in Forge ligt (engine/sessionStatus.ts#openDraftId): loopt nog, niet
  // gemist en niet gedaan.
  openDraft?: string;
  weeklyChecks?: WeeklyHealthCheck[];
  heartRate?: HeartRateSettings;
  // Instelling "Intensiteit tellen" (engine/intensitySettings.ts): bij "plan" telt de hartslag niet.
  intensityCounting?: IntensityCounting;
  // Wat de sleuteltraining is (engine/keySession.ts#keyFocusOf), dezelfde als op Ascend en bij het inhalen.
  // Zonder: de lange duurloop of de bergtocht.
  keyFocus?: KeyFocus;
  // De klachten op Lichaam: pijn uit een log die daar al staat, vraagt de terugblik niet nog eens te melden (I-251).
  injuries?: InjuryNote[];
}

// The key sessions are those of engine/keySession.ts, for the goal on top of Ascend or the direction.

function weekTitle(program: Program | null | undefined, weekStart: string): string {
  const position = program ? resolveProgramWeek(program, weekStart) : null;
  return position ? weekPositionLabel(position) : 'Deze week';
}

// "RPE 3-4" -> 4: the top of the planned effort.
function plannedRpeTop(template: SessionTemplate, date: string, program: Program | null | undefined): number | undefined {
  const plan = buildWorkoutPlan(template, date, program);
  const levels = plan?.timeline.filter((s) => s.kind !== 'strength' && !s.noTarget).map((s) => s.intensity) ?? [];
  if (levels.length === 0) return undefined;
  const m = INTENSITY[Math.max(...levels) as 1 | 2 | 3 | 4].rpe.match(/(\d+)(?:-(\d+))?/);
  return m ? Number(m[2] ?? m[1]) : undefined;
}

// Het aantal korte trainingen als woord: "twee korter dan gepland".
const SHORT_COUNT_WORD = ['nul', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien'];

export function buildWeekReview(inputs: ReviewInputs): WeekReview | null {
  const { weekStart, plannedSessions, logs, templates, program, planChangeLog, asOf, illnessEpisodes, weeklyChecks, keyFocus } = inputs;
  const weeklyCheck = weeklyChecks?.find((c) => c.weekStart === weekStart);
  if (program && weekStart < mondayOfWeek(program.startDate)) return null;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const weekEnd = addDays(weekStart, 6);
  const isRest = (s: PlannedSession) => byId.get(s.templateId)?.type === 'recovery';
  const loggedIds = new Set(logs.map((l) => l.plannedSessionId));

  // A training you skipped (or let go after missing it) still counts as
  // planned and not done (production feedback: "4 van 4, alles gedaan"
  // while two trainings were skipped). Not counted: sessions ASCEND itself
  // took out while rearranging the plan (a new strength block, the weekly
  // planning), days you were ill and days before the program started.
  // Een training uit de afbouw die na de race niet gedaan is, telt niet als gemist (engine/raceWindow.ts).
  const leftOut = leftOutOfCount(plannedSessions, planChangeLog, illnessEpisodes, asOf, program?.startDate, { periods: inputs.leavePeriods, templates: byId, loggedIds, races: raceDatesOf(plannedSessions, byId), openDraft: inputs.openDraft });
  const countsAsTraining = (s: PlannedSession) => countsAsTrainingShared(s, byId.get(s.templateId), leftOut);
  // De oude rij van een gemiste training die je naar later zette telt niet: de nieuwe rij telt
  // (docs/beslissingen/2026-11-05-inhalen-heet-verplaatsen.md).
  const movedOn = caughtUpMap(plannedSessions);
  const trainings = plannedSessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= weekEnd && countsAsTraining(s) && !(s.status === 'skipped' && movedOn.has(s.id)));
  // What was done that week, by the day it was done, with or without a plan: the same
  // logs and the same minutes as the top of Week (engine/weekLogs.ts).
  const weekLogs = weekLogsOf(logs, byId, weekStart, inputs.plannedById);
  // Een gedane training telt op de dag van uitvoeren (I-58, docs/beslissingen/2026-11-23-telt-op-dag-van-uitvoeren.md):
  // in "x van n" gaat een training van deze week die in een andere week gedaan is eruit (`shift.out`), en een training
  // van een andere week die deze week gedaan is erin (`shift.in`). De dag is die van de minuten (weekLogsOf). Gemist,
  // de sleuteltraining en het advies blijven bij de geplande week: daar ging het om wat er gepland stond.
  const shift = weekExecutionShift(plannedSessions, logs, weekStart, (s) => countsAsTraining(s) && !(s.status === 'skipped' && movedOn.has(s.id)), inputs.plannedById);
  const inIds = new Set(shift.in.map((s) => s.id));
  const doneOwn = trainings.filter((s) => loggedIds.has(s.id)).length;
  const done = doneOwn - shift.out.length + shift.in.length;
  const plannedCount = trainings.length - shift.out.length + shift.in.length;
  // Wat je deze week deed buiten een geplande training om (een losse training, iets op een rustdag): telt mee in de
  // minuten, niet in "gedaan". Het blad zegt het dan apart, zodat "0 gedaan · 56 min" geen tegenspraak is. Een training
  // van een andere week die je deze week deed, is geen losse training: die staat in `fromElsewhere`.
  const trainingIds = new Set(trainings.map((s) => s.id));
  const dayOfCount = countDayOf(logs, inputs.plannedById);
  const extraLogged = weekLogs.filter((l) => !l.plannedSessionId || (!trainingIds.has(l.plannedSessionId) && !inIds.has(l.plannedSessionId))).length;
  // Gemist is overal dezelfde afleiding (engine/sessionStatus.ts#isMissedSession): voorbij, zonder log en niet
  // overgeslagen. Een overgeslagen training telt wel als gepland en niet gedaan ("2 van 5"), maar heet niet gemist:
  // Week toont hem als overgeslagen, en de kaart in Week telt hem ook niet
  // (docs/beslissingen/2026-11-15-week-telling-zonder-sportschool.md). Wat een pauze of een concept uit de telling
  // haalt, zit al niet in `trainings`.
  const missedSessions = trainings.filter((s) => !loggedIds.has(s.id) && s.status !== 'skipped' && s.scheduledDate < asOf).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const minutes = weekDoneMinutes(logs, byId, weekStart, inputs.plannedById);
  const nameOf = (s: PlannedSession) => byId.get(s.templateId)?.name ?? 'een training';
  const byDay = (a: PlannedSession, b: PlannedSession) => a.scheduledDate.localeCompare(b.scheduledDate);
  // Overgeslagen en meegeteld: de rest van "van n" naast gedaan, gemist en wat nog komt.
  const skippedSessions = trainings.filter((s) => s.status === 'skipped' && !loggedIds.has(s.id)).sort(byDay);
  // Overgeslagen en niet meegeteld: de andere overgeslagen rijen die Week toont. De oude rij van een inhaal verbergt Week.
  const trainingIdSet = new Set(trainings.map((s) => s.id));
  const skippedOffSessions = plannedSessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= weekEnd && s.status === 'skipped'
    && !isRest(s) && !loggedIds.has(s.id) && s.leave?.role !== 'dropped' && !movedOn.has(s.id) && !trainingIdSet.has(s.id)
    && (!program || s.scheduledDate >= program.startDate)).sort(byDay);
  // Vervallen: de rijen die Week "vervallen" noemt (engine/sessionStatus.ts, 'away'). Wat een periode liet vallen staat
  // niet in Week (de band zegt het), een rustdag is geen training, en voor de start van het programma telt niets.
  const races = raceDatesOf(plannedSessions, byId);
  const pause = { leave: inputs.leavePeriods, templates: byId, illness: illnessEpisodes, races, openDraft: inputs.openDraft };
  const lapsedSessions = plannedSessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= weekEnd && s.scheduledDate < asOf
    && !isRest(s) && !loggedIds.has(s.id) && s.status !== 'skipped' && s.leave?.role !== 'dropped'
    && (!program || s.scheduledDate >= program.startDate)
    // Dezelfde volgorde als Week: een open concept loopt nog, ook in een pauze (Warden, 15 november).
    && !isDraftOpen(s, inputs.openDraft, asOf) && isPausedFor(s, pause, asOf)).sort(byDay);

  // Per sport: kilometers and climbing, from what was logged.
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

  // Next week: phase, what it asks, the key session.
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
    const note = nextSessions.map((s) => byId.get(s.templateId)).map((t) => (t && progressionTarget(t, program, nextStart)?.step.note?.split(/, | \(/)[0])).find(Boolean);
    next = {
      title: weekTitle(program, nextStart),
      label: weekNameAt(program, nextStart),
      rest: weekNameAt(program, nextStart) === 'Rustweek',
      note,
      minutes: nextMinutes,
      key: keyT && key
        ? `${keyT.name}: ${durationLabel(resolveEffectiveFullDuration(keyT, key.scheduledDate, program))}${keyStep?.elevationGainM ? `, ${formatNumberNL(keyStep.elevationGainM, 0)} m omhoog` : ''}${keyStep?.backpackKg ? `, ${kgLabel(keyStep.backpackKg)} rugzak` : ''}`
        : undefined,
    };
  }

  const running = asOf <= weekEnd && asOf >= weekStart;
  const todayLeft = running ? trainings.filter((s) => s.scheduledDate === asOf && s.status !== 'skipped' && !loggedIds.has(s.id)).length : 0;
  // One key session per week (engine/keySession.ts#weekKeySession), done or not: the counts below,
  // the coach line "sleuteltraining 3 van 4" and Herhaal de week all read this one.
  const weekKey = weekKeySession(trainings, byId, keyFocus, program);
  const keyMissedSession = weekKey && weekKey.status !== 'skipped' && missedSessions.some((m) => m.id === weekKey.id) ? weekKey : undefined;
  const effort = effortMinutes(weekLogs, byId, inputs.heartRate, inputs.intensityCounting);

  // The coach: at most three lines, the most important first.
  const advice: string[] = [];
  const missedNames = missedSessions.map((s) => byId.get(s.templateId)?.name ?? 'een training');
  if (missedSessions.length === 0 && trainings.length > 0 && doneOwn === trainings.length) {
    // Een korte training (engine/shortTraining.ts) telt als gedaan, maar is niet "alles wat gepland stond".
    const trainingIds = new Set(trainings.map((s) => s.id));
    const short = weekLogs.filter((l) => {
      const t = byId.get(l.templateId);
      return !!l.plannedSessionId && trainingIds.has(l.plannedSessionId) && !!t && isShortTraining(l, t, program, trainings.find((s) => s.id === l.plannedSessionId)?.plannedMinutes);
    }).length;
    advice.push(short === 0
      ? 'Alles gedaan wat gepland stond. Zo bouw je op.'
      : `Elke training gedaan, ${SHORT_COUNT_WORD[short] ?? short} korter dan gepland. Dat telt ook.`);
  } else if (missedSessions.length > 0) {
    // Only a key session that is still open can be caught up; a skipped one
    // was already let go.
    const keyMissed = keyMissedSession;
    advice.push(
      // Geen namen: die staan al onder Gemist op de terugblik.
      `${missedNames.length === 1 ? 'Eén training' : `${missedNames.length} trainingen`} gemist. ` +
      (keyMissed
        ? `De ${byId.get(keyMissed.templateId)?.name.toLowerCase()} is de belangrijkste van de week. Die komt na Akkoord op een vrije dag, als dat past. De rest laat je los.`
        : 'Laat los wat je miste. Dubbel doen helpt niet. Volgende week volgt het plan.'),
    );
  }
  // The same training missing two weeks in a row: a pattern, not bad luck.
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
  // The weekly question (OSTRC-style): what the answer means for next week.
  if (weeklyCheck && weeklyCheck.trouble !== 'geen') {
    const where = weeklyCheck.area ? ` aan je ${weeklyCheck.area.toLowerCase()}` : '';
    if (weeklyCheck.trouble === 'niet_kunnen' || weeklyCheck.severity === 'ernstig') {
      advice.unshift(`Je kon door klachten${where} niet trainen. Bouw volgende week niet verder op, meld het bij Lichaam en laat het bekijken als het niet binnen 2 tot 3 weken beter wordt.`);
    } else if (weeklyCheck.trouble === 'minder') {
      advice.unshift(`Klachten${where} hielden je deze week af en toe af. Volgende week blijft de omvang op die plek gelijk, zonder extra opbouw.`);
    } else if (weeklyCheck.severity === 'matig') {
      // Een melding op de kaart "Hoe voelt je lijf?": je kon trainen, de pijn hindert wel.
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
  // De rustweek uit het programma (isRestWeekAt via weekNameAt), niet uit een woord in een notitie.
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
    skippedOff: skippedOffSessions.map(nameOf),
    lapsed: lapsedSessions.map(nameOf),
    replan: running && !!program,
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

// Which week the review on Today is about: Sunday the current week,
// Monday the week that just ended, other days none.
export function reviewWeekFor(today: string, isoWeekday: number): string | undefined {
  if (isoWeekday === 7) return mondayOfWeek(today);
  if (isoWeekday === 1) return addDays(mondayOfWeek(today), -7);
  return undefined;
}

import { lapsedByFloor } from '../week/floorWeeks';
import { proposeRestWeekSkip } from '../week/restWeek';
import { costSentence, proposeRepeatWeek, shortfallSentence } from '../week/repeatWeek';
import { proposeReentry, reentryLines, REENTRY_ADVICE, REENTRY_TITLE, REENTRY_WHY } from '../body/reentry';
import { mondayOfWeek, formatWeekdayDateNL, resolveProgramWeek } from '../../utils/dates';
import { isBuildUpWeek } from '../week/weekLoadChange';
import { PACK_WEIGHT_EXPLANATION } from '../goals/gr5Profile';
import { checkTargetTime, outlookSaid, outlookWeeksSaid, racePaces } from '../running/racePaces';
import { countedTests, formatRaceTime } from '../running/racePrediction';
import { RACE_TEMPLATE_ID } from '../running/raceBlock';
import { formatNumberNL } from '../../utils/number';
import { awaitsEffort, testStopsRemark } from '../running/testJudgment';
import { stopsShort } from '../running/bestEffort';
import type { AdviceInputs, Advice } from './adviceShared';
import { PROPOSAL_LINE } from '../../data/proposalLine';

export function restWeekSkipAdvice(inputs: AdviceInputs): Advice[] {
  if (!inputs.program) return [];
  const found = proposeRestWeekSkip({
    program: inputs.program, plannedSessions: inputs.plannedSessions, logs: inputs.logs, templates: inputs.templates,
    today: inputs.asOf, illnessEpisodes: inputs.illnessEpisodes, respondedIds: inputs.respondedIds,
    lapsed: new Set(lapsedByFloor(inputs.extraSession?.planChangeLog ?? [], inputs.plannedSessions).map((s) => s.id)),
  });
  if (!found || isBuildUpWeek(resolveProgramWeek(inputs.program, found.weekStart), found.weekStart)) return [];
  const title = 'Rustweek overslaan?';
  const effect = `De week van ${formatWeekdayDateNL(found.weekStart)} is een rustweek. Je liep de afgelopen weken ${found.doneMinutes} van de ${found.plannedMinutes} geplande minuten. Er is dus weinig om van te herstellen. Voorstel: doortrainen als een normale opbouwweek, geen tweede zwaarste week.`;
  const why = 'Een rustweek is er om de vermoeidheid van de weken ervoor kwijt te raken. Trainers zien hem als hulpmiddel, niet als vaste regel (Bell e.a. 2023), en na een licht begin is er weinig vermoeidheid. Je loopt nog steeds nooit meer dan 10% langer dan je langste loop van de afgelopen maand. Voelen je benen toch zwaar, zet de rustweek dan terug in Week.';
  return [{ id: found.id, trigger: 'plan_update', ruleId: 'REST-WEEK-SKIP', title, effect, why, priority: 2, restWeekSkip: found.weekStart }];
}

// Rule REPEAT-WEEK. Trigger: last week clearly fell short and was no rest week or illness week. Effect: this week
// carries last week's load instead of stepping up. Declining keeps everything, and the question does not return this
// week.
export function repeatWeekAdvice(inputs: AdviceInputs): Advice[] {
  const found = proposeRepeatWeek({
    program: inputs.program, plannedSessions: inputs.plannedSessions, logs: inputs.logs, templates: inputs.templates,
    today: inputs.asOf, illnessEpisodes: inputs.illnessEpisodes, leavePeriods: inputs.leave, planChangeLog: inputs.extraSession?.planChangeLog,
    // Races ahead come from the goals, races already run from their session or log. The week after a race is its own
    // recovery, never a repeat.
    raceWeeks: [...new Set([
      ...(inputs.raceGoals ?? []).map((r) => r.raceWeek),
      ...inputs.plannedSessions.filter((s) => s.templateId === RACE_TEMPLATE_ID).map((s) => mondayOfWeek(s.scheduledDate)),
      ...inputs.logs.filter((l) => l.templateId === RACE_TEMPLATE_ID).map((l) => mondayOfWeek(l.completedDate)),
    ])], respondedIds: inputs.respondedIds, keyFocus: inputs.keyFocus, openDraft: inputs.openDraft,
  });
  if (!found) return [];
  const title = 'Deze week nog een keer?';
  const effect = `${shortfallSentence(found)} Voorstel: deze week houdt de belasting van vorige week, in plaats van een stap omhoog. ${costSentence(found.impact)} De rustweek, de golven daarna, de taper en je doeldatum blijven zoals ze waren. Met Liever niet blijft alles staan en krijg je er deze week geen vraag meer over.`;
  const why = 'Een week herhalen na een tegenvallende week werkt beter dan doorschuiven: je bouwt pas verder als de belasting van vorige week erin zit. Alleen remmen, nooit versnellen. Je doeldatum verschuift niet: de rustweek en alle golven daarna blijven staan. Was je ziek, dan geldt het terugkomschema. Je zet het altijd terug in Week.';
  return [{ id: found.id, trigger: 'plan_update', ruleId: 'REPEAT-WEEK', title, effect, why, priority: 3, repeatWeek: found.weekStart }];
}

// Rule REENTRY. Trigger: a break. Effect: a calmer re-entry, only after the user accepts the proposal of the planning
// run.
export function reentryAdvice(inputs: AdviceInputs): Advice[] {
  const found = proposeReentry({
    program: inputs.program, plannedSessions: inputs.plannedSessions, logs: inputs.logs, templates: inputs.templates, today: inputs.asOf,
    illnessEpisodes: inputs.illnessEpisodes, leavePeriods: inputs.leave, choice: inputs.reentry?.choice ?? REENTRY_ADVICE,
    weeks: inputs.reentry?.weeks, respondedIds: inputs.respondedIds, raceGoals: inputs.raceGoals, forgeLighter: inputs.reentry?.forgeLighter,
    catchUp: inputs.reentry?.catchUp,
  });
  if (!found) return [];
  const lines = reentryLines(found, inputs.asOf);
  return [{
    id: found.id, trigger: 'plan_update', ruleId: 'REENTRY', title: REENTRY_TITLE, effect: lines.join(' '), lines, why: REENTRY_WHY, rule: 'afterBreak', priority: 3, reentry: found.week,
    ...(found.later ? { reentryLater: found.later } : {}),
    ...(found.easy ? { reentryEasy: found.easy } : {}),
    ...(found.forgeDays !== undefined ? { reentryForgeDays: found.forgeDays } : {}),
    ...(found.firstDay ? { reentryFirstDay: found.firstDay } : {}),
    ...(found.catchUp ? { reentryCatchUp: found.catchUp } : {}),
  }];
}

export function tentPackAdvice(inputs: AdviceInputs): Advice[] {
  const p = inputs.tentPack;
  if (!p) return [];
  return [{
    id: p.id,
    trigger: 'plan_update',
    ruleId: 'GR5-PACK-TENT',
    title: 'Rugzakdoel voor je tocht omhoog?',
    effect: `Je rugzakdoel staat op ${p.fromKg} kg, voor een tocht van hut naar hut. ${PACK_WEIGHT_EXPLANATION} Voorstel: ${p.toKg} kg. Je bergtochten en rugzakwandelingen gaan stap voor stap daarheen (piek ongeveer 1 kg erboven, in de zwaarste weken) en kamp 11 vraagt een tocht met ${p.toKg} kg. Wat je al behaalde blijft. Slaap je vooral in hutten, kies dan Liever niet.`,
    why: 'Zo\'n 12 kg past bij hutten. Met tent, slaapzak, matje, kookspullen, water en eten voor twee tot vier dagen komt een goed gepakte rugzak op 12,5 tot 14,5 kg uit (basisgewicht rond 8 kg, plus 0,8 tot 1 kg eten per dag en 2 tot 3 liter water). Je rugzak-voortgang en de vergelijking met een GR5-dag rekenen tegen dit doelgewicht. Je kunt het altijd zelf aanpassen bij Doelen.',
    priority: 1,
    goalChange: { goalId: p.goalId, packWeightKg: p.toKg },
  }];
}

// Answers kept under the old id `goaltime:<goal>:YYYY-MM-DD` move once to the id with the target time, as long as the
// goal did not change after the answer. From then on only another target time asks again. Returns undefined when
// there is nothing to carry over.
export function carryTargetTimeAnswers<R extends { at?: string }>(responses: Record<string, R>, goals: { id: string; updatedAt?: string; targetMinutes?: number }[]): Record<string, R> | undefined {
  const byGoal = new Map(goals.map((g) => [g.id, g]));
  const added: Record<string, R> = {};
  for (const [id, r] of Object.entries(responses)) {
    const m = /^goaltime:(.+):\d{4}-\d{2}-\d{2}$/.exec(id);
    const goal = m ? byGoal.get(m[1]) : undefined;
    if (!goal?.targetMinutes) continue;
    if ((r.at ?? '9999') < (goal.updatedAt ?? '')) continue;
    const next = `goaltime:${goal.id}:${Math.round(goal.targetMinutes)}`;
    if (!responses[next] && !added[next]) added[next] = r;
  }
  return Object.keys(added).length > 0 ? { ...responses, ...added } : undefined;
}

export function targetTimeAdvice(inputs: AdviceInputs): Advice[] {
  if (inputs.proposeTargetTime !== true) return [];
  const tests = countedTests(inputs.logs, { judgments: inputs.testJudgments, ask: inputs.askDoubtTest, templates: inputs.templates }).tests;
  if (tests.length === 0) return [];
  const out: Advice[] = [];
  for (const race of inputs.raceGoals ?? []) {
    if (!race.targetMinutes || race.raceDate < inputs.asOf) continue;
    // Without a distance there is nothing honest to compare the test with.
    if (!race.distanceKm) continue;
    const km = race.distanceKm;
    const paces = racePaces(tests, km);
    if (!paces) continue;
    // The best 5 km of this test still waits for an answer and will change the number.
    if (awaitsEffort(inputs.logs, paces.test.logId)) continue;
    const check = checkTargetTime(paces, race.targetMinutes, race.raceDate, inputs.asOf, inputs.goalGrowth);
    if (!check) continue;
    // Answers are kept under this id, so it holds the whole minute; the words use the clock of the card.
    const target = Math.round(race.targetMinutes);
    const clockTarget = formatRaceTime(race.targetMinutes);
    const distance = formatNumberNL(km, km % 1 === 0 ? 0 : 1);
    // Names what the time is based on: the best effort in the run, or the whole run.
    const test = paces.test.basis === 'effort'
      ? `snelste ${formatNumberNL(paces.test.km, paces.test.km % 1 === 0 ? 0 : 1)} km in ${formatRaceTime(paces.test.minutes)}${stopsShort(paces.test) ? `, ${stopsShort(paces.test)}` : ''}`
      : `${formatNumberNL(paces.test.km, paces.test.km % 1 === 0 ? 0 : 1)} km in ${formatRaceTime(paces.test.minutes)} (hele loop)`;
    const now = `${Math.round(check.predictedMinutes)} minuten`;
    // The same calculation as the goal card: average growth, counted from today.
    const said = outlookWeeksSaid(check.outlook);
    const raceDay = formatWeekdayDateNL(race.raceDate);
    const outlookText = `Rond ${raceDay} haal je ${outlookSaid(check.outlook, km)}, bij ${inputs.goalGrowth === 'careful' ? 'voorzichtige' : 'gemiddelde'} groei`;
    const ambitious = check.verdict === 'ambitious';
    const title = ambitious
      ? `Doeltijd ${distance} km: ${clockTarget} vraagt meer dan je test laat zien`
      : `Doeltijd ${distance} km: ${clockTarget} is ruim langzamer dan je test`;
    const lead = `${distance} km past nu bij ongeveer ${now}. Je testloop van ${formatWeekdayDateNL(paces.test.date)}: ${test}.${testStopsRemark(paces.test) ? ` ${testStopsRemark(paces.test)}` : ''}`;
    const effect = ambitious
      ? `${lead} ${outlookText}. Voor ${clockTarget} heb je ongeveer ${said.need} ${said.need === 1 ? 'week' : 'weken'} nodig, er ${said.left === 1 ? 'is er' : 'zijn er'} ${said.left}. Voorstel: zet je doeltijd op ${check.suggested} minuten. Met Liever niet blijft ${clockTarget} staan en krijg je er geen vraag meer over.`
      : `${lead} ${outlookText}. ${clockTarget} laat dus veel liggen. Voorstel: scherp je doeltijd aan naar ${check.suggested} minuten. Met Liever niet blijft ${clockTarget} staan en krijg je er geen vraag meer over.`;
    const growthWhy = inputs.goalGrowth === 'careful'
      ? 'Jij koos in de instellingen voor voorzichtige groei: gerekend met de onderkant van een band van 0,3 tot 0,8% per week, 0,3% dus. Die band is afgeleid uit meerdere onderzoeken (onder andere Muñoz e.a. 2014 en Nuuttila e.a. 2022), niet uit één studie.'
      : 'Gerekend met 0,55% per week: het midden van een band van 0,3 tot 0,8% die uit meerdere onderzoeken is afgeleid (onder andere Muñoz e.a. 2014 en Nuuttila e.a. 2022), niet uit één studie.';
    const why = `De testloop is het eerlijkste meetpunt: uit de tijd volgt je tempo op andere afstanden. Hoe snel iemand sneller wordt, verschilt sterk. ${growthWhy} Doorgerekend tot je wedstrijd, met ruimte voor een warme of vermoeide testdag. ${PROPOSAL_LINE} Wil je jouw tijd houden, kies Liever niet. Dan komt de vraag pas terug als je de doeltijd verandert.`;
    out.push({
      id: `goaltime:${race.goalId}:${target}`, trigger: 'plan_update', ruleId: 'TARGET-TIME', title, effect, why, priority: 3,
      relatedLogId: paces.test.logId, goalTargetTime: { goalId: race.goalId, minutes: check.suggested },
    });
  }
  return out;
}

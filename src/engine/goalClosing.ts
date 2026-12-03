// ASCEND: een doel afsluiten als je race of tocht voorbij is (ontwerp docs/ontwerp/Doel afsluiten 2026-12-03.md,
// fase 1 afsluiten en uitslag, fase 2 het herstel in de planner en de keuzes van Daarna).
//
// Een doel wacht op afsluiten als het actief is, zijn dag (bij een tocht de laatste tochtdag) voorbij is en het nog
// geen afsluiting heeft. Dat is afgeleid, er is geen vlag. De app sluit nooit zelf af: afsluiten is jouw handeling,
// een voorstel met Akkoord (state/horizonActions.ts#planGoalChange met `close`). De uitslag is een veld op het doel
// (TrainingGoal.closing); het log blijft zoals het is, `logId` wijst er alleen naar.
//
// Het herstel (4.4 van het ontwerp): rust op dag 1 en 2, rustig tot en met de dagen van de soort
// (data/goalKinds.ts#recoveryDaysFor), daarna terug. De hele periode is 7 dagen als de soort 4 dagen of minder
// heeft, anders de dagen van de soort plus 7, naar boven afgerond op hele weken (engine/raceWindow.ts#recoveryTotalDays).
// Sinds fase 2 leest de planner het herstel (raceBlock.ts#afterGoalWindows, dayRules.ts, de oorzaak recovery).
//
// Alle teksten van de rij, het blad en Eerdere doelen staan in GOAL_CLOSING_TEXT; de componenten tonen alleen.
//
// Puur: geen React, geen IndexedDB.

import type { GoalClosing, GoalClosingNext, GoalClosingOutcome, GoalDetails, TrainingGoal } from '../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { GOAL_KINDS, recoveryDaysFor } from '../data/goalKinds';
import { addDays, daysBetween, formatDateNL, mondayOfWeek, weekdayLongNL } from '../utils/dates';
import { goalDetailsOf, goalKindOf } from './goalLabels';
import { goalTiming, weeksUntil } from './goalRoute';
import { OUTCOMES, awaitsClosing, eventDays, goalEndDay, isTrekClosing, readGoalClosing } from './goalClosingState';
import { raceLogFor, raceTimeOf, type RaceTime } from './raceDay';
import { recoveryRestAllows } from './dayRules';
import { isLegHeavyTemplate } from './scheduler';
import { formatRaceTime } from './racePrediction';
import type { Advice } from './adviceEngine';
import { recoveryTotalDays } from './raceWindow';

export { readGoalClosing, isClosable, isTrekClosing, goalEndDay, awaitsClosing, eventDays as eventDaysOf } from './goalClosingState';

// Het doel dat op afsluiten wacht, het laatste eerst; of niets. `ladder` hoort bij de handtekening van de andere
// lezers van de doelenlijst en verandert hier niets.
export function openClosing(goals: readonly TrainingGoal[], _ladder: ReadonlySet<string>, today: string): TrainingGoal | undefined {
  return goals
    .filter((g) => awaitsClosing(g, today))
    .sort((a, b) => (goalEndDay(b) ?? '').localeCompare(goalEndDay(a) ?? ''))[0];
}

// --- herstel ---------------------------------------------------------------------------------------

export interface RecoveryPlan {
  // Rust: dag 1 en 2.
  restDays: number;
  // Rustig: tot en met de dagen van de soort.
  noHardDays: number;
  // De hele periode.
  totalDays: number;
  from: string;
  noHardUntil: string;
  until: string;
  source: string;
}

// De hele periode in dagen (4.4): engine/raceWindow.ts, bij de herstelweek na een race.
export { recoveryTotalDays };

// Het herstel na dit doel, of niets bij Niet gestart. Bij een ingekorte tocht rekent het met de gelopen dagen;
// uitgestapt is vol herstel van de soort (de app weet niet hoe ver je kwam).
export function recoveryPlanFor(goal: TrainingGoal, outcome: GoalClosingOutcome, daysDone?: number): RecoveryPlan | undefined {
  if (outcome === 'not_started') return undefined;
  const end = goalEndDay(goal);
  if (!end) return undefined;
  const kind = goalKindOf(goal);
  const details: GoalDetails = { ...goalDetailsOf(goal) };
  if (outcome === 'cut_short' && isTrekClosing(goal) && typeof daysDone === 'number' && daysDone >= 1) details.days = daysDone;
  else if (details.days === undefined && eventDays(goal) > 1) details.days = eventDays(goal);
  const sourced = kind ? recoveryDaysFor(kind, details) : undefined;
  const kindDays = Math.max(2, sourced?.value ?? 0);
  const totalDays = recoveryTotalDays(kindDays);
  const from = addDays(end, 1);
  return {
    restDays: 2,
    noHardDays: kindDays,
    totalDays,
    from,
    noHardUntil: addDays(from, kindDays - 1),
    until: addDays(from, totalDays - 1),
    source: sourced?.source ?? '',
  };
}

// Het herstel zoals het in de afsluiting komt: alleen als het nog niet voorbij is (4.7: wie laat afsluit krijgt
// geen herstel meer).
export function recoveryToStore(plan: RecoveryPlan | undefined, today: string): GoalClosing['recovery'] {
  if (!plan || plan.until < today) return undefined;
  return { from: plan.from, noHardUntil: plan.noHardUntil, until: plan.until };
}

// --- uitslag uit het log ---------------------------------------------------------------------------

export interface ClosingResult {
  log?: SessionLog;
  time?: RaceTime;
  // De afstand van het log, of van het doel.
  km?: number;
}

function goalKm(goal: TrainingGoal): number | undefined {
  const km = goalDetailsOf(goal).distanceKm;
  return km && km > 0 ? km : undefined;
}

// De voorgestelde uitslag uit het log van de racedag (raceDay.ts#raceLogFor en raceTimeOf, die voor elke afstand
// werken). Een tocht heeft geen tijd.
export function closingResult(goal: TrainingGoal, logs: readonly SessionLog[], planned: readonly PlannedSession[], templates: readonly SessionTemplate[]): ClosingResult {
  if (!goal.targetDate || isTrekClosing(goal)) return {};
  const log = raceLogFor(logs, planned, goal.targetDate, templates);
  if (!log) return {};
  const km = log.cardioData?.distanceKm ?? log.outdoorData?.distanceKm ?? goalKm(goal);
  const time = raceTimeOf(log, goalKm(goal) ?? km ?? 0);
  return { log, time, km };
}

// Minuten met seconden als breuk, zoals targetMinutes.
export const minutesOf = (time: RaceTime): number => time.seconds / 60;

// --- daarna ----------------------------------------------------------------------------------------

export type ClosingChoices =
  | { kind: 'onward'; goalName: string; weeks: number }
  | { kind: 'choose'; options: readonly ClosingPick[]; preset: ClosingPick; advice: ClosingPick };

// Fase 2 (4.5): Nieuw doel, Fit blijven (de richting Fit blijven in golven vanaf de maandag na het herstel) of Niets
// plannen (het plan eindigt op de laatste dag van het herstel, programLayout.ts#closingEndDay). Niet nu van fase 1
// ('later') kan nog in een opgeslagen afsluiting staan en wordt niet meer gekozen.
export type ClosingPick = 'goal' | 'direction' | 'stop';

// Wat Daarna vooraf kiest: Fit blijven (het advies), behalve als je bij Instellingen "Na je hoofddoel" zelf op Stoppen
// zette (4.5 en open vraag 2: de instelling bepaalt alleen nog wat vooraf gekozen is).
export type ClosingSettings = { afterMainGoal?: 'stop' | 'maintain' };

// Welke keuzes Daarna toont (4.5). Ligt er nog een doel voor je, dan één regel en niets te kiezen.
export function closingChoices(goals: readonly TrainingGoal[], goal: TrainingGoal, today: string, settings?: ClosingSettings): ClosingChoices {
  const ahead = goals
    .filter((g) => g.id !== goal.id && g.status === 'active' && goalTiming(g, today).state === 'ahead')
    .sort((a, b) => (a.targetDate ?? '').localeCompare(b.targetDate ?? ''))[0];
  if (ahead?.targetDate) return { kind: 'onward', goalName: ahead.name || 'je volgende doel', weeks: weeksUntil(today, ahead.targetDate) };
  return { kind: 'choose', options: ['goal', 'direction', 'stop'], preset: settings?.afterMainGoal === 'stop' ? 'stop' : 'direction', advice: 'direction' };
}

// De maandag waarop een richting na het afsluiten begint (fase 2): de eerste maandag na het herstel, zonder herstel
// de eerstvolgende maandag; nooit een maandag die al voorbij is (Lookout ronde 10).
export function directionStartAfter(recovery: GoalClosing['recovery'], today: string): string {
  const next = (d: string) => mondayOfWeek(addDays(d, 7));
  const start = recovery ? next(recovery.until) : mondayOfWeek(today) === today ? today : next(today);
  return start < today ? next(today) : start;
}

// De afsluiting zoals hij na Akkoord op het doel komt.
export function buildClosing(input: {
  goal: TrainingGoal;
  outcome: GoalClosingOutcome;
  minutes?: number;
  logId?: string;
  daysDone?: number;
  next: GoalClosingNext;
  today: string;
  now: string;
}): GoalClosing {
  const recovery = recoveryToStore(recoveryPlanFor(input.goal, input.outcome, input.daysDone), input.today);
  return {
    outcome: input.outcome,
    ...(input.outcome === 'done' && input.minutes && input.minutes > 0 ? { minutes: input.minutes } : {}),
    ...(input.outcome === 'done' && input.logId ? { logId: input.logId } : {}),
    ...(input.outcome === 'cut_short' && typeof input.daysDone === 'number' ? { daysDone: input.daysDone } : {}),
    closedAt: input.now,
    next: input.next,
    ...(recovery ? { recovery } : {}),
  };
}

// --- teksten ---------------------------------------------------------------------------------------

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dayMonth = (iso: string) => formatDateNL(iso).replace(/ \d{4}$/, '');
// "zondag 13 december"
export const closingDayText = (iso: string): string => `${weekdayLongNL(iso)} ${dayMonth(iso)}`;
const kmOne = (km: number) => (Math.round(km * 10) / 10).toFixed(1).replace('.', ',');
const exactPace = (seconds: number, km: number) => {
  const s = Math.round(seconds / km);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const GOAL_CLOSING_TEXT = {
  // 5.1 de rij op Vandaag
  rowEyebrow: 'Voorbij',
  rowAction: 'Afsluiten',
  rowFill: 'Uitslag invullen',
  // 5.2 Ascend
  cardState: 'Voorbij, nog niet afgesloten',
  cardButton: 'Afsluiten',
  recoveryUntil: (until: string) => `Herstel tot en met ${closingDayText(until)}.`,
  // 5.3 het blad
  sheetEyebrow: 'Afsluiten',
  resultLabel: 'Uitslag',
  recoveryLabel: 'Herstel',
  nextLabel: 'Daarna',
  ran: (km: number | undefined, time: string, pace: string | undefined) => (km && pace ? `Je liep ${kmOne(km)} km in ${time}, ${pace}.` : `Je liep ${time}.`),
  targetWas: (target: string) => `Je doeltijd was ${target}.`,
  changeTime: 'Klopt niet? Tijd wijzigen',
  raceOutcomes: { done: 'Gelopen', cut_short: 'Uitgestapt', not_started: 'Niet gestart' } as Record<GoalClosingOutcome, string>,
  trekOutcomes: { done: 'Gelopen', cut_short: 'Ingekort', not_started: 'Niet gegaan' } as Record<GoalClosingOutcome, string>,
  timeField: 'Je tijd',
  timeHint: 'Mag leeg blijven.',
  daysField: 'Dagen gelopen',
  moved: 'Verzet? Wijzig de datum.',
  recoveryLine: (days: number, until: string) => `${days} dagen herstel, tot en met ${closingDayText(until)}.`,
  noRecovery: 'Geen herstel nodig.',
  nextOptions: { goal: 'Nieuw doel', direction: 'Fit blijven', stop: 'Niets plannen' } as Record<ClosingPick, string>,
  adviceWord: 'Advies',
  dayLess: 'Een dag minder',
  dayMore: 'Een dag meer',
  onward: (name: string, weeks: number) => `Daarna verder naar ${name}, over ${weeks} ${weeks === 1 ? 'week' : 'weken'}.`,
  accept: 'Akkoord',
  decline: 'Liever niet',
  // 5.4 achter de i
  infoRecoveryRace: 'Twee dagen rust, daarna rustig en korter. Niets hards tot het herstel voorbij is. De dagen komen uit coachpraktijk per afstand, het zijn geen gemeten waarden.',
  infoRecoveryTrek: 'Twee dagen alleen rustig bewegen, kracht vanaf dag 4. Het herstel is ongeveer de helft van je tochtdagen. Dit is een vuistregel: herstel na een meerdaagse tocht is niet onderzocht.',
  pain: 'Pijn die na een week niet minder wordt is geen spierpijn meer. Laat ernaar kijken.',
  infoNext: 'Fit blijven plant je weken in golven: een paar weken opbouwen, dan een lichtere. Een nieuw doel kan altijd later.',
  // 5.5 de regels van het voorstel: alleen wat van toepassing is, hoogstens vier, Wat je deed blijft staan als laatste.
  proposalRest: (days: string) => `${days} staat er niets.`,
  proposalDropped: (n: number) => `${n} ${n === 1 ? 'training vervalt' : 'trainingen vervallen'}.`,
  proposalCalm: (n: number) => `${n} ${n === 1 ? 'training wordt' : 'trainingen worden'} rustig en korter.`,
  proposalDirection: (monday: string) => `Vanaf maandag ${dayMonth(monday)}: Fit blijven, in golven.`,
  proposalStop: 'Na je herstel staat er niets tot je kiest.',
  proposalResult: 'Je uitslag komt bij je doel te staan.',
  proposalKept: 'Wat je deed blijft staan.',
  proposalExplanation: 'Je sluit je doel af met je uitslag. Eerst een voorstel, pas na Akkoord verandert er iets.',
  proposalWhy: 'Je doel is voorbij.',
  // Eerdere doelen
  changeResult: 'Uitslag wijzigen',
  takeFromLog: 'Tijd uit je log overnemen',
  declined: 'Je doel blijft open. Afsluiten kan later op Ascend.',
  saved: 'Je uitslag staat bij je doel.',
  // Uitslag wijzigen: alleen de uitslag, geen voorstel.
  save: 'Bewaren',
  cancel: 'Annuleren',
  infoRecoveryLabel: 'Meer over herstel',
  infoNextLabel: 'Meer over daarna',
} as const;

// De naam van het doel; een lege naam of de naam van de soort zegt niets (zoals Racedag): "Je 5 km", "Je tocht".
export function closingName(goal: TrainingGoal): string {
  const own = goal.name.trim();
  const kind = goalKindOf(goal);
  if (own && (!kind || own !== GOAL_KINDS[kind].label)) return own;
  const km = goalKm(goal);
  if (kind === 'run_race' && km) return `Je ${String(Math.round(km * 10) / 10).replace('.', ',')} km`;
  return isTrekClosing(goal) ? 'Je tocht' : 'Je doel';
}

function timeText(time: RaceTime): string {
  return time.exact ? formatRaceTime(time.seconds / 60) : `${Math.round(time.seconds / 60)} minuten`;
}

function ago(days: number): string {
  if (days <= 0) return 'Vandaag';
  if (days === 1) return 'Gisteren';
  return `${days} dagen geleden`;
}

// Bij een marathon, ultra of tocht van 7 dagen of meer staat de pijnregel op het blad zelf (5.4).
export function closingNeedsPainLine(goal: TrainingGoal, outcome: GoalClosingOutcome, daysDone?: number): boolean {
  if (outcome === 'not_started') return false;
  const d = goalDetailsOf(goal);
  if (isTrekClosing(goal)) return (outcome === 'cut_short' && typeof daysDone === 'number' ? daysDone : eventDays(goal)) >= 7;
  return d.variant === 'marathon' || d.variant === 'ultra' || (d.distanceKm ?? 0) > 40;
}

// De rij op Vandaag (5.1).
export function closingRow(goal: TrainingGoal, result: ClosingResult, today: string): { eyebrow: string; title: string; line: string } {
  const end = goalEndDay(goal) ?? today;
  const days = daysBetween(end, today);
  const t = GOAL_CLOSING_TEXT;
  let line: string;
  if (days >= 2) line = `${ago(days)}. ${t.rowAction}`;
  else if (result.time) line = `${ago(days)}, ${timeText(result.time)}. ${t.rowAction}`;
  else line = `${ago(days)}. ${t.rowFill}`;
  return { eyebrow: t.rowEyebrow, title: closingName(goal), line };
}

// Is de rij op Vandaag te zien? Tot je afsluit, hoogstens tot het einde van de herstelperiode, en niet meer na
// Liever niet (4.2, 4.7).
export function closingVisibleOnToday(goal: TrainingGoal, today: string, declined = false): boolean {
  if (declined || !awaitsClosing(goal, today)) return false;
  // Bewust 'done': de uitslag is nog niet gekozen, dus de rij blijft zo lang als het herstel na een gelopen doel
  // zou duren. Niet gestart zou de rij te vroeg laten verdwijnen.
  const plan = recoveryPlanFor(goal, 'done');
  return !!plan && today <= plan.until;
}

// Het voorstel op Vandaag als antwoord bewaard: Liever niet laat de rij weg en hij komt niet terug. Het antwoord
// staat bij de adviezen, zoals elk ander (state/planChangeActions.ts#respondToAdvice).
export function closingAdviceId(goalId: string): string {
  return `goal-closing-${goalId}`;
}
export function closingAdvice(goal: TrainingGoal): Advice {
  return {
    id: closingAdviceId(goal.id),
    trigger: 'plan_update',
    ruleId: 'GOAL-CLOSING',
    title: `${closingName(goal)} afsluiten`,
    effect: GOAL_CLOSING_TEXT.declined,
    why: GOAL_CLOSING_TEXT.proposalWhy,
    priority: 3,
  };
}

// Zwijgt NO-GOAL-WAVES? Zolang een doel op afsluiten wacht en zijn herstelperiode loopt, en tijdens een lopend
// herstel na een afgesloten doel (ontwerp 3, één stem). Daarna spreekt het weer, ook na Liever niet, met de eigen
// tekst voor een open doel en nooit "Je hebt nu geen doel" (4.7; noGoalWaves.ts#noGoalWavesAdvice met openGoal).
export function closingSilencesWaves(goals: readonly TrainingGoal[], ladder: ReadonlySet<string>, today: string): boolean {
  const open = openClosing(goals, ladder, today);
  if (open && closingVisibleOnToday(open, today)) return true;
  return goals.some((g) => {
    const c = readGoalClosing(g.closing);
    return !!c?.recovery && today >= c.recovery.from && today <= c.recovery.until;
  });
}

// De naam van een doel dat voorbij is en nog niet afgesloten, voor NO-GOAL-WAVES na de herstelperiode.
export function openGoalName(goals: readonly TrainingGoal[], ladder: ReadonlySet<string>, today: string): string | undefined {
  const open = openClosing(goals, ladder, today);
  return open ? closingName(open) : undefined;
}

// --- het blad ---------------------------------------------------------------------------------------

export interface ClosingSheetView {
  eyebrow: string;
  title: string;
  line: string;
  trek: boolean;
  // De uitslag uit het log, als die er is.
  fromLog?: { lines: string[]; minutes: number; logId: string };
  outcomes: { id: GoalClosingOutcome; label: string }[];
  // Meerdaagse tocht: het veld Dagen gelopen bij Ingekort.
  tripDays?: number;
  // Het herstel bij de gekozen uitslag; `undefined` als het al voorbij is (dan valt het deel weg).
  recovery?: { line: string; info: string; pain?: string };
  next: ClosingChoices;
  proposalLines: string[];
}

// Het blad (5.3) bij de gekozen uitslag en keuze van Daarna. `mode: 'result'` is Uitslag wijzigen: alleen de uitslag.
export function closingView(input: {
  goal: TrainingGoal;
  goals: readonly TrainingGoal[];
  result: ClosingResult;
  outcome: GoalClosingOutcome;
  daysDone?: number;
  next?: ClosingPick;
  today: string;
  // Voor de regels van het voorstel: wat er nu gepland staat (5.5), en wat Daarna vooraf kiest.
  planned?: readonly PlannedSession[];
  templates?: readonly SessionTemplate[];
  settings?: ClosingSettings;
}): ClosingSheetView {
  const { goal, result, outcome, today } = input;
  const t = GOAL_CLOSING_TEXT;
  const trek = isTrekClosing(goal);
  const d = goalDetailsOf(goal);
  const target = d.targetMinutes && d.targetMinutes > 0 ? d.targetMinutes : undefined;
  let fromLog: ClosingSheetView['fromLog'];
  if (result.log && result.time) {
    const pace = result.km && result.km > 0 ? `${result.time.exact ? exactPace(result.time.seconds, result.km) : `ongeveer ${exactPace(result.time.seconds, result.km)}`} per km` : undefined;
    const lines = [t.ran(result.km, timeText(result.time), pace)];
    if (target) lines.push(t.targetWas(formatRaceTime(target)));
    fromLog = { lines, minutes: minutesOf(result.time), logId: result.log.id };
  }
  const labels = trek ? t.trekOutcomes : t.raceOutcomes;
  const plan = recoveryPlanFor(goal, outcome, input.daysDone);
  const stored = recoveryToStore(plan, today);
  let recovery: ClosingSheetView['recovery'];
  if (outcome === 'not_started') recovery = { line: t.noRecovery, info: trek ? t.infoRecoveryTrek : t.infoRecoveryRace };
  else if (plan && stored) {
    recovery = {
      line: t.recoveryLine(plan.totalDays, plan.until),
      info: trek ? t.infoRecoveryTrek : t.infoRecoveryRace,
      ...(closingNeedsPainLine(goal, outcome, input.daysDone) ? { pain: t.pain } : {}),
    };
  }
  const next = closingChoices(input.goals, goal, today, input.settings);
  const pick = next.kind === 'choose' ? input.next ?? next.preset : undefined;
  const proposalLines = closingProposalLines({ stored, pick, today, planned: input.planned ?? [], templates: input.templates ?? [] });
  const days = eventDays(goal);
  // Een tocht van meer dagen: het bereik in de kop, van start tot eind (Lookout ronde 10).
  const end = goalEndDay(goal);
  const start = goal.targetDate ?? today;
  const line = trek && end && end > start ? `${capital(closingDayText(start))} tot en met ${closingDayText(end)}` : capital(closingDayText(start));
  return {
    eyebrow: t.sheetEyebrow,
    title: closingName(goal),
    line,
    trek,
    ...(fromLog ? { fromLog } : {}),
    outcomes: OUTCOMES.map((id) => ({ id, label: labels[id] })),
    ...(trek && days > 1 ? { tripDays: days } : {}),
    ...(recovery ? { recovery } : {}),
    next,
    proposalLines,
  };
}

// De regels van het voorstel (5.5), hoogstens vier, uit wat er gepland staat: de rust (wat de planner op dag 1 en 2
// weghaalt, engine/dayRules.ts oorzaak recovery), de trainingen die in het herstel kort worden of rustig
// (raceBlock.ts#applyRaceBlocks en de regel AFTER-GOAL), wat er na het herstel komt, de uitslag, en als laatste dat wat
// je deed blijft staan. Een regel staat er alleen als hij iets zegt over een echte training.
function closingProposalLines(input: { stored: GoalClosing['recovery']; pick?: ClosingPick; today: string; planned: readonly PlannedSession[]; templates: readonly SessionTemplate[] }): string[] {
  const t = GOAL_CLOSING_TEXT;
  const { stored, pick, today } = input;
  const lines: string[] = [];
  if (stored) {
    const byId = new Map(input.templates.map((x) => [x.id, x]));
    const open = input.planned.filter((s) => s.status === 'planned' && s.scheduledDate >= today && s.scheduledDate <= stored.until && !s.lock && byId.has(s.templateId));
    const restEnd = addDays(stored.from, 1);
    // Zoals de planner: op dag 1 en 2 blijft alleen wat dayRules#recoveryRestAllows toelaat, en zware beenkracht valt
    // het hele herstel weg (I-308). Zo geeft het voorstel dezelfde telling als de kaart na Akkoord (Lookout ronde 9).
    const rest = open.filter((s) => s.scheduledDate <= restEnd && !recoveryRestAllows(byId.get(s.templateId)));
    const legs = open.filter((s) => s.scheduledDate > restEnd && byId.get(s.templateId)!.type === 'strength' && isLegHeavyTemplate(byId.get(s.templateId)!));
    const restDays = [...new Set(rest.map((s) => s.scheduledDate))].sort();
    const dropped = rest.length + legs.length;
    if (dropped > 0) lines.push([t.proposalDropped(dropped), ...(restDays.length > 0 ? [t.proposalRest(capital(restDays.map((d) => relativeDay(d, today)).join(' en ')))] : [])].join(' '));
    const calm = open.filter((s) => {
      if (s.scheduledDate <= restEnd || legs.includes(s)) return false;
      const tpl = byId.get(s.templateId)!;
      const short = tpl.durationVariants.short;
      return tpl.type !== 'recovery' && !!short && (s.plannedMinutes ?? tpl.durationVariants.full) > short;
    });
    if (calm.length > 0) lines.push(t.proposalCalm(calm.length));
  }
  if (pick === 'direction') lines.push(t.proposalDirection(directionStartAfter(stored, today)));
  if (pick === 'stop') lines.push(t.proposalStop);
  lines.push(t.proposalResult);
  return [...lines.slice(0, 3), t.proposalKept];
}

// "vandaag", "morgen", "overmorgen", anders "dinsdag 8 december".
function relativeDay(date: string, today: string): string {
  const d = daysBetween(today, date);
  return d === 0 ? 'vandaag' : d === 1 ? 'morgen' : d === 2 ? 'overmorgen' : closingDayText(date);
}

// Waar het blad mee begint. Afsluiten: Gelopen, met de tijd uit het log als die er is; bij een meerdaagse tocht staat
// Dagen gelopen op een dag minder dan gepland. Uitslag wijzigen: wat er staat.
export interface ClosingFormStart {
  outcome: GoalClosingOutcome;
  minutes?: number;
  fromLog: boolean;
  daysDone?: number;
}
export function closingFormStart(goal: TrainingGoal, result: ClosingResult, mode: 'close' | 'result'): ClosingFormStart {
  const days = eventDays(goal);
  const shortDays = days > 1 ? days - 1 : undefined;
  const stored = readGoalClosing(goal.closing);
  if (mode === 'result' && stored) return { outcome: stored.outcome, minutes: stored.minutes, fromLog: false, daysDone: stored.daysDone ?? shortDays };
  return { outcome: 'done', minutes: result.time ? minutesOf(result.time) : undefined, fromLog: !!result.time, daysDone: shortDays };
}

// De keuze van Daarna zoals hij in de afsluiting komt: verder naar het volgende doel, of wat je koos (anders het
// vooraf gekozen).
export function closingNextOf(view: Pick<ClosingSheetView, 'next'>, chosen?: ClosingPick): GoalClosingNext {
  return view.next.kind === 'onward' ? 'onward' : chosen ?? view.next.preset;
}

// --- Eerdere doelen ---------------------------------------------------------------------------------

// "Gelopen, 27:41", "Gelopen", "Ingekort, 4 van 6 dagen", "Niet gestart" (5.2).
export function closingResultLine(goal: TrainingGoal): string | undefined {
  const c = readGoalClosing(goal.closing);
  if (!c) return undefined;
  const trek = isTrekClosing(goal);
  const label = (trek ? GOAL_CLOSING_TEXT.trekOutcomes : GOAL_CLOSING_TEXT.raceOutcomes)[c.outcome];
  // Eén vorm met het blad: een tijd op de minuut (uit SessionLog.durationMinutes) is "49 minuten", nooit 49:00.
  if (c.outcome === 'done' && c.minutes && !trek) return `${label}, ${Number.isInteger(c.minutes) ? `${c.minutes} minuten` : formatRaceTime(c.minutes)}`;
  if (c.outcome === 'cut_short' && trek && typeof c.daysDone === 'number') return `${label}, ${c.daysDone} van ${eventDays(goal)} dagen`;
  return label;
}

// "Herstel tot en met zondag 13 december." zolang het herstel loopt (5.2).
export function closingRecoveryLine(goal: TrainingGoal, today: string): string | undefined {
  const c = readGoalClosing(goal.closing);
  if (!c?.recovery || today > c.recovery.until) return undefined;
  return GOAL_CLOSING_TEXT.recoveryUntil(c.recovery.until);
}

// Sloot je af zonder tijd en kwam het log later binnen: de tijd uit het log, om over te nemen (ontwerp 6).
export function closingLogOffer(goal: TrainingGoal, logs: readonly SessionLog[], planned: readonly PlannedSession[], templates: readonly SessionTemplate[]): { minutes: number; logId: string } | undefined {
  const c = readGoalClosing(goal.closing);
  if (!c || c.outcome !== 'done' || c.minutes) return undefined;
  const r = closingResult(goal, logs, planned, templates);
  return r.log && r.time ? { minutes: minutesOf(r.time), logId: r.log.id } : undefined;
}

// Uitslag wijzigen: alleen de uitslag, het herstel en de keuze van Daarna blijven. Verandert de planning niet.
export function withResult(closing: GoalClosing, result: { outcome: GoalClosingOutcome; minutes?: number; logId?: string; daysDone?: number }): GoalClosing {
  const { minutes: _m, logId: _l, daysDone: _d, ...rest } = closing;
  return {
    ...rest,
    outcome: result.outcome,
    ...(result.outcome === 'done' && result.minutes && result.minutes > 0 ? { minutes: result.minutes } : {}),
    ...(result.outcome === 'done' && result.logId ? { logId: result.logId } : {}),
    ...(result.outcome === 'cut_short' && typeof result.daysDone === 'number' ? { daysDone: result.daysDone } : {}),
  };
}

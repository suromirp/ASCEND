import { mergedGuestIds } from '../history/sessionMerge';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { isSoreness } from '../body/injuryKind';
import { isIllnessDay } from '../body/illness';
import { isTaperDay, raceDatesOf } from '../goals/raceWindow';
import { isDraftOpen } from '../history/sessionStatus';
import { isLegHeavyTemplate, isIntentionalBackToBack, heavyAxes, HEAVY_AXIS_LABEL, legHeavyDayBefore, legSpacingDays } from '../planning/scheduler';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import { addDays, daysBetween, mondayOfWeek, weekDates, formatWeekdayDateNL } from '../../utils/dates';
import { plannedRpeTop, EASY_RPE_TOP } from './coach';
import { LEG_BODY_PARTS } from '../body/legSpots';
import { type AdviceInputs, type Advice, LOAD_SPORT_TYPES, catchUpDates, moveOptions, inProgram, isDone, proposal } from './adviceShared';
import { legCardSessionOf } from '../body/adviceMorning';
import { heavyDayText } from '../../text/heavyDay';
import { hasRole, idIsTestOrRace } from '../planning/templateRoles';
import { plannedMinutesOf } from '../planning/substitutions';

/**
 * A training that asks more recovery than planned: RPE 8 or higher, or felt worse than normal. "Slechter" beside an easy
 * rating says how it felt and not that it was heavy, so it does not count.
 */
const wasHeavy = (l: SessionLog): boolean => (l.rpe ?? 0) >= 8 || (l.subjectiveFeel === 'worse' && (l.rpe === undefined || l.rpe > EASY_RPE_TOP));

const hardAdviceId = (logId: string): string => `hard:${logId}`;

/**
 * Whether Vandaag already asked about these two trainings and got an answer, so that Week does not ask it again. The
 * first of the two is the logged one.
 */
export function answeredAfterHard(sessionIds: readonly string[], logs: readonly SessionLog[], answered: ReadonlySet<string>): boolean {
  return sessionIds.length === 2 && logs.some((l) => !!l.plannedSessionId && sessionIds.includes(l.plannedSessionId) && answered.has(hardAdviceId(l.id)));
}

// Rule HARD-THEN-SPACE. Trigger: a run, ride or hike of today or yesterday that was heavy (`wasHeavy`). Effect: the next
// leg-heavy session within a day of it moves one day, or gets its short version when there is no room. Without such a
// change there is no advice: a card that only asks to be read leads to nothing. A test or race does not count: it should
// be hard and has its own rest.
export function tooHardAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>): Advice[] {
  const recent = inputs.logs
    .filter((l) => LOAD_SPORT_TYPES.has(l.type) && daysBetween(l.completedDate, inputs.asOf) <= 1 && daysBetween(l.completedDate, inputs.asOf) >= 0)
    .filter(wasHeavy)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))[0];
  // The newest hard log is picked first and only then skipped. Otherwise a hard run earlier on the day of the test
  // would appear as the last training next to the new test attempt.
  if (!recent || idIsTestOrRace(recent.templateId, templateById)) return [];
  const loggedName = templateById.get(recent.templateId)?.name ?? 'Je sessie';
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const next = inputs.plannedSessions
    .filter((s) => s.status !== 'skipped' && !loggedIds.has(s.id) && s.scheduledDate >= inputs.asOf && daysBetween(recent.completedDate, s.scheduledDate) <= 1)
    .find((s) => { const t = templateById.get(s.templateId); return t ? isLegHeavyTemplate(t) && !hasRole(t, 'race') : false; });
  if (!next) return [];
  const hardWas = (who: string) => (recent.rpe !== undefined && recent.rpe >= 8 ? heavyDayText.was(who, recent.rpe) : heavyDayText.felt(who));
  const why = `${hardWas(heavyDayText.lastTraining)}. ${heavyDayText.rule}`;
  const base = { trigger: 'session_too_hard' as const, ruleId: 'HARD-THEN-SPACE', id: hardAdviceId(recent.id), title: hardWas(loggedName), relatedLogId: recent.id, priority: 4 };
  // When the leg card (LEG-EASE) already stands for this training today, that card offers the move. When it stays
  // away because the legs are fresh enough, nothing has to move either.
  if (next.scheduledDate === inputs.asOf && legCardSessionOf(inputs)?.id === next.id) return [];
  const nextTemplate = templateById.get(next.templateId)!;
  const laterDates = catchUpDates(next, nextTemplate, inputs, templateById, addDays(next.scheduledDate, 1));
  const later = laterDates[0];
  if (!later) {
    const from = Math.round(plannedMinutesOf(next, nextTemplate, inputs.program));
    const to = nextTemplate.durationVariants.short;
    if (!to || to >= from || idIsTestOrRace(next.templateId, templateById)) return [];
    const shorter = heavyDayText.shorter(nextTemplate.name, formatWeekdayDateNL(next.scheduledDate), to, from);
    return [{
      ...base, effect: shorter, why,
      proposal: proposal(base.title, [{ plannedSessionId: next.id, action: 'keep', fromDate: next.scheduledDate, toDate: next.scheduledDate, plannedMinutes: to, fromMinutes: from, toMinutes: to, reason: heavyDayText.reasonShorter(loggedName), generatedBy: ['engine/adviceEngine.ts', 'HARD-THEN-SPACE'] }], shorter, why),
    }];
  }
  const hardEffect = (d: string) => heavyDayText.moved(nextTemplate.name, formatWeekdayDateNL(d));
  const moved = moveOptions(base.title, { plannedSessionId: next.id, action: 'move', fromDate: next.scheduledDate, toDate: later, reason: heavyDayText.reasonMoved(loggedName), generatedBy: ['engine/adviceEngine.ts', 'HARD-THEN-SPACE'] }, laterDates, nextTemplate.name, heavyDayText.rule, hardEffect);
  return [{
    ...base,
    effect: hardEffect(later),
    why,
    ...moved,
  }];
}

// Rule LIGHT-TWICE. Trigger: the same run, ride or hike twice in a row at RPE 3 or lower. Effect: a hint only,
// because only the weekly planning raises the load.
export function tooLightAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>): Advice[] {
  const byTemplate = new Map<string, SessionLog[]>();
  for (const l of inputs.logs) {
    if (!LOAD_SPORT_TYPES.has(l.type) || daysBetween(l.completedDate, inputs.asOf) > 14) continue;
    byTemplate.set(l.templateId, [...(byTemplate.get(l.templateId) ?? []), l]);
  }
  const advice: Advice[] = [];
  for (const [templateId, logs] of byTemplate) {
    const lastTwo = [...logs].sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 2);
    // An easy session is meant to feel light, so that is no sign that it could be more.
    const template = templateById.get(templateId);
    const top = template ? plannedRpeTop(template, lastTwo[0]?.completedDate ?? inputs.asOf, inputs.program) : undefined;
    if (top !== undefined && top <= EASY_RPE_TOP) continue;
    if (lastTwo.length < 2 || !lastTwo.every((l) => l.rpe !== undefined && l.rpe <= 3)) continue;
    const name = template?.name ?? 'Deze sessie';
    advice.push({
      id: `light:${lastTwo[0].id}`,
      trigger: 'session_too_light',
      ruleId: 'LIGHT-TWICE',
      title: `${name} voelde twee keer licht`,
      effect: 'Je hoeft niets te doen. Blijft je herstel goed, dan vraagt de weekplanning vanzelf iets meer zodra je doel dat nodig heeft.',
      why: 'Deze training voelde twee keer op rij heel licht (zwaarte 3 of lager). Zwaarder wordt het alleen via de weekplanning, stap voor stap, nooit na één losse training.',
      priority: 1,
      relatedLogId: lastTwo[0].id,
    });
  }
  return advice;
}

// Rule INJURY-LEGS. Trigger: an open pain on a leg spot in the last 14 days; soreness and stiffness never block.
// Effect: a hint that names the leg-heavy sessions of the coming week.
// `skip`: complaints that already have a PAIN-SPOT proposal, open or answered, so that there is no second voice.
export function injuryAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, skip: ReadonlySet<string> = new Set()): Advice[] {
  const leg = inputs.injuries.find((i) => !skip.has(i.id) && !i.resolvedDate && !isSoreness(i) && daysBetween(i.date, inputs.asOf) <= 14 && LEG_BODY_PARTS.some((p) => i.bodyPart.toLowerCase().includes(p)));
  if (!leg) return [];
  const upcoming = inputs.plannedSessions
    .filter((s) => s.status !== 'skipped' && s.scheduledDate >= inputs.asOf && daysBetween(inputs.asOf, s.scheduledDate) <= 6)
    .filter((s) => { const t = templateById.get(s.templateId); return t ? isLegHeavyTemplate(t) : false; })
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .map((s) => `${templateById.get(s.templateId)?.name} (${formatWeekdayDateNL(s.scheduledDate)})`);
  return [{
    id: `injury:${leg.id}`,
    trigger: 'injury_active',
    ruleId: 'INJURY-LEGS',
    title: `Blessure: ${leg.bodyPart.toLowerCase()}`,
    effect: upcoming.length > 0
      ? `Beendagen de komende week: ${upcoming.join(', ')}. Kies de korte variant of sla over als het niet goed voelt.`
      : 'Er staan de komende week geen beendagen. Houd het zo tot het beter voelt.',
    why: 'Je hebt een blessure aan been of voet genoteerd. Er komt niets zwaars bij in je planning. Jij bepaalt per training of het gaat.',
    priority: leg.severity === 'ernstig' ? 6 : 5,
  }];
}

// Rule STRENGTH-REGULARITY. Trigger: two or more planned strength sessions without a log in the last 14 days. It
// looks only at whether strength happens, never at the loads.
export function strengthAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>): Advice[] {
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  // Strength in the taper of a race does not count as missed.
  const races = raceDatesOf(inputs.plannedSessions, templateById);
  const merged = mergedGuestIds(inputs.plannedSessions, loggedIds, inputs.asOf, inputs.openDraft);
  const window = inputs.plannedSessions.filter((s) => {
    const t = templateById.get(s.templateId);
    return t?.type === 'strength' && s.status !== 'skipped' && inProgram(s, inputs.program) && s.scheduledDate < inputs.asOf && daysBetween(s.scheduledDate, inputs.asOf) <= 14
      && !isIllnessDay(s.scheduledDate, inputs.illnessEpisodes, inputs.asOf) && !isTaperDay(s.scheduledDate, races, inputs.asOf)
      // A strength training that still runs (an open draft in Forge) is neither missed nor done.
      && !isDraftOpen(s, inputs.openDraft, inputs.asOf)
      // A guest that joined another session is not missed and not a training of its own.
      && !merged.has(s.id);
  });
  const done = window.filter((s) => isDone(s, inputs.logs, loggedIds)).length;
  const missed = window.length - done;
  if (window.length === 0 || missed < 2) return [];
  return [{
    // At most once a week.
    id: `strength:${mondayOfWeek(inputs.asOf)}`,
    trigger: 'strength_irregular',
    ruleId: 'STRENGTH-REGULARITY',
    title: `Kracht: ${done} van ${window.length} trainingen afgevinkt`,
    effect: 'Past het huidige krachtblok nog bij je week? Minder sessies die je echt doet is beter dan meer die je mist. Je kunt het blok aanpassen op de ASCEND-pagina.',
    why: 'Twee of meer krachttrainingen zijn in de laatste 14 dagen niet afgevinkt. Deze regel kijkt alleen of je krachttraining doorgaat, niet naar gewichten of progressie.',
    priority: 2,
  }];
}

// Rule SAME-MUSCLE-SPACING. Trigger: two sessions that are heavy for the same muscles on consecutive days in the
// coming week, unless the programme pairs them on purpose (hill intervals before the long run). Effect: the later one
// moves to the nearest day in its week with 48 hours to every other heavy session for those muscles, or stays with
// the advice to keep it lighter.
export function spacingAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>): Advice[] {
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const upcoming = inputs.plannedSessions
    .filter((s) => s.status !== 'skipped' && !loggedIds.has(s.id) && s.scheduledDate >= inputs.asOf && daysBetween(inputs.asOf, s.scheduledDate) <= 7)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const advice: Advice[] = [];
  const handled = new Set<string>();

  for (const a of upcoming) {
    for (const b of upcoming) {
      if (daysBetween(a.scheduledDate, b.scheduledDate) !== 1 || handled.has(b.id)) continue;
      const ta = templateById.get(a.templateId);
      const tb = templateById.get(b.templateId);
      if (!ta || !tb || isIntentionalBackToBack(ta, tb)) continue;
      const shared = heavyAxes(ta).filter((axis) => heavyAxes(tb).includes(axis));
      if (shared.length === 0) continue;
      // The same rule as the planning and the week check (legSpacingDays): leg strength the day after the long run
      // only with the setting, and not when the day before that run is already leg-heavy.
      if (shared.every((axis) => axis === 'lowerBodyLoad') && legSpacingDays(ta, tb) === 0 && !legHeavyDayBefore(a.scheduledDate, inputs.plannedSessions, templateById, [a.id, b.id])) continue;
      handled.add(b.id);

      const week = inputs.plannedSessions.filter((s) => s.weekStartDate === b.weekStartDate && s.id !== b.id && s.status !== 'skipped');
      const keepsSpacing = (date: string) => week.every((other) => {
        const t = templateById.get(other.templateId);
        if (!t || !heavyAxes(t).some((axis) => shared.includes(axis) || heavyAxes(tb).includes(axis))) return true;
        return Math.abs(daysBetween(other.scheduledDate, date)) >= 2;
      });
      const candidates = weekDates(b.weekStartDate)
        .filter((d) => d >= (inputs.placeFrom ?? inputs.asOf) && d !== b.scheduledDate && keepsSpacing(d)
          && dayHasRoomFor(d, tb, week, templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, inputs.asOf))
        .sort((x, y) => Math.abs(daysBetween(b.scheduledDate, x)) - Math.abs(daysBetween(b.scheduledDate, y)));
      const muscles = shared.map((axis) => HEAVY_AXIS_LABEL[axis]).join(' en ');
      const title = `${ta.name} en ${tb.name} op twee dagen achter elkaar`;
      const why = `Er staan twee zware trainingen voor ${muscles} op opeenvolgende dagen. Zware training voor dezelfde spieren hoort ongeveer 48 uur uit elkaar te liggen, zodat ze kunnen herstellen.`;
      const target = candidates[0];
      if (!target) {
        advice.push({ id: `spacing:${b.id}:${b.scheduledDate}`, trigger: 'same_muscles_back_to_back', ruleId: 'SAME-MUSCLE-SPACING', title, effect: `Er is deze week geen dag met 48 uur ertussen. Houd ${tb.name} op ${formatWeekdayDateNL(b.scheduledDate)} lichter, of kies de korte variant.`, why, priority: 3 });
        continue;
      }
      advice.push({
        id: `spacing:${b.id}:${b.scheduledDate}`,
        trigger: 'same_muscles_back_to_back',
        ruleId: 'SAME-MUSCLE-SPACING',
        title,
        effect: `${tb.name} naar ${formatWeekdayDateNL(target)}, zodat er 48 uur tussen zit.`,
        why,
        priority: 3,
        proposal: proposal(title, [{ plannedSessionId: b.id, action: 'move', fromDate: b.scheduledDate, toDate: target, reason: `48 uur tussen zware training voor hetzelfde ${muscles}.`, generatedBy: ['engine/adviceEngine.ts', 'SAME-MUSCLE-SPACING'] }], `${tb.name} schuift naar ${formatWeekdayDateNL(target)}.`, why),
      });
    }
  }
  return advice;
}

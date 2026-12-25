import { checkInFor, morningSignals, tiredStreak } from './wellbeing';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { legEaseCardSession } from './legDayEase';
import { addDays, daysBetween, formatWeekdayDateNL } from '../../utils/dates';
import { hasRole } from '../planning/templateRoles';
import { type AdviceInputs, type Advice, catchUpDates, moveOptions } from '../today/adviceShared';
import { PROPOSAL_LINE } from '../../data/proposalLine';

/**
 * What the morning check says for today and tomorrow. Always a proposal or a word; nothing moves without Akkoord.
 * - Muscle soreness: no hard run and no heavy legs for a day or two; easy running, cycling and upper body stay.
 * - "Op", or two negatives at once: a calm day. One negative is only a word.
 * - Three tired mornings in a row: a few lighter days, as a word.
 * - A pain spot that is worse this morning: 2 to 3 days without running or jumping on it.
 */
export function morningAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>): Advice[] {
  const today = inputs.asOf;
  const checkIn = checkInFor(today, inputs.checkIns);
  if (!checkIn || checkIn.allNormal) return [];
  const sig = morningSignals(checkIn, inputs.logs);
  const out: Advice[] = [];
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const heavy = (s: PlannedSession, days: number) => {
    const t = templateById.get(s.templateId);
    return !!t && t.type !== 'recovery' && s.status !== 'skipped' && !loggedIds.has(s.id) && s.scheduledDate >= today && daysBetween(today, s.scheduledDate) <= days && (isHardRun(t) || isLegHeavyTemplate(t));
  };

  if (sig.spotWorse) {
    const { area, score } = sig.spotWorse;
    out.push({
      id: `morning-pain:${today}`, trigger: 'injury_active', ruleId: 'MORNING-CHECK', priority: 5,
      title: `${area} vanochtend ${score} van 10`,
      effect: `Hoger dan na de training. Doe de komende 2 tot 3 dagen geen lopen, springen of bergaf voor je ${area.toLowerCase()}; fietsen en bovenlichaam mogen. Pas weer hardlopen als wandelen hooguit 1 tot 2 doet. Wordt het niet beter in 2 tot 3 weken, laat een fysiotherapeut kijken.`,
      why: 'Volgens het pijnmonitoringsmodel mag pijn tot 5 op 10, als hij de ochtend erna niet hoger is. Vanochtend is hij hoger: dan krijgt die plek rust (Silbernagel en Thomeé).',
    });
  }

  if (sig.sore !== 'none' || sig.rest) {
    const days = sig.sore !== 'none' ? 1 : 0;
    // The card of LEG-EASE already speaks for the one training it picks today, so one soreness gives one card.
    // Without that card (the setting, pain on a leg spot) MORNING-CHECK speaks itself.
    const cardId = !sig.rest ? legCardSessionOf(inputs)?.id : undefined;
    const next = inputs.plannedSessions.filter((s) => s.id !== cardId && heavy(s, days)).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
    const reason = sig.rest ? 'Je bent op of sliep slecht en bent moe' : sig.sore === 'flink' ? 'Flinke spierpijn' : 'Spierpijn';
    const rule = sig.rest
      ? 'Bij "op", of bij twee signalen tegelijk, is vandaag een rustige dag: herstel komt eerst (Saw, Main en Gastin 2016).'
      : 'Met spierpijn zijn je benen 1 tot 2 dagen minder krachtig en minder zuinig; een harde training levert dan minder op (Marcora 2007). Rustig lopen, fietsen en bovenlichaam blijven staan.';
    if (next) {
      const t = templateById.get(next.templateId)!;
      // Not next to another hard or leg-heavy session, that day or the day after.
      const clear = (d: string) => !inputs.plannedSessions.some((o) => o.id !== next.id && (o.scheduledDate === d || o.scheduledDate === addDays(d, 1)) && heavy(o, 14));
      const laterDates = catchUpDates(next, t, inputs, templateById, addDays(today, sig.sore !== 'none' ? 2 : 1), clear);
      const later = laterDates[0];
      const title = `${reason}: ${t.name} later`;
      if (later) {
        const morningEffect = (d: string) => `${t.name} van ${formatWeekdayDateNL(next.scheduledDate)} naar ${formatWeekdayDateNL(d)}.${sig.sore === 'flink' ? ' Ook de rustige loop mag vandaag wandelen of fietsen worden.' : ''}`;
        out.push({
          id: `morning:${today}:${next.id}`, trigger: 'session_too_hard', ruleId: 'MORNING-CHECK', priority: 4, title,
          effect: morningEffect(later),
          why: rule,
          ...moveOptions(title, { plannedSessionId: next.id, action: 'move', fromDate: next.scheduledDate, toDate: later, reason: `${reason} op de ochtend van ${formatWeekdayDateNL(today)}.`, generatedBy: ['engine/adviceEngine.ts', 'MORNING-CHECK'] }, laterDates, t.name, rule, morningEffect),
        });
      } else {
        const when = next.scheduledDate === today ? 'vandaag' : next.scheduledDate === addDays(today, 1) ? 'morgen' : formatWeekdayDateNL(next.scheduledDate);
        // A test or race done easy is no longer a test: say what to do instead.
        const testLike = hasRole(t, 'test') || hasRole(t, 'race');
        const effect = testLike
          ? `Op benen met spierpijn loop je trager dan je kunt, en deze week is er geen goede latere dag voor ${t.name}. Voel je ${when === 'vandaag' ? 'het bij het inlopen' : `${when} bij het opstaan`} nog spierpijn in je benen, loop dan rustig in plaats van te testen; de test komt dan terug in een volgende week. Zit het alleen in je bovenlichaam, tik dat aan in je ochtendcheck; dan vervalt dit advies.`
          : t.type === 'strength'
            ? `Deze week is er geen goede latere dag voor ${t.name}. Doe ${when} de korte versie, met lichtere gewichten en ruim reserve (zeker 3 herhalingen over).`
            : `Deze week is er geen goede latere dag voor ${t.name}. Doe ${when} de korte versie, rustig (RPE 3 tot 4).`;
        const title = testLike ? `${reason}: ${t.name} ${when}` : `${reason}: ${t.name} ${when} rustig`;
        out.push({ id: `morning:${today}:${next.id}`, trigger: 'session_too_hard', ruleId: 'MORNING-CHECK', priority: 3, title, effect, why: rule });
      }
    } else if (sig.rest) {
      // The mission card keeps today's easy session. Say so, instead of advising a walk next to a card that still
      // shows the run.
      const kept = inputs.plannedSessions
        .filter((s) => s.scheduledDate === today && s.status !== 'skipped' && !loggedIds.has(s.id))
        .map((s) => templateById.get(s.templateId))
        .filter((t): t is SessionTemplate => !!t && t.type !== 'recovery');
      const effect = kept.length > 0
        ? `Er staat vandaag niets zwaars. ${kept.map((t) => t.name).join(' en ')} blijft op je kaart staan, omdat hij rustig is. Doe hem kort en stop als het inlopen zwaar voelt. Liever wandelen of rustig fietsen? Sla hem dan over; dat is vandaag genoeg.`
        : 'Er staat vandaag niets zwaars. Houd het zo: een wandeling of rustig fietsen is genoeg.';
      out.push({ id: `morning:${today}:rest`, trigger: 'session_too_hard', ruleId: 'MORNING-CHECK', priority: 2, title: 'Een rustige dag', effect, why: rule });
    }
  } else if (sig.negatives === 1) {
    const next = inputs.plannedSessions.find((s) => heavy(s, 0));
    if (next) {
      const t = templateById.get(next.templateId)!;
      // A test or race has no short version.
      const testLike = hasRole(t, 'test') || hasRole(t, 'race');
      const effect = testLike
        ? `Eén signaal is geen reden om ${t.name} te laten vallen. Loop hem liefst vroeg op de dag en neem ruim de tijd voor het inlopen. Voelt dat zwaarder dan normaal, loop dan rustig in plaats van te testen; de test komt dan terug in een volgende week.`
        : `Doe hem liefst vroeg op de dag, of kies de korte versie. Voelt het inlopen zwaarder dan normaal, ruil hem dan voor een rustige training.`;
      out.push({ id: `morning:${today}:one`, trigger: 'session_too_hard', ruleId: 'MORNING-CHECK', priority: 2, title: `Moe of slecht geslapen: ${t.name} vandaag`, effect, why: 'Eén signaal is nog geen reden om iets te schuiven; slaap en vermoeidheid wegen het zwaarst bij een harde training later op de dag (Craven e.a. 2022).' });
    }
  }

  if (tiredStreak(today, inputs.checkIns) >= 3) {
    out.push({ id: `morning-tired:${today}`, trigger: 'session_too_hard', ruleId: 'MORNING-CHECK', priority: 3, title: 'Drie ochtenden op rij moe', effect: 'Houd de komende 3 tot 4 dagen ongeveer een kwart minder minuten en geen harde trainingen. Daarna weer gewoon verder.', why: 'Recreatieve lopers die hun schema zo bijstelden op hun ochtendgevoel, gingen meer vooruit dan met een vast schema (Nuuttila e.a. 2022).' });
  }
  return out;
}

/**
 * The "a day later" half of the leg card, as a proposal with Akkoord. Undefined when this week has no good day: the
 * card then only offers Lichter. `fromOffset` is 2 after soreness, because then heavy legs wait one to two days.
 */
export function legEaseMoveAdvice(inputs: AdviceInputs, sessionId: string, reason: string, fromOffset: 1 | 2): Advice | undefined {
  return laterMoveAdvice(inputs, sessionId, {
    id: `leg-ease:${inputs.asOf}:${sessionId}`,
    ruleId: 'LEG-EASE',
    why: 'Met vermoeide benen levert een zware beendag of harde training minder op, en doortrainen mag. Een dag later kan helpen, en je kiest zelf.',
    reason,
  }, fromOffset);
}

// One training to the first good days after it, with the same checks as every other move: room, the 48-hour rule, and
// not next to another hard or leg-heavy session. Undefined when this week has no good day.
export interface LaterMoveSpec {
  id: string;
  ruleId: string;
  why: string;
  // Why the training moves, written on the change ("Spierpijn", "Twee van drie wijken af").
  reason: string;
}

export function laterMoveAdvice(inputs: AdviceInputs, sessionId: string, spec: LaterMoveSpec, fromOffset: 1 | 2): Advice | undefined {
  const templateById = new Map(inputs.templates.map((t) => [t.id, t]));
  const next = inputs.plannedSessions.find((s) => s.id === sessionId);
  const t = next ? templateById.get(next.templateId) : undefined;
  if (!next || !t) return undefined;
  const today = inputs.asOf;
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const heavy = (s: PlannedSession) => {
    const o = templateById.get(s.templateId);
    return !!o && o.type !== 'recovery' && s.status !== 'skipped' && !loggedIds.has(s.id) && s.scheduledDate >= today && daysBetween(today, s.scheduledDate) <= 14 && (isHardRun(o) || isLegHeavyTemplate(o));
  };
  const clear = (d: string) => !inputs.plannedSessions.some((o) => o.id !== next.id && (o.scheduledDate === d || o.scheduledDate === addDays(d, 1)) && heavy(o));
  const laterDates = catchUpDates(next, t, inputs, templateById, addDays(today, fromOffset), clear);
  const later = laterDates[0];
  if (!later) return undefined;
  // "Later" and not "een dag later": the first good day can be two days on, and the button names the day.
  const title = `${t.name} later`;
  const effectFor = (d: string) => `${t.name} van ${formatWeekdayDateNL(next.scheduledDate)} naar ${formatWeekdayDateNL(d)}.`;
  return {
    id: spec.id, trigger: 'session_too_hard', ruleId: spec.ruleId, priority: 4, title,
    effect: effectFor(later),
    why: spec.why,
    ...moveOptions(title, { plannedSessionId: next.id, action: 'move', fromDate: next.scheduledDate, toDate: later, reason: `${spec.reason} op ${formatWeekdayDateNL(today)}.`, generatedBy: ['engine/adviceEngine.ts', spec.ruleId] }, laterDates, t.name, spec.why, effectFor),
  };
}

/** The training the leg card speaks for today, when soreness is reported. */
export function legCardSessionOf(inputs: AdviceInputs): PlannedSession | undefined {
  return legEaseCardSession({ mode: inputs.legEase, today: inputs.asOf, plannedSessions: inputs.plannedSessions, templates: inputs.templates, logs: inputs.logs, injuries: inputs.injuries, checkIns: inputs.checkIns });
}

/**
 * The name of the training the leg card will speak for after this check-in. Only with soreness, and not on a day of
 * "op", because then the rest advice speaks.
 */
export function previewLegCard(inputs: AdviceInputs): string | undefined {
  const checkIn = checkInFor(inputs.asOf, inputs.checkIns);
  if (!checkIn || checkIn.allNormal) return undefined;
  const sig = morningSignals(checkIn, inputs.logs);
  if (sig.sore === 'none' || sig.rest) return undefined;
  const session = legCardSessionOf(inputs);
  return session ? inputs.templates.find((t) => t.id === session.templateId)?.name : undefined;
}

/**
 * What Vandaag will say about a check-in that is not saved yet: the same rule on the real planning, so that the sheet
 * never promises more than the advice does.
 */
export function previewMorningAdvice(inputs: AdviceInputs): Advice[] {
  return morningAdvice(inputs, new Map(inputs.templates.map((t) => [t.id, t])));
}

/** `legCard` is the name of the training the card Benen will speak for (previewLegCard). */
export function describeMorningPreview(advice: Advice[], legCard?: string): string {
  if (advice.length === 0 && !legCard) return 'Je planning blijft zoals hij is.';
  const shown = [...advice.map((a) => `"${a.title}"`), ...(legCard ? [`de kaart Benen voor ${legCard}`] : [])];
  return `Op Vandaag verschijnt dan: ${shown.join(' en ')}. ${PROPOSAL_LINE}`;
}

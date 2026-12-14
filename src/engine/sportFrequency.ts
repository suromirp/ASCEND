// ASCEND — "zoveel keer per week" per sport (Settings → Training →
// Sporten). Optional: without a number a sport stays on Automatisch and the
// weekly pattern + weekly planning decide. With a number, every upcoming
// week gets exactly that many sessions of the sport:
//
// - too few: the sport's lightest session is added on the best free day,
//   via the same Groep C placement search every other placement uses
//   (time per day, pairing preference, 48h leg-load spacing); the rest day
//   only when no other free day is clean (I-445, as scheduleFit.ts);
// - too many: the lightest not-yet-logged sessions come off first, so the
//   sport's key sessions (intervals, the long one) stay;
// - doesn't fit (no day with room, or only a day that clashes with leg
//   load): nothing is forced — the week keeps what fits and the proposal
//   says plainly where and why it didn't fit.
//
// Logged sessions always count and are never touched.

import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { Program } from '../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../models/goalEngineConfig';
import type { PlanChangeItem, PlanChangeProposal } from '../models/planChange';
import { dayHasRoomFor, respectsHeavySpacing } from './scheduler';
import { searchWeeklyPlacement, type PlacementRequest } from './candidatePlacement';
import { resolveEffectiveStressProfile } from './stressProfile';
import { templateSport, SPORT_LABEL, type Sport } from './sports';
import { weekDates, formatWeekdayDateNL } from '../utils/dates';
import { makeId } from '../utils/id';
import { restDatesOfWeek, searchRestDayLast } from './scheduleFit';

const LOAD_RANK: Record<string, number> = { none: 0, light: 1, moderate: 2, heavy: 3 };

function loadRank(template: SessionTemplate): number {
  return LOAD_RANK[resolveEffectiveStressProfile(template).lowerBodyLoad] ?? 2;
}

// The session ASCEND adds when a sport needs more: its lightest one
// (Easy Run, Bergconditie, Fietstocht), shortest as a tie-break.
export function lightestTemplateOf(sport: Sport, templates: SessionTemplate[]): SessionTemplate | undefined {
  return templates
    .filter((t) => templateSport(t) === sport)
    .sort((a, b) => loadRank(a) - loadRank(b) || a.durationVariants.full - b.durationVariants.full || a.id.localeCompare(b.id))[0];
}

export interface SportFrequencyInputs {
  sport: Sport;
  perWeek: number;
  plannedSessions: PlannedSession[];
  templates: SessionTemplate[];
  sessionLogs: SessionLog[];
  program: Program | null | undefined;
  dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>> | undefined;
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'];
  asOf: string;
  // De rustdag uit Instellingen (maandag is 1). Een sport gaat eerst naar een andere vrije dag, de rustdag is de uitweg,
  // net als bij het ontdubbelen (I-443, I-445). Zonder waarde geen voorkeur.
  restDay?: number;
}

export interface SportFrequencyResult {
  proposal: PlanChangeProposal;
  shortWeeks: number; // weeks where the target didn't fit
  restKeptWeeks: number; // weeks one short so the week keeps a day without training
  clashWeeks: number; // weeks where it only fit next to other leg load
}

// Houdt de week na een training op `date` nog een dag zonder training? Een herstelwandeling of wandeling telt als vrij.
function keepsADayOff(weekStart: string, date: string, week: readonly PlannedSession[], templateById: ReadonlyMap<string, SessionTemplate>): boolean {
  return weekDates(weekStart).some((d) => d !== date && !week.some((s) => s.scheduledDate === d && s.status !== 'skipped' && templateById.get(s.templateId)?.type !== 'recovery'));
}

export function computeSportFrequencyPlan(inputs: SportFrequencyInputs): SportFrequencyResult {
  const { sport, perWeek, plannedSessions, templates, sessionLogs, program, dailyTimeBudget, sameDayPairingPreference, asOf, restDay } = inputs;
  const label = SPORT_LABEL[sport];
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(sessionLogs.map((l) => l.plannedSessionId).filter(Boolean));
  const addTemplate = lightestTemplateOf(sport, templates);
  const isSport = (s: PlannedSession) => { const t = templateById.get(s.templateId); return t ? templateSport(t) === sport : false; };

  const items: PlanChangeItem[] = [];
  let shortWeeks = 0;
  let clashWeeks = 0;
  let firstShortWeek: string | undefined;
  let restKeptWeeks = 0;
  let firstRestKeptWeek: string | undefined;
  const weekStarts = [...new Set(plannedSessions.filter((s) => s.scheduledDate >= asOf).map((s) => s.weekStartDate))].sort();

  for (const weekStart of weekStarts) {
    let week = plannedSessions.filter((s) => s.weekStartDate === weekStart && s.status !== 'skipped');
    const family = week.filter(isSport);
    const count = family.length;

    if (count > perWeek) {
      const removable = family
        .filter((s) => !logged.has(s.id) && s.scheduledDate >= asOf)
        .sort((a, b) => loadRank(templateById.get(a.templateId)!) - loadRank(templateById.get(b.templateId)!) || b.scheduledDate.localeCompare(a.scheduledDate));
      for (const s of removable.slice(0, count - perWeek)) {
        items.push({ plannedSessionId: s.id, action: 'remove', reason: `${label}: ${perWeek}x per week ingesteld.`, generatedBy: ['engine/sportFrequency.ts'] });
      }
      continue;
    }

    if (count < perWeek && addTemplate) {
      let missing = perWeek - count;
      // Ook een opgegeven rustrij (status skipped) telt: de dag blijft de rustdag.
      const restDates = restDatesOfWeek(weekStart, restDay, plannedSessions.filter((s) => s.weekStartDate === weekStart), templateById);
      while (missing > 0) {
        // `spaced`: alleen dagen die de 48 uur van de weekcontrole houden (LEG-SPACING, I-446). Eerst zo, met de rustdag
        // als uitweg (I-445); pas als dat nergens past de oude zoekactie, en dan staat het als waarschuwing in het voorstel.
        // `keepRest`: na het toevoegen houdt de week een dag zonder training. Een frequentie eet nooit de laatste rustdag
        // op; dan liever een keer minder, met een melding in het voorstel (I-445, Lookout).
        const search = (withRestDay: boolean, spaced = true, keepRest = true) => {
          const provider = (t: SessionTemplate, tentative: { sessionOrDraft: string; date: string }[]) => {
            const tentativeSessions: PlannedSession[] = tentative.map((p, i) => ({ id: p.sessionOrDraft, templateId: t.id, scheduledDate: p.date, weekStartDate: weekStart, status: 'planned' as const, order: 1000 + i }));
            const all = [...week, ...tentativeSessions];
            return weekDates(weekStart).filter((d) => d >= asOf && (withRestDay || !restDates.has(d)) && !all.some((x) => x.scheduledDate === d && isSport(x))
              && (!keepRest || keepsADayOff(weekStart, d, all, templateById))
              && dayHasRoomFor(d, t, all, templateById, program, dailyTimeBudget, sameDayPairingPreference, asOf)
              && (!spaced || respectsHeavySpacing(d, t, all, templateById, sessionLogs)));
          };
          const toPlace: PlacementRequest[] = [{ template: addTemplate, source: 'strength-missing' }];
          return searchWeeklyPlacement(toPlace, week, provider, templateById, sessionLogs, new Map());
        };
        const placed = (r: ReturnType<typeof search>) => r.status === 'clean' || r.status === 'compromised';
        let result = searchRestDayLast(restDates, (withRestDay) => search(withRestDay));
        if (!placed(result)) result = search(true, false);
        const date = result.status === 'clean' || result.status === 'compromised' ? result.bestFound.placements[0]?.date : undefined;
        const clash = result.status === 'compromised' || (!!date && !respectsHeavySpacing(date, addTemplate, week, templateById, sessionLogs));
        if (!date) {
          // Alleen door de rustdag niet gepland: dat zegt het voorstel apart.
          if (placed(search(true, false, false))) {
            restKeptWeeks++;
            firstRestKeptWeek ??= weekStart;
          } else {
            shortWeeks++;
            firstShortWeek ??= weekStart;
          }
          break;
        }
        if (clash) clashWeeks++;
        items.push({
          action: 'add',
          newSessionDraft: { templateId: addTemplate.id, scheduledDate: date, weekStartDate: weekStart },
          reason: clash
            ? `${label}: ${perWeek}x per week ingesteld. Let op: dit is de minst slechte dag, hij valt dicht op andere beenbelasting.`
            : `${label}: ${perWeek}x per week ingesteld.`,
          generatedBy: ['engine/sportFrequency.ts'],
        });
        week = [...week, { id: `draft:${weekStart}:${missing}`, templateId: addTemplate.id, scheduledDate: date, weekStartDate: weekStart, status: 'planned', order: 1000 }];
        missing--;
      }
    }
  }

  const warnings: string[] = [];
  if (shortWeeks > 0) {
    warnings.push(`Past eigenlijk niet: in ${shortWeeks} ${shortWeeks === 1 ? 'week' : 'weken'} (vanaf ${formatWeekdayDateNL(firstShortWeek!)}) is geen dag met ruimte voor nog een ${label.toLowerCase()}sessie. Geef dagen meer tijd bij Trainingstijd per dag, sta meerdere trainingen op één dag toe, of kies een lager aantal.`);
  }
  if (restKeptWeeks > 0) {
    warnings.push(`In ${restKeptWeeks} ${restKeptWeeks === 1 ? 'week' : 'weken'} (vanaf ${formatWeekdayDateNL(firstRestKeptWeek!)}) een keer ${label.toLowerCase()} minder: anders blijft er geen rustdag over.`);
  }
  if (clashWeeks > 0) {
    warnings.push(`In ${clashWeeks} ${clashWeeks === 1 ? 'week' : 'weken'} kon het alleen dicht op andere zware beenbelasting.`);
  }
  const changed = items.length > 0;
  return {
    shortWeeks,
    restKeptWeeks,
    clashWeeks,
    proposal: {
      id: makeId('planchange'),
      trigger: 'strategy_changed',
      issue: `${label}: ${perWeek}x per week`,
      changes: items,
      alternatives: [],
      consequences: [
        changed
          ? `Elke komende week krijgt ${perWeek}x ${label.toLowerCase()}, waar het past.`
          : shortWeeks === 0 && restKeptWeeks === 0 ? `Je planning heeft al ${perWeek}x ${label.toLowerCase()} per week.` : '',
        ...warnings,
      ].filter(Boolean).join(' '),
      explanation: `${label} op ${perWeek}x per week gezet in Instellingen, Planning.`,
      createdAt: new Date().toISOString(),
    },
  };
}

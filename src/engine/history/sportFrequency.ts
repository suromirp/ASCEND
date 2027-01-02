// A fixed number of sessions per week for a sport; without a number the weekly pattern decides. Too few: the lightest
// session goes on the best free day, the rest day only as a last resort. Too many: the lightest open sessions go
// first, so the key ones stay. What does not fit is not forced, and the proposal says so. Logged sessions always count
// and are never touched.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { respectsHeavySpacing } from '../planning/scheduler';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import { searchWeeklyPlacement, type PlacementRequest } from '../planning/candidatePlacement';
import { resolveEffectiveStressProfile } from '../body/stressProfile';
import { templateSport, SPORT_LABEL, type Sport } from './sports';
import { weekDates, formatWeekdayDateNL } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { weekText } from '../../text/week';
import { inDutch } from '../../text/language';
import { restDatesOfWeek, searchRestDayLast } from '../planning/scheduleFit';

const LOAD_RANK: Record<string, number> = { none: 0, light: 1, moderate: 2, heavy: 3 };

function loadRank(template: SessionTemplate): number {
  return LOAD_RANK[resolveEffectiveStressProfile(template).lowerBodyLoad] ?? 2;
}

// The shortest one breaks a tie.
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
  // 1 is Monday. A sport goes to another free day first; the rest day is the last resort. Without a value there is no
  // preference.
  restDay?: number;
}

export interface SportFrequencyResult {
  proposal: PlanChangeProposal;
  // Weeks where the target did not fit.
  shortWeeks: number;
  // Weeks kept one short, so that a day without training remains.
  restKeptWeeks: number;
  // Weeks that keep more than you asked, because you fixed those trainings yourself.
  yoursWeeks: number;
  // Weeks where it only fitted next to other leg load.
  clashWeeks: number;
}

// Whether the week keeps a day without training after one on `date`. A recovery walk or a plain walk counts as free.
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
  let yoursWeeks = 0;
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
        .filter((s) => !logged.has(s.id) && s.scheduledDate >= asOf && s.lock?.by !== 'user')
        .sort((a, b) => loadRank(templateById.get(a.templateId)!) - loadRank(templateById.get(b.templateId)!) || b.scheduledDate.localeCompare(a.scheduledDate));
      const fixed = family.filter((s) => !logged.has(s.id) && s.scheduledDate >= asOf && s.lock?.by === 'user').length;
      if (fixed > 0 && removable.length < count - perWeek) yoursWeeks++;
      for (const s of removable.slice(0, count - perWeek)) {
        items.push({ plannedSessionId: s.id, action: 'remove', reason: `${label}: ${perWeek}x per week ingesteld.`, generatedBy: ['engine/sportFrequency.ts'] });
      }
      continue;
    }

    if (count < perWeek && addTemplate) {
      let missing = perWeek - count;
      // A rest row that was given up (status skipped) counts too: the day stays the rest day.
      const restDates = restDatesOfWeek(weekStart, restDay, plannedSessions.filter((s) => s.weekStartDate === weekStart), templateById);
      while (missing > 0) {
        // `spaced`: only days that keep the 48 hours of the week check, with the rest day as a last resort. Only when
        // nothing fits that way does the wider search run, and then the proposal warns. `keepRest`: a frequency never
        // uses up the last day without training; it goes one short instead, and the proposal says so.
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
          // Left out only because of the rest day: the proposal says that separately.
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
            ? `${label}: ${perWeek}x per week ingesteld. Let op: dit is de minst slechte dag, hij valt dicht op een andere zware training.`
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
    warnings.push(`In ${restKeptWeeks} ${restKeptWeeks === 1 ? 'week' : 'weken'} (vanaf ${formatWeekdayDateNL(firstRestKeptWeek!)}) een keer ${label.toLowerCase()} minder: anders blijft er geen lege dag over.`);
  }
  if (clashWeeks > 0) {
    warnings.push(`In ${clashWeeks} ${clashWeeks === 1 ? 'week' : 'weken'} kon het alleen dicht op een andere zware training.`);
  }
  if (yoursWeeks > 0) warnings.push(inDutch(() => weekText.sportKeptYours(yoursWeeks)));
  const changed = items.length > 0;
  return {
    shortWeeks,
    restKeptWeeks,
    clashWeeks,
    yoursWeeks,
    proposal: {
      id: makeId('planchange'),
      trigger: 'strategy_changed',
      issue: `${label}: ${perWeek}x per week`,
      changes: items,
      alternatives: [],
      consequences: [
        changed
          ? `Elke komende week krijgt ${perWeek}x ${label.toLowerCase()}, waar het past.`
          : shortWeeks === 0 && restKeptWeeks === 0 && yoursWeeks === 0 ? `Je planning heeft al ${perWeek}x ${label.toLowerCase()} per week.` : '',
        ...warnings,
      ].filter(Boolean).join(' '),
      explanation: `${label} op ${perWeek}x per week gezet in Instellingen, Mijn week.`,
      createdAt: new Date().toISOString(),
    },
  };
}

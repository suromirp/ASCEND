// The summary for the Android home screen widget. The web app writes it to the device after every planning change,
// and the widget shows "Open ASCEND" when the date is not today. It is visible on a lock screen, so illness is never
// named.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { deriveSessionStatus } from '../history/sessionStatus';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import type { IllnessEpisode } from '../../models/illness';
import { activeIllness, isHeavySession } from '../body/illness';
import type { LeavePeriod } from '../../models/leave';
import { leaveLabelOn, ownTrainingOn } from '../week/leave';
import { sportKind, type SportKind } from '../history/sportKind';
import { addDays } from '../../utils/dates';

export interface WidgetSummary {
  date: string;
  // The training, "Rustdag", "Vakantie", or "Rust vandaag" when ill.
  title: string;
  minutes?: number;
  /** For the icon; rest, vacation and illness are 'rest'. */
  kind: WidgetKind;
  done?: boolean;
  tomorrow?: string;
  /** Rest or vacation; excludes `tomorrow`. */
  tomorrowRest?: boolean;
}

type WidgetKind = SportKind;

export interface WidgetInput {
  today: string;
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templateById: ReadonlyMap<string, SessionTemplate>;
  program: Program | null | undefined;
  leavePeriods: readonly LeavePeriod[] | undefined;
  illnessEpisodes: readonly IllnessEpisode[] | undefined;
}

export function widgetSummary(input: WidgetInput): WidgetSummary {
  const { today, sessions, logs, templateById, program } = input;
  const date = today;
  const periods = input.leavePeriods ? [...input.leavePeriods] : undefined;
  const label = leaveLabelOn(today, periods);
  if (label?.kind === 'off' && !ownTrainingOn(today, sessions)) return { date, title: label.title, kind: 'rest', ...tomorrowOf(input, periods) };

  const illness = activeIllness(input.illnessEpisodes ? [...input.illnessEpisodes] : undefined);
  const mine = sessions
    .filter((s) => s.scheduledDate === today && s.status !== 'skipped')
    .sort((a, b) => a.order - b.order);
  const open = mine.find((s) => {
    const t = templateById.get(s.templateId);
    if (!t || t.type === 'recovery') return false;
    if (deriveSessionStatus(s, [...logs]).status === 'completed') return false;
    if (illness && (illness.kind !== 'above_neck' || isHeavySession(t))) return false;
    return true;
  });
  const template = open ? templateById.get(open.templateId) : undefined;
  const tomorrow = tomorrowOf(input, periods);
  if (open && template) {
    return { date, title: template.name, minutes: resolveEffectiveFullDuration(template, open.scheduledDate, program), kind: sportKind(template), ...tomorrow };
  }
  // Nothing about tomorrow when ill: it is not known yet and does not belong on a lock screen.
  if (illness) return { date, title: 'Rust vandaag', kind: 'rest' };
  const doneSession = mine.find((s) => {
    const t = templateById.get(s.templateId);
    return !!t && t.type !== 'recovery' && deriveSessionStatus(s, [...logs]).status === 'completed';
  });
  const doneTemplate = doneSession ? templateById.get(doneSession.templateId) : undefined;
  if (doneSession && doneTemplate) {
    return { date, title: doneTemplate.name, minutes: resolveEffectiveFullDuration(doneTemplate, doneSession.scheduledDate, program), kind: sportKind(doneTemplate), done: true, ...tomorrow };
  }
  return { date, title: 'Rustdag', kind: 'rest', ...tomorrow };
}

function tomorrowOf(input: WidgetInput, periods: LeavePeriod[] | undefined): Pick<WidgetSummary, 'tomorrow' | 'tomorrowRest'> {
  const day = addDays(input.today, 1);
  if (leaveLabelOn(day, periods)?.kind === 'off' && !ownTrainingOn(day, input.sessions)) return { tomorrowRest: true };
  const next = input.sessions
    .filter((s) => s.scheduledDate === day && s.status !== 'skipped')
    .sort((a, b) => a.order - b.order)
    .map((s) => input.templateById.get(s.templateId))
    .find((t) => !!t && t.type !== 'recovery');
  return next ? { tomorrow: next.name } : { tomorrowRest: true };
}

export function widgetShows(summary: WidgetSummary | undefined, today: string): boolean {
  return !!summary && summary.date === today;
}

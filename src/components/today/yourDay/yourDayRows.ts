// Whether the rows of "Je dag" are there today. The rows use these same hooks, so the count and the row cannot drift
// apart.

import { createElement } from 'react';
import { useNavigate } from 'react-router-dom';
import { isCreatineDay, resolveCreatine } from '../../../engine/core/creatine';
import { notificationPort } from '../../../integrations/notifications';
import { creatineText } from '../../../text/creatine';
import { useAppData } from '../../../state/AppDataContext';
import { checkInFor, shouldAskCheckIn } from '../../../engine/body/wellbeing';
import { morningFromMinutes } from '../../../engine/settings/overviewSettings';
import { freshLinkedWeight, weightDue, weightsInUse, WEIGHT_REMINDER_DAYS } from '../../../engine/body/bodyWeight';
import { activeIllness } from '../../../engine/body/illness';
import { journeyWeeksLeft, taskDates } from '../../../engine/goals/journey';
import { isLastJourneyWeek, journeyRowOnToday, journeyWhenText, resolveJourneyOnToday } from '../../../engine/today/yourDay';
import { formatDateNL, todayISO, weekdayLongNL } from '../../../utils/dates';
import { BLOCK_END_ROUTE, useBlockEnded } from '../../forge/program/useStrengthBlock';
import { useJourney } from '../../route/journey/useJourney';
import { BlockEndRow, type YourDayEntry } from './DayRow';

// `pain`: only the open question about a painful spot; that one never goes behind "Nog".
export function useCheckInRow({ painOnly = false, hideTodo = false }: { painOnly?: boolean; hideTodo?: boolean } = {}): { shown: boolean; done: boolean; pain: boolean } {
  const { settings, sessionLogs, plannedSessions, templates } = useAppData();
  const today = todayISO();
  const existing = checkInFor(today, settings.morningCheckIns);
  const ask = shouldAskCheckIn(today, settings.morningCheckIns, sessionLogs, plannedSessions, templates);
  const hidden = (!ask && !existing)
    || (!existing && !painOnly && new Date().getHours() * 60 + new Date().getMinutes() < morningFromMinutes(settings.overviews))
    || hideTodo;
  return { shown: !hidden, done: !!existing, pain: !hidden && !existing && painOnly };
}

export function useWeightRow(): { shown: boolean } {
  const { settings } = useAppData();
  const today = todayISO();
  const entries = weightsInUse(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect);
  if (activeIllness(settings.illnessEpisodes) || !weightDue(entries, settings.weightReminderSnoozedAt, today, settings.weightReminderDays ?? WEIGHT_REMINDER_DAYS)) return { shown: false };
  // The weight comes from a linked source and is recent, so there is nothing to ask.
  if (freshLinkedWeight(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect, today)) return { shown: false };
  return { shown: true };
}

// The creatine reminder as a line, only where no notification can come at a set time (the website, an iPhone).
export function useCreatineRow(): { line: string | undefined } {
  const { settings, plannedSessions, templates } = useAppData();
  const { mode } = resolveCreatine(settings);
  if (mode === 'off' || notificationPort().timed) return { line: undefined };
  const today = isCreatineDay(mode, todayISO(), { planned: plannedSessions, templateById: new Map(templates.map((t) => [t.id, t])), episodes: settings.illnessEpisodes });
  return { line: today ? (mode === 'daily' ? creatineText.rowDaily : creatineText.rowTraining) : undefined };
}

// Whether the trek task is there today, with its line ("kan nog tot zondag") and whether it is the last week.
export function useJourneyRow() {
  const { settings } = useAppData();
  const journey = useJourney();
  const { pick, goalDate } = journey;
  const today = todayISO();
  const weeksLeft = goalDate ? journeyWeeksLeft(today, goalDate) : 0;
  const shown = !!goalDate && journeyRowOnToday(pick, weeksLeft, resolveJourneyOnToday(settings.journeyOnToday));
  const when = shown && pick && goalDate
    ? journeyWhenText(pick.task.window, weeksLeft, taskDates(pick.task, goalDate).closesOn, weekdayLongNL, formatDateNL)
    : undefined;
  const lastWeek = !!pick && isLastJourneyWeek(pick.task.window, weeksLeft);
  return { shown, done: pick?.state === 'done', when, lastWeek, journey };
}

// A finished strength block: the way to its review, until you answer it.
export function useBlockEndRows(): YourDayEntry[] {
  const navigate = useNavigate();
  if (!useBlockEnded()) return [];
  const open = () => navigate(BLOCK_END_ROUTE.to, { state: BLOCK_END_ROUTE.state });
  return [{ key: 'block', kind: 'block', done: false, word: 'krachtblok', node: createElement(BlockEndRow, { onClick: open }) }];
}

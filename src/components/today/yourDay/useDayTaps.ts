import { useNavigate } from 'react-router-dom';
import { dayOpens, tomorrowEntryOf, tomorrowText } from '../../../engine/today/yourDay';
import type { WeekPlan } from '../../../engine/week/dayPlan';
import type { Program } from '../../../models/program';
import type { PlannedSession } from '../../../models/training';
import { weekText } from '../../../text/week';
import { addDays, mondayOfWeek, weekdayLongNL } from '../../../utils/dates';

/** "Morgen: ...", with what a tap on it opens when there is something to open. */
export interface TomorrowLine {
  text: string;
  open?: () => void;
}

/** What Vandaag asks of Week: the week of a day, and the training whose sheet opens there. */
export interface WeekAsk {
  week: string;
  open?: string;
}

/**
 * A day in the bar of Vandaag and the line about tomorrow open what stands there. Today opens here; another day opens in
 * Week, because only its sheet knows about catching up, merging and two leg days in a row.
 */
export function useDayTaps(plan: WeekPlan, today: string, program: Program | null | undefined, openSession: (session: PlannedSession) => void) {
  const navigate = useNavigate();
  const tapOf = (date: string) => {
    const opens = dayOpens(plan.day(date));
    const toWeek = (open?: string) => navigate('/week', { state: { week: mondayOfWeek(date), ...(open ? { open } : {}) } satisfies WeekAsk });
    if (opens === 'week') return { hint: weekText.openWeek(weekdayLongNL(date)), open: () => toWeek() };
    return {
      hint: weekText.openDay(opens.name, weekdayLongNL(date), opens.done),
      open: () => (date === today ? openSession(opens.session) : toWeek(opens.session.id)),
    };
  };
  const next = plan.day(addDays(today, 1));
  const tomorrow = tomorrowEntryOf(next, program);
  const tomorrowLine: TomorrowLine = {
    text: weekText.tomorrow(tomorrowText(tomorrow)),
    // A rest day or an empty day stays text: there is nothing to open.
    ...(tomorrow.kind === 'training' || tomorrow.kind === 'walk' ? { open: tapOf(next.date).open } : {}),
  };
  return { tomorrow, tomorrowLine, stripTap: new Map(plan.days.map((d) => [d.date, tapOf(d.date)])) };
}

import { useNavigate } from 'react-router-dom';
import { dayOpens, tomorrowEntryOf, tomorrowText } from '../../../engine/today/yourDay';
import type { WeekPlan } from '../../../engine/week/dayPlan';
import type { Program } from '../../../models/program';
import type { PlannedSession } from '../../../models/training';
import { weekText } from '../../../text/week';
import { addDays, weekdayLongNL } from '../../../utils/dates';

/** "Morgen: ...", with what a tap on it opens when there is something to open. */
export interface TomorrowLine {
  text: string;
  open?: () => void;
}

/** A day in the bar of Vandaag and the line about tomorrow open what stands there. */
export function useDayTaps(plan: WeekPlan, today: string, program: Program | null | undefined, openSession: (session: PlannedSession) => void) {
  const navigate = useNavigate();
  const tapOf = (date: string) => {
    const opens = dayOpens(plan.day(date));
    return opens === 'week'
      ? { hint: weekText.openWeek(weekdayLongNL(date)), open: () => navigate('/week') }
      : { hint: weekText.openDay(opens.name, weekdayLongNL(date)), open: () => openSession(opens.session) };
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

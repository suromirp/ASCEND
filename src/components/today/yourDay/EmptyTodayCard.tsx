import { REST_DAY_COPY } from '../../../data/restDayCopy';
import type { EmptyDayKind } from '../../../engine/week/emptyDay';
import { weekText } from '../../../text/week';
import { TrainAnywayButton } from '../TrainAnyway';
import { QuietDayCard } from './QuietDayCard';
import type { TomorrowLine } from './useDayTaps';

// The card of a day without anything planned. The goal comes first, then a holiday, then what happened to today.
export function EmptyTodayCard({ underway, pastText, onHoliday, takenOff, ill, kind, pause, notStarted, tomorrow }: {
  // The title while the main goal is going on.
  underway?: string;
  // The body once the main goal lies behind you.
  pastText?: string;
  onHoliday: boolean;
  // The training of today was taken off the plan.
  takenOff: boolean;
  ill: boolean;
  kind: EmptyDayKind;
  // After a long pause: how long you did not train.
  pause?: string;
  // Before the plan begins.
  notStarted?: { title: string; body: string };
  tomorrow?: TomorrowLine;
}) {
  const text = weekText.emptyToday;
  const words = underway !== undefined ? { title: underway, body: text.underway }
    : pastText !== undefined ? { title: text.goalPast, body: pastText }
    : onHoliday ? text.holiday
    : takenOff ? { title: text.takenOff.title, body: ill ? text.takenOff.ill : text.takenOff.body }
    : notStarted ?? { title: weekText.empty[kind], body: kind === 'rest' ? pause ?? REST_DAY_COPY.valley : text.nothing };
  const canTrain = underway === undefined && pastText === undefined && !takenOff && !notStarted && kind !== 'ill';
  return <QuietDayCard title={words.title} body={words.body} tomorrow={tomorrow} action={canTrain ? <TrainAnywayButton /> : undefined} />;
}

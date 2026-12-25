// The rows under "Pas aan" that every live goal screen has. Each opens in place, one at a time.

import { useId } from 'react';
import { MAX_GOAL_NAME } from '../../../engine/goals/goalDraft';
import { PRIORITY_NAME } from '../../../engine/goals/goalLabels';
import { PRIORITY_RULE } from '../../../engine/goals/goalList';
import { START_ANSWERS, type StartAnswer } from '../../../engine/planning/beginnerQuestion';
import { GOAL_PRIORITIES, type GoalPriority } from '../../../models/goals';
import { ladderText } from '../../../text/ladder';
import { runGoalText } from '../../../text/runGoal';
import { formatDateNL, formatWeekdayDateNL } from '../../../utils/dates';
import { ChoicePills } from '../../core/stage/ChoicePills';
import { PictureChoice } from '../../core/stage/PictureChoice';
import { GoRow, OpenRow } from '../../core/stage/rows';
import { StartPicture } from './StartPicture';
import { rowOf, type GoalScreen } from './useGoalScreen';

const DIM = { color: 'var(--color-ink-dim)' };
const FIELD = 'min-h-[48px] w-full rounded-xl border px-3 text-base';
const fieldStyle = { background: 'var(--color-charcoal)', borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' };

/** Whether you have been training lately, as three pictures. Without `value` nothing is chosen: the app never fills it in. */
export function StartChoice({ value, onChange }: { value?: StartAnswer; onChange: (answer: StartAnswer) => void }) {
  const text = ladderText.ask;
  return (
    <PictureChoice<StartAnswer>
      label={text.title}
      value={value}
      options={START_ANSWERS.map((answer) => ({ value: answer, label: text[answer], sub: text.notes[answer], picture: (on) => <StartPicture answer={answer} on={on} /> }))}
      onChange={onChange}
    />
  );
}

/** Your answer, once it is given. Before that the question has a tile of its own. */
export function BeginnerRow<Row extends string>({ screen: s }: { screen: GoalScreen<Row> }) {
  const text = ladderText.ask;
  if (s.answer === undefined || !s.start) return null;
  return (
    <OpenRow title={runGoalText.regular} value={text[s.start]} {...rowOf(s, 'beginner')}>
      <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{text.title}</p>
      <StartChoice value={s.start} onChange={s.pickStart} />
      <p className="text-sm" style={DIM}>{s.answer ? text.calmLine : text.normalLine}</p>
    </OpenRow>
  );
}

const ToQuestion = ({ onClick }: { onClick: () => void }) => <div className="-mb-4 -mr-4"><GoRow title={runGoalText.clash.toQuestion} onClick={onClick} /></div>;

/** The day itself, with how far away it is. */
export function WhenField<Row extends string>({ screen: s, title }: { screen: GoalScreen<Row>; title: string }) {
  const id = useId();
  const { date, weeks = 0 } = s;
  // The day of a goal that began already may stay.
  const began = !!s.goal?.targetDate && s.goal.targetDate < s.today;
  return (
    <>
      <input id={`${id}-date`} type="date" aria-label={title} value={date} min={began ? undefined : s.today} onChange={(e) => s.pickDate(e.target.value)} className={FIELD} style={fieldStyle} />
      {weeks > 0 && <p className="text-sm tabular-nums" style={DIM}>{runGoalText.dayIn(formatWeekdayDateNL(date), weeks)}</p>}
      {s.waitsForAnswer && <ToQuestion onClick={s.toQuestion} />}
    </>
  );
}

export function WhenRow<Row extends string>({ screen: s, title }: { screen: GoalScreen<Row>; title: string }) {
  return (
    <OpenRow title={title} value={s.date ? formatDateNL(s.date) : runGoalText.pickDate} {...rowOf(s, 'when')}>
      <WhenField screen={s} title={title} />
    </OpenRow>
  );
}

/** How important a new goal is, and its name. */
export function LabelAndNameRows<Row extends string>({ screen: s }: { screen: GoalScreen<Row> }) {
  const text = runGoalText;
  const id = useId();
  const { priority } = s;
  const { name } = s.stored ?? s.draft;
  return (
    <>
      {priority && (
        <OpenRow title={text.importance} value={PRIORITY_NAME[priority]} {...rowOf(s, 'importance')}>
          <ChoicePills<GoalPriority> label={text.importance} value={priority} options={GOAL_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_NAME[p] }))} onChange={s.pickPriority} />
          <p className="text-sm" style={s.clashNote ? { color: 'var(--color-ink)' } : DIM}>{s.clashNote ?? PRIORITY_RULE[priority]}</p>
          {s.clashOpen && <ToQuestion onClick={s.toQuestion} />}
        </OpenRow>
      )}
      <OpenRow title={text.name} value={name} {...rowOf(s, 'name')}>
        <label htmlFor={`${id}-name`} className="text-sm" style={DIM}>{text.nameField}</label>
        <input id={`${id}-name`} type="text" value={s.name} maxLength={MAX_GOAL_NAME} placeholder={name} onChange={(e) => s.pickName(e.target.value)} className={FIELD} style={fieldStyle} />
      </OpenRow>
    </>
  );
}

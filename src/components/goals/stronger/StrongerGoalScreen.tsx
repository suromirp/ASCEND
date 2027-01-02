// The goal "Sterker worden", new or changed: one screen that opens on a ready proposal, in the frame of a race and a trek
// (live/). One Akkoord stores the goal and a strength block with the aim "Maximale kracht"; one "Ongedaan maken" takes both
// back. A step is a target weight: it changes no training, it only tells the meter how far you are.

import { useEffect, useMemo, useRef, useState } from 'react';
import { detailsFromGoal } from '../../../engine/goals/goalDraft';
import { nextSteps, targetOfStep } from '../../../engine/forge/program/strengthNextStep';
import { lengthChoices, NO_LENGTH } from '../../../engine/forge/program/strengthBlockDraft';
import { trainingDays } from '../../../engine/forge/program/strengthBlockWizard/weekBars';
import { MIN_DAYS } from '../../../engine/forge/program/strengthBlockWizard/wizardTrainings';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { strengthTrainingOn } from '../../../engine/forge/program/strengthTraining';
import type { StrengthTarget } from '../../../engine/forge/program/strengthTargetsDraft';
import type { GoalDetails } from '../../../models/goals';
import { useAppData } from '../../../state/AppDataContext';
import { ACCEPT_FAILED } from '../../../storage/forge/strengthBlockAccept';
import { strongerGoalText } from '../../../text/strongerGoal';
import { formatWeekdayDayMonthNL } from '../../../utils/dates';
import { ChoicePills } from '../../core/stage/ChoicePills';
import { OpenRow, StepperRow } from '../../core/stage/rows';
import { DataTile, ListTile, NoteTile } from '../../core/stage/tiles';
import { useWizard } from '../../forge/strengthBlock/useWizard';
import { WeekBars } from '../../forge/strengthBlock/WeekBars';
import { GoalStage } from '../live/GoalStage';
import { LabelAndNameRows } from '../live/goalRows';
import { useGoalScreen, type GoalScreenProps } from '../live/useGoalScreen';
import { NextSteps } from './NextSteps';

const START = { aim: 'kracht', apart: true } as const;
const DIM = { color: 'var(--color-ink-dim)' };
const NOTICE_TRIES = 20;
const NOTICE_WAIT_MS = 50;

export function StrongerGoalScreen(props: GoalScreenProps) {
  const { goal, initialDetails, onBack } = props;
  const { sessionLogs, settings, recentChange, undoRecentChange } = useAppData();
  const text = strongerGoalText;
  const w = useWizard(START);
  const today = w.today;
  const [was] = useState(() => (goal ? detailsFromGoal(goal) : undefined));
  const profile = useMemo(() => resolveStrengthSettings(settings.strengthModel).profile, [settings.strengthModel]);
  const steps = useMemo(() => nextSteps(sessionLogs, today, profile), [sessionLogs, today, profile]);
  // A new goal opens with every step taken; a goal you change opens on what it holds.
  const [targets, setTargets] = useState<StrengthTarget[]>(() => was?.strengthTargets ?? initialDetails?.strengthTargets ?? steps.map(targetOfStep));
  const [blockOpen, setBlockOpen] = useState(false);
  const details: GoalDetails = useMemo(() => {
    const { strengthTargets: _old, ...rest } = { ...initialDetails, ...was };
    void _old;
    return targets.length > 0 ? { ...rest, strengthTargets: targets } : rest;
  }, [initialDetails, was, targets]);

  // With strength training off there is no block to make; the goal still stands.
  const strengthOn = strengthTrainingOn(settings);
  const withBlock = strengthOn && w.changed && !!w.proposal;

  // The notice and its undo as they are after the goal was stored, not as they were when Akkoord was tapped.
  const latest = useRef({ recentChange, undoRecentChange });
  const goalSame = useRef(false);
  useEffect(() => { latest.current = { recentChange, undoRecentChange }; });

  const s = useGoalScreen<never>(props, {
    tile: 'stronger', details, was, mayStayEmpty: was, firstDay: () => '', dateless: true, alsoChanges: withBlock,
    then: async (changeId) => {
      if (!withBlock) return undefined;
      const outcome = await w.accept(changeId);
      if (outcome.saved) return undefined;
      // Anything but a clean failure may have stored part of the block, so the goal stays and the sentence says so.
      if (outcome.note !== ACCEPT_FAILED) return text.blockHalf;
      // Only the block was to change, so nothing of the goal was stored.
      if (goalSame.current) return ACCEPT_FAILED;
      // The goal's notice carries its undo. It is set a moment after the goal is stored, so wait for it, but not long.
      for (let i = 0; i < NOTICE_TRIES && latest.current.recentChange?.id !== changeId; i++) await new Promise((resolve) => setTimeout(resolve, NOTICE_WAIT_MS));
      const { recentChange: now, undoRecentChange: undo } = latest.current;
      if (now?.id !== changeId || now.failed) return text.goalStays;
      await undo();
      // The undo says so itself when the goal could not go back.
      for (let i = 0; i < NOTICE_TRIES && latest.current.recentChange?.id === changeId; i++) await new Promise((resolve) => setTimeout(resolve, NOTICE_WAIT_MS));
      return latest.current.recentChange ? text.goalStays : text.blockFailed;
    },
  });

  useEffect(() => { if (!s.saving) goalSame.current = !!goal && s.unchanged; });

  const { draft, week, room, proposal } = w;
  if (!draft || !proposal) return null;
  const days = week?.days ?? [];
  const training = trainingDays(days);
  const running = w.running && !w.asNew ? w.strategy : undefined;
  const lengths = lengthChoices(running, today);
  const noLength = draft.weeks === NO_LENGTH;
  const more = room?.more;

  const runs = w.runs.gone > 0 ? text.bar.runsGone(w.runs.gone) : w.runs.moved > 0 ? text.bar.runsMove : days.some((d) => d.parts.some((p) => p.sport === 'run')) ? text.bar.runsStay : '';
  const goalLine = s.moves ? s.line : '';
  // What the goal itself does to your runs stands in the list "Wat er verandert"; here one sentence says it does.
  const own = withBlock && week
    ? [text.bar.after(draft.days, formatWeekdayDayMonthNL(week.monday)), w.effect?.warning || (s.moves ? text.bar.runsLength : runs)].filter(Boolean).join(' ')
    : goalLine || (goal ? text.bar.stepsOnly : strengthOn ? text.bar.goalOnly : text.bar.offOnly);
  // A question of the plan, something missing or a proposal still in the making keeps its own sentence.
  const settled = !s.blocked && s.fresh && !!s.plan && !s.waitsForRaces && !s.clashOpen && (!s.unchanged || withBlock);
  const screen = { ...s, line: settled ? own : s.line, canAgree: s.canAgree && (!withBlock || (w.canAccept && !w.busy)) };

  return (
    <GoalStage<never>
      screen={screen}
      hero={strengthOn
        ? { label: withBlock ? text.proposal : text.current, value: { number: draft.days, unit: text.perWeek }, caption: !withBlock ? text.captionSame : noLength ? text.captionOpen : text.caption(draft.weeks) }
        : { value: { sentence: s.draft.name }, caption: text.bar.offOnly }}
      countdown={false}
      onBack={onBack}
      road={(
        <>
          <NextSteps steps={steps} targets={targets} logs={sessionLogs} today={today} profile={profile} onChange={(next) => { s.change(); setTargets(next); }} />
          {strengthOn && (
            <DataTile
              title={text.week.title}
              caption={text.week.caption(training, 7 - training)}
              rows={(
                <OpenRow title={text.week.adjust} sub={text.week.adjustSub} open={blockOpen} onToggle={() => setBlockOpen((v) => !v)}>
                  <div className="-mr-4">
                    <StepperRow title={text.week.times} value={draft.days} lessLabel={text.week.lessTimes} moreLabel={text.week.moreTimes}
                      {...(draft.days > MIN_DAYS ? { onLess: () => { s.change(); w.set({ ...draft, days: draft.days - 1 }); } } : {})}
                      {...(more !== undefined ? { onMore: () => { s.change(); w.set({ ...draft, days: more }); } } : {})} />
                  </div>
                  {room?.line && <p className="text-sm" style={DIM}>{room.line}</p>}
                  <ChoicePills<number> label={text.week.length} value={draft.weeks} options={lengths.map((n) => ({ value: n, label: n === NO_LENGTH ? text.week.noLength : text.week.weeks(n) }))} onChange={(weeks) => { s.change(); w.set({ ...draft, weeks }); }} />
                  <p className="text-sm" style={DIM}>{text.week.later}</p>
                </OpenRow>
              )}
            >
              <WeekBars days={days} />
            </DataTile>
          )}
        </>
      )}
      notes={<NoteTile>{steps.length === 0 && targets.length === 0 ? text.noteEmpty : text.note}</NoteTile>}
      adjust={<ListTile><LabelAndNameRows<never> screen={s} /></ListTile>}
    />
  );
}

// The goal "Sterker worden", new or changed: one screen that opens on a ready proposal, in the frame of a race and a trek
// (live/). One Akkoord stores the goal and a strength block with the aim "Maximale kracht"; one "Ongedaan maken" takes both
// back. A step is a target weight: it changes no training, it only tells the meter how far you are.

import { useEffect, useMemo, useRef, useState } from 'react';
import { detailsFromGoal } from '../../../engine/goals/goalDraft';
import { nextSteps, targetOfStep } from '../../../engine/forge/program/strengthNextStep';
import { lengthChoices, NO_LENGTH } from '../../../engine/forge/program/strengthBlockDraft';
import { NO_CHANGE_LINE } from '../../../engine/forge/program/strengthBlockChange';
import { trainingDays } from '../../../engine/forge/program/strengthBlockWizard/weekBars';
import { MIN_DAYS } from '../../../engine/forge/program/strengthBlockWizard/wizardTrainings';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { strengthTrainingOn } from '../../../engine/forge/program/strengthTraining';
import type { StrengthTarget } from '../../../engine/forge/program/strengthTargetsDraft';
import type { GoalDetails } from '../../../models/goals';
import { useAppData } from '../../../state/AppDataContext';
import { ACCEPT_FAILED } from '../../../storage/forge/strengthBlockAccept';
import { strengthBlockText } from '../../../text/strengthBlock';
import { strongerGoalText } from '../../../text/strongerGoal';
import { formatDateNL, formatWeekdayDayMonthNL } from '../../../utils/dates';
import { TextButton } from '../../core/TextButton';
import { ChoicePills } from '../../core/stage/ChoicePills';
import { OpenRow, StepperRow } from '../../core/stage/rows';
import { DataTile, ListTile, NoteTile } from '../../core/stage/tiles';
import { useWizard } from '../../forge/strengthBlock/useWizard';
import { WeekBars } from '../../forge/strengthBlock/WeekBars';
import { APPLIED_NOTE } from '../horizonOutcome';
import { GoalStage } from '../live/GoalStage';
import { LabelAndNameRows, WhenField } from '../live/goalRows';
import { rowOf, useGoalScreen, type GoalScreenProps } from '../live/useGoalScreen';
import { NextSteps } from './NextSteps';

const START = { aim: 'kracht', apart: true } as const;
const DIM = { color: 'var(--color-ink-dim)' };
const NOTICE_TRIES = 20;
const NOTICE_WAIT_MS = 50;

export function StrongerGoalScreen(props: GoalScreenProps) {
  const { goal, initialDetails, onBack } = props;
  const { sessionLogs, settings, recentChange, undoRecentChange, trainingGoals } = useAppData();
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

  // The notice, its undo and the goals as they are after the goal was stored, not as they were when Akkoord was tapped.
  const latest = useRef({ recentChange, undoRecentChange, trainingGoals, id: '' });
  const until = async (done: () => boolean) => {
    for (let i = 0; i < NOTICE_TRIES && !done(); i++) await new Promise((resolve) => setTimeout(resolve, NOTICE_WAIT_MS));
  };

  const s = useGoalScreen<never>(props, {
    tile: 'stronger', details, was, mayStayEmpty: was, firstDay: () => '', dateless: true, alsoChanges: withBlock,
    thenSkipped: withBlock ? text.blockSkipped : undefined,
    then: async (changeId) => {
      if (!withBlock) return undefined;
      const outcome = await w.accept(changeId);
      if (outcome.saved) return { close: APPLIED_NOTE };
      // Anything but a clean failure may have stored part of the block, so the goal stays and the sentence says so.
      if (outcome.note !== ACCEPT_FAILED) return { close: text.blockHalf };
      // The goal's notice carries its undo. It is set a moment after the goal is stored, so wait for it, but not long.
      await until(() => latest.current.recentChange?.id === changeId);
      const { recentChange: now, undoRecentChange: undo } = latest.current;
      const stored = () => latest.current.trainingGoals.some((g) => g.id === latest.current.id);
      // What stands when the goal cannot be taken back: a new goal, or the change of one that was there.
      const stays = goal ? text.changeStays : text.goalStays;
      // Without its notice nothing can be taken back here. Only a new goal that is not stored leaves nothing behind.
      if (now?.id !== changeId) return !goal && !stored() ? { stay: ACCEPT_FAILED } : { close: stays };
      if (now.failed) return { close: stays };
      await undo();
      await until(() => latest.current.recentChange?.id !== changeId);
      const left = latest.current.recentChange;
      // The undo says so itself when it could not put things back.
      if (left?.id === changeId || left?.failed) return { close: stays };
      return { stay: goal ? ACCEPT_FAILED : text.blockFailed };
    },
  });
  useEffect(() => { latest.current = { recentChange, undoRecentChange, trainingGoals, id: s.id }; });

  // While Akkoord saves and the screen closes, it keeps showing what you agreed to: the stored block is no proposal any more.
  const live = { withBlock, draft: w.draft, week: w.week, room: w.room, proposal: w.proposal, effect: w.effect, runs: w.runs };
  const [held, setHeld] = useState(live);
  const busy = s.saving || s.closing;
  const keys = Object.keys(live) as (keyof typeof live)[];
  if (!busy && keys.some((k) => held[k] !== live[k])) setHeld(live);
  const shown = busy ? held : live;
  const { draft, week, room, proposal, effect } = shown;
  const proposed = shown.withBlock;
  if (!draft || !proposal) return null;
  const days = week?.days ?? [];
  const training = trainingDays(days);
  const running = w.running && !w.asNew ? w.strategy : undefined;
  const lengths = lengthChoices(running, today);
  const noLength = draft.weeks === NO_LENGTH;
  const more = room?.more;

  const has = (sport: string, stroll?: boolean) => days.some((d) => d.parts.some((p) => p.sport === sport && (stroll === undefined || (p.label === 'stroll') === stroll)));
  // The colours of the chart, only for what it shows, in the words of the page Krachtblok.
  const legend = [
    has('strength') ? strengthBlockText.screen.legendStrength : '', has('run') ? strengthBlockText.screen.legendRun : '',
    has('walk', false) ? strengthBlockText.screen.legendWalk : has('walk', true) ? strengthBlockText.screen.legendStroll : '', has('other') ? strengthBlockText.screen.legendOther : '',
  ];
  // What goes is said before what only changes: a run that falls away, then one that moves, then another length.
  const runs = shown.runs.gone > 0 ? text.bar.runsGone(shown.runs.gone) : shown.runs.moved > 0 ? text.bar.runsMove : s.moves ? text.bar.runsLength : has('run') ? text.bar.runsStay : '';
  // A day never breaks off from its month.
  const day = week ? formatWeekdayDayMonthNL(week.monday).replace(/ /g, '\u00a0') : '';
  const goalLine = s.moves ? s.line : '';
  // Other trainings than you have now are named; otherwise the number and the day.
  const own = proposed && week
    ? [effect?.headline ? text.bar.swap(effect.headline.charAt(0).toLowerCase() + effect.headline.slice(1)) : text.bar.after(draft.days, day), runs].filter(Boolean).join(' ')
    : goalLine || (goal ? text.bar.stepsOnly : strengthOn ? text.bar.goalOnly : text.bar.offOnly);
  // A question of the plan, something missing or a proposal still in the making keeps its own sentence.
  const settled = !s.blocked && s.fresh && !!s.plan && !s.waitsForRaces && !s.clashOpen && (!s.unchanged || proposed);
  const screen = { ...s, line: settled ? own : s.line, canAgree: s.canAgree && (!withBlock || (w.canAccept && !w.busy)) };
  // The sentence that this and next week stay is only true of the block: the goal's own plan can change them.
  const blockChanges = proposed && effect && effect.where !== NO_CHANGE_LINE ? [s.moves ? text.week.weeksChange(effect.weeksChanged) : effect.where, ...effect.firstWeek, ...(effect.more ? [strengthBlockText.screen.moreInWeek(effect.more)] : [])] : [];
  const noSteps = steps.length === 0 && targets.length === 0;

  return (
    <GoalStage<never>
      screen={screen}
      hero={strengthOn
        ? { label: proposed ? text.proposal : text.current, value: { number: draft.days, unit: text.perWeek }, caption: !proposed ? text.captionSame : noLength ? text.captionOpen : text.caption(draft.weeks) }
        : { value: { sentence: text.off }, caption: text.offCaption }}
      countdown={false}
      onBack={onBack}
      road={(
        <>
          <NextSteps steps={steps} targets={targets} logs={sessionLogs} today={today} profile={profile} empty={strengthOn ? text.steps.empty : text.steps.emptyOff} onChange={(next) => { s.change(); setTargets(next); }} />
          {strengthOn && (
            <DataTile
              title={text.week.title}
              caption={[text.week.caption(training, 7 - training), ...legend].filter(Boolean).join(' ')}
              rows={(
                <OpenRow title={text.week.adjust} sub={text.week.adjustSub} open={blockOpen} onToggle={() => setBlockOpen((v) => !v)}>
                  <div className="-mr-4">
                    <StepperRow wrap title={text.week.times} value={draft.days} lessLabel={text.week.lessTimes} moreLabel={text.week.moreTimes}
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
          {blockChanges.length > 0 && (
            <ListTile title={text.week.blockPlan}>
              {blockChanges.map((l, i) => <p key={i} className="border-t py-3 pr-4 text-sm first:border-t-0" style={{ color: 'var(--color-ink)', borderColor: 'var(--color-card-border)' }}>{l}</p>)}
            </ListTile>
          )}
        </>
      )}
      notes={(
        <>
          {proposed && effect?.warning && <NoteTile warn>{effect.warning}</NoteTile>}
          {(strengthOn || !noSteps) && <NoteTile>{noSteps ? text.noteEmpty : text.note}</NoteTile>}
        </>
      )}
      adjust={(
        <ListTile>
          {goal?.targetDate && (
            <OpenRow title={text.when} value={s.date ? formatDateNL(s.date) : text.noDate} {...rowOf<never>(s, 'when')}>
              <WhenField<never> screen={s} title={text.when} />
              {s.date && <TextButton tone="dim" onClick={() => s.pickDate('')}>{text.noDate}</TextButton>}
            </OpenRow>
          )}
          <LabelAndNameRows<never> screen={s} />
        </ListTile>
      )}
    />
  );
}

// A running goal, new or changed: one screen that opens on a ready proposal. Every choice works the proposal out again;
// nothing is stored before Akkoord. What it shows comes from engine/goals/runGoalView.ts, what you choose is in
// AdjustRunGoal.tsx, and what it shares with a trek is in live/.

import { useMemo, useState } from 'react';
import { detailsFromGoal, tileOfGoal } from '../../../engine/goals/goalDraft';
import { goalRunway, goalRunwayText, longestFor } from '../../../engine/goals/goalRunway';
import { goalsAsStored } from '../../../engine/goals/goalsAfter';
import { calmerDays, changedDetails, expectedTime, firstRaceDay, roadView, runGoalHero, walksToRace } from '../../../engine/goals/runGoalView';
import type { GoalDetails } from '../../../models/goals';
import { useAppData } from '../../../state/AppDataContext';
import { runGoalText } from '../../../text/runGoal';
import { todayISO } from '../../../utils/dates';
import { LineChart } from '../../core/stage/LineChart';
import { DataTile, HalfTiles, NoteTile, ValueTile } from '../../core/stage/tiles';
import { GoalStage } from '../live/GoalStage';
import { useGoalScreen, type GoalScreenProps } from '../live/useGoalScreen';
import { AdjustRunGoal, type RunGoalRow } from './AdjustRunGoal';

export function RunGoalScreen(props: GoalScreenProps) {
  const { goal, initialDetails, onBack } = props;
  const { trainingGoals, goalMilestones, sessionLogs, plannedSessions, templates, settings } = useAppData();
  const text = runGoalText;
  const [was] = useState(() => (goal ? detailsFromGoal(goal) : undefined));
  const [details, setDetails] = useState<GoalDetails>(() => was ?? { variant: '10k', ...initialDetails });
  const [timeProblem, setTimeProblem] = useState<string | undefined>();
  // Read once: while Akkoord is stored the goals change, and the day must stay what you saw.
  const [others] = useState(() => trainingGoals.filter((g) => g.status !== 'archived' && g.id !== goal?.id));
  const freeDay = useMemo(() => firstRaceDay(details, todayISO(), others, new Set(goalMilestones.map((m) => m.goalId))), [details, others, goalMilestones]);
  const s = useGoalScreen<RunGoalRow>(props, {
    tile: 'run_race', details, was, mayStayEmpty: goal && tileOfGoal(goal) === 'run_race' ? was : undefined, firstDay: () => freeDay, problems: timeProblem ? [text.timeWrong] : [],
  });
  const { plan, dateValue, today, answer, waitsForAnswer, waitsForRaces } = s;

  const facts = { details, date: dateValue, today, logs: sessionLogs, plannedSessions, templates, settings, beginner: answer, noTestAhead: walksToRace(plan?.runRoad) };
  const forecast = expectedTime(facts).forecast;
  const road = plan?.runRoad && !waitsForRaces ? roadView(plan.runRoad, details, forecast) : undefined;
  const calmer = plan && road && !plan.runRoad?.stops ? calmerDays(s.id, { goals: goalsAsStored(trainingGoals, plan.input.goals), milestones: goalMilestones, settings: { ...settings, ...plan.input.settings }, logs: sessionLogs, today }) : undefined;
  // Who starts again counts from nothing, whatever the log says.
  const runway = goalRunway({ kind: 'run_race', details, date: dateValue, today, longest: answer ? undefined : longestFor('run_race', sessionLogs, today) });
  const longestTile = road && <ValueTile label={text.longest} value={road.longest.minutes} unit="min" caption={road.longest.day} />;

  return (
    <GoalStage
      screen={s}
      hero={runGoalHero(facts)}
      countdown={!!forecast}
      onBack={onBack}
      road={(
        <>
          {road && (
            <DataTile title={text.road.title} caption={road.chart.caption}>
              <LineChart sport="run" floor={0} {...road.chart} />
            </DataTile>
          )}
          {plan?.runRoad?.stops && !waitsForRaces && <NoteTile warn>{text.road.stops}</NoteTile>}
        </>
      )}
      runway={runway && goalRunwayText(runway, waitsForAnswer ? 'running' : undefined)}
      facts={road && (calmer === undefined ? longestTile : (
        <HalfTiles>
          {longestTile}
          <ValueTile label={text.calmer} value={calmer} unit={text.hero.days(calmer)} caption={calmer > 0 ? text.beforeRace : text.noCalmer} />
        </HalfTiles>
      ))}
      adjust={<AdjustRunGoal screen={s} onDetails={(patch) => { s.change(); setDetails((d) => changedDetails(d, patch, was)); }} onTimeProblem={setTimeProblem} />}
    />
  );
}

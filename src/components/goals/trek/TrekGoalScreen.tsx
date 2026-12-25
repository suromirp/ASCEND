// A trek, new or changed: one screen that opens on a ready proposal, the sister of the running goal (../run/). A new trek
// opens on an example of an ordinary route; a goal that has no route yet stays without one until you choose it. What it
// shows comes from engine/goals/trekGoalView.ts, what you choose is in AdjustTrekGoal.tsx.

import { useState } from 'react';
import { EXAMPLE_TREK_DAYS, MOST_DAY_HOURS, MOST_PACK_KG, MOST_TREK_DAYS } from '../../../data/trekDays';
import { goalCautionFor } from '../../../engine/goals/goalCaution';
import { detailsFromGoal, tileOfGoal } from '../../../engine/goals/goalDraft';
import { goalKindOf } from '../../../engine/goals/goalLabels';
import { goalRunway, goalRunwayText, longestFor } from '../../../engine/goals/goalRunway';
import { trekDemand, trekDemandOf } from '../../../engine/goals/trekDay';
import { exampleRoute, firstTrekDay, keepShelterOpen, packFor, trekFacts, trekGoalHero, trekMountain, trekRoadChart } from '../../../engine/goals/trekGoalView';
import { firstHikeStepText } from '../../../engine/planning/firstHikeStep';
import { kindForShelter, SHELTER_ADVICE } from '../../../engine/route/trekShelter';
import type { GoalDetails } from '../../../models/goals';
import { useAppData } from '../../../state/AppDataContext';
import { goalsText } from '../../../text/goals';
import { trekGoalText } from '../../../text/trekGoal';
import { kgLabel } from '../../../utils/kg';
import { formatNumberNL } from '../../../utils/number';
import { LineChart } from '../../core/stage/LineChart';
import { FactRow, RowValue } from '../../core/stage/rows';
import { DataTile, ListTile, NoteTile } from '../../core/stage/tiles';
import { GoalStage } from '../live/GoalStage';
import { useGoalScreen, type GoalScreenProps } from '../live/useGoalScreen';
import { AdjustTrekGoal, OtherTrekRows, type TrekGoalRow } from './AdjustTrekGoal';
import { TrekMountain } from './TrekMountain';

const ROUTE = ['days', 'distanceKm', 'gainM', 'lossM'] as const;

const newTrek = (): GoalDetails => ({ shelter: SHELTER_ADVICE, days: EXAMPLE_TREK_DAYS, ...exampleRoute('normal', EXAMPLE_TREK_DAYS), packKg: packFor(SHELTER_ADVICE) });

export function TrekGoalScreen(props: GoalScreenProps) {
  const { goal, initialDetails, onBack } = props;
  const { sessionLogs } = useAppData();
  const text = trekGoalText;
  const [was] = useState<GoalDetails | undefined>(() => (goal ? { shelter: SHELTER_ADVICE, ...detailsFromGoal(goal, goalKindOf(goal) ?? kindForShelter(SHELTER_ADVICE)) } : undefined));
  const [details, setDetails] = useState<GoalDetails>(() => was ?? { ...newTrek(), ...initialDetails });
  // Until you choose a pack yourself, that of a new trek follows where you sleep.
  const [ownPack, setOwnPack] = useState(!!goal || initialDetails?.packKg !== undefined);
  const [choseSleep, setChoseSleep] = useState(false);
  const kind = kindForShelter(details.shelter ?? SHELTER_ADVICE);
  const touched = !was || ROUTE.some((key) => details[key] !== was[key]);
  const dayMinutes = trekDemand(kind, details)?.dayMinutes;
  const { days = 0, packKg = 0 } = details;
  // What cannot be: a slip of the keys. An answer that you leave as it was does not stop you.
  const slips = [
    ...(days !== was?.days && days > MOST_TREK_DAYS ? [text.tooManyDays(formatNumberNL(days, 0))] : []),
    ...(touched && dayMinutes !== undefined && dayMinutes > MOST_DAY_HOURS * 60 ? [text.tooLong(formatNumberNL(dayMinutes / 60, 0))] : []),
    ...(details.packKg === 0 && was?.packKg !== 0 ? [goalsText.zero] : []),
    ...(packKg !== was?.packKg && packKg > MOST_PACK_KG ? [text.tooHeavy(kgLabel(packKg))] : []),
  ];
  const s = useGoalScreen<TrekGoalRow>(props, {
    // The main goal from before the kinds is a trek without one.
    tile: 'trek', details, was, firstDay: firstTrekDay,
    // A goal without a route may stay so. Once you touch its days or its route, the whole route is asked.
    mayStayEmpty: goal && !touched && (tileOfGoal(goal) ?? 'trek') === 'trek' ? was : undefined,
    problems: slips,
    finish: (edited) => (goal ? keepShelterOpen(edited, goal, choseSleep) : edited),
  });
  const { plan, today, answer, waitsForRaces } = s;
  // The hero follows your choice at once; the road waits for its proposal and reads the goal that is stored.
  const stored = s.stored ?? s.draft;
  const demand = trekDemandOf(stored);
  // While an answer is missing the last proposal is about another trek than the one on screen.
  const road = waitsForRaces || s.blocked ? undefined : plan?.hikeRoad;
  const chart = road && trekRoadChart(road, demand);
  const facts = road ? trekFacts(road, stored, demand) : [];
  // Who starts again counts from nothing, whatever the log says.
  const runway = goalRunway({ kind, details, date: s.dateValue, today, longest: answer ? undefined : longestFor(kind, sessionLogs, today) });
  const caution = goalCautionFor(kind);
  const change = (next: (d: GoalDetails) => GoalDetails) => { s.change(); setDetails(next); };

  return (
    <GoalStage
      screen={s}
      hero={trekGoalHero(s.draft, today)}
      countdown={!!trekDemandOf(s.draft)}
      onBack={onBack}
      told={plan?.bigStep ? [plan.bigStep.line] : []}
      scene={<TrekMountain view={trekMountain(s.draft, road, plan?.bigStep, today)} stale={!s.fresh && !!road} />}
      road={chart && (
        <DataTile title={text.road.title} caption={chart.caption}>
          <LineChart sport="mountain" floor={0} {...chart} />
        </DataTile>
      )}
      runway={runway && goalRunwayText(runway)}
      facts={facts.length > 0 && (
        <ListTile title={text.facts.title}>
          {facts.map(({ title, sub, value, unit }) => <FactRow key={title} title={title} sub={sub} end={<RowValue value={value} unit={unit} />} />)}
        </ListTile>
      )}
      adjust={(
        <AdjustTrekGoal
          screen={s}
          onDetails={change}
          onPack={(packKg) => { setOwnPack(true); change((d) => ({ ...d, packKg })); }}
          onSleep={(shelter) => { setChoseSleep(true); change((d) => ({ ...d, shelter, ...(ownPack ? {} : { packKg: packFor(shelter) }) })); }}
        />
      )}
      more={{ open: text.all, close: text.less, rows: <OtherTrekRows screen={s} /> }}
      notes={(
        <>
          {road?.stops && <NoteTile warn>{text.road.stops}</NoteTile>}
          {plan?.bigStep && !waitsForRaces && !s.blocked && <NoteTile warn title={text.bigStep}>{firstHikeStepText(plan.bigStep)}</NoteTile>}
          {caution && <NoteTile warn={caution.safety} title={goalsText.cautionTitle}>{caution.text}</NoteTile>}
        </>
      )}
    />
  );
}

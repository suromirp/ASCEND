import { RACE_KM } from '../../../data/goalKinds';
import { paceText } from '../../../engine/goals/goalDraft';
import { raceTimeText } from '../../../engine/goals/raceTimeInput';
import { raceKm } from '../../../engine/goals/runGoalView';
import type { GoalDetails } from '../../../models/goals';
import { runGoalText } from '../../../text/runGoal';
import { formatNumberNL } from '../../../utils/number';
import { NumberField } from '../../core/NumberField';
import { ChoicePills } from '../../core/stage/ChoicePills';
import { OpenRow } from '../../core/stage/rows';
import { ListTile } from '../../core/stage/tiles';
import { RaceTimeField } from '../ascend/RaceTimeField';
import { useSetTimeSentence } from '../ascend/useGapLines';
import { BeginnerRow, LabelAndNameRows, WhenRow } from '../live/goalRows';
import { rowOf, type GoalScreen } from '../live/useGoalScreen';

export type RunGoalRow = 'distance' | 'time';

const DISTANCES = ['5k', '10k', 'half', 'marathon', 'eigen'];
const DIM = { color: 'var(--color-ink-dim)' };

/** What you can change about a running goal, one row open at a time. */
export function AdjustRunGoal({ screen: s, onDetails, onTimeProblem }: {
  screen: GoalScreen<RunGoalRow>;
  onDetails: (patch: Partial<GoalDetails>) => void;
  onTimeProblem: (problem: string | undefined) => void;
}) {
  const text = runGoalText;
  const { details } = s;
  const km = raceKm(details);
  // Who starts again gets no expected time from an older test. Only when the goal time lies outside the expected range (gapMoments.ts); it ends with whose goal time it is.
  const gap = useSetTimeSentence({ km: s.answer ? undefined : km, targetMinutes: details.targetMinutes, date: s.dateValue });
  const { variant } = details;
  const distance = variant === 'eigen' ? (km ? `${formatNumberNL(km, Number.isInteger(km) ? 0 : 1)} km` : text.distances.eigen) : variant ? text.distances[variant] : text.pickDistance;
  return (
    <ListTile title={text.adjust}>
      <BeginnerRow screen={s} />
      <OpenRow title={text.distance} value={distance} {...rowOf(s, 'distance')}>
        <ChoicePills
          label={text.distance}
          value={variant}
          options={DISTANCES.map((v) => ({ value: v, label: text.distances[v] }))}
          onChange={(v) => { if (v !== variant) onDetails({ variant: v, distanceKm: RACE_KM[v] }); }}
        />
        {variant === 'eigen' && <NumberField label={text.ownKm} unit="km" decimals={1} value={details.distanceKm} onChange={(v) => onDetails({ distanceKm: v })} tall />}
      </OpenRow>
      <WhenRow screen={s} title={text.when} />
      <OpenRow title={text.time} value={details.targetMinutes ? raceTimeText(details.targetMinutes) : text.timeEmpty} {...rowOf(s, 'time')}>
        <RaceTimeField label={text.timeField} value={details.targetMinutes} km={km} onChange={(v) => onDetails({ targetMinutes: v })} onProblem={onTimeProblem} helper={paceText(km, details.targetMinutes) ?? text.timeExample} gap={gap} />
        {!gap && <p className="text-sm" style={DIM}>{text.timeYours}</p>}
      </OpenRow>
      <LabelAndNameRows screen={s} />
    </ListTile>
  );
}

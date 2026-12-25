import { useState } from 'react';
import { EXAMPLE_DAYS, type TrekDayKind } from '../../../data/trekDays';
import { averageDayValue, estimatedHikingMinutes } from '../../../engine/goals/goalRoute';
import { exampleOf, exampleRoute, walkingTime, withDays } from '../../../engine/goals/trekGoalView';
import { SHELTER_OPTIONS } from '../../../data/shelterOptions';
import type { GoalDetails, TrekShelter } from '../../../models/goals';
import { runGoalText } from '../../../text/runGoal';
import { trekGoalText } from '../../../text/trekGoal';
import { formatDayMonthNL, formatHoursMinutesNL } from '../../../utils/dates';
import { kgLabel } from '../../../utils/kg';
import { formatNumberNL } from '../../../utils/number';
import { NumberField } from '../../core/NumberField';
import { TextButton } from '../../core/TextButton';
import { ChoicePills } from '../../core/stage/ChoicePills';
import { PictureChoice } from '../../core/stage/PictureChoice';
import { ListTile } from '../../core/stage/tiles';
import { BeginnerRow, LabelAndNameRows, WhenField } from '../live/goalRows';
import { rowOf, type GoalScreen } from '../live/useGoalScreen';
import { TrekDock, type DockItem } from './TrekDock';
import { DayPicture, DockPicture, SleepPicture } from './trekPictures';

export type TrekGoalRow = 'days' | 'route' | 'sleep' | 'pack';

const DIM = { color: 'var(--color-ink-dim)' };
const DAYS = [2, 3, 5, 7, 10];
const PACKS = [8, 10, 12, 14, 16];
const KINDS: readonly TrekDayKind[] = ['easy', 'normal', 'hard'];
const OWN = 'own';

const km = (n: number) => formatNumberNL(n, Number.isInteger(n) ? 0 : 1);
/** How long you walk on such a day, as the hero says it once you choose it. */
const dayTime = (kind: TrekDayKind) => {
  const { km: far, metres } = EXAMPLE_DAYS[kind].value;
  return walkingTime(estimatedHikingMinutes(far, metres, metres));
};
const whole = (n: number) => formatNumberNL(n, 0);

/** What you can change about a trek, one answer open at a time. */
export function AdjustTrekGoal({ screen: s, onDetails, onPack, onSleep }: {
  screen: GoalScreen<TrekGoalRow>;
  onDetails: (change: (details: GoalDetails) => GoalDetails) => void;
  onPack: (kg: number | undefined) => void;
  onSleep: (shelter: TrekShelter) => void;
}) {
  const text = trekGoalText;
  const { details, draft } = s;
  const { days, distanceKm, gainM, lossM, packKg, shelter } = details;
  // While you empty the number of days to type another, the example you had is remembered.
  const [had, setHad] = useState<TrekDayKind | undefined>();
  const example = exampleOf(details) ?? (days ? undefined : had);
  const hasRoute = distanceKm !== undefined || gainM !== undefined || lossM !== undefined;
  // Typing your own number keeps its field, also when it happens to be one of the choices.
  const [ownRoute, setOwnRoute] = useState(false);
  const typesRoute = ownRoute || (hasRoute && !example);
  const grows = typesRoute ? undefined : example;
  const changeDays = (n: number | undefined) => { setHad(n ? undefined : grows); onDetails((d) => withDays(d, n, grows)); };
  const [ownDays, setOwnDays] = useState(false);
  const [ownPack, setOwnPack] = useState(false);
  const typesDays = ownDays || (days !== undefined && !DAYS.includes(days));
  const typesPack = ownPack || (packKg !== undefined && !PACKS.includes(packKg));
  const perDay = (kind: 'distance' | 'elevationGain' | 'elevationLoss') => averageDayValue(draft.requirements, kind)?.value.amount;
  const [dayKm, dayUp, dayDown] = [perDay('distance'), perDay('elevationGain'), perDay('elevationLoss')];
  const kind = grows ? text.kinds[grows] : distanceKm ? `${km(distanceKm)} km` : hasRoute ? text.yourRoute : undefined;
  const items: DockItem[] = [
    {
      key: 'days', title: text.days, value: days ? text.dayCount(days, whole(days)) : undefined, empty: text.daysEmpty, picture: <DockPicture of="days" />, question: text.daysAsk, ...rowOf(s, 'days'),
      children: (
        <>
          <ChoicePills<number | typeof OWN>
            label={text.days}
            value={typesDays ? OWN : days}
            options={[...DAYS.map((n) => ({ value: n, label: String(n) })), { value: OWN, label: text.otherDays }]}
            onChange={(v) => { setOwnDays(v === OWN); if (v !== OWN) changeDays(v); }}
          />
          {typesDays && <NumberField label={text.ownDays} value={days} decimals={0} onChange={changeDays} tall />}
        </>
      ),
    },
    {
      key: 'route', title: text.route, value: kind, empty: text.routeEmpty, picture: <DockPicture of="route" />, question: text.howHard, ...rowOf(s, 'route'),
      // A route is a total over your days, so those come first.
      children: !days ? <p className="text-sm" style={DIM}>{text.daysFirst}</p> : (
        <>
          <PictureChoice<TrekDayKind>
            label={text.howHard}
            value={typesRoute ? undefined : example}
            options={KINDS.map((k) => ({ value: k, label: text.kinds[k], sub: dayTime(k), picture: (on) => <DayPicture kind={k} on={on} /> }))}
            onChange={(v) => { setOwnRoute(false); onDetails((d) => ({ ...d, ...exampleRoute(v, days) })); }}
          />
          {typesRoute ? (
            <>
              <p className="text-sm" style={DIM}>{text.whole}</p>
              <NumberField label={text.km} unit="km" decimals={1} value={distanceKm} onChange={(v) => onDetails((d) => ({ ...d, distanceKm: v }))} tall />
              <NumberField label={text.up} unit="m" decimals={0} value={gainM} onChange={(v) => onDetails((d) => ({ ...d, gainM: v }))} tall />
              <NumberField label={text.down} unit="m" decimals={0} value={lossM} onChange={(v) => onDetails((d) => ({ ...d, lossM: v }))} tall />
              {dayKm !== undefined && dayUp !== undefined && dayDown !== undefined && (
                <p className="text-sm tabular-nums" style={DIM}>{text.perDay(formatHoursMinutesNL(estimatedHikingMinutes(dayKm, dayUp, dayDown)), text.metres(whole(dayUp)))}</p>
              )}
            </>
          ) : example && <p className="text-sm tabular-nums" style={DIM}>{text.example(km(EXAMPLE_DAYS[example].value.km), whole(EXAMPLE_DAYS[example].value.metres))}</p>}
          {!typesRoute && (
            <TextButton
              tone="ink"
              icon="verder"
              className="self-start"
              onClick={() => {
                setOwnRoute(true);
                // An example is never kept as if it were your route.
                if (example) onDetails((d) => ({ ...d, distanceKm: undefined, gainM: undefined, lossM: undefined }));
              }}
            >
              {text.ownRoute}
            </TextButton>
          )}
        </>
      ),
    },
    {
      key: 'sleep', title: text.sleep, value: shelter && text.shelter[shelter], empty: text.routeEmpty, picture: <DockPicture of="sleep" />, question: text.sleepAsk, ...rowOf(s, 'sleep'),
      children: <PictureChoice<TrekShelter> label={text.sleep} value={shelter} options={SHELTER_OPTIONS.map((o) => ({ value: o.id, label: text.shelter[o.id], picture: (on) => <SleepPicture shelter={o.id} on={on} /> }))} onChange={onSleep} />,
    },
    {
      key: 'pack', title: text.pack, value: packKg ? kgLabel(packKg) : undefined, empty: text.packEmpty, picture: <DockPicture of="pack" />, question: text.packAsk, ...rowOf(s, 'pack'),
      children: (
        <>
          <ChoicePills<number | typeof OWN>
            label={text.pack}
            value={typesPack ? OWN : packKg}
            options={[...PACKS.map((n) => ({ value: n, label: kgLabel(n) })), { value: OWN, label: text.otherDays }]}
            onChange={(v) => { setOwnPack(v === OWN); if (v !== OWN) onPack(v); }}
          />
          {typesPack && <NumberField label={text.ownPack} unit="kg" decimals={1} value={packKg} onChange={onPack} tall />}
          <p className="text-sm" style={DIM}>{text.packLine}</p>
        </>
      ),
    },
    {
      key: 'when', title: text.when, value: s.date ? formatDayMonthNL(s.date) : undefined, empty: runGoalText.pickDate, picture: <DockPicture of="when" />, question: text.whenAsk, ...rowOf(s, 'when'),
      children: <WhenField screen={s} title={text.when} />,
    },
  ];
  return <TrekDock items={items} />;
}

/** What every goal has and the trek itself does not change. */
export const OtherTrekRows = ({ screen: s }: { screen: GoalScreen<TrekGoalRow> }) => (
  <ListTile title={runGoalText.adjust}>
    <BeginnerRow screen={s} />
    <LabelAndNameRows screen={s} />
  </ListTile>
);

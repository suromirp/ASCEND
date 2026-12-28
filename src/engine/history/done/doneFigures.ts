// The numbers of the screen after a training: time, distance, pace and climb, the time per zone and the repeats.

import type { RunLap } from '../../../models/runDetail';
import type { SessionLog } from '../../../models/training';
import { coreText } from '../../../text/core';
import { doneText as text } from '../../../text/doneScreen';
import { guideText } from '../../../text/guide';
import { formatNumberNL } from '../../../utils/number';
import type { HeartRateSettings } from '../../body/heartRateZones';
import { testTotals } from '../../running/bestEffort';
import { comparableLaps } from '../../running/nextTime';
import { isWatchLog, logNumbers, paceText } from '../completionSummary';
import { isStaleHrTime, readHrTime, zoneSeconds } from '../hrTime';
import { isWalkOrTripLog } from '../sports';
import type { DoneFigure, DoneRepeat, DoneScreen, DoneZones } from './doneModel';

// The symbols are the same in every language.
const UNIT = { minutes: 'min', km: 'km', metres: 'm', kg: 'kg' } as const;

const clock = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

/** Strength has no row of its own: its sizes stand in the verdict. */
export function doneFigures(log: SessionLog): DoneScreen['figures'] {
  const fromWatch = isWatchLog(log);
  if (log.type === 'strength') return { main: [], extra: [], fromWatch };
  const n = logNumbers(log);
  const u = text.units;
  const main: DoneFigure[] = [];
  const extra: DoneFigure[] = [];
  const minutes = Math.round(n.minutes);
  if (minutes >= 60) main.push({ id: 'time', value: clock(minutes), unit: u.hour });
  else if (minutes > 0) main.push({ id: 'time', value: `${minutes}`, unit: UNIT.minutes });
  if (n.km !== undefined) main.push({ id: 'distance', value: formatNumberNL(n.km, 1), unit: UNIT.km });
  if (n.paceSecKm !== undefined) main.push({ id: 'pace', value: paceText(n.paceSecKm), unit: u.pace });
  // On a hike the climb is what it is about, so it stands large.
  if (n.gainM !== undefined) (isWalkOrTripLog(log) ? main : extra).push({ id: 'gain', value: formatNumberNL(n.gainM, 0), unit: n.gainEstimated ? u.metresEstimated : UNIT.metres });
  if (n.lossM !== undefined) extra.push({ id: 'loss', value: formatNumberNL(n.lossM, 0), unit: UNIT.metres });
  if (n.packKg !== undefined) extra.push({ id: 'pack', value: formatNumberNL(n.packKg, 1).replace(/[.,]0$/, ''), unit: UNIT.kg });
  if (n.avgHr !== undefined) extra.push({ id: 'heart', value: `${n.avgHr}`, unit: u.heart });
  return { main, extra, fromWatch };
}

/** Seconds per zone of this training, only while they belong to its totals. */
export function zoneSecondsOf(log: SessionLog, hr: HeartRateSettings | undefined): number[] | undefined {
  const h = readHrTime(log.hrTime);
  const { km, minutes } = testTotals(log);
  if (!h || isStaleHrTime(h, km, minutes)) return undefined;
  const seconds = zoneSeconds(h, hr);
  return seconds && seconds.reduce((a, b) => a + b, 0) >= 60 ? seconds : undefined;
}

export function doneZones(seconds: readonly number[] | undefined, target: number | undefined): DoneZones | undefined {
  if (!seconds) return undefined;
  const total = seconds.reduce((a, b) => a + b, 0);
  // Under half a minute a zone is neither a visible piece nor a minute.
  const parts = seconds.flatMap((s, i) => (s >= 30 ? [{ zone: (i + 1) as 1 | 2 | 3 | 4 | 5, minutes: Math.round(s / 60), share: s / total }] : []));
  return {
    parts,
    ...(target !== undefined ? { target } : {}),
    label: parts.map((p) => `${guideText.zone(p.zone)}: ${coreText.minutes(p.minutes)}`).join(', '),
  };
}

/** Absent with one repeat, and when there is neither a pace nor a heart rate to show per repeat. Repeats without a pace
 * get no duration: that is the plan, five times the same. */
export function doneRepeats(laps: readonly RunLap[] | undefined): DoneRepeat[] | undefined {
  const work = (laps ?? []).filter((l) => l.kind === 'work');
  const paced = comparableLaps(laps).length > 0;
  const rows = work.map((lap, i): DoneRepeat => {
    const after = laps?.find((l) => l.index === lap.index + 1);
    return {
      index: i + 1,
      ...(paced ? { pace: paceText(lap.paceSecKm as number) } : lap.hrMax !== undefined ? { top: Math.round(lap.hrMax) } : {}),
      ...(after?.kind === 'recovery' && after.hrDropFirstMinute !== undefined ? { drop: after.hrDropFirstMinute } : {}),
    };
  });
  return rows.length >= 2 && (paced || rows.some((r) => r.drop !== undefined || r.top !== undefined)) ? rows : undefined;
}

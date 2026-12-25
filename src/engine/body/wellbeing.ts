// The morning check-in: when to ask it and what the answers mean. Subjective fatigue follows training load better
// than most objective measures (Saw, Main and Gastin 2016), so it is asked in a few taps, compared with normal.

import type { MorningCheckIn } from '../../models/checkIn';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays } from '../../utils/dates';
import { painReports } from './pain';
import { resolveEffectiveStressProfile } from './stressProfile';

const PAIN_WINDOW_DAYS = 14;

export function checkInFor(date: string, checkIns: MorningCheckIn[] | undefined): MorningCheckIn | undefined {
  return (checkIns ?? []).find((c) => c.date === date);
}

/**
 * The spot that hurt most recently in the last 14 days, asked again in the morning. A spot that was answered on an
 * earlier morning after that log is not asked again; new pain in a later log brings it back. An answer of today does
 * not take it away, so that Wijzigen works.
 */
export function recentPainSpot(today: string, logs: SessionLog[], checkIns?: MorningCheckIn[]): { area: string; lastScore: number; date: string } | undefined {
  const since = addDays(today, -PAIN_WINDOW_DAYS);
  const recent = logs
    .filter((l) => l.completedDate >= since && l.completedDate <= today && painReports(l).length > 0)
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate))[0];
  if (!recent) return undefined;
  const top = [...painReports(recent)].sort((a, b) => b.score - a.score)[0];
  const answered = (checkIns ?? []).some((c) => c.date > recent.completedDate && c.date < today && c.spot?.area.toLowerCase() === top.area.toLowerCase());
  if (answered) return undefined;
  return { area: top.area, lastScore: top.score, date: recent.completedDate };
}

/** Asked on a training day, and on the day after a session that was heavy for the legs or had pain. */
export function shouldAskCheckIn(today: string, checkIns: MorningCheckIn[] | undefined, logs: SessionLog[], planned: PlannedSession[], templates: SessionTemplate[]): boolean {
  if (checkInFor(today, checkIns)) return false;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const trainingToday = planned.some((s) => s.scheduledDate === today && s.status !== 'skipped' && byId.get(s.templateId)?.type !== 'recovery');
  const yesterday = addDays(today, -1);
  const heavyYesterday = logs.some((l) => {
    if (l.completedDate !== yesterday) return false;
    const t = byId.get(l.templateId);
    return painReports(l).length > 0 || (!!t && resolveEffectiveStressProfile(t).lowerBodyLoad === 'heavy');
  });
  return trainingToday || heavyYesterday;
}

/**
 * Soreness in the upper body only is no soreness for the legs: the planning, the leg card and the leg index do not
 * react to it.
 */
export function upperOnly(checkIn: MorningCheckIn | undefined): boolean {
  return !!checkIn && checkIn.soreWhere === 'upper' && (checkIn.legs === 'spierpijn' || checkIn.legs === 'flink');
}

function legFeelingOf(checkIn: MorningCheckIn | undefined): MorningCheckIn['legs'] {
  return upperOnly(checkIn) ? undefined : checkIn?.legs;
}

export interface MorningSignals {
  sore: 'none' | 'spierpijn' | 'flink';
  // Energy "moe" is 1 and "op" is 2; sleep "slecht" is 1; "flinke spierpijn" is 1.
  negatives: number;
  // "Op", or two negatives: a calm day.
  rest: boolean;
  // Morning pain above 5, or at least 2 higher than last time.
  spotWorse?: { area: string; score: number; lastScore: number };
}

export function morningSignals(checkIn: MorningCheckIn | undefined, logs: SessionLog[]): MorningSignals {
  if (!checkIn || checkIn.allNormal) return { sore: 'none', negatives: 0, rest: false };
  const legs = legFeelingOf(checkIn);
  const sore = legs === 'flink' ? 'flink' : legs === 'spierpijn' ? 'spierpijn' : 'none';
  const negatives = (checkIn.energy === 'op' ? 2 : checkIn.energy === 'moe' ? 1 : 0) + (checkIn.sleep === 'slecht' ? 1 : 0) + (sore === 'flink' ? 1 : 0);
  let spotWorse: MorningSignals['spotWorse'];
  if (checkIn.spot) {
    const last = recentPainSpot(checkIn.date, logs.filter((l) => l.completedDate < checkIn.date));
    const lastScore = last && last.area === checkIn.spot.area ? last.lastScore : 0;
    if (checkIn.spot.score > 5 || checkIn.spot.score >= lastScore + 2) spotWorse = { area: checkIn.spot.area, score: checkIn.spot.score, lastScore };
  }
  return { sore, negatives, rest: checkIn.energy === 'op' || negatives >= 2, spotWorse };
}

/**
 * Three tired mornings in a row give a block of a few lighter days (Nuuttila 2022: recreational runners did better
 * when the plan followed this).
 */
export function tiredStreak(today: string, checkIns: MorningCheckIn[] | undefined): number {
  let n = 0;
  for (let d = 0; d < 7; d++) {
    const c = checkInFor(addDays(today, -d), checkIns);
    if (!c || c.allNormal || !(c.energy === 'moe' || c.energy === 'op')) break;
    n++;
  }
  return n;
}



// Whether the training did what it was for, in one line and one sentence. Only what can be calculated; otherwise it
// says what you did and what the plan was.

import type { SessionLog, SessionTemplate } from '../../../models/training';
import type { RunLap } from '../../../models/runDetail';
import { doneText as text } from '../../../text/doneScreen';
import { kgLabel } from '../../../utils/kg';
import { formatNumberNL } from '../../../utils/number';
import { zoneBpm, type HeartRateSettings } from '../../body/heartRateZones';
import { minutesByZone } from '../../body/intensityMinutes';
import type { RunKind } from '../../running/detailView/runKind';
import { easyRunVerdict, type EasyJudge } from '../../running/easyRunVerdict';
import { comparableLaps, lastLapIsWhole, NEXT_TIME } from '../../running/nextTime';
import { logNumbers, paceText } from '../completionSummary';
import { isWalkOrTripLog, logSport } from '../sports';
import type { DoneRepeat, DoneSetsRow, DoneVerdict } from './doneModel';

// From this share in the zone or lower it was "almost the whole run"; under the second it was not easy all the way.
const ALMOST_ALL = 0.85;
const MOSTLY = 0.7;
// Blocks within this spread from the mean are even; own assumption, about what a watch can tell apart.
const EVEN_PCT = 2;
// Minutes this close to the plan are the plan.
const SAME_MINUTES_SHARE = 0.1;

// After the last repeat the heart rate fell clearly less: by this share and this many beats. Own assumption.
const LESS_DROP = { share: 0.25, beats: 5, earlier: 2 } as const;

export interface VerdictInput {
  log: SessionLog;
  template: SessionTemplate | undefined;
  kind: RunKind;
  hr: HeartRateSettings | undefined;
  judge: EasyJudge;
  /** The easy zone the training asked for. Absent: nothing to hold the heart rate against. */
  easyZone?: number;
  /** Seconds in zones 1 to 5, when they are known. */
  zones?: readonly number[];
  laps?: readonly RunLap[];
  plannedMinutes?: number;
  plannedRepeats?: number;
  plannedClimbM?: number;
  plannedPackKg?: number;
  sets: readonly DoneSetsRow[];
  /** Strength: how many exercises got every set that was asked. Absent when that is not known. */
  asked?: { full: number; total: number };
  /** Every repeat went uphill. */
  uphill: boolean;
  /** Beats the heart rate fell after each repeat. */
  repeats?: readonly DoneRepeat[];
  /** The test still waits for "Telt mee". */
  testWaits: boolean;
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

function easy({ log, hr, judge, zones, easyZone }: VerdictInput): DoneVerdict | undefined {
  const t = text.easy;
  const limit = zoneBpm(2, hr)?.[1];
  if (easyZone === undefined || limit === undefined) return undefined;
  const avg = logNumbers(log).avgHr;
  const byProfile = !!minutesByZone(log, hr);
  if (!byProfile && !zones && avg === undefined) return undefined;
  const verdict = easyRunVerdict(log, { hr, judge, byProfile });
  const total = zones ? Math.round(sum(zones) / 60) : 0;
  const low = zones ? sum(zones.slice(0, easyZone)) : 0;
  const share = zones ? low / sum(zones) : undefined;
  const inside = Math.round(low / 60);
  const above = zones ? t.above(total - inside, total, easyZone) : avg !== undefined ? t.average(avg, limit) : undefined;
  if (verdict.kind === 'te-hard' && verdict.why === 'zwaarte') return { tone: 'warn', title: t.heavy, text: t.heavyText(log.rpe ?? 0) };
  if (verdict.kind === 'te-hard') return { tone: 'warn', title: t.hard, text: above };
  if (verdict.kind === 'rond') return { tone: 'plain', title: t.edge, text: above };
  if (share === undefined) return { tone: 'good', title: t.calm, text: avg !== undefined ? t.average(avg, limit) : undefined };
  if (share < MOSTLY) return { tone: 'plain', title: t.mixed, text: t.part(inside, total, easyZone) };
  const own = zones ? zones[easyZone - 1] / sum(zones) : 0;
  return { tone: 'good', title: t.calm, text: own >= ALMOST_ALL ? t.almostAll(easyZone) : share >= ALMOST_ALL ? t.almostAllOrLower(easyZone) : t.part(inside, total, easyZone) };
}

// The heart rate comes down slower as you get tired. Only with the number of every repeat before it.
function lessDrop(repeats: readonly DoneRepeat[] | undefined): string | undefined {
  const drops = (repeats ?? []).flatMap((r) => r.drop ?? []);
  if (!repeats || drops.length !== repeats.length || drops.length <= LESS_DROP.earlier) return undefined;
  const last = drops[drops.length - 1];
  const before = Math.round(sum(drops.slice(0, -1)) / (drops.length - 1));
  const less = before - last;
  return less >= LESS_DROP.beats && less >= before * LESS_DROP.share && last < Math.min(...drops.slice(0, -1)) ? text.blocks.lessDrop(last, before) : undefined;
}

function blocks({ laps, plannedRepeats, uphill, repeats }: VerdictInput): DoneVerdict | undefined {
  const t = text.blocks;
  const all = (laps ?? []).filter((l) => l.kind === 'work').length;
  if (all < 2) return undefined;
  const tone = plannedRepeats !== undefined && all < plannedRepeats ? 'plain' : 'good';
  const plan = plannedRepeats === undefined ? undefined : all === plannedRepeats ? t.asPlanned : t.planned(plannedRepeats);
  const work = comparableLaps(laps);
  const paces = work.map((l) => l.paceSecKm as number);
  if (paces.length === 0) return { tone, title: uphill ? t.uphill(all) : t.done(all), text: tone === 'plain' ? plan : lessDrop(repeats) ?? plan };
  if (paces.length < 2 || tone === 'plain') return { tone, title: t.done(all), text: plan };
  const mean = sum(paces) / paces.length;
  const last = paces[paces.length - 1];
  const earlier = paces.slice(0, -1);
  const [fast, slow] = [Math.min(...paces), Math.max(...paces)];
  const off = (p: number) => (Math.abs(p - mean) / mean) * 100;
  if (paces.length > 2 && lastLapIsWhole(work) && last === slow && ((last - mean) / mean) * 100 >= NEXT_TIME.lastSlowPct) return { tone, title: t.lastSlower, text: t.lastSlowerText(earlier.length, paceText(sum(earlier) / earlier.length), paceText(last)) };
  if (off(fast) <= EVEN_PCT && off(slow) <= EVEN_PCT) return { tone, title: t.even(paces.length), text: t.evenText(paceText(fast), paceText(slow)) };
  return { tone, title: t.done(all), text: t.spread(paceText(fast), paceText(slow)) };
}

function hike({ log, plannedClimbM, plannedPackKg }: VerdictInput): DoneVerdict | undefined {
  const t = text.hike;
  const { gainM, packKg } = logNumbers(log);
  // Without a climb in the plan or on the log the minutes say more.
  if (gainM === undefined || (!plannedClimbM && packKg === undefined)) return undefined;
  const metres = (m: number) => formatNumberNL(m, 0);
  const plan = plannedClimbM ? (plannedPackKg ? t.plannedPack(metres(plannedClimbM), kgLabel(plannedPackKg)) : t.planned(metres(plannedClimbM))) : undefined;
  return {
    tone: plannedClimbM && gainM < plannedClimbM * (1 - SAME_MINUTES_SHARE) ? 'plain' : 'good',
    title: packKg !== undefined ? t.climbPack(metres(gainM), kgLabel(packKg)) : t.climb(metres(gainM)),
    text: plan,
  };
}

function strength({ log, sets, asked }: VerdictInput): DoneVerdict | undefined {
  const t = text.strength;
  const n = logNumbers(log);
  if (!n.exercises || !n.sets) return undefined;
  const minutes = Math.round(n.minutes);
  const heavier = sets.filter((s) => s.heavier).length;
  const withHeavier = (title: string) => (heavier > 0 ? t.heavier(title, heavier) : title);
  // Without knowing what was asked nobody can say that nothing is missing, so then it only counts.
  if (!asked) return { tone: n.leftOut > 0 ? 'plain' : 'good', title: withHeavier(t.setsDone(n.sets)), text: t.sizes(n.exercises, 0, minutes) };
  const full = Math.min(asked.full, asked.total - n.leftOut);
  if (full >= asked.total) return { tone: 'good', title: withHeavier(t.all), text: t.sizes(n.exercises, n.sets, minutes) };
  if (full <= 0) return { tone: 'plain', title: t.part, text: t.sizes(n.exercises, n.sets, minutes) };
  return { tone: 'plain', title: t.some(full, asked.total), text: t.sizes(0, n.sets, minutes) };
}

// What you did beside the plan.
function did({ log, plannedMinutes, testWaits }: VerdictInput): DoneVerdict {
  const t = text.did;
  const minutes = Math.round(Math.max(0, log.durationMinutes));
  const sport = logSport(log);
  const say = sport === 'running' ? t.run : sport === 'cycling' ? t.ride : isWalkOrTripLog(log) ? t.walk : t.other;
  const title = minutes > 0 ? say(minutes) : t.nothing;
  if (testWaits) return { tone: 'plain', title, text: t.judgeTest };
  if (!log.plannedSessionId) return { tone: 'plain', title, text: t.extra };
  if (!plannedMinutes || minutes === 0) return { tone: 'good', title };
  const same = Math.abs(minutes - plannedMinutes) <= plannedMinutes * SAME_MINUTES_SHARE;
  return { tone: same || minutes > plannedMinutes ? 'good' : 'plain', title, text: same ? t.asPlanned : t.planned(plannedMinutes) };
}

export function doneVerdict(input: VerdictInput): DoneVerdict {
  const { log, kind } = input;
  const own = log.type === 'strength' ? strength(input)
    : logSport(log) === 'running' ? (kind === 'easy' || kind === 'long' ? easy(input) : kind === 'blocks' ? blocks(input) : undefined)
      : isWalkOrTripLog(log) ? hike(input) : undefined;
  return own ?? did(input);
}

// Getting stronger: the exercises you do most, now beside six weeks ago. Pure.

import { standingText } from '../../../text/standing';
import { daysBetween } from '../../../utils/dates';
import { compareExercise, forgePoints, type ForgePoint } from '../../forge/session/forgeHistory';
import type { ExerciseView } from '../../forge/program/strengthHistory';
import { formatNumberNL } from '../../../utils/number';
import { heldRow, liftTrend, stuckRow } from './rows';
import type { LiftFact, GoalAnswer, StandingInputs, AnswerRow } from './answerTypes';

const BARS = 4;
const text = standingText.strength;

/** The four you do most, longest in use first on a tie. */
const mostDone = (lifts: readonly LiftFact[]): LiftFact[] => [...lifts].sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name)).slice(0, BARS);

const amount = (l: LiftFact, n: number) => (l.unit === 'kg' ? text.kg(formatNumberNL(n, Number.isInteger(n) ? 0 : 1)) : text.reps(formatNumberNL(n, 0)));

export function liftsAnswer(i: StandingInputs): { answer: GoalAnswer; rows: (AnswerRow | undefined)[] } {
  const lifts = mostDone(i.lifts);
  const { trend, up, of } = liftTrend(lifts);
  // Every bar beside its own best, so a small exercise is as readable as a squat.
  const bars = lifts.map((l) => { const top = Math.max(l.now, l.then ?? 0) * 1.15; return { name: l.name, now: amount(l, l.now), share: l.now / top, ...(l.then === undefined ? {} : { was: l.then / top }) }; });
  const say = {
    up: [text.up, text.upLine(up, of)], same: [text.same, text.sameLine], down: [text.down, text.downLine], early: [text.early, text.earlyLine],
  }[trend];
  return {
    answer: { state: `strength-${trend}`, answer: say[0], line: say[1], ...(bars.length > 0 ? { picture: { kind: 'lifts', lifts: bars, note: of > 0 ? text.was : '' } } : {}) },
    rows: [heldRow(i, 'strength'), stuckRow(i)],
  };
}

const COMPARE_WEEKS = 6;
// An exercise you left is no exercise that is stuck.
const ACTIVE_DAYS = 21;
const LEAST_TRIES = 3;
// After a break this long you build up again, so the best of before it says nothing about now.
const BREAK_DAYS = 28;

/** For how many weeks an exercise in use has not gone up: from the last time it did since your last break, with at least three trainings since. */
function stuckWeeks(all: readonly ForgePoint[], today: string): number {
  const points = all.slice(Math.max(0, all.findLastIndex((p, n) => n > 0 && daysBetween(all[n - 1].date, p.date) >= BREAK_DAYS)));
  const last = points.at(-1);
  if (!last || daysBetween(last.date, today) > ACTIVE_DAYS) return 0;
  // Heavier than three trainings ago is no standstill, also below an older best.
  const before = points.at(-1 - LEAST_TRIES);
  if (!before || last.value > before.value) return 0;
  const best = Math.max(...points.map((p) => p.value));
  const at = points.findIndex((p) => p.value === best);
  return points.length - 1 - at >= LEAST_TRIES ? Math.floor(daysBetween(points[at].date, last.date) / 7) : 0;
}

/** Your exercises as Forge shows them, on the weight you work with. */
export function liftFacts(views: readonly ExerciseView[], today: string): LiftFact[] {
  return views.flatMap((v) => {
    const points = forgePoints(v, 'work_weight').filter((p) => p.date <= today);
    const now = points.at(-1);
    // Assisted: the weight is what the machine takes off, and less is better there.
    if (!now || now.value <= 0 || daysBetween(now.date, today) > ACTIVE_DAYS) return [];
    const then = compareExercise(points, today, [COMPARE_WEEKS]).moments[0];
    const same = then.status === 'ok' && then.point && then.point.unit === now.unit && then.point.value > 0 ? then.point.value : undefined;
    const recent = points.filter((p) => daysBetween(p.date, today) <= 7 * COMPARE_WEEKS);
    return [{ name: v.history.name, sessions: recent.length, unit: now.unit, now: now.value, ...(same === undefined ? {} : { then: same }), stuckWeeks: same !== undefined && now.value > same ? 0 : stuckWeeks(points, today) }];
  });
}

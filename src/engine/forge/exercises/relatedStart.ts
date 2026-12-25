// A first weight for a free-weight exercise you never did, from the exercise most like it that you did do. Only a place
// to begin: it is a fifth lighter than the calculation, the row says where it comes from, and the first set measures.

import { RELATED_LIFTS } from '../../../data/relatedLifts';
import { exerciseById } from '../../../data/exercises';
import type { Exercise } from '../../../models/exercise';
import { addDays } from '../../../utils/dates';
import { isWorkSet } from '../session/workSets';
import { scaledSession } from '../program/strengthModel/scaledSession';
import type { SessionInput } from '../program/strengthModel/sessionAnalysis';
import { dumbbellTotalFor } from '../program/strengthModel/readBasis';
import type { ResolvedStrengthSettings } from '../program/strengthSettings/strengthSettingsShape';
import type { GymView } from './gymDevice';

/** People differ in how their exercises relate, so the start is this much below the calculation. */
const RELATED_MARGIN_PCT = 20;
// Older work says too little about now.
const RELATED_DAYS = 180;

const hasWork = (s: SessionInput): boolean => s.sets.some((x) => isWorkSet(x) && (x.weightKg ?? 0) > 0 && x.reps > 0);

/** The view the prescription reads, as after a change of gym; undefined when there is nothing to start from. */
export function relatedStart<S extends SessionInput>(input: { exercise: Exercise | undefined; sessionsOf: (exerciseId: string) => readonly S[] | undefined; date: string; settings: ResolvedStrengthSettings }): GymView<S> | undefined {
  const { exercise, date, settings } = input;
  const row = RELATED_LIFTS.find((r) => r.some((l) => l.exerciseId === exercise?.id));
  const own = row?.find((l) => l.exerciseId === exercise?.id);
  if (!row || !own) return undefined;
  const from = addDays(date, -RELATED_DAYS);
  const sources = row.flatMap((l) => {
    const source = exerciseById(l.exerciseId);
    const sessions = l === own ? [] : (input.sessionsOf(l.exerciseId) ?? []).filter((s) => s.date < date && s.date >= from && hasWork(s));
    const last = sessions.reduce((m, s) => (s.date > m ? s.date : m), '');
    return source && sessions.length > 0 ? [{ source, sessions, last, share: l.share }] : [];
  });
  // The one with the most trainings, because one training is a rough measure; when equal the newest.
  const best = sources.sort((a, b) => b.sessions.length - a.sessions.length || b.last.localeCompare(a.last))[0];
  if (!best) return undefined;
  // How many of what you write down make the whole load: two for a weight per dumbbell.
  const hands = (e: Exercise | undefined, total: boolean) => (e?.resistance === 'dumbbell' && !total ? 2 : 1);
  const sourceTotal = dumbbellTotalFor({ exercise: best.source, sessions: [...best.sessions], date, settings });
  const ownTotal = settings.dumbbellLog === 'total';
  const keep = 1 - RELATED_MARGIN_PCT / 100;
  const factor = (hands(best.source, sourceTotal) / hands(exercise, ownTotal)) * (own.share / best.share) * keep;
  const basis = exercise?.resistance === 'dumbbell' && !ownTotal ? { perHand: true as const } : {};
  const sessions = best.sessions.map((s) => ({ ...scaledSession(s, factor), perHand: undefined, asTotal: undefined, totalSource: undefined, ...basis }));
  return { sessions, own: [], start: { fromName: best.source.name, marginPct: RELATED_MARGIN_PCT }, measure: true };
}

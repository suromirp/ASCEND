// The card Ritme and the sentence at the top of "Je stand". Ritme answers one question: over a few weeks, do you do
// what is planned? It counts like the coach on Ascend (onCourse.ts#recentAdherence). This week is not in the number.

import type { Adherence } from '../route/onCourse';
import { adherenceStatus } from '../route/onCourse';
import type { WeekReview } from '../week/weekReview';
import { LOAD_JUMP, loadVersusBefore, type WeekLoad } from './standing';
import { formatNumberNL } from '../../utils/number';
import { capitalize } from '../../utils/capitalize';

interface RhythmWeek {
  weekStart: string;
  done: number;
  planned: number;
  /** Only for this week: past and not done. */
  missed: number;
  /** Only for this week: still to come. */
  open: number;
  current: boolean;
}

export interface Rhythm {
  enough: boolean;
  /** "Op schema" */
  verdict?: string;
  status?: 'on' | 'nearly' | 'behind';
  /** "Laatste 4 weken: 18 van 23 gedaan." */
  sentence?: string;
  /** The short form: "18 van 23". */
  fact: string;
  weeks: RhythmWeek[];
  streakLine?: string;
}

const VERDICT = { on: 'Op schema', nearly: 'Bijna op schema', behind: 'Achter op schema' } as const;

// With 0, 1 or 2 days there is nothing to celebrate.
const STREAK_FROM = 3;

export function buildRhythm(input: { adherence: Adherence; thisWeek: WeekReview | null; streak: number }): Rhythm {
  const { adherence, thisWeek, streak } = input;
  const weeks: RhythmWeek[] = [...adherence.reviews]
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    // The count of the planned week, as in the sentence, because the rhythm is about what was planned. See
    // 2026-11-23-counts-on-day-performed.md.
    .map((r) => ({ weekStart: r.weekStart, done: r.plannedWeek.done, planned: r.plannedWeek.planned, missed: r.plannedWeek.planned - r.plannedWeek.done, open: 0, current: false }));
  const now = thisWeek?.plannedWeek;
  if (thisWeek && now && now.planned > 0) {
    const missed = Math.min(thisWeek.missed.length, now.planned - now.done);
    weeks.push({ weekStart: thisWeek.weekStart, done: now.done, planned: now.planned, missed, open: Math.max(0, now.planned - now.done - missed), current: true });
  }
  const streakLine = streak >= STREAK_FROM ? `Nu ${streak} trainingsdagen op rij alles gedaan.` : undefined;
  if (!adherence.enough) {
    return { enough: false, fact: 'nog niets', weeks, streakLine };
  }
  const status = adherenceStatus(adherence);
  return {
    enough: true,
    status,
    verdict: VERDICT[status],
    sentence: `Laatste ${adherence.weeks} ${adherence.weeks === 1 ? 'week' : 'weken'}: ${adherence.done} van ${adherence.planned} gedaan.`,
    fact: `${adherence.done} van ${adherence.planned}`,
    weeks,
    streakLine,
  };
}

export interface LoadVerdict { word: string; fact: string; level: 'rustig' | 'lijn' | 'zwaar' }

/** One word for the load, with the same limit as the sentence under the week bars (LOAD_JUMP). */
export function loadVerdict(weeks: WeekLoad[]): LoadVerdict | undefined {
  const current = weeks.find((w) => w.isCurrent);
  if (!current) return undefined;
  const jump = loadVersusBefore(weeks);
  if (!jump) return current.isRestWeek ? { word: 'Rustig', level: 'rustig', fact: 'rustweek' } : undefined;
  // The word is about the whole week (done plus still to come from today), so the number is too. "Wordt" and not
  // "gepland" or "nu", because what you did counts and a missed training does not.
  const fact = `wordt ${formatNumberNL(jump.now, 0)}, gewoonlijk ${formatNumberNL(jump.before, 0)}`;
  if (current.isRestWeek) return { word: 'Rustig', level: 'rustig', fact };
  if (jump.doneRatio > LOAD_JUMP || jump.ratio > LOAD_JUMP) return { word: 'Zwaar', level: 'zwaar', fact };
  if (jump.ratio < 0.7) return { word: 'Rustig', level: 'rustig', fact };
  return { word: 'In lijn', level: 'lijn', fact };
}

export function standingSentence(input: { legLevel: 0 | 1 | 2 | undefined; load?: LoadVerdict; rhythm: Rhythm; restWeek: boolean }): string {
  const { legLevel, load, rhythm, restWeek } = input;
  const parts: string[] = [];
  if (legLevel !== undefined) parts.push(legLevel === 0 ? 'je benen zijn fris' : legLevel === 1 ? 'je benen zijn wat vermoeid' : 'je benen zijn vermoeid');
  if (load) parts.push(load.level === 'lijn' ? 'je week is in lijn' : load.level === 'zwaar' ? 'je week is zwaar' : 'je week is rustig');
  if (rhythm.enough && rhythm.status) {
    parts.push(rhythm.status === 'on' ? 'je ritme houdt' : rhythm.status === 'nearly' ? 'je ritme zit er bijna in' : 'je ritme loopt achter');
  }
  const joined = parts.length === 0 ? '' : `${parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} en ${parts[parts.length - 1]}`}.`;
  const sentence = joined ? capitalize(joined) : '';
  const rest = restWeek ? 'Deze week is een rustweek. Zo komt de training van de weken ervoor binnen.' : '';
  return [sentence, rest].filter(Boolean).join(' ');
}

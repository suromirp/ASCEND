// The key session: the training that serves your goal most. One definition for the whole app: Ascend names the next
// one, and catching up only brings back this one. It plans nothing, it only says which planned training gets the
// word.

import { variantOf, GOAL_KINDS } from '../../data/goalKinds';
import type { DirectionId } from '../../data/directions';
import type { GoalKindId, TrainingGoal } from '../../models/goals';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { activeDirection } from '../goals/direction';
import { effectivePriority, goalDetailsOf, goalKindOf } from '../goals/goalLabels';
import { listedGoals } from '../goals/goalList';
import { mainGoal, type Ladder } from '../goals/mainGoal';
import { hasRole } from './templateRoles';
import { resolveVariantDuration } from './substitutions';

/**
 * What the key session looks at: the kind of your goal, or the direction without a goal. `{ goal: undefined }` is a
 * goal without a kind, and then the long run or the mountain hike counts.
 */
export type KeyFocus =
  | { goal: GoalKindId | undefined; variant?: string }
  | { direction: DirectionId };

export const DEFAULT_KEY_FOCUS: KeyFocus = { goal: undefined };

type Tpl = Pick<SessionTemplate, 'id' | 'name' | 'type' | 'roles' | 'sport'>;
// `parts` holds the separate names for the list in `keyPhrase`, so that the sentence has only one "of".
interface Kind { test: (t: Tpl) => boolean; label: string; parts?: readonly string[] }

// A role on the template goes first; the name catches a template of your own without a role.
const LONG_RUN: Kind = { label: 'de lange duurloop', test: (t) => (hasRole(t, 'long') && hasRole(t, 'easy_pace')) || /lange duurloop/i.test(t.name) };
const MOUNTAIN_HIKE: Kind = { label: 'de bergtocht', test: (t) => (hasRole(t, 'long') && !hasRole(t, 'easy_pace')) || /bergtocht/i.test(t.name) };
const HIKE_DAY: Kind = { label: 'de wandeldag', test: (t) => t.id === 'tpl_hike_day_one' };
const RUCK: Kind = { label: 'de rugzakwandeling', test: (t) => hasRole(t, 'ruck') };
const RIDE: Kind = { label: 'de fietstocht', test: (t) => t.sport === 'cycling' };
// Tempo and intervals are the specific work, the hills are quality for the base, so for a fast distance they come
// second.
const BLOCKS: Kind = { label: 'de tempoloop of de intervallen', parts: ['de tempoloop', 'de intervallen'], test: (t) => hasRole(t, 'blocks') };
const HILLS: Kind = { label: 'de heuvelintervallen', test: (t) => hasRole(t, 'hills') };
const STRENGTH: Kind = { label: 'de krachttraining', test: (t) => hasRole(t, 'strength') };

// In a week the first tier that has a training wins, and within a tier the longest training. An empty list means
// that there is no key session, as for "Rustig aan".
function tiersFor(focus: KeyFocus): Kind[][] {
  if ('direction' in focus) {
    switch (focus.direction) {
      case 'stronger': return [[STRENGTH]];
      case 'easy': return [];
      case 'maintain':
      case 'improve': return [[LONG_RUN, MOUNTAIN_HIKE, HIKE_DAY, RIDE]];
    }
  }
  switch (focus.goal) {
    case 'run_race':
      // For a marathon the long run goes first. Up to the half marathon speed decides, so the tempo or interval
      // training goes first.
      return focus.variant === 'marathon' ? [[LONG_RUN], [BLOCKS, HILLS]] : [[BLOCKS], [HILLS], [LONG_RUN]];
    case 'trail': return [[LONG_RUN, MOUNTAIN_HIKE, HIKE_DAY], [BLOCKS, HILLS]];
    case 'trek_hut':
    case 'trek_tent':
    case 'day_hike':
    case 'mountaineering': return [[MOUNTAIN_HIKE, HIKE_DAY], [RUCK], [LONG_RUN]];
    case 'bike': return [[RIDE], [LONG_RUN]];
    case 'triathlon': return [[RIDE, LONG_RUN], [BLOCKS, HILLS]];
    case 'stronger': return [[STRENGTH]];
    case 'fit': return [[LONG_RUN, MOUNTAIN_HIKE, HIKE_DAY, RIDE]];
    case undefined: return [[LONG_RUN, MOUNTAIN_HIKE, HIKE_DAY]];
  }
}

const kindOf = (template: Tpl, focus: KeyFocus): { rank: number; kind: Kind } | undefined => {
  if (template.type === 'recovery' || hasRole(template, 'test') || hasRole(template, 'race')) return undefined;
  const tiers = tiersFor(focus);
  for (let rank = 0; rank < tiers.length; rank++) {
    const kind = tiers[rank].find((k) => k.test(template));
    if (kind) return { rank, kind };
  }
  return undefined;
};

/**
 * The tier of a template, 0 is the best. Undefined when it is no key session; recovery, a test and a race never
 * are, because they have a name of their own.
 */
export function keyRank(template: Tpl, focus: KeyFocus = DEFAULT_KEY_FOCUS): number | undefined {
  return kindOf(template, focus)?.rank;
}

export function isKeyFor(template: Tpl, focus: KeyFocus = DEFAULT_KEY_FOCUS): boolean {
  return keyRank(template, focus) !== undefined;
}

/** The name as `keyPhrase` uses it. */
export function keyLabel(template: Tpl, focus: KeyFocus = DEFAULT_KEY_FOCUS): string | undefined {
  return kindOf(template, focus)?.kind.label;
}

/** Everything that counts as a key session in one phrase. Undefined when there is none. */
export function keyPhrase(focus: KeyFocus = DEFAULT_KEY_FOCUS): string | undefined {
  const labels = tiersFor(focus).flat().flatMap((k) => k.parts ?? [k.label]);
  if (labels.length === 0) return undefined;
  return labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} of ${labels.at(-1)}`;
}

const PRIORITY_RANK: Record<string, number> = { top: 0, voortop: 1, verkenning: 2 };

/**
 * The main goal the planning follows, else the active goal with the highest label and then the earliest date. Never
 * the order of the list: dragging without "Akkoord" may not change what catching up proposes.
 */
export function keyGoalOf(goals: readonly TrainingGoal[], ladder: Ladder): TrainingGoal | undefined {
  const main = mainGoal(goals, ladder);
  if (main) return main;
  return goals
    .filter((g) => g.status === 'active')
    .sort((a, b) => (PRIORITY_RANK[effectivePriority(a, undefined)] ?? 9) - (PRIORITY_RANK[effectivePriority(b, undefined)] ?? 9)
      || (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999') || a.id.localeCompare(b.id))[0];
}

export function keyFocusOf(goals: readonly TrainingGoal[], ladder: Ladder, today: string, settings: { direction?: unknown; goalWithoutDate?: unknown }): KeyFocus {
  const ids = ladder instanceof Set ? (ladder as ReadonlySet<string>) : new Set((ladder as readonly { goalId: string }[]).map((m) => m.goalId));
  const listed = listedGoals(goals, ids, today);
  const active = activeDirection(settings, listed.map((l) => l.goal), ladder);
  if (active.kind === 'direction') return { direction: active.id };
  const goal = keyGoalOf(listed.map((l) => l.goal), ids);
  if (!goal) return DEFAULT_KEY_FOCUS;
  const kind = goalKindOf(goal);
  if (!kind || !GOAL_KINDS[kind]) return DEFAULT_KEY_FOCUS;
  return { goal: kind, variant: variantOf(kind, goalDetailsOf(goal)) };
}

export interface NextKeySession {
  sessionId: string;
  date: string;
  name: string;
  minutes: number;
}

const AWAY: ReadonlySet<LeavePeriod['kind']> = new Set(['no_training', 'trek']);

type Row = Pick<PlannedSession, 'id' | 'templateId' | 'scheduledDate' | 'plannedMinutes'>;
type Templates = Iterable<SessionTemplate> | ReadonlyMap<string, SessionTemplate>;
const mapOf = (templates: Templates): ReadonlyMap<string, SessionTemplate> =>
  templates instanceof Map ? templates as ReadonlyMap<string, SessionTemplate> : new Map([...(templates as Iterable<SessionTemplate>)].map((t) => [t.id, t]));

// The length of the row itself, else the full length the screens show for that week of the program.
function minutesOf(s: Row, t: SessionTemplate, program: Program | null | undefined): number {
  return s.plannedMinutes ?? resolveVariantDuration(t, 'full', s.scheduledDate, program);
}

// First the tier, then the longest, then the earliest, then a fixed order by id.
const beats = (a: { rank: number; minutes: number; date: string; id: string }, b: typeof a | undefined) =>
  !b || a.rank < b.rank || (a.rank === b.rank && (a.minutes > b.minutes
    || (a.minutes === b.minutes && (a.date < b.date || (a.date === b.date && a.id < b.id)))));

/** The key session among these trainings, for example those of one week. */
export function weekKeySession<S extends Row>(sessions: readonly S[], templates: Templates, focus: KeyFocus = DEFAULT_KEY_FOCUS, program?: Program | null): S | undefined {
  const byId = mapOf(templates);
  let best: { s: S; rank: number; minutes: number; date: string; id: string } | undefined;
  for (const s of sessions) {
    const t = byId.get(s.templateId);
    const rank = t ? keyRank(t, focus) : undefined;
    if (!t || rank === undefined) continue;
    const c = { s, rank, minutes: minutesOf(s, t, program), date: s.scheduledDate, id: s.id };
    if (beats(c, best)) best = c;
  }
  return best?.s;
}

/**
 * The next key session in the coming two weeks, today included, that is not done yet. It is the key session of the
 * first week that still has one, so that a longer run next week does not win from the one tomorrow. Skipped
 * trainings and days in a holiday without training or a trek do not count.
 */
export function nextKeySession(
  sessions: readonly PlannedSession[],
  templates: readonly SessionTemplate[],
  logs: readonly SessionLog[],
  today: string,
  focus: KeyFocus = DEFAULT_KEY_FOCUS,
  program?: Program | null,
  leave: readonly LeavePeriod[] = [],
): NextKeySession | undefined {
  const until = addDays(today, 13);
  const byId = mapOf(templates);
  const done = new Set(logs.map((l) => l.plannedSessionId).filter((x): x is string => !!x));
  const away = (d: string) => leave.some((p) => AWAY.has(p.kind) && d >= p.startDate && d <= p.endDate);
  const open = sessions.filter((s) => s.status !== 'skipped' && !done.has(s.id) && s.scheduledDate >= today && s.scheduledDate <= until && !away(s.scheduledDate));
  const weeks = [...new Set(open.map((s) => mondayOfWeek(s.scheduledDate)))].sort();
  for (const week of weeks) {
    const key = weekKeySession(open.filter((s) => mondayOfWeek(s.scheduledDate) === week), byId, focus, program);
    if (key) return { sessionId: key.id, date: key.scheduledDate, name: byId.get(key.templateId)!.name, minutes: minutesOf(key, byId.get(key.templateId)!, program) };
  }
  return undefined;
}

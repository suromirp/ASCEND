import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { todayISO } from '../../utils/dates';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import { dayRules, type DayRules } from '../week/dayRules';

// away: past and not done on a day of a holiday or trek you reported, without a gym when the training needs one, while
// reported ill, or in the taper of a race once race day is there. Called Vervallen, never missed. A day before the
// report stays missed, and what you did log counts.
// open: past and not done, with a draft still open in Forge. Not missed and not done until you finish or delete it.
// before: a row from before the start of the program. Neutral, never missed and never caught up.
// merged: a missed training that merged into another one of the same week with your Akkoord. Not missed and no extra
// training. Only with `merged` in the context, never on the field alone.
export type DisplayStatus = 'completed' | 'today' | 'planned' | 'moved' | 'skipped' | 'missed' | 'rest' | 'away' | 'open' | 'before' | 'merged';

export interface DisplaySessionState {
  status: DisplayStatus;
  wasMoved: boolean;
  log?: SessionLog;
}

// Completion is never stored on a PlannedSession: it is derived from a SessionLog that points at it, and only here, so
// every screen agrees on what done means. A rest day has nothing to tick off, so it is never missed.
// wasMoved is only what you moved, or a proposal you accepted. A move by the system keeps movedFromDate as a trace,
// but no screen calls it "verplaatst".
function movedByYou(session: PlannedSession): boolean {
  return !!session.movedFromDate && session.movedFromDate !== session.scheduledDate && (session.status === 'moved' || !!session.lock);
}

// Needed to know which trainings need the gym.
export type TemplateLookup = ReadonlyMap<string, Pick<SessionTemplate, 'id' | 'type'>> | readonly Pick<SessionTemplate, 'id' | 'type'>[];
function templateIn(templates: TemplateLookup | undefined, id: string): Pick<SessionTemplate, 'id' | 'type'> | undefined {
  if (!templates) return undefined;
  return 'get' in templates ? templates.get(id) : templates.find((t) => t.id === id);
}

interface PauseBase {
  illness?: IllnessEpisode[];
  // The days of the races in the plan.
  races?: readonly string[];
  // The planned session with a draft open in Forge, if any (openDraftId).
  openDraft?: string;
  // The start date of the program: a row from before it never counts as missed.
  programStart?: string;
  // The guests whose merge holds now (`mergedGuestIds`). Always the derived set, never the field `mergedInto` alone;
  // without it a guest counts as any other row.
  merged?: ReadonlySet<string>;
  // The missed rows whose sets are topped up: not to be caught up.
  toppedUp?: ReadonlySet<string>;
}
// Without a gym only what needs the gym counts as away, so `leave` requires the templates. The type enforces it, so no
// screen silently makes another count.
export type PauseContext = PauseBase & ({ leave?: undefined; templates?: TemplateLookup } | { leave: LeavePeriod[] | undefined; templates: TemplateLookup });

// The one place that decides which planned session the open draft belongs to. A loose training belongs to none, and a
// session with a log is done even when its draft is not cleaned up yet.
export function openDraftId(session: { pointer: { plannedSessionId?: string } } | undefined, logs: readonly Pick<SessionLog, 'plannedSessionId'>[]): string | undefined {
  const id = session?.pointer.plannedSessionId;
  if (!id) return undefined;
  return logs.some((l) => l.plannedSessionId === id) ? undefined : id;
}

// Whether this past training is still going: neither missed nor done, so no "Niet gedaan?" and no catching up. The
// caller checks the log first, because a session with a log is done.
export function isDraftOpen(session: Pick<PlannedSession, 'id' | 'scheduledDate' | 'status'>, openDraft: string | undefined, today: string): boolean {
  return !!openDraft && session.id === openDraft && session.status !== 'skipped' && session.scheduledDate < today;
}

export function isBeforeStart(session: Pick<PlannedSession, 'scheduledDate'>, programStart: string | undefined): boolean {
  return !!programStart && session.scheduledDate < programStart;
}

// The one check for Vervallen: a past training inside a break you reported, or in the taper of a race that has been.
// Whoever shows a past day passes leave, templates, illness and races. Whoever counts many rows makes the rules once
// with `pauseRules`.
export function isPausedFor(session: Pick<PlannedSession, 'scheduledDate' | 'templateId'>, pause: PauseContext | undefined, today: string, rules: DayRules = pauseRules(pause, today)): boolean {
  return !rules.ok({ date: session.scheduledDate, step: 'count', template: templateIn(pause?.templates, session.templateId) });
}

export function pauseRules(pause: Pick<PauseBase, 'illness' | 'races'> & { leave?: readonly LeavePeriod[] } | undefined, today: string): DayRules {
  return dayRules({ today, leave: pause?.leave, illness: pause?.illness, races: pause?.races });
}

// Past (today does not count yet), without a log, not skipped, not in a break, not going in Forge and not merged. The
// same derivation as the status 'missed' below.
export function isMissedSession(session: PlannedSession, loggedIds: ReadonlySet<string | undefined>, today: string, pause?: PauseContext): boolean {
  if (loggedIds.has(session.id) || session.status === 'skipped' || session.scheduledDate >= today || isBeforeStart(session, pause?.programStart)) return false;
  if (pause?.merged?.has(session.id)) return false;
  return !isDraftOpen(session, pause?.openDraft, today) && !isPausedFor(session, pause, today);
}

export function deriveSessionStatus(session: PlannedSession, logs: SessionLog[], isRest = false, pause?: PauseContext): DisplaySessionState {
  const log = logs.find((l) => l.plannedSessionId === session.id);
  const wasMoved = movedByYou(session);
  if (log) return { status: 'completed', wasMoved, log };
  if (isRest) return { status: 'rest', wasMoved };
  if (session.status === 'skipped') return { status: 'skipped', wasMoved };
  if (isBeforeStart(session, pause?.programStart)) return { status: 'before', wasMoved: false };
  if (pause?.merged?.has(session.id)) return { status: 'merged', wasMoved };
  if (session.scheduledDate === todayISO()) return { status: 'today', wasMoved };
  if (isDraftOpen(session, pause?.openDraft, todayISO())) return { status: 'open', wasMoved };
  if (session.scheduledDate < todayISO()) {
    return { status: isPausedFor(session, pause, todayISO()) ? 'away' : 'missed', wasMoved };
  }
  if (session.status === 'moved') return { status: 'moved', wasMoved: true };
  return { status: 'planned', wasMoved: false };
}

// The duration of a finished training is that of its log in whole minutes, never that of the plan. A log without a
// usable duration has none: then no number is shown.
export function loggedMinutes(log: Pick<SessionLog, 'durationMinutes'> | undefined): number | undefined {
  const m = log?.durationMinutes;
  if (typeof m !== 'number' || !Number.isFinite(m) || m < 0.5) return undefined;
  return Math.round(m);
}

// With a log only the minutes of that log, or none.
export function rowMinutes(log: Pick<SessionLog, 'durationMinutes'> | undefined, plannedMinutes: number): number | undefined {
  return log ? loggedMinutes(log) : plannedMinutes;
}

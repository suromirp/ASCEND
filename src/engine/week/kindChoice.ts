// "Andere soort" changes the template of a planned run on the same day. What you change is yours: the row gets your lock,
// so the planning leaves it, and `kindFrom` keeps what it had for "Terug naar het plan". This is planning and no history:
// a training with a log never changes kind here. Keep the imports light, because engine/running/raceBlock.ts reads this
// file and a cycle must not form.

import type { KindFrom, PlanLock, PlannedSession, SessionTemplate } from '../../models/training';
import { getTrainingGuide } from '../../data/trainingGuide';

type KindGroup = 'rustig' | 'stevig';

// The order here is the order on the screen.
const KIND_GROUPS: readonly { group: KindGroup; title: string; ids: readonly string[] }[] = [
  { group: 'rustig', title: 'Rustig', ids: ['tpl_easy_run', 'tpl_recovery_run', 'tpl_strides_run'] },
  { group: 'stevig', title: 'Stevig', ids: ['tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_fartlek', 'tpl_progression_run'] },
];

const CHOICE_IDS = new Set(KIND_GROUPS.flatMap((g) => g.ids));
// A hard choice of yours is the hard training of that week, so the race block puts no second one next to it.
const STEADY_KIND_IDS: ReadonlySet<string> = new Set(KIND_GROUPS.find((g) => g.group === 'stevig')!.ids);
// What may change kind: the choices themselves, and the Saturday session with hill sprints and descending. A test run,
// a race, the calibration trek, the long training and strength never may, so they are not in this list.
const SOURCE_IDS = new Set([...CHOICE_IDS, 'tpl_hills_descent']);

export function isSteadyKind(templateId: string): boolean {
  return STEADY_KIND_IDS.has(templateId);
}

/**
 * Only an open run may change kind: not past, logged, skipped, merged or topped up, no fixed appointment and no
 * catch-up row that is gone itself.
 */
export function canChangeKind(
  session: PlannedSession,
  template: Pick<SessionTemplate, 'id'>,
  ctx: { logged: boolean; today: string },
): boolean {
  if (ctx.logged || session.scheduledDate < ctx.today || session.status === 'skipped') return false;
  if (session.mergedInto || session.forgeAdd || session.fixed) return false;
  return SOURCE_IDS.has(template.id) || (!!session.kindFrom && SOURCE_IDS.has(session.kindFrom.templateId));
}

interface KindChoice {
  templateId: string;
  name: string;
  // One line from the training guide: the part of the subtitle after the full stop.
  line?: string;
  // The kind the plan had here. Choosing it equals "Terug naar het plan".
  planned: boolean;
}

export interface KindChoiceGroup {
  group: KindGroup;
  title: string;
  choices: KindChoice[];
}

function guideLine(templateId: string): string | undefined {
  const subtitle = getTrainingGuide(templateId)?.subtitle;
  if (!subtitle) return undefined;
  const tail = subtitle.split('·').at(-1)?.trim();
  return tail ? `${tail.charAt(0).toUpperCase()}${tail.slice(1)}` : undefined;
}

/** The choices for this row, without the kind it has now. A group without choices is left out. */
export function kindChoices(session: Pick<PlannedSession, 'templateId' | 'kindFrom'>, templates: readonly Pick<SessionTemplate, 'id' | 'name'>[]): KindChoiceGroup[] {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const planned = session.kindFrom?.templateId;
  return KIND_GROUPS.map((g) => ({
    group: g.group,
    title: g.title,
    choices: g.ids
      .filter((id) => id !== session.templateId && byId.has(id))
      .map((id) => ({ templateId: id, name: byId.get(id)!.name, line: guideLine(id), planned: id === planned })),
  })).filter((g) => g.choices.length > 0);
}

// What goes when the kind changes and comes back with "Terug naar het plan": the fixed length and the marks that the race
// block or the recovery after a goal put on this kind. Another training has its own length.
type Stashed = Pick<PlannedSession, 'plannedMinutes' | 'blockQuiet' | 'afterGoal' | 'lock'>;

function stash(session: PlannedSession): Omit<KindFrom, 'templateId' | 'at'> {
  const out: Omit<KindFrom, 'templateId' | 'at'> = {};
  if (session.plannedMinutes !== undefined) out.plannedMinutes = session.plannedMinutes;
  if (session.blockQuiet) out.blockQuiet = true;
  if (session.afterGoal) out.afterGoal = session.afterGoal;
  if (session.lock) out.lock = session.lock;
  return out;
}

function without(session: PlannedSession): PlannedSession {
  const { plannedMinutes: _m, blockQuiet: _q, afterGoal: _a, lock: _l, kindFrom: _k, ...rest } = session;
  void _m; void _q; void _a; void _l; void _k;
  return rest;
}

/**
 * The row after "Andere soort". A second change keeps the first `kindFrom`, because going back always means back to
 * the plan. Choosing the kind of the plan is the same as going back.
 */
export function kindRow(session: PlannedSession, toTemplateId: string, lock: PlanLock): PlannedSession {
  if (session.kindFrom && toTemplateId === session.kindFrom.templateId) return backToPlanRow(session);
  if (toTemplateId === session.templateId) return session;
  const kindFrom: KindFrom = session.kindFrom ?? { templateId: session.templateId, at: lock.at, ...stash(session) };
  const keepLock = session.lock?.wasYours ? { ...lock, wasYours: true as const } : lock;
  return { ...without(session), templateId: toTemplateId, lock: keepLock, kindFrom };
}

/** Back to the template and what the row had, including the lock from before. Without `kindFrom` nothing changes. */
export function backToPlanRow(session: PlannedSession): PlannedSession {
  const from = session.kindFrom;
  if (!from) return session;
  const back: Stashed = {};
  if (from.plannedMinutes !== undefined) back.plannedMinutes = from.plannedMinutes;
  if (from.blockQuiet) back.blockQuiet = true;
  if (from.afterGoal) back.afterGoal = from.afterGoal;
  if (from.lock) back.lock = from.lock;
  return { ...without(session), templateId: from.templateId, ...back };
}

/** An edited file can hold an invalid `kindFrom`. Importing drops it, and here it reads as no choice. */
export function validKindFrom(v: unknown): v is KindFrom {
  if (!v || typeof v !== 'object') return false;
  const k = v as Record<string, unknown>;
  if (typeof k.templateId !== 'string' || !k.templateId || typeof k.at !== 'string') return false;
  if (k.plannedMinutes !== undefined && (typeof k.plannedMinutes !== 'number' || !Number.isFinite(k.plannedMinutes) || k.plannedMinutes <= 0)) return false;
  if (k.blockQuiet !== undefined && k.blockQuiet !== true) return false;
  if (k.afterGoal !== undefined) {
    const a = k.afterGoal as Record<string, unknown> | null;
    if (!a || typeof a !== 'object' || typeof a.templateId !== 'string' || typeof a.date !== 'string') return false;
  }
  if (k.lock !== undefined) {
    const l = k.lock as Record<string, unknown> | null;
    if (!l || typeof l !== 'object' || (l.by !== 'user' && l.by !== 'proposal') || typeof l.at !== 'string') return false;
  }
  return true;
}

/** The quiet text in the second line in Week, for example "was tempoloop". */
export function kindFromNote(session: Pick<PlannedSession, 'kindFrom'>, nameOf: (id: string) => string | undefined): string | undefined {
  if (!validKindFrom(session.kindFrom)) return undefined;
  const name = nameOf(session.kindFrom.templateId);
  return name ? `was ${name.toLowerCase()}` : undefined;
}

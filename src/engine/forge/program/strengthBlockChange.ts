// The effect of a change in the Krachtblok, in plain words: what changes, where, the first week as an example and
// whether it does not fit somewhere. The sheet shows this and not the sentence or reasons of the engine in the
// proposal (strengthScheduling.ts). It reads only, and plans nothing.

import type { PlanChangeItem } from '../../../models/planChange';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import { strengthBlockText } from '../../../text/strengthBlock';
import { addDays, formatDateNL, mondayOfWeek, weekdayInTextNL } from '../../../utils/dates';
import { applyPlanChangeItems } from '../../planning/proposalEngine';

const MAX_FIRST_WEEK_LINES = 3;
export const NO_CHANGE_LINE = 'Je planning klopt hier al mee.';

/**
 * The sentence about weeks without a day for a strength training, out of the consequences of a proposal.
 * strengthScheduling.ts puts it last, also when there are changes.
 */
export function noDayLine(consequences: string | undefined): string | undefined {
  const at = consequences?.indexOf(strengthBlockText.noRoom.start) ?? -1;
  return at < 0 ? undefined : consequences?.slice(at);
}

type Named = Pick<SessionTemplate, 'id' | 'name'>;

const dayNL = (iso: string | undefined) => (iso ? `${weekdayInTextNL(iso)} ${formatDateNL(iso)}` : '');
const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}`);

// The week (Monday) a change falls in.
function weekOf(c: PlanChangeItem): string | undefined {
  const date = c.fromDate ?? c.toDate ?? c.newSessionDraft?.scheduledDate;
  return date ? mondayOfWeek(date) : undefined;
}

/** One line per change, with the name of the training instead of the reason of the engine. */
export function changeLines(changes: readonly PlanChangeItem[], sessions: readonly PlannedSession[], templates: readonly Named[]): string[] {
  const name = (templateId: string | undefined) => templates.find((t) => t.id === templateId)?.name ?? 'Training';
  const nameOfSession = (id: string | undefined) => name(sessions.find((s) => s.id === id)?.templateId);
  return changes.flatMap((c) => {
    if (c.action === 'remove') return [`Weg: ${dayNL(c.fromDate)}, ${nameOfSession(c.plannedSessionId)}`];
    if (c.action === 'move') return [`${dayNL(c.fromDate)} naar ${dayNL(c.toDate)}: ${nameOfSession(c.plannedSessionId)}`];
    if (c.action === 'add') return [`Erbij: ${dayNL(c.newSessionDraft?.scheduledDate)}, ${name(c.newSessionDraft?.templateId)}`];
    return [];
  });
}

export interface BlockEffect {
  /** "Vanaf ma 14 december: Benen B erbij, Bovenlichaam B weg." Absent without a change in the trainings. */
  headline?: string;
  /** "31 weken veranderen. Deze en volgende week blijven staan." or "Je planning klopt hier al mee." */
  where: string;
  /** The first week that changes, at most three lines. */
  firstWeek: string[];
  /** How many more lines that week has. */
  more?: number;
  /** Amber: in how many weeks not everything fits. */
  warning?: string;
  weeksChanged: number;
  weeksNotFitting: number;
}

/** What the plan takes away or moves outside the trainings of the old and the new block, such as a run; one entry per name. */
export interface OtherTrainings { gone: { name: string; count: number }[]; moved: { name: string; count: number }[] }

export function otherTrainings(args: { changes: readonly PlanChangeItem[]; sessions: readonly PlannedSession[]; templates: readonly Named[]; blockIds: readonly string[] }): OtherTrainings {
  const { changes, sessions, templates, blockIds } = args;
  const named = (action: PlanChangeItem['action']) => {
    const count = new Map<string, number>();
    for (const c of changes) {
      const id = c.action === action ? sessions.find((s) => s.id === c.plannedSessionId)?.templateId : undefined;
      if (id === undefined || blockIds.includes(id)) continue;
      const name = templates.find((t) => t.id === id)?.name ?? 'Training';
      count.set(name, (count.get(name) ?? 0) + 1);
    }
    return [...count].map(([name, n]) => ({ name, count: n }));
  };
  return { gone: named('remove'), moved: named('move') };
}

/**
 * By its Monday, how many trainings of the block every week holds once the changes are applied, over the weeks the block plans: from
 * two weeks ahead until its end.
 */
export function placedPerWeek(args: { changes: readonly PlanChangeItem[]; sessions: readonly PlannedSession[]; pickedIds: readonly string[]; asOf: string; end?: string | undefined }): Map<string, number> {
  const { changes, sessions, pickedIds, asOf, end } = args;
  const from = addDays(mondayOfWeek(asOf), 14);
  const picked = new Set(pickedIds);
  const perWeek = new Map<string, number>();
  for (const s of applyPlanChangeItems([...changes], [...sessions]).sessions) {
    if (s.weekStartDate < from || (end && s.weekStartDate >= end)) continue;
    perWeek.set(s.weekStartDate, (perWeek.get(s.weekStartDate) ?? 0) + (s.status !== 'skipped' && picked.has(s.templateId) ? 1 : 0));
  }
  return perWeek;
}

export function blockEffect(args: {
  changes: readonly PlanChangeItem[];
  sessions: readonly PlannedSession[];
  templates: readonly Named[];
  pickedIds: readonly string[];
  addedIds: readonly string[];
  removedIds: readonly string[];
  asOf: string;
  /** The trainings of the block with heavy legs: a week that holds none of them says so. */
  heavyLegIds?: readonly string[];
  /** The block plans no week that starts on or after its end. */
  end?: string;
}): BlockEffect {
  const { changes, sessions, templates, pickedIds, addedIds, removedIds, asOf, end, heavyLegIds = [] } = args;
  const forecastStart = addDays(mondayOfWeek(asOf), 14);
  const names = (ids: readonly string[]) => ids.map((id) => templates.find((t) => t.id === id)?.name).filter((n): n is string => Boolean(n));

  const [added, removed] = [names(addedIds), names(removedIds)];
  // New trainings can have the names of the old ones; "erbij" and "weg" with the same names would say nothing.
  const renewed = added.length > 0 && [...added].sort().join() === [...removed].sort().join();
  const t = strengthBlockText.change;
  // Names on both sides belong to new trainings; only the names that differ say what comes and goes.
  const [comes, goes] = [added.filter((n) => !removed.includes(n)), removed.filter((n) => !added.includes(n))];
  const parts = [
    ...(added.length > 0 && comes.length < added.length ? [t.renewed] : []),
    ...(comes.length > 0 ? [t.comes(list(comes))] : []),
    ...(goes.length > 0 ? [t.goes(list(goes))] : []),
  ];
  const headline = parts.length > 0 ? t.from(dayNL(forecastStart), renewed ? t.sameNames : parts.join(', ')) : undefined;

  const weeks = new Set(changes.map(weekOf).filter((w): w is string => Boolean(w)));
  const weeksChanged = weeks.size;
  const where = weeksChanged === 0
    ? NO_CHANGE_LINE
    : `${weeksChanged} ${weeksChanged === 1 ? 'week verandert' : 'weken veranderen'}. Deze en volgende week blijven staan.`;
  const first = [...weeks].sort()[0];
  const all = first ? changeLines(
    // What goes comes first, so the cut never hides it.
    changes.filter((c) => weekOf(c) === first).sort((a, b) => Number(a.action !== 'remove') - Number(b.action !== 'remove')),
    sessions, templates,
  ) : [];
  const firstWeek = all.slice(0, MAX_FIRST_WEEK_LINES);
  const more = all.length - firstWeek.length;

  const count = pickedIds.length;
  const placed = [...placedPerWeek({ changes, sessions, pickedIds, asOf, end })].sort(([a], [b]) => a.localeCompare(b));
  const heavy = placedPerWeek({ changes, sessions, pickedIds: heavyLegIds, asOf, end });
  const weeksNotFitting = placed.filter(([, n]) => n < count).length;
  const { room, noRoom } = strengthBlockText;
  // One or two weeks go by their date, as in the proposal.
  const line = (say: (where: string) => string, weeks: readonly (readonly [string, number])[]): string[] => {
    const [first, second] = weeks.map(([w]) => formatDateNL(w));
    if (weeks.length === 0) return [];
    return [say(weeks.length === 1 ? noRoom.weekOf(first) : weeks.length === 2 ? noRoom.weeksOf(first, second) : noRoom.weeks(weeks.length))];
  };
  const warning = [
    ...line(room.lessNone, placed.filter(([, n]) => count > 0 && n === 0)),
    ...line(room.less, placed.filter(([, n]) => n > 0 && n < count)),
    // A week without any strength is named already.
    ...line(room.noHeavyLegs, heavyLegIds.length === 0 ? [] : placed.filter(([w, n]) => n > 0 && heavy.get(w) === 0)),
  ].join(' ');

  return { ...(headline ? { headline } : {}), where, firstWeek, ...(more > 0 ? { more } : {}), ...(warning ? { warning } : {}), weeksChanged, weeksNotFitting };
}
